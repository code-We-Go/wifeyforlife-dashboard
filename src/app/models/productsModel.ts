// models/product.ts
import mongoose, { Schema, Document } from "mongoose";
import {
  Product,
  Variant,
  attribute,
  media,
  mediaType,
  price,
} from "@/interfaces/interfaces";
import path from "path";

// Define the media schema
const mediaSchema = new Schema<media>({
  url: { type: String, required: true },
  type: {
    type: String,
    enum: ["image", "video"] as mediaType[],
    required: true,
  },
});

// Define the attribute schema (replacing sizeSchema)
const attributeSchema = new Schema<attribute>({
  name: { type: String, required: true }, // e.g., "Color" or "Size"
  stock: { type: Number, required: true, min: 0 },
  price: { type: Number, required: false, min: 0 }, // e.g., "Color" or "Size"
  sku: { type: String, required: false, trim: true },
  lowStockThreshold: { type: Number, required: false, min: 0, default: null },
  lowStockAlertSent: { type: Boolean, default: false },
  outOfStockAlertSent: { type: Boolean, default: false },
  lastLowStockAlertAt: { type: Date, required: false },
  translations: {
    ar: {
      name: { type: String, required: false },
    },
  },
});

const bundleComponentSchema = new Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "products",
      required: true,
    },
    variantName: { type: String, required: false },
    attributeName: { type: String, required: false },
    quantity: { type: Number, required: true, min: 1, default: 1 },
  },
  { _id: false }
);

// Define the Variant schema
const VariantSchema = new Schema<Variant>({
  name: { type: String, required: false }, // e.g., "Default Variant"
  attributeName: { type: String, required: true },
  price: { type: Number, required: false, min: 0 }, //, e.g., "Color" or "Size"

  // e.g., "Color" or "Size"
  attributes: {
    type: [attributeSchema],
    required: true,
    validate: {
      validator: function (v: attribute[]) {
        return v.length > 0;
      },
      message: "At least one attribute is required",
    },
  },
  images: {
    type: [mediaSchema],
    required: false,
    default: [],
  },
  mobImages: {
    type: [mediaSchema],
    required: false,
    default: [],
  },
  translations: {
    ar: {
      name: { type: String, required: false },
      attributeName: { type: String, required: false },
    },
  },
});

// Define the price schema
const priceSchema = new Schema<price>({
  local: { type: Number, required: true, min: 0 },
  global: { type: Number, required: false, min: 0, default: 0 },
});

// Define the Product schema
// const ProductSchema = new Schema<Product>({
const ProductSchema = new Schema({
  title: { type: String, required: true },
  description: { type: String, required: false, default: "" },
  showInShop: { type: Boolean, default: true, index: true },
  itemType: {
    type: String,
    enum: ["product", "packaging", "planner", "gift_card", "addon"],
    default: "product",
    index: true,
  },
  subCategoryID: {
    type: mongoose.Schema.Types.ObjectId,
    required: false,
    ref: "subCategories",
    options: { strictPopulate: false },
  },

  season: { type: String, required: false },
  price: {
    type: priceSchema,
    required: false,
    default: () => ({ local: 0, global: 0 }),
  },
  bundleComponents: {
    type: [bundleComponentSchema],
    default: [],
  },
  comparedPrice: { type: Number, required: false, min: 0 },
  order: { type: Number, required: false, default: 0 },
  productDimensions: { type: [String], default: [] },
  productDetails: { type: [String], default: [] },
  productCare: { type: [String], default: [] },
  variations: {
    type: [VariantSchema],
    required: true,
    validate: {
      validator: function (v: Variant[]) {
        return v.length > 0;
      },
      message: "At least one variation is required",
    },
  },
  featured: { type: Boolean, default: false },
  ratings: { type: Number, default: 0, min: 0 },
  translations: {
    ar: {
      title: { type: String, required: false },
      description: { type: String, required: false },
      productDimensions: { type: [String], required: false },
      productDetails: { type: [String], required: false },
      productCare: { type: [String], required: false },
      season: { type: String, required: false },
    },
  },
  createdAt: { type: Date, default: Date.now },
});

// Create and export the Product model
const productsModel =
  mongoose.models.products ||
  mongoose.model<Product>("products", ProductSchema);
export default productsModel;
