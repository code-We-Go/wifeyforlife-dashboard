import mongoose, { Schema, Document, Types } from "mongoose";
import { CartItemSchema } from "./cartItemSchema";

// Define the Subscription interface
export interface ISubscription extends Document {
  paymentID: string;
  packageID: Types.ObjectId;
  email?: string;
  subscribed: boolean;
  // Gift information
  isGift: boolean;
  giftRecipientEmail: string;
  specialMessage: string;
  expiryDate: Date;
  createdAt: Date;
  updatedAt: Date;
  allowedPlaylists: {
    playlistID: Types.ObjectId;
    expiryDate: Date;
  }[];
  miniSubscriptionActivated?: boolean;
  status?: "order_created" | "picked_up" | "in_progress" | "out_for_delivery" | "delivered" | "cancelled" | "returned" | "exception" | "investigation" | "awaiting_action" | "on_hold" | "pending" | "confirmed" | "shipped";
  billingWhatsAppNumber?: string;
  billingEmail?: string;
  edition?: "ar" | "en";
  editionName?: string;
  // Because of timestamps: true
}

// Define the Subscription schema with TTL
const SubscriptionSchema = new Schema(
  {
        cart: {
      type: [CartItemSchema],
      default: [],
    },
    paymentID: {
      type: String,
      required: true,
    },
    packageID: { type: mongoose.Schema.Types.ObjectId, ref: "packages" },
    email: { type: String },
    process: {
      type: String,
      enum: ["upgrade", "renew", "new"],
      default: "new",
    },
    subscribed: { type: Boolean, default: false },
    redeemedLoyaltyPoints: { type: Number, required: false },
    appliedDiscount: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
      ref: "discounts",
    },
    appliedDiscountAmount: { type: Number, required: false },
        allowedPlaylists: {
      type: [
        {
          playlistID: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "playlists",
            required: true,
          },
          expiryDate: { type: Date, required: true },
        },
      ],
      default: [],
    },
    miniSubscriptionActivated:{
      type: Boolean,
      required: false,
    },
    // User information
    firstName: { type: String, required: false },
    lastName: { type: String, required: false },
    phone: { type: String, required: false },
    whatsAppNumber: { type: String, required: false },
    // Gift information
    isGift: { type: Boolean, default: false },
    giftRecipientEmail: { type: String, required: false },
        giftSenderEmail: { type: String, required: false },

    specialMessage: { type: String, required: false },
    giftCardName: { type: String, required: false },
        pickupFromBazar: { type: Boolean, default: false },

    // Address information
    country: { type: String, required: false },
    address: { type: String, required: false },
    apartment: { type: String, required: false },
    city: { type: String, required: false },
    state: { type: String, required: false },
    postalZip: { type: String, required: false },
    // Billing information
    billingCountry: { type: String, required: false },
    billingFirstName: { type: String, required: false },
    billingLastName: { type: String, required: false },
    billingState: { type: String, required: false },
    billingAddress: { type: String, required: false },
    billingApartment: { type: String, required: false },
    billingPostalZip: { type: String, required: false },
    billingCity: { type: String, required: false },
    billingPhone: { type: String, required: false },
    billingWhatsAppNumber: { type: String, required: false },
    billingEmail: { type: String, required: false },
    // Payment information
    total: { type: Number, required: false },
    subTotal: { type: Number, required: false },
        paymentMethod: { type: String, required: false, enum: ["instapay", "cash", "card"] },
    instapayReciept: { type: String, required: false },
    inventoryDeducted: { type: Boolean, default: false },
    inventoryDeductedAt: { type: Date, required: false },
    inventoryRestocked: { type: Boolean, default: false },
    fulfillmentItems: {
      type: [
        {
          slotId: { type: String, required: false },
          slotName: { type: String, required: false },
          productId: { type: mongoose.Schema.Types.ObjectId, ref: "products", required: true },
          productTitle: { type: String, required: false },
          variantName: { type: String, required: false, default: "" },
          attributeName: { type: String, required: true },
          quantity: { type: Number, required: true, min: 1, default: 1 },
        },
      ],
      default: [],
    },
    fulfillmentItemsManuallySet: { type: Boolean, default: false },
    edition: { type: String, enum: ["ar", "en", ""], required: false },
    editionName: { type: String, required: false },
    isOutlet: { type: Boolean, default: false },
    deliveryPromiseDate: { type: String, required: false },
    cost: { type: Number, required: false },
    shipping: { type: Number, required: false },
    currency: { type: String, required: false },
    expiryDate: { type: Date, default: Date.now },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: [
        // New Bosta-aligned statuses
        "order_created", "picked_up", "in_progress", "out_for_delivery",
        "delivered", "cancelled", "returned",
        "exception", "investigation", "awaiting_action", "on_hold",
        // Legacy values
        "pending", "confirmed", "shipped",
      ],
      default: "order_created",
    },
  },
  { timestamps: true },
);

// Add static filter methods
SubscriptionSchema.statics.filterBySubscribed = function (subscribed) {
  return this.find({ subscribed });
};

SubscriptionSchema.statics.filterByType = function (type) {
  if (type === "real") {
    return this.find({ subTotal: { $gt: 1000 } });
  } else if (type === "gift") {
    return this.find({
      $or: [{ subTotal: { $lt: 1000 } }, { subTotal: { $exists: false } }],
    });
  } else {
    return this.find();
  }
};

const subscriptionsModel =
  mongoose.models.subscriptions ||
  mongoose.model("subscriptions", SubscriptionSchema);

export default subscriptionsModel;