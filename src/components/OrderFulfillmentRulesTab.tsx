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

export interface FulfillmentItemRef {
  productId: string;
  variantName?: string;
  attributeName?: string;
  quantity: number;
}

export interface OrderFulfillmentSlot {
  id: string;
  name: string;
  enabled: boolean;
  appliesToOrders: boolean;
  appliesToNewSubscriptions: boolean;
  defaultItem: FulfillmentItemRef | null;
  rules: any[];
}

interface Props {
  skus: InventorySkuOption[];
}

function skuKey(
  item?: { productId?: string; variantName?: string; attributeName?: string } | null
) {
  if (!item?.productId) return "";
  return `${item.productId}::${item.variantName || ""}::${item.attributeName || ""}`;
}

export default function OrderFulfillmentRulesTab({ skus }: Props) {
  const [slots, setSlots] = useState<OrderFulfillmentSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Put non-shop packaging/card items first in dropdowns for convenience
  const sortedSkus = useMemo(() => {
    return [...skus].sort((a, b) => {
      const aScore = !a.showInShop ? 0 : 1;
      const bScore = !b.showInShop ? 0 : 1;
      if (aScore !== bScore) return aScore - bScore;
      return a.title.localeCompare(b.title);
    });
  }, [skus]);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/inventory/order-rules");
      setSlots(Array.isArray(res.data.slots) ? res.data.slots : []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load default order items");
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
      name: presetName || "Order Item",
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

  const handleSave = async () => {
    setSaving(true);
    try {
      // Keep slots clean with default items only (no complex conditional overrides)
      const cleanedSlots = slots.map((s) => ({
        ...s,
        rules: [],
      }));
      const res = await axios.put("/api/inventory/order-rules", {
        slots: cleanedSlots,
      });
      setSlots(res.data.slots || cleanedSlots);
      toast.success("Default order items saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save default order items");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Loading default order items...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Info & Actions */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Default Order Items (Boxes, Cards &amp; Inserts)
          </h2>
          <p className="text-xs text-gray-500">
            These items are automatically deducted for every confirmed order (and new
            subscriptions). You can still change items or quantities on any individual
            order later from the <strong>Orders</strong> page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addSlot("Shipping Box")}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Box
          </button>
          <button
            type="button"
            onClick={() => addSlot("Thank You Card")}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Thank You Card
          </button>
          <button
            type="button"
            onClick={() => addSlot()}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            + Add Item
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Defaults"}
          </button>
        </div>
      </div>

      {/* Empty State */}
      {slots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-gray-700">
            No default order items configured yet.
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Click <strong>+ Box</strong>, <strong>+ Thank You Card</strong>, or{" "}
            <strong>+ Add Item</strong> above to set what gets deducted by default on
            every order.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {slots.map((slot) => {
            const selectedKey = skuKey(slot.defaultItem);
            return (
              <div
                key={slot.id}
                className={`rounded-xl border bg-white p-4 shadow-sm ${
                  slot.enabled ? "border-gray-200" : "border-gray-200 opacity-60"
                }`}
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                  {/* Label */}
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">
                      Label
                    </label>
                    <input
                      type="text"
                      value={slot.name}
                      onChange={(e) =>
                        updateSlot(slot.id, (s) => ({ ...s, name: e.target.value }))
                      }
                      className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-gray-900"
                      placeholder="e.g. Shipping Box"
                    />
                  </div>

                  {/* Inventory Item */}
                  <div className="md:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">
                      Default Inventory Item
                    </label>
                    <select
                      value={selectedKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          updateSlot(slot.id, (s) => ({ ...s, defaultItem: null }));
                          return;
                        }
                        const found = sortedSkus.find((s) => skuKey(s) === val);
                        if (found) {
                          updateSlot(slot.id, (s) => ({
                            ...s,
                            defaultItem: {
                              productId: found.productId,
                              variantName: found.variantName,
                              attributeName: found.attributeName,
                              quantity: s.defaultItem?.quantity || 1,
                            },
                          }));
                        }
                      }}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800"
                    >
                      {!selectedKey && <option value="">Select item...</option>}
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
                  </div>

                  {/* Qty */}
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">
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
                          defaultItem: s.defaultItem
                            ? { ...s.defaultItem, quantity: q }
                            : null,
                        }));
                      }}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-gray-100"
                    />
                  </div>

                  {/* Remove */}
                  <div className="md:col-span-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {/* Toggles */}
                <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-gray-100 pt-2.5 text-xs text-gray-700">
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) =>
                        updateSlot(slot.id, (s) => ({ ...s, enabled: e.target.checked }))
                      }
                    />
                    Enabled
                  </label>
                  <label className="inline-flex items-center gap-1.5">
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
                  <label className="inline-flex items-center gap-1.5">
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
