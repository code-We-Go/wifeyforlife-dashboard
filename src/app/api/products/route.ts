import ordersModel from "@/app/models/ordersModel";
import mongoose from "mongoose";
import productsModel from "@/app/models/productsModel";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { ConnectDB } from "@/config/db";
import { NextRequest, NextResponse } from "next/server";
import subCategoryModel from "@/app/models/subCategoryModel"; // must import so it's registered
import categoriesModel from "@/app/models/categoriesModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const loadDB = async () => {
  await ConnectDB();
};
console.log(
  "subCategoryModel + categoriesModel registered:",
  subCategoryModel,
  categoriesModel,
);
loadDB();
export async function POST(req: Request, res: Response) {
  console.log("working");
  try {
    const data = await req.json();
    console.log(data);
    const newProduct = await productsModel.create(data);
    return NextResponse.json({ data: newProduct }, { status: 200 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
export async function DELETE(request: Request) {
  console.log("working");
  const req = await request.json();
  console.log(req);

  console.log("working");
  try {
    const res = await productsModel.findByIdAndDelete(req.productID);
    console.log(res);

    return new Response(JSON.stringify(res), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    //  return NextResponse.json({msg:'error'}),
    //  {status:500}
    return Response.json({ error: error.message }, { status: 500 });
  }
}
export async function PUT(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const productID = searchParams.get("productID");
  const req = await request.json();

  try {
    await ConnectDB();
    const existing: any = productID
      ? await productsModel.findById(productID).lean()
      : null;

    // Preserve alert metadata and auto-reset alert flags if stock was raised
    const stockDiffs: {
      variantName: string;
      attributeName: string;
      previousStock: number;
      newStock: number;
    }[] = [];

    if (existing && Array.isArray(req.variations)) {
      for (const newVar of req.variations) {
        const oldVar = (existing.variations || []).find(
          (v: any) => (v.name || "") === (newVar.name || "")
        );
        if (!Array.isArray(newVar.attributes)) continue;

        for (const newAttr of newVar.attributes) {
          const oldAttr = oldVar?.attributes?.find(
            (a: any) => a.name === newAttr.name
          );
          const prevStock = Number(oldAttr?.stock) || 0;
          const nextStock = Math.max(0, Number(newAttr.stock) || 0);

          // Preserve per-attribute threshold/sku/alert flags if not sent by ProductModal
          if (newAttr.lowStockThreshold === undefined && oldAttr?.lowStockThreshold !== undefined) {
            newAttr.lowStockThreshold = oldAttr.lowStockThreshold;
          }
          if (newAttr.sku === undefined && oldAttr?.sku !== undefined) {
            newAttr.sku = oldAttr.sku;
          }
          if (newAttr.lastLowStockAlertAt === undefined && oldAttr?.lastLowStockAlertAt !== undefined) {
            newAttr.lastLowStockAlertAt = oldAttr.lastLowStockAlertAt;
          }

          const threshold =
            typeof newAttr.lowStockThreshold === "number"
              ? newAttr.lowStockThreshold
              : null;

          newAttr.outOfStockAlertSent =
            nextStock > 0 ? false : Boolean(oldAttr?.outOfStockAlertSent);
          newAttr.lowStockAlertSent =
            threshold === null || nextStock > threshold
              ? false
              : Boolean(oldAttr?.lowStockAlertSent);

          if (oldAttr && prevStock !== nextStock) {
            stockDiffs.push({
              variantName: newVar.name || "",
              attributeName: newAttr.name,
              previousStock: prevStock,
              newStock: nextStock,
            });
          }
        }
      }
    }

    const res = await productsModel.findByIdAndUpdate(productID, req, {
      new: true,
      runValidators: true,
    });

    // Log any stock changes made from the Products page into Movement History
    if (res && stockDiffs.length > 0) {
      const admin = getAuthenticatedAdmin(request);
      const performedBy = admin?.username || "admin";
      await Promise.all(
        stockDiffs.map((diff) => {
          const delta = diff.newStock - diff.previousStock;
          return inventoryMovementModel.create({
            productId: res._id,
            productTitle: res.title,
            variantName: diff.variantName,
            attributeName: diff.attributeName,
            type: delta > 0 ? "restock" : "manual_adjustment",
            delta,
            previousStock: diff.previousStock,
            newStock: diff.newStock,
            soldWhileOutOfStock: false,
            sourceType: "admin",
            performedBy,
            note: "Updated from Products page",
          });
        })
      );
    }

    return NextResponse.json({ data: res }, { status: 200 });
  } catch (error: any) {
    console.log(error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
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

function getProductStockInfo(prod: any) {
  let totalStock = 0;
  let hasLow = false;
  let hasAnyAttr = false;

  for (const v of prod?.variations || []) {
    for (const a of v?.attributes || []) {
      hasAnyAttr = true;
      const st = Number(a?.stock) || 0;
      totalStock += st;
      if (
        st > 0 &&
        typeof a?.lowStockThreshold === "number" &&
        st <= a.lowStockThreshold
      ) {
        hasLow = true;
      }
    }
  }

  const isOut = !hasAnyAttr || totalStock <= 0;
  const isLow = !isOut && hasLow;
  return { totalStock, isOut, isLow };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const search = (searchParams.get("search") || "").trim();
  const all = searchParams.get("all") === "true";
  const showInShopParam = searchParams.get("showInShop") || "all";
  const itemTypeParam = searchParams.get("itemType") || "all";
  const categoryId = (searchParams.get("categoryId") || "").trim();
  const stockStatus = searchParams.get("stockStatus") || "all";
  const sortParam = searchParams.get("sort") || "default";
  const includeSummary = searchParams.get("includeSummary") === "true";
  const requestedLimit = parseInt(searchParams.get("limit") || "10", 10);
  const limit = all ? 0 : Math.min(100, Math.max(1, requestedLimit || 10));
  const skip = all ? 0 : (page - 1) * limit;

  try {
    await ConnectDB();

    const query: Record<string, any> = {};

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

    if (showInShopParam === "true") {
      query.showInShop = { $ne: false };
    } else if (showInShopParam === "false") {
      query.showInShop = false;
    }

    if (itemTypeParam !== "all" && ALLOWED_ITEM_TYPES.has(itemTypeParam)) {
      if (itemTypeParam === "product") {
        query.$and = [
          ...(query.$and || []),
          {
            $or: [
              { itemType: "product" },
              { itemType: { $exists: false } },
            ],
          },
        ];
      } else {
        query.itemType = itemTypeParam;
      }
    }

    if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
      const subCatIds = await subCategoryModel
        .find({ categoryID: new mongoose.Types.ObjectId(categoryId) })
        .distinct("_id");
      query.subCategoryID = { $in: subCatIds };
    }

    const needsInMemoryStockPass =
      stockStatus !== "all" ||
      sortParam === "stock_asc" ||
      sortParam === "stock_desc";

    let sortSpec: Record<string, 1 | -1> = { order: -1, createdAt: -1 };
    if (sortParam === "newest") sortSpec = { createdAt: -1 };
    else if (sortParam === "title_asc") sortSpec = { title: 1 };
    else if (sortParam === "price_asc") sortSpec = { "price.local": 1 };
    else if (sortParam === "price_desc") sortSpec = { "price.local": -1 };

    let products: any[] = [];
    let totalProducts = 0;

    if (needsInMemoryStockPass) {
      const matched = await productsModel
        .find(query)
        .populate({
          path: "subCategoryID",
          model: "subCategories",
          options: { strictPopulate: false },
          populate: {
            path: "categoryID",
            model: "categories",
            options: { strictPopulate: false },
          },
        })
        .sort(sortSpec)
        .lean();

      let filtered = matched.filter((p: any) => {
        const info = getProductStockInfo(p);
        if (stockStatus === "out_of_stock") return info.isOut;
        if (stockStatus === "low_stock") return info.isLow;
        if (stockStatus === "in_stock") return !info.isOut;
        return true;
      });

      if (sortParam === "stock_asc") {
        filtered.sort(
          (a: any, b: any) =>
            getProductStockInfo(a).totalStock - getProductStockInfo(b).totalStock
        );
      } else if (sortParam === "stock_desc") {
        filtered.sort(
          (a: any, b: any) =>
            getProductStockInfo(b).totalStock - getProductStockInfo(a).totalStock
        );
      }

      totalProducts = filtered.length;
      products = all ? filtered : filtered.slice(skip, skip + limit);
    } else {
      totalProducts = await productsModel.countDocuments(query);
      products = await productsModel
        .find(query)
        .populate({
          path: "subCategoryID",
          model: "subCategories",
          options: { strictPopulate: false },
          populate: {
            path: "categoryID",
            model: "categories",
            options: { strictPopulate: false },
          },
        })
        .sort(sortSpec)
        .skip(skip)
        .limit(limit);
    }

    let summary:
      | {
          total: number;
          inShop: number;
          componentOnly: number;
          outOfStock: number;
          lowStock: number;
        }
      | undefined;

    if (includeSummary) {
      const allForStats = await productsModel
        .find({})
        .select("showInShop variations.attributes.stock variations.attributes.lowStockThreshold")
        .lean();
      let inShop = 0;
      let componentOnly = 0;
      let outOfStock = 0;
      let lowStock = 0;
      for (const p of allForStats as any[]) {
        if (p.showInShop === false) componentOnly++;
        else inShop++;
        const info = getProductStockInfo(p);
        if (info.isOut) outOfStock++;
        else if (info.isLow) lowStock++;
      }
      summary = {
        total: allForStats.length,
        inShop,
        componentOnly,
        outOfStock,
        lowStock,
      };
    }

    return NextResponse.json(
      {
        data: products,
        total: totalProducts,
        currentPage: page,
        totalPages: all ? 1 : Math.max(1, Math.ceil(totalProducts / limit)),
        ...(summary ? { summary } : {}),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 },
    );
  }
}
