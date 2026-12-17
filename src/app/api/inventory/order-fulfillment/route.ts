import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import ordersModel from "@/app/models/ordersModel";
import subscriptionsModel from "@/app/models/subscriptionsModel";
import subscriptionPaymentModel from "@/app/models/subscriptionPaymentModel";
import packageModel from "@/app/models/packageModel";
import productsModel from "@/app/models/productsModel";
import settingsModel from "@/app/models/settingsModel";
import inventoryMovementModel from "@/app/models/inventoryMovementModel";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

function resolveVariantAndAttribute(
  product: any,
  variantName?: string,
  attributeName?: string
): { variant: any; attribute: any } | null {
  if (!product || !Array.isArray(product.variations) || product.variations.length === 0) {
    return null;
  }
  const variant = variantName
    ? product.variations.find((v: any) => (v.name || "") === variantName) ||
      product.variations[0]
    : product.variations[0];
  if (!variant || !Array.isArray(variant.attributes) || variant.attributes.length === 0) {
    return null;
  }
  const attribute = attributeName
    ? variant.attributes.find((a: any) => a.name === attributeName) ||
      variant.attributes[0]
    : variant.attributes[0];
  if (!attribute) return null;
  return { variant, attribute };
}

async function evaluateAutoRulesForDoc(
  sourceType: "order" | "subscription",
  doc: any
) {
  if (sourceType === "subscription") {
    const proc = doc.process || "new";
    if (proc !== "new") return [];
  }

  const settingDoc = await settingsModel
    .findOne({ key: "inventory_order_rules" })
    .lean<{ value?: { slots?: any[] } }>();
  const slots = Array.isArray(settingDoc?.value?.slots)
    ? settingDoc!.value!.slots
    : [];
  if (!slots.length) return [];

  const cart = Array.isArray(doc.cart) ? doc.cart : [];
  const totalCartQty = cart.reduce(
    (sum: number, item: any) => sum + Math.max(1, Number(item?.quantity) || 1),
    0
  );
  const cartProductQtyMap = new Map<string, number>();
  for (const item of cart) {
    const pid = item?.productId?.toString();
    if (!pid) continue;
    cartProductQtyMap.set(
      pid,
      (cartProductQtyMap.get(pid) || 0) + Math.max(1, Number(item?.quantity) || 1)
    );
  }

  const effectivePackageId =
    (doc.packageID as any)?._id?.toString() || doc.packageID?.toString() || "";
  const effectiveEdition = doc.edition === "ar" ? "ar" : "en";
  const effectiveGift = Boolean(doc.isGift || doc.giftCardName);
  const effectiveOutlet = Boolean(doc.isOutlet);

  const rawPicks: { slotId: string; slotName: string; item: any }[] = [];

  for (const slot of slots) {
    if (!slot || slot.enabled === false) continue;
    if (sourceType === "order" && slot.appliesToOrders === false) continue;
    if (sourceType === "subscription" && slot.appliesToNewSubscriptions === false) {
      continue;
    }

    let baseItem: any = slot.defaultItem
      ? {
          ...slot.defaultItem,
          quantity: Math.max(1, Math.floor(Number(slot.defaultItem.quantity) || 1)),
        }
      : null;
    let baseOverridden = false;
    const extraItems: any[] = [];

    for (const rule of Array.isArray(slot.rules) ? slot.rules : []) {
      if (!rule || rule.enabled === false) continue;
      const cond = rule.conditions || {};
      let matchedQty = 0;

      const pkgIds = Array.isArray(cond.packageIds)
        ? cond.packageIds.filter(Boolean).map(String)
        : [];
      if (pkgIds.length > 0) {
        if (!effectivePackageId || !pkgIds.includes(effectivePackageId)) continue;
        matchedQty = Math.max(matchedQty, 1);
      }

      const prodIds = Array.isArray(cond.productIds)
        ? cond.productIds.filter(Boolean).map(String)
        : [];
      if (prodIds.length > 0) {
        let sumMatched = 0;
        for (const pid of prodIds) {
          sumMatched += cartProductQtyMap.get(pid) || 0;
        }
        if (sumMatched <= 0) continue;
        matchedQty = sumMatched;
      }

      if (
        typeof cond.minTotalCartQty === "number" &&
        cond.minTotalCartQty > 0 &&
        totalCartQty < cond.minTotalCartQty
      ) {
        continue;
      }

      if (cond.edition && cond.edition !== "all" && cond.edition !== effectiveEdition) {
        continue;
      }
      if (cond.onlyWhenGift && !effectiveGift) continue;
      if (cond.outletMode === "outlet_only" && !effectiveOutlet) continue;
      if (cond.outletMode === "standard_only" && effectiveOutlet) continue;

      const multiplier =
        rule.quantityMode === "per_matching_qty" ? Math.max(1, matchedQty || 1) : 1;

      if (rule.action === "skip") {
        if (!baseOverridden) {
          baseItem = null;
          baseOverridden = true;
        }
      } else if (rule.action === "replace" && rule.item?.productId) {
        if (!baseOverridden) {
          baseItem = {
            ...rule.item,
            quantity:
              Math.max(1, Math.floor(Number(rule.item.quantity) || 1)) * multiplier,
          };
          baseOverridden = true;
        }
      } else if (rule.action === "add" && rule.item?.productId) {
        extraItems.push({
          ...rule.item,
          quantity:
            Math.max(1, Math.floor(Number(rule.item.quantity) || 1)) * multiplier,
        });
      }
    }

    if (baseItem?.productId) {
      rawPicks.push({ slotId: slot.id, slotName: slot.name, item: baseItem });
    }
    for (const extra of extraItems) {
      rawPicks.push({ slotId: slot.id, slotName: slot.name, item: extra });
    }
  }

  const productIds = Array.from(
    new Set(
      rawPicks
        .map((p) => String(p.item.productId || ""))
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    )
  );
  if (!productIds.length) return [];

  const dbProducts = await productsModel.find({ _id: { $in: productIds } }).lean();
  const prodMap = new Map<string, any>(
    dbProducts.map((p: any) => [p._id.toString(), p])
  );

  const resolved: any[] = [];
  for (const pick of rawPicks) {
    const prod = prodMap.get(String(pick.item.productId));
    if (!prod) continue;
    const match = resolveVariantAndAttribute(
      prod,
      pick.item.variantName,
      pick.item.attributeName
    );
    if (!match) continue;
    resolved.push({
      slotId: pick.slotId,
      slotName: pick.slotName,
      productId: prod._id.toString(),
      productTitle: prod.title || "Item",
      variantName: match.variant.name || "",
      attributeName: match.attribute.name,
      quantity: Math.max(1, Math.floor(Number(pick.item.quantity) || 1)),
    });
  }
  return resolved;
}

