"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

export interface InventorySkuOption {
  productId: string;
  title: string;
  showInShop: boolean;
  itemType: string;
  variantName: string;
  attributeName: string;
  stock: number;
}

export interface PackageOption {
  _id: string;
  name: string;
  slug?: string;
  tier?: string;
}

export interface FulfillmentItemRef {
  productId: string;
  variantName?: string;
  attributeName?: string;
  quantity: number;
}

export interface OrderFulfillmentRule {
  id: string;
  name: string;
  enabled: boolean;
  conditions: {
    packageIds?: string[];
    productIds?: string[];
    minTotalCartQty?: number;
    edition?: "all" | "ar" | "en";
    onlyWhenGift?: boolean;
    outletMode?: "all" | "outlet_only" | "standard_only";
  };
  action: "replace" | "add" | "skip";
  item?: FulfillmentItemRef;
  quantityMode?: "fixed" | "per_matching_qty";
}

export interface OrderFulfillmentSlot {
  id: string;
  name: string;
  enabled: boolean;
  appliesToOrders: boolean;
  appliesToNewSubscriptions: boolean;
  defaultItem: FulfillmentItemRef | null;
  rules: OrderFulfillmentRule[];
}

interface Props {
  skus: InventorySkuOption[];
  packages: PackageOption[];
}

function skuKey(item?: { productId?: string; variantName?: string; attributeName?: string } | null) {
  if (!item?.productId) return "";
  return `${item.productId}::${item.variantName || ""}::${item.attributeName || ""}`;
}

