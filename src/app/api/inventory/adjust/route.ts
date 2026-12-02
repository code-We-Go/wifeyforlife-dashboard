import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import productsModel from "@/app/models/productsModel";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

// POST /api/inventory/adjust — Restock or manually set/adjust stock with audit log
export async function POST(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { productId, variantName, attributeName, mode, amount, note } = body;

    if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
      return NextResponse.json(
        { error: "Valid productId is required" },
        { status: 400 }
      );
    }

    if (!attributeName || typeof attributeName !== "string") {
      return NextResponse.json(
        { error: "attributeName is required" },
        { status: 400 }
      );
    }

    if (mode !== "delta" && mode !== "set") {
      return NextResponse.json(
        { error: "mode must be 'delta' or 'set'" },
        { status: 400 }
      );
    }

    const numericAmount = Math.trunc(Number(amount));
    if (!Number.isFinite(numericAmount)) {
      return NextResponse.json(
        { error: "amount must be a valid integer" },
        { status: 400 }
      );
    }

    const product: any = await productsModel.findById(productId).lean();
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const variant = product.variations?.find(
      (v: any) => (v.name || "") === (variantName || "")
    );
    const attribute = variant?.attributes?.find(
      (a: any) => a.name === attributeName
    );
    if (!variant || !attribute) {
      return NextResponse.json(
        { error: "Variant or attribute not found" },
        { status: 404 }
      );
    }

    const previousStock = Number(attribute.stock) || 0;
    const newStock =
      mode === "set"
        ? Math.max(0, numericAmount)
        : Math.max(0, previousStock + numericAmount);
    const delta = newStock - previousStock;

    const threshold =
      typeof attribute.lowStockThreshold === "number"
        ? attribute.lowStockThreshold
        : null;

    const setFields: Record<string, any> = {
      "variations.$[v].attributes.$[a].stock": newStock,
    };

    // Auto-reset alert flags when restocked above threshold / 0
    if (newStock > 0) {
      setFields["variations.$[v].attributes.$[a].outOfStockAlertSent"] = false;
    }
    if (threshold !== null && newStock > threshold) {
      setFields["variations.$[v].attributes.$[a].lowStockAlertSent"] = false;
    }

    await productsModel.findOneAndUpdate(
      { _id: productId },
      { $set: setFields },
      {
        arrayFilters: [
          { "v.name": variant.name },
          { "a.name": attribute.name },
        ],
      }
    );

    const movementType = delta > 0 ? "restock" : "manual_adjustment";

    const movement = await inventoryMovementModel.create({
      productId: new mongoose.Types.ObjectId(String(productId)),
      productTitle: product.title,
      variantName: variant.name || "",
      attributeName: attribute.name,
      type: movementType,
      delta,
      previousStock,
      newStock,
      soldWhileOutOfStock: false,
      sourceType: "admin",
      performedBy: admin.username,
      note: typeof note === "string" ? note.trim().slice(0, 300) : undefined,
    });

    return NextResponse.json({
      success: true,
      previousStock,
      newStock,
      delta,
      movement,
    });
  } catch (error) {
    console.error("[POST /api/inventory/adjust] Error:", error);
    return NextResponse.json(
      { error: "Failed to adjust inventory" },
      { status: 500 }
    );
  }
}
