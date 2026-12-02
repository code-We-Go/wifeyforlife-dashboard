import { NextRequest, NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import settingsModel from "@/app/models/settingsModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_SETTINGS = {
  alertsEnabled: true,
  alertRecipientEmails: ["orders@shopwifeyforlifey.com"],
  autoRestockOnReturn: false,
};

// GET /api/inventory/settings
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const doc = await settingsModel
      .findOne({ key: "inventory_settings" })
      .lean<{ value?: Record<string, any> }>();
    const val = doc?.value || {};
    return NextResponse.json({
      alertsEnabled:
        typeof val.alertsEnabled === "boolean"
          ? val.alertsEnabled
          : DEFAULT_SETTINGS.alertsEnabled,
      alertRecipientEmails: Array.isArray(val.alertRecipientEmails)
        ? val.alertRecipientEmails
        : DEFAULT_SETTINGS.alertRecipientEmails,
      autoRestockOnReturn:
        typeof val.autoRestockOnReturn === "boolean"
          ? val.autoRestockOnReturn
          : DEFAULT_SETTINGS.autoRestockOnReturn,
    });
  } catch (error) {
    console.error("[GET /api/inventory/settings] Error:", error);
    return NextResponse.json(
      { error: "Failed to load inventory settings" },
      { status: 500 }
    );
  }
}

// PATCH /api/inventory/settings
export async function PATCH(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const alertsEnabled =
      typeof body.alertsEnabled === "boolean" ? body.alertsEnabled : true;
    const autoRestockOnReturn =
      typeof body.autoRestockOnReturn === "boolean"
        ? body.autoRestockOnReturn
        : false;

    const rawEmails: unknown[] = Array.isArray(body.alertRecipientEmails)
      ? body.alertRecipientEmails
      : [];
    const alertRecipientEmails = Array.from(
      new Set(
        rawEmails
          .map((e) => String(e || "").trim().toLowerCase())
          .filter((e) => EMAIL_RE.test(e))
      )
    );

    const saved = await settingsModel.findOneAndUpdate(
      { key: "inventory_settings" },
      {
        $set: {
          value: {
            alertsEnabled,
            alertRecipientEmails,
            autoRestockOnReturn,
          },
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({ success: true, data: saved.value });
  } catch (error) {
    console.error("[PATCH /api/inventory/settings] Error:", error);
    return NextResponse.json(
      { error: "Failed to save inventory settings" },
      { status: 500 }
    );
  }
}
