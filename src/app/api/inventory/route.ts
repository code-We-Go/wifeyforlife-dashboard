import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import productsModel from "@/app/models/productsModel";
import packageModel from "@/app/models/packageModel";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { checkAdminAuth, getAuthenticatedAdmin } from "@/lib/adminAuth";

const ALLOWED_ITEM_TYPES = new Set([
  "product",
  "packaging",
  "planner",
  "gift_card",
  "addon",
]);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pickProductImage(prod: any, variant: any): string {
  const fromList = (list: any[]) =>
    Array.isArray(list)
      ? list.find((m: any) => m?.url && m?.type !== "video")?.url ||
        list.find((m: any) => m?.url)?.url ||
        ""
      : "";

  const direct =
    fromList(variant?.images) || fromList(variant?.mobImages);
  if (direct) return direct;

  for (const v of prod?.variations || []) {
    const fallback = fromList(v?.images) || fromList(v?.mobImages);
    if (fallback) return fallback;
  }
  return "";
}

// GET /api/inventory — List all inventory items with flattened SKU rows + summary stats
export async function GET(req: NextRequest) {
  const { admin, reason } = checkAdminAuth(req);
  if (!admin) {
    return NextResponse.json(
      {
        error:
          reason === "expired"
            ? "Session expired. Please log out and log in again."
            : "Unauthorized. Please log in again.",
        code: reason || "unauthorized",
      },
      { status: 401 }
    );
  }

  await ConnectDB();

  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const showInShopParam = searchParams.get("showInShop"); // "true" | "false" | "all"
    const itemType = searchParams.get("itemType") || "all";
    const statusFilter = searchParams.get("status") || "all"; // "all" | "low" | "out" | "ok"

    const query: Record<string, any> = {};
    if (showInShopParam === "true") {
      query.showInShop = { $ne: false };
    } else if (showInShopParam === "false") {
      query.showInShop = false;
    }

    if (itemType !== "all" && ALLOWED_ITEM_TYPES.has(itemType)) {
      if (itemType === "product") {
        query.$or = [
          { itemType: "product" },
          { itemType: { $exists: false } },
        ];
      } else {
        query.itemType = itemType;
      }
    }

    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      query.$and = [
        ...(query.$and || []),
        {
          $or: [
            { title: rx },
            { "translations.ar.title": rx },
            { "variations.attributes.sku": rx },
          ],
        },
      ];
    }

    const [products, packages] = await Promise.all([
      productsModel.find(query).sort({ createdAt: -1 }).lean(),
      packageModel
        .find({ "inventoryComponents.0": { $exists: true } })
        .select("name inventoryComponents")
        .lean(),
    ]);

    // Map productId -> list of package names consuming it
    const packageUsageMap = new Map<string, string[]>();
    for (const pkg of packages as any[]) {
      for (const comp of pkg.inventoryComponents || []) {
        const pid = comp.productId?.toString();
        if (!pid) continue;
        const list = packageUsageMap.get(pid) || [];
        if (!list.includes(pkg.name)) list.push(pkg.name);
        packageUsageMap.set(pid, list);
      }
    }

    const rows: any[] = [];
    let totalSkus = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let componentOnlyCount = 0;

    for (const prod of products as any[]) {
      const pid = prod._id.toString();
      const showInShop = prod.showInShop !== false;
      if (!showInShop) componentOnlyCount++;

      const usedInPackages = packageUsageMap.get(pid) || [];

      for (const variant of prod.variations || []) {
        for (const attr of variant.attributes || []) {
          totalSkus++;
          const stock = Number(attr.stock) || 0;
          const threshold =
            typeof attr.lowStockThreshold === "number"
              ? attr.lowStockThreshold
              : null;

          const isOut = stock === 0;
          const isLow =
            !isOut && threshold !== null && stock <= threshold;
          const rowStatus = isOut ? "out" : isLow ? "low" : "ok";

          if (isOut) outOfStockCount++;
          if (isLow) lowStockCount++;

          if (statusFilter !== "all" && rowStatus !== statusFilter) {
            continue;
          }

          rows.push({
            productId: pid,
            title: prod.title,
            titleAr: prod.translations?.ar?.title || "",
            showInShop,
            itemType: prod.itemType || "product",
            variantName: variant.name || "",
            attributeName: attr.name,
            sku: attr.sku || "",
            stock,
            lowStockThreshold: threshold,
            lowStockAlertSent: Boolean(attr.lowStockAlertSent),
            outOfStockAlertSent: Boolean(attr.outOfStockAlertSent),
            lastLowStockAlertAt: attr.lastLowStockAlertAt || null,
            status: rowStatus,
            usedInPackages,
            bundleComponentsCount: Array.isArray(prod.bundleComponents)
              ? prod.bundleComponents.length
              : 0,
            imageUrl: pickProductImage(prod, variant),
          });
        }
      }
    }

    return NextResponse.json({
      rows,
      summary: {
        totalProducts: products.length,
        totalSkus,
        lowStockCount,
        outOfStockCount,
        componentOnlyCount,
      },
    });
  } catch (error) {
    console.error("[GET /api/inventory] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch inventory" },
      { status: 500 }
    );
  }
}