async function resolvePackageComponentsForSub(doc: any) {
  const pkgId = doc?.packageID?._id?.toString() || doc?.packageID?.toString();
  if (!pkgId || !mongoose.Types.ObjectId.isValid(pkgId)) return [];

  const pkg: any = await packageModel
    .findById(pkgId)
    .select("name inventoryComponents")
    .lean();
  const comps = Array.isArray(pkg?.inventoryComponents)
    ? pkg.inventoryComponents
    : [];
  if (!comps.length) return [];

  const effectiveProcess = doc.process || "new";
  const effectiveEdition = doc.edition === "ar" ? "ar" : "en";
  const effectiveGift = Boolean(doc.isGift || doc.giftCardName);
  const effectiveOutlet = Boolean(doc.isOutlet);

  const matching = comps.filter((comp: any) => {
    const allowedProcesses =
      Array.isArray(comp.onlyOnProcess) && comp.onlyOnProcess.length > 0
        ? comp.onlyOnProcess
        : ["new"];
    if (!allowedProcesses.includes(effectiveProcess)) return false;
    if (comp.edition && comp.edition !== "all" && comp.edition !== effectiveEdition)
      return false;
    if (comp.onlyWhenGift && !effectiveGift) return false;
    if (comp.outletMode === "outlet_only" && !effectiveOutlet) return false;
    if (comp.outletMode === "standard_only" && effectiveOutlet) return false;
    return true;
  });
  if (!matching.length) return [];

  const prodIds = Array.from(
    new Set(
      matching
        .map((c: any) => c?.productId?.toString())
        .filter((id: string) => id && mongoose.Types.ObjectId.isValid(id))
    )
  );
  const dbProds = prodIds.length
    ? await productsModel.find({ _id: { $in: prodIds } }).select("_id title").lean()
    : [];
  const titleMap = new Map<string, string>(
    (dbProds as any[]).map((p) => [p._id.toString(), p.title || "Linked Product"])
  );

  return matching
    .map((comp: any) => {
      const cid = comp?.productId?.toString();
      if (!cid) return null;
      let targetVariantName: string = comp.variantName || "";
      let targetAttributeName: string = comp.attributeName || "";
      if (comp.variantSource === "edition" && Array.isArray(comp.optionMap)) {
        const mapped = comp.optionMap.find((m: any) => m?.value === effectiveEdition);
        if (mapped?.attributeName) {
          targetVariantName = mapped.variantName ?? targetVariantName;
          targetAttributeName = mapped.attributeName;
        }
      }
      return {
        slotId: `pkg_${pkgId}_${cid}`,
        slotName: pkg.name || "Package",
        productId: cid,
        productTitle: titleMap.get(cid) || "Linked Product",
        variantName: targetVariantName,
        attributeName: targetAttributeName,
        quantity: Math.max(1, Number(comp.quantity) || 1),
      };
    })
    .filter(Boolean);
}

