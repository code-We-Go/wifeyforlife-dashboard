import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const ALLOWED_TYPES = new Set([
  "sale",
  "package_sale",
  "bundle_component_sale",
  "restock",
  "manual_adjustment",
  "cancellation_restock",
  "return_restock",
]);

// GET /api/inventory/movements — Paginated stock movement audit log
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("limit") || "25", 10))
    );
    const productId = searchParams.get("productId") || "";
    const type = searchParams.get("type") || "all";
    const outOfStockOnly = searchParams.get("outOfStockOnly") === "true";

    const query: Record<string, any> = {};
    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      query.productId = new mongoose.Types.ObjectId(productId);
    }
    if (type !== "all" && ALLOWED_TYPES.has(type)) {
      query.type = type;
    }
    if (outOfStockOnly) {
      query.soldWhileOutOfStock = true;
    }

    const [total, movements] = await Promise.all([
      inventoryMovementModel.countDocuments(query),
      inventoryMovementModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return NextResponse.json({
      data: movements,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    console.error("[GET /api/inventory/movements] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch movements" },
      { status: 500 }
    );
  }
}
