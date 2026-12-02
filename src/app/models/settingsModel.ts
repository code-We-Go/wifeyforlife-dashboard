import mongoose, { Schema } from "mongoose";

/**
 * Generic key/value settings store (shared with wifeyNew).
 * Example: { key: "inventory_settings", value: { alertsEnabled, alertRecipientEmails, autoRestockOnReturn } }
 */
const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false }
);

const settingsModel =
  mongoose.models.settings || mongoose.model("settings", settingsSchema);

export default settingsModel;