async function getRestockableItemsForSource(
  sourceType: "order" | "subscription",
  sourceId: string
) {
  const movements = await inventoryMovementModel
    .find({
      sourceType,
      sourceId: String(sourceId),
    })
    .lean();

  const netBySku = new Map<
    string,
    {
      productId: string;
      productTitle: string;
      variantName: string;
      attributeName: string;
      netDelta: number;
    }
  >();

  for (const mov of movements as any[]) {
    const pid = mov.productId?.toString();
    if (!pid || !mov.attributeName) continue;
    const vName = mov.variantName || "";
    const key = `${pid}::${vName}::${mov.attributeName}`;
    const d = Number(mov.delta) || 0;
    const existing = netBySku.get(key);
    if (existing) {
      existing.netDelta += d;
    } else {
      netBySku.set(key, {
        productId: pid,
        productTitle: mov.productTitle || "Item",
        variantName: vName,
        attributeName: mov.attributeName,
        netDelta: d,
      });
    }
  }

  return Array.from(netBySku.values())
    .filter((entry) => entry.netDelta < 0)
    .map((entry) => ({
      productId: entry.productId,
      productTitle: entry.productTitle,
      variantName: entry.variantName,
      attributeName: entry.attributeName,
      restockableQty: Math.abs(entry.netDelta),
    }));
}

// GET /api/inventory/order-fulfillment?sourceType=order|subscription&sourceId=...
export async function GET(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const { searchParams } = new URL(req.url);
    const sourceType = searchParams.get("sourceType");
    const sourceId = searchParams.get("sourceId");

    if (
      (sourceType !== "order" && sourceType !== "subscription") ||
      !sourceId ||
      !mongoose.Types.ObjectId.isValid(sourceId)
    ) {
      return NextResponse.json(
        { error: "Valid sourceType and sourceId are required" },
        { status: 400 }
      );
    }

    const model: any = sourceType === "order" ? ordersModel : subscriptionsModel;
    let doc: any = await model.findById(sourceId).lean();
    if (!doc && sourceType === "subscription") {
      doc = await subscriptionPaymentModel.findById(sourceId).lean();
    }
    if (!doc) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    const [autoRulesPreview, packageComponents, restockableItems] = await Promise.all([
      evaluateAutoRulesForDoc(sourceType, doc),
      sourceType === "subscription"
        ? resolvePackageComponentsForSub(doc)
        : Promise.resolve([]),
      doc.inventoryDeducted && !doc.inventoryRestocked
        ? getRestockableItemsForSource(sourceType, String(sourceId))
        : Promise.resolve([]),
    ]);

    const autoPreview = [...packageComponents, ...autoRulesPreview];

    const savedItems = Array.isArray(doc.fulfillmentItems)
      ? doc.fulfillmentItems.map((fi: any) => ({
          slotId: fi.slotId,
          slotName: fi.slotName,
          productId: fi.productId?.toString(),
          productTitle: fi.productTitle || "",
          variantName: fi.variantName || "",
          attributeName: fi.attributeName || "",
          quantity: Math.max(1, Number(fi.quantity) || 1),
        }))
      : [];

    // Build effective editable list:
    // - If manually set, always trust savedItems verbatim.
    // - Otherwise, if savedItems is empty, pre-fill with autoPreview (package items + defaults).
    // - If savedItems exists (e.g. legacy order before package items were merged in) and doesn't
    //   already include pkg_ slots, prepend packageComponents so admin can edit them directly.
    let effectiveItems = savedItems;
    if (!doc.fulfillmentItemsManuallySet) {
      if (savedItems.length === 0) {
        effectiveItems = autoPreview;
      } else if (
        packageComponents.length > 0 &&
        !savedItems.some((i: any) => String(i.slotId || "").startsWith("pkg_"))
      ) {
        effectiveItems = [...packageComponents, ...savedItems];
      }
    }

    return NextResponse.json({
      sourceType,
      sourceId,
      inventoryDeducted: Boolean(doc.inventoryDeducted),
      inventoryRestocked: Boolean(doc.inventoryRestocked),
      fulfillmentItemsManuallySet: Boolean(doc.fulfillmentItemsManuallySet),
      process: sourceType === "subscription" ? doc.process || "new" : undefined,
      fulfillmentItems: effectiveItems,
      restockableItems,
      autoPreview,
    });
  } catch (error) {
    console.error("[GET /api/inventory/order-fulfillment] Error:", error);
    return NextResponse.json(
      { error: "Failed to load order fulfillment items" },
      { status: 500 }
    );
  }
}

