import { NextRequest, NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import productsModel from "@/app/models/productsModel";
import packageModel from "@/app/models/packageModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

function pickProductImage(prod: any, variant: any): string {
  const fromList = (list: any[]) =>
    Array.isArray(list)
      ? list.find((m: any) => m?.url && m?.type !== "video")?.url ||
        list.find((m: any) => m?.url)?.url ||
        ""
      : "";

  const direct = fromList(variant?.images) || fromList(variant?.mobImages);
  if (direct) return direct;

  for (const v of prod?.variations || []) {
    const fallback = fromList(v?.images) || fromList(v?.mobImages);
    if (fallback) return fallback;
  }
  return "";
}

// GET /api/inventory/alerts — Active low-stock & out-of-stock items
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const [products, packages] = await Promise.all([
      productsModel.find({}).lean(),
      packageModel
        .find({ "inventoryComponents.0": { $exists: true } })
        .select("name inventoryComponents")
        .lean(),
    ]);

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

    const alerts: any[] = [];

    for (const prod of products as any[]) {
      const pid = prod._id.toString();
      for (const variant of prod.variations || []) {
        for (const attr of variant.attributes || []) {
          const stock = Number(attr.stock) || 0;
          const threshold =
            typeof attr.lowStockThreshold === "number"
              ? attr.lowStockThreshold
              : null;

          const isOut = stock === 0;
          const isLow = threshold !== null && stock <= threshold;

          if (isOut || isLow) {
            alerts.push({
              productId: pid,
              title: prod.title,
              showInShop: prod.showInShop !== false,
              itemType: prod.itemType || "product",
              variantName: variant.name || "",
              attributeName: attr.name,
              sku: attr.sku || "",
              stock,
              lowStockThreshold: threshold,
              severity: isOut ? "out_of_stock" : "low_stock",
              lastLowStockAlertAt: attr.lastLowStockAlertAt || null,
              usedInPackages: packageUsageMap.get(pid) || [],
              imageUrl: pickProductImage(prod, variant),
            });
          }
        }
      }
    }

    // Sort: out_of_stock first, then lowest stock
    alerts.sort((a, b) => {
      if (a.severity !== b.severity) {
        return a.severity === "out_of_stock" ? -1 : 1;
      }
      return a.stock - b.stock;
    });

    return NextResponse.json({
      count: alerts.length,
      outOfStockCount: alerts.filter((a) => a.severity === "out_of_stock")
        .length,
      lowStockCount: alerts.filter((a) => a.severity === "low_stock").length,
      alerts,
    });
  } catch (error) {
    console.error("[GET /api/inventory/alerts] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch inventory alerts" },
      { status: 500 }
    );
  }
}
