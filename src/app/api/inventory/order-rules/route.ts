import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import settingsModel from "@/app/models/settingsModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

const ALLOWED_ACTIONS = new Set(["replace", "add", "skip"]);
const ALLOWED_EDITIONS = new Set(["all", "ar", "en"]);
const ALLOWED_OUTLET = new Set(["all", "outlet_only", "standard_only"]);
const ALLOWED_QTY_MODES = new Set(["fixed", "per_matching_qty"]);

function sanitizeItemRef(item: any) {
  if (!item || !item.productId || !mongoose.Types.ObjectId.isValid(String(item.productId))) {
    return null;
  }
  return {
    productId: String(item.productId),
    variantName: item.variantName ? String(item.variantName) : "",
    attributeName: item.attributeName ? String(item.attributeName) : "",
    quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
  };
}

function sanitizeSlots(rawSlots: unknown) {
  if (!Array.isArray(rawSlots)) return [];

  return rawSlots
    .filter((s: any) => s && typeof s === "object")
    .map((s: any, idx: number) => {
      const id =
        typeof s.id === "string" && s.id.trim()
          ? s.id.trim()
          : `slot_${Date.now()}_${idx}`;
      const name =
        typeof s.name === "string" && s.name.trim()
          ? s.name.trim()
          : `Slot ${idx + 1}`;

      const rawRules = Array.isArray(s.rules) ? s.rules : [];
      const rules = rawRules
        .filter((r: any) => r && typeof r === "object")
        .map((r: any, rIdx: number) => {
          const action = ALLOWED_ACTIONS.has(r.action) ? r.action : "replace";
          const cond = r.conditions && typeof r.conditions === "object" ? r.conditions : {};

          const packageIds = Array.isArray(cond.packageIds)
            ? Array.from(
                new Set(
                  cond.packageIds
                    .map((id: any) => String(id || "").trim())
                    .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
                )
              )
            : [];

          const productIds = Array.isArray(cond.productIds)
            ? Array.from(
                new Set(
                  cond.productIds
                    .map((id: any) => String(id || "").trim())
                    .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
                )
              )
            : [];

          const minTotalCartQty =
            cond.minTotalCartQty !== undefined &&
            cond.minTotalCartQty !== null &&
            cond.minTotalCartQty !== "" &&
            Number(cond.minTotalCartQty) > 0
              ? Math.floor(Number(cond.minTotalCartQty))
              : undefined;

          return {
            id:
              typeof r.id === "string" && r.id.trim()
                ? r.id.trim()
                : `rule_${Date.now()}_${rIdx}`,
            name:
              typeof r.name === "string" && r.name.trim()
                ? r.name.trim()
                : `Rule ${rIdx + 1}`,
            enabled: typeof r.enabled === "boolean" ? r.enabled : true,
            conditions: {
              packageIds,
              productIds,
              ...(minTotalCartQty ? { minTotalCartQty } : {}),
              edition: ALLOWED_EDITIONS.has(cond.edition) ? cond.edition : "all",
              onlyWhenGift: Boolean(cond.onlyWhenGift),
              outletMode: ALLOWED_OUTLET.has(cond.outletMode)
                ? cond.outletMode
                : "all",
            },
            action,
            item: action === "skip" ? undefined : sanitizeItemRef(r.item) || undefined,
            quantityMode: ALLOWED_QTY_MODES.has(r.quantityMode)
              ? r.quantityMode
              : "fixed",
          };
        });

      return {
        id,
        name,
        enabled: typeof s.enabled === "boolean" ? s.enabled : true,
        appliesToOrders:
          typeof s.appliesToOrders === "boolean" ? s.appliesToOrders : true,
        appliesToNewSubscriptions:
          typeof s.appliesToNewSubscriptions === "boolean"
            ? s.appliesToNewSubscriptions
            : true,
        defaultItem: sanitizeItemRef(s.defaultItem),
        rules,
      };
    });
}

// GET /api/inventory/order-rules
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const doc = await settingsModel
      .findOne({ key: "inventory_order_rules" })
      .lean<{ value?: { slots?: any[] } }>();
    const slots = Array.isArray(doc?.value?.slots) ? doc!.value!.slots : [];
    return NextResponse.json({ slots });
  } catch (error) {
    console.error("[GET /api/inventory/order-rules] Error:", error);
    return NextResponse.json(
      { error: "Failed to load order fulfillment rules" },
      { status: 500 }
    );
  }
}

// PUT /api/inventory/order-rules
export async function PUT(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const slots = sanitizeSlots(body?.slots);

    const saved = await settingsModel.findOneAndUpdate(
      { key: "inventory_order_rules" },
      { $set: { value: { slots } } },
      { upsert: true, new: true }
    );

    return NextResponse.json({
      success: true,
      slots: saved?.value?.slots || slots,
    });
  } catch (error) {
    console.error("[PUT /api/inventory/order-rules] Error:", error);
    return NextResponse.json(
      { error: "Failed to save order fulfillment rules" },
      { status: 500 }
    );
  }
}