// PATCH /api/inventory/order-fulfillment — Manually edit fulfillment items on an order/subscription
export async function PATCH(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { sourceType, sourceId, fulfillmentItems, resetToAuto } = body;

    if (
      (sourceType !== "order" && sourceType !== "subscription") ||
      !sourceId ||
      !mongoose.Types.ObjectId.isValid(String(sourceId))
    ) {
      return NextResponse.json(
        { error: "Valid sourceType and sourceId are required" },
        { status: 400 }
      );
    }

    let targetModel: any = sourceType === "order" ? ordersModel : subscriptionsModel;
    let doc: any = await targetModel.findById(sourceId).lean();
    if (!doc && sourceType === "subscription") {
      doc = await subscriptionPaymentModel.findById(sourceId).lean();
      if (doc) targetModel = subscriptionPaymentModel;
    }
    if (!doc) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    let rawNewItems: any[] = [];
    if (resetToAuto) {
      const [rulesItems, pkgItems] = await Promise.all([
        evaluateAutoRulesForDoc(sourceType, doc),
        sourceType === "subscription"
          ? resolvePackageComponentsForSub(doc)
          : Promise.resolve([]),
      ]);
      rawNewItems = [...pkgItems, ...rulesItems];
    } else if (Array.isArray(fulfillmentItems)) {
      rawNewItems = fulfillmentItems;
    } else {
      return NextResponse.json(
        { error: "fulfillmentItems must be an array" },
        { status: 400 }
      );
    }

    // Validate & resolve each new item against productsModel
    const validIds = Array.from(
      new Set(
        rawNewItems
          .map((i) => String(i?.productId || ""))
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
      )
    );
    const dbProducts =
      validIds.length > 0
        ? await productsModel.find({ _id: { $in: validIds } }).lean()
        : [];
    const prodMap = new Map<string, any>(
      dbProducts.map((p: any) => [p._id.toString(), p])
    );

    const sanitizedNew: {
      slotId?: string;
      slotName?: string;
      productId: string;
      productTitle: string;
      variantName: string;
      attributeName: string;
      quantity: number;
    }[] = [];

    for (const item of rawNewItems) {
      const pid = String(item?.productId || "");
      const prod = prodMap.get(pid);
      if (!prod) continue;
      const match = resolveVariantAndAttribute(
        prod,
        item.variantName,
        item.attributeName
      );
      if (!match) continue;
      sanitizedNew.push({
        slotId: item.slotId ? String(item.slotId) : undefined,
        slotName: item.slotName ? String(item.slotName) : undefined,
        productId: prod._id.toString(),
        productTitle: prod.title || "Item",
        variantName: match.variant.name || "",
        attributeName: match.attribute.name,
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      });
    }

    let oldItems: any[] = Array.isArray(doc.fulfillmentItems)
      ? doc.fulfillmentItems
      : [];
    // For legacy confirmed subscriptions where package components were deducted separately
    // and not yet stored inside doc.fulfillmentItems, include them in the diff baseline
    // so only the admin's actual delta is deducted/restocked.
    if (
      sourceType === "subscription" &&
      doc.inventoryDeducted &&
      !doc.fulfillmentItemsManuallySet &&
      !oldItems.some((i: any) => String(i.slotId || "").startsWith("pkg_"))
    ) {
      const legacyPkgItems = await resolvePackageComponentsForSub(doc);
      oldItems = [...legacyPkgItems, ...oldItems];
    }

    // If inventory was already deducted (and not restocked), apply exact stock deltas!
    let adjustedSkus = 0;
    const performedBy = (admin as any)?.email || (admin as any)?.username || "admin";

    if (doc.inventoryDeducted && !doc.inventoryRestocked) {
      const oldMap = new Map<
        string,
        { productId: string; productTitle: string; variantName: string; attributeName: string; qty: number }
      >();
      for (const item of oldItems) {
        const pid = item.productId?.toString();
        if (!pid || !item.attributeName) continue;
        const vName = item.variantName || "";
        const key = `${pid}::${vName}::${item.attributeName}`;
        const existing = oldMap.get(key);
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        if (existing) existing.qty += qty;
        else
          oldMap.set(key, {
            productId: pid,
            productTitle: item.productTitle || "Item",
            variantName: vName,
            attributeName: item.attributeName,
            qty,
          });
      }

      const newMap = new Map<
        string,
        { productId: string; productTitle: string; variantName: string; attributeName: string; qty: number }
      >();
      for (const item of sanitizedNew) {
        const key = `${item.productId}::${item.variantName}::${item.attributeName}`;
        const existing = newMap.get(key);
        if (existing) existing.qty += item.quantity;
        else
          newMap.set(key, {
            productId: item.productId,
            productTitle: item.productTitle,
            variantName: item.variantName,
            attributeName: item.attributeName,
            qty: item.quantity,
          });
      }

      const allKeys = new Set([...Array.from(oldMap.keys()), ...Array.from(newMap.keys())]);

      for (const key of Array.from(allKeys)) {
        const oldEntry = oldMap.get(key);
        const newEntry = newMap.get(key);
        const oldQty = oldEntry?.qty || 0;
        const newQty = newEntry?.qty || 0;
        const diff = newQty - oldQty; // > 0 means deduct more, < 0 means restock
        if (diff === 0) continue;

        const ref = newEntry || oldEntry!;
        const prod: any = await productsModel.findById(ref.productId).lean();
        if (!prod) continue;
        const variant = prod.variations?.find(
          (v: any) => (v.name || "") === ref.variantName
        );
        const attribute = variant?.attributes?.find(
          (a: any) => a.name === ref.attributeName
        );
        if (!variant || !attribute) continue;

        const previousStock = Number(attribute.stock) || 0;
        const threshold =
          typeof attribute.lowStockThreshold === "number"
            ? attribute.lowStockThreshold
            : null;

        if (diff > 0) {
          // Deduct extra quantity
          const actualDecrement = Math.min(previousStock, diff);
          const newStock = Math.max(0, previousStock - actualDecrement);
          const soldWhileOutOfStock = previousStock < diff;

          if (actualDecrement > 0) {
            await productsModel.findOneAndUpdate(
              { _id: ref.productId },
              {
                $inc: {
                  "variations.$[v].attributes.$[a].stock": -actualDecrement,
                },
              },
              {
                arrayFilters: [
                  { "v.name": variant.name },
                  { "a.name": attribute.name },
                ],
              }
            );
          }

          await inventoryMovementModel.create({
            productId: new mongoose.Types.ObjectId(ref.productId),
            productTitle: prod.title || ref.productTitle,
            variantName: ref.variantName,
            attributeName: ref.attributeName,
            type: "order_fulfillment",
            delta: -diff,
            previousStock,
            newStock,
            soldWhileOutOfStock,
            sourceType,
            sourceId: String(sourceId),
            performedBy,
            note: "Admin updated order fulfillment items",
          });
          adjustedSkus++;
        } else {
          // Restock reduced/removed quantity
          const qtyToRestore = Math.abs(diff);
          const newStock = previousStock + qtyToRestore;
          const setFields: Record<string, any> = {};
          if (newStock > 0) {
            setFields["variations.$[v].attributes.$[a].outOfStockAlertSent"] = false;
          }
          if (threshold !== null && newStock > threshold) {
            setFields["variations.$[v].attributes.$[a].lowStockAlertSent"] = false;
          }

          const updateDoc: Record<string, any> = {
            $inc: { "variations.$[v].attributes.$[a].stock": qtyToRestore },
          };
          if (Object.keys(setFields).length > 0) {
            updateDoc.$set = setFields;
          }

          await productsModel.findOneAndUpdate(
            { _id: ref.productId },
            updateDoc,
            {
              arrayFilters: [
                { "v.name": variant.name },
                { "a.name": attribute.name },
              ],
            }
          );

          await inventoryMovementModel.create({
            productId: new mongoose.Types.ObjectId(ref.productId),
            productTitle: prod.title || ref.productTitle,
            variantName: ref.variantName,
            attributeName: ref.attributeName,
            type: "manual_adjustment",
            delta: qtyToRestore,
            previousStock,
            newStock,
            soldWhileOutOfStock: false,
            sourceType,
            sourceId: String(sourceId),
            performedBy,
            note: "Admin updated order fulfillment items (restocked diff)",
          });
          adjustedSkus++;
        }
      }
    }

    await targetModel.updateOne(
      { _id: sourceId },
      {
        $set: {
          fulfillmentItems: sanitizedNew.map((fi) => ({
            slotId: fi.slotId,
            slotName: fi.slotName,
            productId: new mongoose.Types.ObjectId(fi.productId),
            productTitle: fi.productTitle,
            variantName: fi.variantName,
            attributeName: fi.attributeName,
            quantity: fi.quantity,
          })),
          fulfillmentItemsManuallySet: !resetToAuto,
        },
      }
    );

    return NextResponse.json({
      success: true,
      fulfillmentItems: sanitizedNew,
      fulfillmentItemsManuallySet: !resetToAuto,
      inventoryDeducted: Boolean(doc.inventoryDeducted),
      adjustedSkus,
    });
  } catch (error) {
    console.error("[PATCH /api/inventory/order-fulfillment] Error:", error);
    return NextResponse.json(
      { error: "Failed to update order fulfillment items" },
      { status: 500 }
    );
  }
}

