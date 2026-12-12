"use client";

import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Box, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";

interface SkuOption {
  productId: string;
  title: string;
  showInShop: boolean;
  itemType: string;
  variantName: string;
  attributeName: string;
  stock: number;
}

interface FulfillmentItem {
  slotId?: string;
  slotName?: string;
  productId: string;
  productTitle?: string;
  variantName: string;
  attributeName: string;
  quantity: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sourceType: "order" | "subscription";
  sourceId: string;
  titleLabel?: string;
  onSaved?: (items: FulfillmentItem[]) => void;
}

function skuKey(item?: { productId?: string; variantName?: string; attributeName?: string }) {
  if (!item?.productId) return "";
  return `${item.productId}::${item.variantName || ""}::${item.attributeName || ""}`;
}

export default function FulfillmentItemsModal({
  isOpen,
  onClose,
  sourceType,
  sourceId,
  titleLabel,
  onSaved,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [skus, setSkus] = useState<SkuOption[]>([]);
  const [items, setItems] = useState<FulfillmentItem[]>([]);
  const [autoPreview, setAutoPreview] = useState<FulfillmentItem[]>([]);
  const [inventoryDeducted, setInventoryDeducted] = useState(false);
  const [inventoryRestocked, setInventoryRestocked] = useState(false);
  const [manuallySet, setManuallySet] = useState(false);

  const sortedSkus = useMemo(() => {
    return [...skus].sort((a, b) => {
      const aScore = !a.showInShop ? 0 : 1;
      const bScore = !b.showInShop ? 0 : 1;
      if (aScore !== bScore) return aScore - bScore;
      return a.title.localeCompare(b.title);
    });
  }, [skus]);

  useEffect(() => {
    if (!isOpen || !sourceId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    Promise.all([
      axios.get(
        `/api/inventory/order-fulfillment?sourceType=${sourceType}&sourceId=${sourceId}`
      ),
      axios.get("/api/inventory"),
    ])
      .then(([fulfillmentRes, invRes]) => {
        if (cancelled) return;
        const fData = fulfillmentRes.data;
        setItems(Array.isArray(fData.fulfillmentItems) ? fData.fulfillmentItems : []);
        setAutoPreview(Array.isArray(fData.autoPreview) ? fData.autoPreview : []);
        setInventoryDeducted(Boolean(fData.inventoryDeducted));
        setInventoryRestocked(Boolean(fData.inventoryRestocked));
        setManuallySet(Boolean(fData.fulfillmentItemsManuallySet));
        setSkus(Array.isArray(invRes.data.rows) ? invRes.data.rows : []);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setError(err?.response?.data?.error || "Failed to load fulfillment items");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, sourceType, sourceId]);

  if (!isOpen) return null;

  const handleAddItem = () => {
    const first = sortedSkus[0];
    if (!first) return;
    setItems((prev) => [
      ...prev,
      {
        slotName: "Custom",
        productId: first.productId,
        productTitle: first.title,
        variantName: first.variantName,
        attributeName: first.attributeName,
        quantity: 1,
      },
    ]);
  };

  const handleApplyAutoPreview = () => {
    setItems(autoPreview.map((i) => ({ ...i })));
  };

  const handleSave = async (resetToAuto = false) => {
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await axios.patch("/api/inventory/order-fulfillment", {
        sourceType,
        sourceId,
        fulfillmentItems: items,
        resetToAuto,
      });
      const updated = res.data.fulfillmentItems || [];
      setItems(updated);
      setManuallySet(Boolean(res.data.fulfillmentItemsManuallySet));
      const adjCount = Number(res.data.adjustedSkus) || 0;
      setSuccessMsg(
        inventoryDeducted && !inventoryRestocked
          ? `Saved! Adjusted stock for ${adjCount} SKU(s).`
          : "Saved! These items will be deducted when the order is confirmed."
      );
      onSaved?.(updated);
    } catch (err: any) {
      console.error(err);
      setError(err?.response?.data?.error || "Failed to save fulfillment items");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Packaging &amp; Fulfillment Items
              </h3>
              <p className="text-xs text-gray-500">
                {titleLabel || `${sourceType} #${sourceId.slice(-6)}`}
                {manuallySet && " • Manually customized"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[70vh] overflow-y-auto p-5 space-y-4">
          {/* Status Banner */}
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              inventoryDeducted && !inventoryRestocked
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-blue-200 bg-blue-50 text-blue-900"
            }`}
          >
            {inventoryDeducted && !inventoryRestocked ? (
              <>
                <strong>Stock already deducted:</strong> Changing items or quantities
                here will automatically deduct increases and restock decreases in
                Inventory with a full movement log.
              </>
            ) : inventoryRestocked ? (
              <>
                <strong>Order already restocked:</strong> Edits here update the record
                without changing stock.
              </>
            ) : (
              <>
                <strong>Pending deduction:</strong> Changes saved here will override
                auto-rules when this {sourceType} is confirmed.
              </>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 font-medium">
              {successMsg}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-sm text-gray-500">
              Loading fulfillment items...
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase text-gray-600">
                  Assigned Items ({items.length})
                </span>
                <div className="flex items-center gap-2">
                  {autoPreview.length > 0 && (
                    <button
                      type="button"
                      onClick={handleApplyAutoPreview}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      title="Fill with what the current Order Rules would assign"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Load Auto-Rules ({autoPreview.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gray-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </button>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-xs text-gray-500">
                  No packaging/fulfillment items assigned yet. Click{" "}
                  <strong>Add Item</strong> or <strong>Load Auto-Rules</strong> above.
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          value={item.slotName || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, slotName: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Slot (e.g. Box)"
                          className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <select
                          value={skuKey(item)}
                          onChange={(e) => {
                            const found = sortedSkus.find(
                              (s) => skuKey(s) === e.target.value
                            );
                            if (!found) return;
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? {
                                      ...it,
                                      productId: found.productId,
                                      productTitle: found.title,
                                      variantName: found.variantName,
                                      attributeName: found.attributeName,
                                    }
                                  : it
                              )
                            );
                          }}
                          className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                        >
                          {sortedSkus.map((s) => {
                            const k = skuKey(s);
                            const tag = !s.showInShop ? `[${s.itemType}] ` : "";
                            const vLabel = s.variantName
                              ? `${s.variantName} / ${s.attributeName}`
                              : s.attributeName;
                            return (
                              <option key={k} value={k}>
                                {tag}
                                {s.title} — {vLabel} (Stock: {s.stock})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => {
                            const q = Math.max(
                              1,
                              Math.floor(Number(e.target.value) || 1)
                            );
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, quantity: q } : it
                              )
                            );
                          }}
                          className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded p-1.5 text-red-600 hover:bg-red-50"
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save & Update Stock"}
          </button>
        </div>
      </div>
    </div>
  );
}