export default function OrderFulfillmentRulesTab({ skus, packages }: Props) {
  const [slots, setSlots] = useState<OrderFulfillmentSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [productSearchByRule, setProductSearchByRule] = useState<Record<string, string>>({});

  // Put non-shop packaging/card items first in dropdowns for convenience
  const sortedSkus = useMemo(() => {
    return [...skus].sort((a, b) => {
      const aScore = !a.showInShop ? 0 : 1;
      const bScore = !b.showInShop ? 0 : 1;
      if (aScore !== bScore) return aScore - bScore;
      return a.title.localeCompare(b.title);
    });
  }, [skus]);

  // Unique products for the "If cart contains product" condition
  const uniqueProducts = useMemo(() => {
    const map = new Map<string, { productId: string; title: string; showInShop: boolean }>();
    for (const s of skus) {
      if (!map.has(s.productId)) {
        map.set(s.productId, {
          productId: s.productId,
          title: s.title,
          showInShop: s.showInShop,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [skus]);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/inventory/order-rules");
      setSlots(Array.isArray(res.data.slots) ? res.data.slots : []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load order fulfillment rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  const addSlot = (presetName?: string) => {
    const firstNonShop = sortedSkus[0];
    const newSlot: OrderFulfillmentSlot = {
      id: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: presetName || "New Packaging Slot",
      enabled: true,
      appliesToOrders: true,
      appliesToNewSubscriptions: true,
      defaultItem: firstNonShop
        ? {
            productId: firstNonShop.productId,
            variantName: firstNonShop.variantName,
            attributeName: firstNonShop.attributeName,
            quantity: 1,
          }
        : null,
      rules: [],
    };
    setSlots((prev) => [...prev, newSlot]);
  };

  const updateSlot = (
    slotId: string,
    updater: (slot: OrderFulfillmentSlot) => OrderFulfillmentSlot
  ) => {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? updater(s) : s)));
  };

  const removeSlot = (slotId: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== slotId));
  };

  const addRule = (slotId: string) => {
    const firstNonShop = sortedSkus[0];
    const newRule: OrderFulfillmentRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: "Conditional Override",
      enabled: true,
      conditions: {
        packageIds: [],
        productIds: [],
        edition: "all",
        onlyWhenGift: false,
        outletMode: "all",
      },
      action: "replace",
      quantityMode: "fixed",
      item: firstNonShop
        ? {
            productId: firstNonShop.productId,
            variantName: firstNonShop.variantName,
            attributeName: firstNonShop.attributeName,
            quantity: 1,
          }
        : undefined,
    };
    updateSlot(slotId, (s) => ({ ...s, rules: [...s.rules, newRule] }));
  };

  const updateRule = (
    slotId: string,
    ruleId: string,
    updater: (rule: OrderFulfillmentRule) => OrderFulfillmentRule
  ) => {
    updateSlot(slotId, (s) => ({
      ...s,
      rules: s.rules.map((r) => (r.id === ruleId ? updater(r) : r)),
    }));
  };

  const removeRule = (slotId: string, ruleId: string) => {
    updateSlot(slotId, (s) => ({
      ...s,
      rules: s.rules.filter((r) => r.id !== ruleId),
    }));
  };

  const moveRule = (slotId: string, index: number, direction: -1 | 1) => {
    updateSlot(slotId, (s) => {
      const target = index + direction;
      if (target < 0 || target >= s.rules.length) return s;
      const next = [...s.rules];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...s, rules: next };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await axios.put("/api/inventory/order-rules", { slots });
      setSlots(res.data.slots || slots);
      toast.success("Order fulfillment rules saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save order fulfillment rules");
    } finally {
      setSaving(false);
    }
  };

  const renderSkuSelect = (
    value: FulfillmentItemRef | null | undefined,
    onChange: (next: FulfillmentItemRef | null) => void,
    allowEmpty = false
  ) => {
    const selectedKey = skuKey(value);
    return (
      <select
        value={selectedKey}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onChange(null);
            return;
          }
          const found = sortedSkus.find((s) => skuKey(s) === val);
          if (found) {
            onChange({
              productId: found.productId,
              variantName: found.variantName,
              attributeName: found.attributeName,
              quantity: value?.quantity || 1,
            });
          }
        }}
        className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800"
      >
        {allowEmpty && <option value="">— No Default Item (Conditional Only) —</option>}
        {!allowEmpty && !selectedKey && <option value="">Select item...</option>}
        {sortedSkus.map((s) => {
          const k = skuKey(s);
          const tag = !s.showInShop ? `[${s.itemType}] ` : "";
          const variantLabel = s.variantName
            ? `${s.variantName} / ${s.attributeName}`
            : s.attributeName;
          return (
            <option key={k} value={k}>
              {tag}
              {s.title} — {variantLabel} (Stock: {s.stock})
            </option>
          );
        })}
      </select>
    );
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Loading order fulfillment rules...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Info & Actions */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Order-Level Fulfillment Rules (Boxes, Thank You Cards &amp; Inserts)
          </h2>
          <p className="text-xs text-gray-500">
            Define items included automatically with every <strong>Shop Order</strong> and{" "}
            <strong>New Subscription</strong> (never renewals/upgrades). Add priority rules to{" "}
            <strong>Replace</strong>, <strong>Add extra quantity</strong>, or{" "}
            <strong>Skip</strong> when specific packages or products are in the order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addSlot("Shipping Box")}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Box Slot
          </button>
          <button
            type="button"
            onClick={() => addSlot("Thank You Card")}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Thank You Card Slot
          </button>
          <button
            type="button"
            onClick={() => addSlot()}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Custom Slot
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save All Rules"}
          </button>
        </div>
      </div>

      {/* Empty State */}
      {slots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-gray-700">
            No order fulfillment slots configured yet.
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Start by adding a <strong>Box Slot</strong> or <strong>Thank You Card Slot</strong> above.
            Make sure your boxes &amp; cards exist as non-shop items in Inventory first.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {slots.map((slot) => (
            <div
              key={slot.id}
              className={`rounded-xl border bg-white p-4 shadow-sm ${
                slot.enabled ? "border-gray-200" : "border-gray-200 opacity-65"
              }`}
            >
              {/* Slot Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={slot.name}
                    onChange={(e) =>
                      updateSlot(slot.id, (s) => ({ ...s, name: e.target.value }))
                    }
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-bold text-gray-900"
                    placeholder="Slot Name (e.g. Shipping Box)"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) =>
                        updateSlot(slot.id, (s) => ({ ...s, enabled: e.target.checked }))
                      }
                    />
                    Enabled
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-gray-700">
                    <input
                      type="checkbox"
                      checked={slot.appliesToOrders}
                      onChange={(e) =>
                        updateSlot(slot.id, (s) => ({
                          ...s,
                          appliesToOrders: e.target.checked,
                        }))
                      }
                    />
                    Shop Orders
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-gray-700">
                    <input
                      type="checkbox"
                      checked={slot.appliesToNewSubscriptions}
                      onChange={(e) =>
                        updateSlot(slot.id, (s) => ({
                          ...s,
                          appliesToNewSubscriptions: e.target.checked,
                        }))
                      }
                    />
                    New Subscriptions
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => removeSlot(slot.id)}
                  className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Delete Slot
                </button>
              </div>

              {/* Default Item Row */}
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 md:grid-cols-12 md:items-end">
                <div className="md:col-span-9">
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Default Item (used on every matching order unless overridden)
                  </label>
                  {renderSkuSelect(
                    slot.defaultItem,
                    (next) => updateSlot(slot.id, (s) => ({ ...s, defaultItem: next })),
                    true
                  )}
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Default Qty
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={!slot.defaultItem}
                    value={slot.defaultItem?.quantity ?? 1}
                    onChange={(e) => {
                      const q = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      updateSlot(slot.id, (s) => ({
                        ...s,
                        defaultItem: s.defaultItem ? { ...s.defaultItem, quantity: q } : null,
                      }));
                    }}
                    className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-gray-100"
                  />
                </div>
              </div>

              {/* Conditional Rules */}
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-600">
                    Conditional Rules ({slot.rules.length}) — evaluated top to bottom
                  </span>
                  <button
                    type="button"
                    onClick={() => addRule(slot.id)}
                    className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gray-800"
                  >
                    + Add Override / Extra Rule
                  </button>
                </div>

                {slot.rules.length === 0 ? (
                  <p className="text-xs italic text-gray-400">
                    No override rules — the default item above will be deducted on every order.
                  </p>
                ) : (
                  slot.rules.map((rule, rIdx) => {
                    const prodSearch = (productSearchByRule[rule.id] || "").toLowerCase();
                    const selectedPkgIds = rule.conditions?.packageIds || [];
                    const selectedProdIds = rule.conditions?.productIds || [];
                    const filteredProducts = uniqueProducts.filter(
                      (p) =>
                        !prodSearch ||
                        p.title.toLowerCase().includes(prodSearch) ||
                        selectedProdIds.includes(p.productId)
                    );

                    return (
                      <div
                        key={rule.id}
                        className={`rounded-lg border p-3 ${
                          rule.enabled
                            ? "border-gray-200 bg-white"
                            : "border-gray-200 bg-gray-50 opacity-60"
                        }`}
                      >
                        {/* Rule Top Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-bold text-gray-600">
                              #{rIdx + 1}
                            </span>
                            <input
                              type="text"
                              value={rule.name}
                              onChange={(e) =>
                                updateRule(slot.id, rule.id, (r) => ({
                                  ...r,
                                  name: e.target.value,
                                }))
                              }
                              className="rounded border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-800"
                              placeholder="Rule name"
                            />
                            <label className="inline-flex items-center gap-1 text-xs text-gray-600">
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={(e) =>
                                  updateRule(slot.id, rule.id, (r) => ({
                                    ...r,
                                    enabled: e.target.checked,
                                  }))
                                }
                              />
                              Active
                            </label>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={rIdx === 0}
                              onClick={() => moveRule(slot.id, rIdx, -1)}
                              className="rounded border border-gray-200 px-2 py-0.5 text-[11px] text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                              title="Move up (higher priority)"
                            >
                              Up
                            </button>
                            <button
                              type="button"
                              disabled={rIdx === slot.rules.length - 1}
                              onClick={() => moveRule(slot.id, rIdx, 1)}
                              className="rounded border border-gray-200 px-2 py-0.5 text-[11px] text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                              title="Move down (lower priority)"
                            >
                              Down
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRule(slot.id, rule.id)}
                              className="rounded border border-red-200 px-2 py-0.5 text-[11px] text-red-600 hover:bg-red-50"
                              title="Delete rule"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* Action + Target Item */}
                        <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-12">
                          <div className="md:col-span-3">
                            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                              Action
                            </label>
                            <select
                              value={rule.action}
                              onChange={(e) =>
                                updateRule(slot.id, rule.id, (r) => ({
                                  ...r,
                                  action: e.target.value as "replace" | "add" | "skip",
                                }))
                              }
                              className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="replace">Replace default item</option>
                              <option value="add">Add extra item / qty</option>
                              <option value="skip">Skip default item</option>
                            </select>
                          </div>

                          {rule.action !== "skip" && (
                            <>
                              <div className="md:col-span-5">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Item to {rule.action === "replace" ? "use instead" : "add"}
                                </label>
                                {renderSkuSelect(rule.item, (next) =>
                                  updateRule(slot.id, rule.id, (r) => ({
                                    ...r,
                                    item: next || undefined,
                                  }))
                                )}
                              </div>
                              <div className="md:col-span-2">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Qty
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  value={rule.item?.quantity ?? 1}
                                  onChange={(e) => {
                                    const q = Math.max(
                                      1,
                                      Math.floor(Number(e.target.value) || 1)
                                    );
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      item: r.item ? { ...r.item, quantity: q } : undefined,
                                    }));
                                  }}
                                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Qty Mode
                                </label>
                                <select
                                  value={rule.quantityMode || "fixed"}
                                  onChange={(e) =>
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      quantityMode: e.target.value as
                                        | "fixed"
                                        | "per_matching_qty",
                                    }))
                                  }
                                  className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs"
                                >
                                  <option value="fixed">Fixed</option>
                                  <option value="per_matching_qty">
                                    Per matching item qty
                                  </option>
                                </select>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Conditions */}
                        <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-2.5 md:grid-cols-12">
                          {/* Packages Condition */}
                          <div className="md:col-span-4">
                            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                              If order has Package (any selected)
                            </label>
                            <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-gray-200 bg-white p-1.5">
                              {packages.length === 0 ? (
                                <span className="text-[11px] text-gray-400">No packages</span>
                              ) : (
                                packages.map((pkg) => {
                                  const checked = selectedPkgIds.includes(pkg._id);
                                  return (
                                    <label
                                      key={pkg._id}
                                      className="flex cursor-pointer items-center gap-1.5 text-[11px] text-gray-700"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          const nextIds = e.target.checked
                                            ? [...selectedPkgIds, pkg._id]
                                            : selectedPkgIds.filter((id) => id !== pkg._id);
                                          updateRule(slot.id, rule.id, (r) => ({
                                            ...r,
                                            conditions: {
                                              ...r.conditions,
                                              packageIds: nextIds,
                                            },
                                          }));
                                        }}
                                      />
                                      <span className="truncate">{pkg.name}</span>
                                    </label>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          {/* Products Condition */}
                          <div className="md:col-span-4">
                            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                              If cart has Product (any selected)
                            </label>
                            <input
                              type="text"
                              placeholder="Search products..."
                              value={productSearchByRule[rule.id] || ""}
                              onChange={(e) =>
                                setProductSearchByRule((prev) => ({
                                  ...prev,
                                  [rule.id]: e.target.value,
                                }))
                              }
                              className="mb-1 w-full rounded border border-gray-200 bg-white px-2 py-0.5 text-[11px]"
                            />
                            <div className="max-h-20 space-y-1 overflow-y-auto rounded border border-gray-200 bg-white p-1.5">
                              {filteredProducts.slice(0, 40).map((prod) => {
                                const checked = selectedProdIds.includes(prod.productId);
                                return (
                                  <label
                                    key={prod.productId}
                                    className="flex cursor-pointer items-center gap-1.5 text-[11px] text-gray-700"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const nextIds = e.target.checked
                                          ? [...selectedProdIds, prod.productId]
                                          : selectedProdIds.filter(
                                              (id) => id !== prod.productId
                                            );
                                        updateRule(slot.id, rule.id, (r) => ({
                                          ...r,
                                          conditions: {
                                            ...r.conditions,
                                            productIds: nextIds,
                                          },
                                        }));
                                      }}
                                    />
                                    <span className="truncate">{prod.title}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>

                          {/* Extra Conditions */}
                          <div className="space-y-2 md:col-span-4">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="mb-0.5 block text-[11px] font-semibold text-gray-600">
                                  Min Cart Qty
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  placeholder="Any"
                                  value={rule.conditions?.minTotalCartQty ?? ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      conditions: {
                                        ...r.conditions,
                                        minTotalCartQty:
                                          val && Number(val) > 0
                                            ? Math.floor(Number(val))
                                            : undefined,
                                      },
                                    }));
                                  }}
                                  className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[11px] font-semibold text-gray-600">
                                  Edition
                                </label>
                                <select
                                  value={rule.conditions?.edition || "all"}
                                  onChange={(e) =>
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      conditions: {
                                        ...r.conditions,
                                        edition: e.target.value as "all" | "ar" | "en",
                                      },
                                    }))
                                  }
                                  className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                                >
                                  <option value="all">All Editions</option>
                                  <option value="ar">Arabic (ar)</option>
                                  <option value="en">English (en)</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 items-center">
                              <div>
                                <label className="mb-0.5 block text-[11px] font-semibold text-gray-600">
                                  Outlet Mode
                                </label>
                                <select
                                  value={rule.conditions?.outletMode || "all"}
                                  onChange={(e) =>
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      conditions: {
                                        ...r.conditions,
                                        outletMode: e.target.value as
                                          | "all"
                                          | "outlet_only"
                                          | "standard_only",
                                      },
                                    }))
                                  }
                                  className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                                >
                                  <option value="all">All</option>
                                  <option value="standard_only">Standard only</option>
                                  <option value="outlet_only">Outlet only</option>
                                </select>
                              </div>
                              <label className="mt-4 inline-flex items-center gap-1.5 text-xs text-gray-700">
                                <input
                                  type="checkbox"
                                  checked={Boolean(rule.conditions?.onlyWhenGift)}
                                  onChange={(e) =>
                                    updateRule(slot.id, rule.id, (r) => ({
                                      ...r,
                                      conditions: {
                                        ...r.conditions,
                                        onlyWhenGift: e.target.checked,
                                      },
                                    }))
                                  }
                                />
                                Gift orders only
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
