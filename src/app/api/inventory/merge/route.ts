import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import productsModel from "@/app/models/productsModel";
import packageModel from "@/app/models/packageModel";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const ALLOWED_ITEM_TYPES = new Set(["product", "packaging", "planner", "gift_card", "addon"]);

/**
 * POST /api/inventory/merge
 * Merge several separate inventory items (e.g. "Planner AR" + "Planner EN") into ONE
 * product whose attributes are the versions (e.g. "Arabic", "English").
 *
 * - Creates the new merged product (old items are NOT deleted, only zeroed with audit logs)
 * - Moves stock + SKU + low-stock threshold from each source into its new attribute
 * - Optionally rewires every Package BOM that referenced the sources into a single
 *   component that follows the order's edition toggle (variantSource: "edition").
 *
 * Body:
 * {
 *   title: string, titleAr?: string, itemType?: string,
 *   variantName?: string,               // default "Edition"
 *   sources: [{ productId, variantName, attributeName, newAttributeName, editionValue?: "ar"|"en"|"" }],
 *   rewriteBoms?: boolean,              // default true
 *   dryRun?: boolean
 * }
 */
export async function POST(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const titleAr = String(body.titleAr || "").trim();
    const itemType = ALLOWED_ITEM_TYPES.has(body.itemType) ? body.itemType : "planner";
    const variantName = String(body.variantName || "Edition").trim() || "Edition";
    const rewriteBoms = body.rewriteBoms !== false;
    const dryRun = Boolean(body.dryRun);
    const rawSources: any[] = Array.isArray(body.sources) ? body.sources : [];

    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (rawSources.length < 2) {
      return NextResponse.json(
        { error: "Select at least 2 items to merge" },
        { status: 400 }
      );
    }

    // Resolve & validate sources
    const sources: {
      productId: string;
      variantName: string;
      attributeName: string;
      newAttributeName: string;
      editionValue: string;
      product: any;
      attribute: any;
      stock: number;
    }[] = [];
    const usedNames = new Set<string>();
    const usedEditions = new Set<string>();

    for (const s of rawSources) {
      const pid = String(s?.productId || "");
      if (!mongoose.Types.ObjectId.isValid(pid)) {
        return NextResponse.json({ error: `Invalid productId: ${pid}` }, { status: 400 });
      }
      const product: any = await productsModel.findById(pid).lean();
      if (!product) {
        return NextResponse.json({ error: `Item not found: ${pid}` }, { status: 404 });
      }
      const variant = product.variations?.find(
        (v: any) => (v.name || "") === (s.variantName || "")
      );
      const attribute = variant?.attributes?.find((a: any) => a.name === s.attributeName);
      if (!variant || !attribute) {
        return NextResponse.json(
          { error: `Variant/attribute not found on "${product.title}"` },
          { status: 404 }
        );
      }
      const newAttributeName = String(s.newAttributeName || "").trim();
      if (!newAttributeName) {
        return NextResponse.json(
          { error: `Version name is required for "${product.title}"` },
          { status: 400 }
        );
      }
      if (usedNames.has(newAttributeName.toLowerCase())) {
        return NextResponse.json(
          { error: `Duplicate version name "${newAttributeName}"` },
          { status: 400 }
        );
      }
      usedNames.add(newAttributeName.toLowerCase());

      const editionValue = s.editionValue === "ar" || s.editionValue === "en" ? s.editionValue : "";
      if (editionValue) {
        if (usedEditions.has(editionValue)) {
          return NextResponse.json(
            { error: `Edition "${editionValue}" is mapped to more than one version` },
            { status: 400 }
          );
        }
        usedEditions.add(editionValue);
      }

      sources.push({
        productId: pid,
        variantName: variant.name || "",
        attributeName: attribute.name,
        newAttributeName,
        editionValue,
        product,
        attribute,
        stock: Math.max(0, Number(attribute.stock) || 0),
      });
    }

    const sourceKey = (pid: string, v: string, a: string) => `${pid}::${v || ""}::${a || ""}`;
    const sourceMap = new Map(
      sources.map((s) => [sourceKey(s.productId, s.variantName, s.attributeName), s])
    );
    const sourceProductIds = new Set(sources.map((s) => s.productId));

    // Find affected packages (BOM lines pointing at any source)
    const affectedPackages: any[] = await packageModel
      .find({
        "inventoryComponents.productId": {
          $in: Array.from(sourceProductIds).map((id) => new mongoose.Types.ObjectId(id)),
        },
      })
      .lean();

    const findSourceForComp = (comp: any) => {
      const pid = comp.productId?.toString();
      if (!pid || !sourceProductIds.has(pid)) return null;
      // Exact match first, then fall back to the product's matching source when BOM had no explicit attribute
      const exact = sourceMap.get(sourceKey(pid, comp.variantName || "", comp.attributeName || ""));
      if (exact) return exact;
      return sources.find((s) => s.productId === pid) || null;
    };

    const bomPreview = affectedPackages.map((pkg) => ({
      packageId: pkg._id.toString(),
      packageName: pkg.name,
      matchedComponents: (pkg.inventoryComponents || []).filter((c: any) => findSourceForComp(c))
        .length,
    }));

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        newProduct: {
          title,
          variantName,
          attributes: sources.map((s) => ({
            name: s.newAttributeName,
            stock: s.stock,
            from: `${s.product.title} (${s.variantName ? s.variantName + " / " : ""}${s.attributeName})`,
            editionValue: s.editionValue || null,
          })),
        },
        affectedPackages: bomPreview,
      });
    }

    // Pick first image found among sources
    let images: any[] = [];
    for (const s of sources) {
      const v = s.product.variations?.find((x: any) => (x.name || "") === s.variantName);
      if (Array.isArray(v?.images) && v.images.length > 0) {
        images = v.images.map((m: any) => ({ url: m.url, type: m.type || "image" }));
        break;
      }
    }

    // 1) Create merged product
    const created: any = await productsModel.create({
      title,
      description: "",
      showInShop: false,
      itemType,
      price: { local: 0, global: 0 },
      variations: [
        {
          name: variantName,
          attributeName: "Version",
          attributes: sources.map((s) => ({
            name: s.newAttributeName,
            stock: s.stock,
            sku: s.attribute.sku || undefined,
            lowStockThreshold:
              typeof s.attribute.lowStockThreshold === "number"
                ? s.attribute.lowStockThreshold
                : null,
            lowStockAlertSent: false,
            outOfStockAlertSent: false,
          })),
          images,
        },
      ],
      translations: titleAr ? { ar: { title: titleAr } } : undefined,
    });

    const performedBy = (admin as any)?.username || "admin";
    const newPid = created._id.toString();

    // 2) Move stock: zero each source + log both sides
    for (const s of sources) {
      if (s.stock > 0) {
        await productsModel.updateOne(
          { _id: s.productId },
          { $set: { "variations.$[v].attributes.$[a].stock": 0 } },
          {
            arrayFilters: [{ "v.name": s.variantName }, { "a.name": s.attributeName }],
          }
        );
      }

      await inventoryMovementModel.create({
        productId: new mongoose.Types.ObjectId(s.productId),
        productTitle: s.product.title,
        variantName: s.variantName,
        attributeName: s.attributeName,
        type: "manual_adjustment",
        delta: -s.stock,
        previousStock: s.stock,
        newStock: 0,
        soldWhileOutOfStock: false,
        sourceType: "admin",
        performedBy,
        note: `Merged into "${title}" → ${s.newAttributeName}`,
      });

      await inventoryMovementModel.create({
        productId: created._id,
        productTitle: title,
        variantName,
        attributeName: s.newAttributeName,
        type: "manual_adjustment",
        delta: s.stock,
        previousStock: 0,
        newStock: s.stock,
        soldWhileOutOfStock: false,
        sourceType: "admin",
        performedBy,
        note: `Merged from "${s.product.title}"`,
      });
    }

    // 3) Rewire package BOMs
    const rewired: { packageName: string; replaced: number }[] = [];
    const hasEditionMapping = sources.some((s) => s.editionValue);

    if (rewriteBoms) {
      for (const pkg of affectedPackages) {
        const comps: any[] = pkg.inventoryComponents || [];
        const next: any[] = [];
        let inserted = false;
        let replaced = 0;

        for (const comp of comps) {
          const src = findSourceForComp(comp);
          if (!src) {
            next.push(comp);
            continue;
          }
          replaced++;
          if (inserted) continue; // collapse all matched lines into one

          const defaultSrc =
            sources.find((s) => s.editionValue === "en") || sources[0];

          next.push({
            productId: created._id,
            variantName,
            attributeName: defaultSrc.newAttributeName,
            quantity: Math.max(1, Number(comp.quantity) || 1),
            edition: "all",
            onlyWhenGift: Boolean(comp.onlyWhenGift),
            outletMode: comp.outletMode || "all",
            onlyOnProcess:
              Array.isArray(comp.onlyOnProcess) && comp.onlyOnProcess.length > 0
                ? comp.onlyOnProcess
                : ["new"],
            variantSource: hasEditionMapping ? "edition" : "fixed",
            optionMap: hasEditionMapping
              ? sources
                  .filter((s) => s.editionValue)
                  .map((s) => ({
                    value: s.editionValue,
                    variantName,
                    attributeName: s.newAttributeName,
                  }))
              : [],
          });
          inserted = true;
        }

        if (replaced > 0) {
          await packageModel.updateOne(
            { _id: pkg._id },
            { $set: { inventoryComponents: next } }
          );
          rewired.push({ packageName: pkg.name, replaced });
        }
      }
    }

    return NextResponse.json({
      success: true,
      productId: newPid,
      title,
      movedStock: sources.map((s) => ({ version: s.newAttributeName, stock: s.stock })),
      rewiredPackages: rewired,
    });
  } catch (error) {
    console.error("[POST /api/inventory/merge] Error:", error);
    return NextResponse.json({ error: "Failed to merge items" }, { status: 500 });
  }
}
