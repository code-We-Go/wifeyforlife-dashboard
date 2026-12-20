import mongoose, { Schema, Document } from "mongoose";

export interface IRecipient {
  userId: mongoose.Types.ObjectId;
  seen: boolean;
  seenAt?: Date;
}

export type NotificationDestinationType =
  | "product"
  | "playlist"
  | "session"
  | "blog"
  | "experience"
  | "partner";

export const NOTIFICATION_DESTINATION_TYPES: NotificationDestinationType[] = [
  "product",
  "playlist",
  "session",
  "blog",
  "experience",
  "partner",
];

export interface INotification extends Document {
  title: string;
  body: string;
  link?: string;
  destinationType?: NotificationDestinationType;
  destinationId?: string;
  destinationUrl?: string;
  buttonLabel?: string;
  targetType: "all" | "specific";
  recipients: IRecipient[];
  deliveryStats: {
    requested: number;
    delivered: number;
    failed: number;
  };
  ticketIds?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const RecipientSchema = new Schema<IRecipient>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
    seen: {
      type: Boolean,
      default: false,
    },
    seenAt: {
      type: Date,
      required: false,
    },
  },
  { _id: false },
);

const NotificationSchema = new Schema<INotification>(
  {
    title: {
      type: String,
      required: true,
    },
    body: {
      type: String,
      required: true,
    },
    link: {
      type: String,
      required: false,
    },
    destinationType: {
      type: String,
      enum: NOTIFICATION_DESTINATION_TYPES,
      required: false,
    },
    destinationId: {
      type: String,
      required: false,
    },
    destinationUrl: {
      type: String,
      required: false,
    },
    buttonLabel: {
      type: String,
      required: false,
      maxlength: 24,
    },
    targetType: {
      type: String,
      enum: ["all", "specific"],
      required: true,
    },
    recipients: {
      type: [RecipientSchema],
      default: [],
    },
    deliveryStats: {
      requested: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    ticketIds: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// Index for mobile app: "get my unseen notifications"
NotificationSchema.index({ "recipients.userId": 1, "recipients.seen": 1 });
// Index for admin dashboard: latest notifications first
NotificationSchema.index({ createdAt: -1 });
// TTL: auto-expire after 90 days
NotificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 90 },
);

const NotificationModel =
  mongoose.models.notifications ||
  mongoose.model<INotification>("notifications", NotificationSchema);

export default NotificationModel;
