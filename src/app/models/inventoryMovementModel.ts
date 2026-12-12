import mongoose, { Schema, Document } from "mongoose";

export type InventoryMovementType =
  | "sale"
  | "package_sale"
  | "bundle_component_sale"
  | "order_fulfillment"
  | "restock"
  | "manual_adjustment"
  | "cancellation_restock"
  | "return_restock";

export type InventorySourceType =
  | "order"
  | "subscription"
  | "admin"
  | "bosta_webhook";

export interface IInventoryMovement extends Document {
  productId: mongoose.Types.ObjectId;
  productTitle?: string;
  variantName: string;
  attributeName: string;
  type: InventoryMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  soldWhileOutOfStock: boolean;
  sourceType: InventorySourceType;
  sourceId?: string;
  packageId?: mongoose.Types.ObjectId;
  performedBy: string;
  note?: string;
  createdAt: Date;
}

const InventoryMovementSchema = new Schema<IInventoryMovement>(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "products",
      required: true,
      index: true,
    },
    productTitle: { type: String, required: false },
    variantName: { type: String, required: true },
    attributeName: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "sale",
        "package_sale",
        "bundle_component_sale",
        "order_fulfillment",
        "restock",
        "manual_adjustment",
        "cancellation_restock",
        "return_restock",
      ],
      required: true,
      index: true,
    },
    delta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    soldWhileOutOfStock: { type: Boolean, default: false },
    sourceType: {
      type: String,
      enum: ["order", "subscription", "admin", "bosta_webhook"],
      required: true,
    },
    sourceId: { type: String, required: false, index: true },
    packageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "packages",
      required: false,
    },
    performedBy: { type: String, default: "system" },
    note: { type: String, required: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

InventoryMovementSchema.index({ createdAt: -1 });
InventoryMovementSchema.index({ productId: 1, createdAt: -1 });

const inventoryMovementModel =
  mongoose.models.inventoryMovements ||
  mongoose.model<IInventoryMovement>(
    "inventoryMovements",
    InventoryMovementSchema
  );

export default inventoryMovementModel;
