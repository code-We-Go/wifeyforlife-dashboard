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
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") || "1", 10);
  const search = searchParams.get("search") || "";
  const all = searchParams.get("all") === "true";
  const limit = all ? 0 : 10; // If all is true, don't limit the results
  const skip = all ? 0 : (page - 1) * limit;

  try {
    // Create search query
    const searchQuery = search
      ? { title: { $regex: search, $options: "i" } }
      : {};

    // First get total count with search filter
    const totalProducts = await productsModel.countDocuments(searchQuery);

    // Then get products with search filter and proper sorting
    console.log("Registered models:", Object.keys(mongoose.models));
    const products = await productsModel
      .find(searchQuery)
      .populate({
        path: "subCategoryID",
        model: "subCategories",
        options: { strictPopulate: false },
        // Handle orphaned subcategories by using match to filter out invalid references
        // match: { _id: { $exists: true } },
        populate: {
          path: "categoryID",
          model: "categories",
          options: { strictPopulate: false },
          // Handle orphaned categories as well
          // match: { _id: { $exists: true } }
        },
      })
      .sort({ order: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Log products info for debugging
    console.log("Total products fetched:", products.length);
    if (products.length > 0 && products[0].subCategoryID) {
      console.log(
        "Sample product subCategoryID:",
        products[0].subCategoryID,
      );
    }

    return NextResponse.json(
      {
        data: products,
        total: totalProducts,
        currentPage: page,
        totalPages: all ? 1 : Math.ceil(totalProducts / limit),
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
