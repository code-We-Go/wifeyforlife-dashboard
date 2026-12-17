import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import packageModel from "@/app/models/packageModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const ALLOWED_EDITIONS = new Set(["all", "ar", "en"]);
const ALLOWED_OUTLET = new Set(["all", "outlet_only", "standard_only"]);
const ALLOWED_PROCESSES = new Set(["new", "renew", "upgrade"]);

// GET /api/inventory/package-bom — List all packages with their inventoryComponents
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const packages = await packageModel
      .find({})
      .select("name slug tier enableArabicEdition enableOutlet inventoryComponents")
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ data: packages });
  } catch (error) {
    console.error("[GET /api/inventory/package-bom] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch package BOMs" },
      { status: 500 }
    );
  }
}

// PUT /api/inventory/package-bom — Update inventoryComponents for a package
export async function PUT(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { packageId, inventoryComponents } = body;

    if (!packageId || !mongoose.Types.ObjectId.isValid(String(packageId))) {
      return NextResponse.json(
        { error: "Valid packageId is required" },
        { status: 400 }
      );
    }

    if (!Array.isArray(inventoryComponents)) {
      return NextResponse.json(
        { error: "inventoryComponents must be an array" },
        { status: 400 }
      );
    }

    const sanitized = inventoryComponents
      .filter(
        (c: any) =>
          c &&
          c.productId &&
          mongoose.Types.ObjectId.isValid(String(c.productId))
      )
      .map((c: any) => {
        const processes = Array.isArray(c.onlyOnProcess)
          ? c.onlyOnProcess.filter((p: string) => ALLOWED_PROCESSES.has(p))
          : ["new"];

        const variantSource = c.variantSource === "edition" ? "edition" : "fixed";
        const optionMap =
          variantSource === "edition" && Array.isArray(c.optionMap)
            ? c.optionMap
                .filter((m: any) => m && m.value && m.attributeName)
                .map((m: any) => ({
                  value: String(m.value),
                  variantName: m.variantName ? String(m.variantName) : "",
                  attributeName: String(m.attributeName),
                }))
            : [];

        return {
          variantSource,
          optionMap,
          productId: new mongoose.Types.ObjectId(String(c.productId)),
          variantName: c.variantName ? String(c.variantName) : undefined,
          attributeName: c.attributeName ? String(c.attributeName) : undefined,
          quantity: Math.max(1, Math.floor(Number(c.quantity) || 1)),
          edition: ALLOWED_EDITIONS.has(c.edition) ? c.edition : "all",
          onlyWhenGift: Boolean(c.onlyWhenGift),
          outletMode: ALLOWED_OUTLET.has(c.outletMode) ? c.outletMode : "all",
          onlyOnProcess: processes.length > 0 ? processes : ["new"],
        };
      });

    const updated = await packageModel.findByIdAndUpdate(
      packageId,
      { $set: { inventoryComponents: sanitized } },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Package not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("[PUT /api/inventory/package-bom] Error:", error);
    return NextResponse.json(
      { error: "Failed to update package BOM" },
      { status: 500 }
    );
  }
}

// PATCH /api/inventory/package-bom — Sync which packages a single product is linked to
export async function PATCH(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { productId, links } = body;

    if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
      return NextResponse.json(
        { error: "Valid productId is required" },
        { status: 400 }
      );
    }

    if (!Array.isArray(links)) {
      return NextResponse.json(
        { error: "links must be an array" },
        { status: 400 }
      );
    }

    const prodObjId = new mongoose.Types.ObjectId(String(productId));
    const prodIdStr = String(productId);

    // Group desired links by packageId
    const linksByPkg = new Map<string, any[]>();
    for (const link of links) {
      const pkgId = String(link?.packageId || "");
      if (!mongoose.Types.ObjectId.isValid(pkgId)) continue;
      const variantSource = link.variantSource === "edition" ? "edition" : "fixed";
      const optionMap =
        variantSource === "edition" && Array.isArray(link.optionMap)
          ? link.optionMap
              .filter((m: any) => m && m.value && m.attributeName)
              .map((m: any) => ({
                value: String(m.value),
                variantName: m.variantName ? String(m.variantName) : "",
                attributeName: String(m.attributeName),
              }))
          : [];
      const entry = {
        variantSource,
        optionMap,
        productId: prodObjId,
        variantName: link.variantName ? String(link.variantName) : undefined,
        attributeName: link.attributeName ? String(link.attributeName) : undefined,
        quantity: Math.max(1, Math.floor(Number(link.quantity) || 1)),
        edition:
          variantSource === "edition"
            ? "all"
            : ALLOWED_EDITIONS.has(link.edition)
            ? link.edition
            : "all",
        onlyWhenGift: Boolean(link.onlyWhenGift),
        outletMode: ALLOWED_OUTLET.has(link.outletMode) ? link.outletMode : "all",
        onlyOnProcess:
          Array.isArray(link.onlyOnProcess) && link.onlyOnProcess.length > 0
            ? link.onlyOnProcess.filter((p: string) => ALLOWED_PROCESSES.has(p))
            : ["new"],
      };
      const existing = linksByPkg.get(pkgId) || [];
      existing.push(entry);
      linksByPkg.set(pkgId, existing);
    }

    const allPackages = await packageModel
      .find({})
      .select("_id inventoryComponents")
      .lean();

    const ops: any[] = [];
    for (const pkg of allPackages as any[]) {
      const pkgIdStr = pkg._id.toString();
      const currentComponents = Array.isArray(pkg.inventoryComponents)
        ? pkg.inventoryComponents
        : [];
      const hadProduct = currentComponents.some(
        (c: any) => c?.productId?.toString() === prodIdStr
      );
      const nextEntries = linksByPkg.get(pkgIdStr) || [];

      if (!hadProduct && nextEntries.length === 0) continue;

      const keptOthers = currentComponents.filter(
        (c: any) => c?.productId?.toString() !== prodIdStr
      );

      ops.push({
        updateOne: {
          filter: { _id: pkg._id },
          update: {
            $set: {
              inventoryComponents: [...keptOthers, ...nextEntries],
            },
          },
        },
      });
    }

    if (ops.length > 0) {
      await packageModel.bulkWrite(ops);
    }

    return NextResponse.json({ success: true, updatedPackages: ops.length });
  } catch (error) {
    console.error("[PATCH /api/inventory/package-bom] Error:", error);
    return NextResponse.json(
      { error: "Failed to sync product package links" },
      { status: 500 }
    );
  }
}