// POST /api/inventory — Fast-create an internal / component-only (or standalone) inventory item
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
    const itemType = ALLOWED_ITEM_TYPES.has(body.itemType)
      ? body.itemType
      : "packaging";
    const showInShop = Boolean(body.showInShop);
    const variantName = String(body.variantName || "Default").trim() || "Default";
    const attributeName =
      String(body.attributeName || "Standard").trim() || "Standard";
    const sku = String(body.sku || "").trim();
    const stock = Math.max(0, Math.floor(Number(body.stock) || 0));
    const lowStockThreshold =
      body.lowStockThreshold === "" ||
      body.lowStockThreshold === null ||
      body.lowStockThreshold === undefined
        ? null
        : Math.max(0, Math.floor(Number(body.lowStockThreshold)));

    if (!title) {
      return NextResponse.json(
        { error: "Item title is required" },
        { status: 400 }
      );
    }

    const created = await productsModel.create({
      title,
      description: String(body.description || "").trim(),
      showInShop,
      itemType,
      price: { local: Math.max(0, Number(body.price) || 0), global: 0 },
      variations: [
        {
          name: variantName,
          attributeName: "Option",
          attributes: [
            {
              name: attributeName,
              stock,
              sku: sku || undefined,
              lowStockThreshold,
              lowStockAlertSent: false,
              outOfStockAlertSent: false,
            },
          ],
          images: [],
        },
      ],
      translations: titleAr ? { ar: { title: titleAr } } : undefined,
    });

    if (stock > 0) {
      await inventoryMovementModel.create({
        productId: created._id,
        productTitle: created.title,
        variantName,
        attributeName,
        type: "restock",
        delta: stock,
        previousStock: 0,
        newStock: stock,
        soldWhileOutOfStock: false,
        sourceType: "admin",
        performedBy: admin.username,
        note: "Initial stock on item creation",
      });
    }

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/inventory] Error:", error);
    return NextResponse.json(
      { error: "Failed to create inventory item" },
      { status: 500 }
    );
  }
}

// PATCH /api/inventory — Update per-attribute threshold/SKU or item visibility/type
export async function PATCH(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { productId, variantName, attributeName } = body;

    if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
      return NextResponse.json(
        { error: "Valid productId is required" },
        { status: 400 }
      );
    }

    const product: any = await productsModel.findById(productId);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (typeof body.showInShop === "boolean") {
      product.showInShop = body.showInShop;
    }
    if (body.itemType && ALLOWED_ITEM_TYPES.has(body.itemType)) {
      product.itemType = body.itemType;
    }

    if (Array.isArray(body.bundleComponents)) {
      const sanitized = body.bundleComponents
        .filter(
          (c: any) =>
            c &&
            c.productId &&
            mongoose.Types.ObjectId.isValid(String(c.productId)) &&
            String(c.productId) !== String(productId) // prevent self-cycle
        )
        .map((c: any) => ({
          productId: new mongoose.Types.ObjectId(String(c.productId)),
          variantName: c.variantName ? String(c.variantName) : undefined,
          attributeName: c.attributeName ? String(c.attributeName) : undefined,
          quantity: Math.max(1, Math.floor(Number(c.quantity) || 1)),
        }));
      product.bundleComponents = sanitized;
    }

    if (attributeName !== undefined) {
      const variant = product.variations?.find(
        (v: any) => (v.name || "") === (variantName || "")
      );
      const attr = variant?.attributes?.find(
        (a: any) => a.name === attributeName
      );
      if (!attr) {
        return NextResponse.json(
          { error: "Variant/attribute not found" },
          { status: 404 }
        );
      }

      if (body.lowStockThreshold !== undefined) {
        const parsed =
          body.lowStockThreshold === null || body.lowStockThreshold === ""
            ? null
            : Math.max(0, Math.floor(Number(body.lowStockThreshold)));
        attr.lowStockThreshold = Number.isNaN(parsed as number) ? null : parsed;

        // Reset alert flag if stock is now above the new threshold
        if (parsed === null || attr.stock > parsed) {
          attr.lowStockAlertSent = false;
        }
      }

      if (typeof body.sku === "string") {
        attr.sku = body.sku.trim();
      }
    }

    await product.save();
    return NextResponse.json({ success: true, data: product });
  } catch (error) {
    console.error("[PATCH /api/inventory] Error:", error);
    return NextResponse.json(
      { error: "Failed to update inventory settings" },
      { status: 500 }
    );
  }
}