// POST /api/inventory/order-fulfillment — Restock some or all deducted items for an order/subscription
export async function POST(req: NextRequest) {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ConnectDB();

  try {
    const body = await req.json();
    const { sourceType, sourceId, mode, items, reason, note } = body;

    if (
      (sourceType !== "order" && sourceType !== "subscription") ||
      !sourceId ||
      !mongoose.Types.ObjectId.isValid(String(sourceId))
    ) {
      return NextResponse.json(
        { error: "Valid sourceType and sourceId are required" },
        { status: 400 }
      );
    }

    let targetModel: any = sourceType === "order" ? ordersModel : subscriptionsModel;
    let doc: any = await targetModel.findById(sourceId).lean();
    if (!doc && sourceType === "subscription") {
      doc = await subscriptionPaymentModel.findById(sourceId).lean();
      if (doc) targetModel = subscriptionPaymentModel;
    }
    if (!doc) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    if (!doc.inventoryDeducted) {
      return NextResponse.json(
        { error: "Inventory was not deducted for this order yet." },
        { status: 400 }
      );
    }
    if (doc.inventoryRestocked) {
      return NextResponse.json(
        { error: "This order has already been fully restocked." },
        { status: 400 }
      );
    }

    const restockable = await getRestockableItemsForSource(sourceType, String(sourceId));
    if (restockable.length === 0) {
      await targetModel.updateOne(
        { _id: sourceId },
        { $set: { inventoryRestocked: true } }
      );
      return NextResponse.json({
        success: true,
        restockedSkus: 0,
        totalUnitsRestocked: 0,
        inventoryRestocked: true,
        restockableItems: [],
      });
    }

    const restockableMap = new Map(
      restockable.map((r) => [`${r.productId}::${r.variantName}::${r.attributeName}`, r])
    );

    const toRestore: {
      productId: string;
      productTitle: string;
      variantName: string;
      attributeName: string;
      qty: number;
    }[] = [];

    if (mode === "all") {
      for (const r of restockable) {
        toRestore.push({
          productId: r.productId,
          productTitle: r.productTitle,
          variantName: r.variantName,
          attributeName: r.attributeName,
          qty: r.restockableQty,
        });
      }
    } else if (Array.isArray(items) && items.length > 0) {
      for (const reqItem of items) {
        const pid = String(reqItem?.productId || "");
        const vName = String(reqItem?.variantName || "");
        const aName = String(reqItem?.attributeName || "");
        const key = `${pid}::${vName}::${aName}`;
        const avail = restockableMap.get(key);
        if (!avail) continue;
        const requestedQty = Math.floor(Number(reqItem?.quantity) || 0);
        const clamped = Math.min(avail.restockableQty, Math.max(0, requestedQty));
        if (clamped <= 0) continue;
        toRestore.push({
          productId: avail.productId,
          productTitle: avail.productTitle,
          variantName: avail.variantName,
          attributeName: avail.attributeName,
          qty: clamped,
        });
      }
    } else {
      return NextResponse.json(
        { error: "Specify mode='all' or provide items to restock" },
        { status: 400 }
      );
    }

    if (toRestore.length === 0) {
      return NextResponse.json(
        { error: "No valid items selected to restock" },
        { status: 400 }
      );
    }

    const movType =
      reason === "cancellation_restock" ? "cancellation_restock" : "return_restock";
    const performedBy = (admin as any)?.email || (admin as any)?.username || "admin";
    const restockNote =
      typeof note === "string" && note.trim()
        ? note.trim()
        : mode === "all"
        ? `Admin restocked entire ${sourceType}`
        : `Admin partially restocked ${sourceType}`;

    let restockedSkus = 0;
    let totalUnitsRestocked = 0;

    for (const item of toRestore) {
      const prod: any = await productsModel.findById(item.productId).lean();
      if (!prod) continue;

      const variant = prod.variations?.find(
        (v: any) => (v.name || "") === item.variantName
      );
      const attribute = variant?.attributes?.find(
        (a: any) => a.name === item.attributeName
      );
      if (!variant || !attribute) continue;

      const previousStock = Number(attribute.stock) || 0;
      const newStock = previousStock + item.qty;
      const threshold =
        typeof attribute.lowStockThreshold === "number"
          ? attribute.lowStockThreshold
          : null;

      const setFields: Record<string, any> = {};
      if (newStock > 0) {
        setFields["variations.$[v].attributes.$[a].outOfStockAlertSent"] = false;
      }
      if (threshold !== null && newStock > threshold) {
        setFields["variations.$[v].attributes.$[a].lowStockAlertSent"] = false;
      }

      const updateDoc: Record<string, any> = {
        $inc: { "variations.$[v].attributes.$[a].stock": item.qty },
      };
      if (Object.keys(setFields).length > 0) {
        updateDoc.$set = setFields;
      }

      await productsModel.findOneAndUpdate(
        { _id: item.productId },
        updateDoc,
        {
          arrayFilters: [
            { "v.name": variant.name },
            { "a.name": attribute.name },
          ],
        }
      );

      await inventoryMovementModel.create({
        productId: new mongoose.Types.ObjectId(item.productId),
        productTitle: prod.title || item.productTitle,
        variantName: item.variantName,
        attributeName: item.attributeName,
        type: movType,
        delta: item.qty,
        previousStock,
        newStock,
        soldWhileOutOfStock: false,
        sourceType,
        sourceId: String(sourceId),
        performedBy,
        note: restockNote,
      });

      restockedSkus++;
      totalUnitsRestocked += item.qty;
    }

    // Recompute remaining restockable items; if none left, mark order as fully restocked
    const remaining = await getRestockableItemsForSource(sourceType, String(sourceId));
    const fullyRestocked = remaining.length === 0;
    if (fullyRestocked) {
      await targetModel.updateOne(
        { _id: sourceId },
        { $set: { inventoryRestocked: true } }
      );
    }

    return NextResponse.json({
      success: true,
      restockedSkus,
      totalUnitsRestocked,
      inventoryRestocked: fullyRestocked,
      restockableItems: remaining,
    });
  } catch (error) {
    console.error("[POST /api/inventory/order-fulfillment] Error:", error);
    return NextResponse.json(
      { error: "Failed to restock order items" },
      { status: 500 }
    );
  }
}
