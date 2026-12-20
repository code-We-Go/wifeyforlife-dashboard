import mongoose, { Schema, Document } from "mongoose";
import {
  NOTIFICATION_DESTINATION_TYPES,
  NotificationDestinationType,
} from "./notificationModel";

export interface INotificationStats extends Document {
  notificationId: mongoose.Types.ObjectId;
  title: string;
  sentAt: Date;
  targetType: "all" | "specific";
  destinationType?: NotificationDestinationType;
  destinationId?: string;
  partnerId?: mongoose.Types.ObjectId;
  requested: number;
  delivered: number;
  failed: number;
  openedFromPush: number;
  openedFromInbox: number;
  tapped: number;
  booked: number;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationStatsSchema = new Schema<INotificationStats>(
  {
    notificationId: {
      type: Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      required: true,
    },
    sentAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    targetType: {
      type: String,
      enum: ["all", "specific"],
      required: true,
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
    partnerId: {
      type: Schema.Types.ObjectId,
      ref: "Partner",
      required: false,
    },
    requested: {
      type: Number,
      default: 0,
    },
    delivered: {
      type: Number,
      default: 0,
    },
    failed: {
      type: Number,
      default: 0,
    },
    openedFromPush: {
      type: Number,
      default: 0,
    },
    openedFromInbox: {
      type: Number,
      default: 0,
    },
    tapped: {
      type: Number,
      default: 0,
    },
    booked: {
      type: Number,
      default: 0,
    },
    deletedAt: {
      type: Date,
      required: false,
    },
  },
  {
    timestamps: true,
    collection: "notificationStats",
  },
);

NotificationStatsSchema.index({ sentAt: -1 });
NotificationStatsSchema.index({ partnerId: 1, sentAt: -1 });

const NotificationStatsModel =
  mongoose.models.notificationStats ||
  mongoose.model<INotificationStats>(
    "notificationStats",
    NotificationStatsSchema,
  );

export default NotificationStatsModel;
