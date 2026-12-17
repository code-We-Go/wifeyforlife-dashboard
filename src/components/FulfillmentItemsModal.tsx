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

interface RestockableItem {
  productId: string;
  productTitle: string;
  variantName: string;
  attributeName: string;
  restockableQty: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sourceType: "order" | "subscription";
  sourceId: string;
  titleLabel?: string;
  onSaved?: (items: FulfillmentItem[]) => void;
  onRestocked?: (fullyRestocked: boolean) => void;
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
  onRestocked,
}: Props) {
  const [activeTab, setActiveTab] = useState<"edit" | "restock">("edit");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restocking, setRestocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [skus, setSkus] = useState<SkuOption[]>([]);
  const [items, setItems] = useState<FulfillmentItem[]>([]);
  const [autoPreview, setAutoPreview] = useState<FulfillmentItem[]>([]);
  const [restockableItems, setRestockableItems] = useState<RestockableItem[]>([]);
  const [restockSelection, setRestockSelection] = useState<
    Record<string, { selected: boolean; qty: number }>
  >({});
  const [restockReason, setRestockReason] = useState<
    "return_restock" | "cancellation_restock"
  >("return_restock");
  const [restockNote, setRestockNote] = useState("");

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

  const initRestockSelection = (list: RestockableItem[]) => {
    const next: Record<string, { selected: boolean; qty: number }> = {};
    for (const r of list) {
      next[skuKey(r)] = { selected: true, qty: r.restockableQty };
    }
    setRestockSelection(next);
  };

  const loadData = async (cancelledRef?: { current: boolean }) => {
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const [fulfillmentRes, invRes] = await Promise.all([
        axios.get(
          `/api/inventory/order-fulfillment?sourceType=${sourceType}&sourceId=${sourceId}`
        ),
        axios.get("/api/inventory"),
      ]);
      if (cancelledRef?.current) return;
      const fData = fulfillmentRes.data;
      setItems(Array.isArray(fData.fulfillmentItems) ? fData.fulfillmentItems : []);
      setAutoPreview(Array.isArray(fData.autoPreview) ? fData.autoPreview : []);
      const rList: RestockableItem[] = Array.isArray(fData.restockableItems)
        ? fData.restockableItems
        : [];
      setRestockableItems(rList);
      initRestockSelection(rList);
      setInventoryDeducted(Boolean(fData.inventoryDeducted));
      setInventoryRestocked(Boolean(fData.inventoryRestocked));
      setManuallySet(Boolean(fData.fulfillmentItemsManuallySet));
      setSkus(Array.isArray(invRes.data.rows) ? invRes.data.rows : []);
    } catch (err: any) {
      if (cancelledRef?.current) return;
      console.error(err);
      setError(err?.response?.data?.error || "Failed to load fulfillment items");
    } finally {
      if (!cancelledRef?.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !sourceId) return;
    setActiveTab("edit");
    setRestockNote("");
    const cancelledRef = { current: false };
    loadData(cancelledRef);
    return () => {
      cancelledRef.current = true;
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

      // Refresh restockable items + live stock counts in background
      if (inventoryDeducted && !inventoryRestocked) {
        const [fRes, iRes] = await Promise.all([
          axios.get(
            `/api/inventory/order-fulfillment?sourceType=${sourceType}&sourceId=${sourceId}`
          ),
          axios.get("/api/inventory"),
        ]);
        const rList: RestockableItem[] = Array.isArray(fRes.data?.restockableItems)
          ? fRes.data.restockableItems
          : [];
        setRestockableItems(rList);
        initRestockSelection(rList);
        setSkus(Array.isArray(iRes.data?.rows) ? iRes.data.rows : skus);
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.response?.data?.error || "Failed to save fulfillment items");
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (mode: "all" | "partial") => {
    setRestocking(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const selectedItems =
        mode === "partial"
          ? restockableItems
            .map((r) => {
              const sel = restockSelection[skuKey(r)];
              if (!sel?.selected || sel.qty <= 0) return null;
              return {
                productId: r.productId,
                variantName: r.variantName,
                attributeName: r.attributeName,
                quantity: Math.min(r.restockableQty, Math.max(1, sel.qty)),
              };
            })
            .filter(Boolean)
          : undefined;

      if (mode === "partial" && (!selectedItems || selectedItems.length === 0)) {
        setError("Please select at least one item to restock.");
        setRestocking(false);
        return;
      }

      const res = await axios.post("/api/inventory/order-fulfillment", {
        sourceType,
        sourceId,
        mode,
        items: selectedItems,
        reason: restockReason,
        note: restockNote,
      });

      const remaining: RestockableItem[] = Array.isArray(res.data?.restockableItems)
        ? res.data.restockableItems
        : [];
      setRestockableItems(remaining);
      initRestockSelection(remaining);
      const fullyRestocked = Boolean(res.data?.inventoryRestocked);
      setInventoryRestocked(fullyRestocked);
      onRestocked?.(fullyRestocked);
      setSuccessMsg(
        `Restocked ${res.data?.totalUnitsRestocked || 0} unit(s) across ${res.data?.restockedSkus || 0} SKU(s).`
      );
      setRestockNote("");

      // Refresh SKU stock counts
      const iRes = await axios.get("/api/inventory");
      if (Array.isArray(iRes.data?.rows)) {
        setSkus(iRes.data.rows);
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.response?.data?.error || "Failed to restock items");
    } finally {
      setRestocking(false);
    }
  };

  const selectedRestockCount = restockableItems.filter(
    (r) => restockSelection[skuKey(r)]?.selected
  ).length;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl"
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

        {/* Mode Tabs */}
        <div className="flex items-center gap-1.5 border-b border-gray-200 bg-gray-50 px-5 py-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("edit");
              setError(null);
              setSuccessMsg(null);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === "edit"
              ? "bg-primary text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-100"
              }`}
          >
            Edit Items / Qty
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("restock");
              setError(null);
              setSuccessMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activeTab === "restock"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-100"
              }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restock Items
            {inventoryDeducted && !inventoryRestocked && restockableItems.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${activeTab === "restock"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-100 text-emerald-800"
                  }`}
              >
                {restockableItems.length}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[68vh] space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              {successMsg}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-sm text-gray-500">
              Loading fulfillment items...
            </div>
          ) : activeTab === "edit" ? (
            <>
              {/* Status Banner */}
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${inventoryDeducted && !inventoryRestocked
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
                    order defaults when this {sourceType} is confirmed.
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase text-gray-600">
                  Assigned Items ({items.length})
                </span>
                <div className="flex items-center gap-2 text-black-2">
                  {autoPreview.length > 0 && (
                    <button
                      type="button"
                      onClick={handleApplyAutoPreview}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      title="Fill with the default order items from Inventory"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Load Order Defaults ({autoPreview.length})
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
                  <strong>Add Item</strong> or <strong>Load Order Defaults</strong> above.
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-gray-50 text-black p-2.5 sm:grid-cols-12 sm:items-center"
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
                      <div className="text-right sm:col-span-1">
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
          ) : (
            /* RESTOCK TAB */
            <div className="space-y-4">
              {!inventoryDeducted ? (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
                  Stock has not been deducted for this {sourceType} yet, so there are no
                  items to restock.
                </div>
              ) : inventoryRestocked || restockableItems.length === 0 ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800">
                  All deducted items for this {sourceType} have already been restocked.
                </div>
              ) : (
                <>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                    Choose specific items &amp; quantities to return to inventory (for
                    example, uncheck a damaged box), or click{" "}
                    <strong>Restock All Order Items</strong> to restock everything at once.
                  </div>

                  {/* Restockable Items List */}
                  <div className="space-y-2">
                    {restockableItems.map((r) => {
                      const k = skuKey(r);
                      const sel = restockSelection[k] || {
                        selected: true,
                        qty: r.restockableQty,
                      };
                      return (
                        <div
                          key={k}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition ${sel.selected
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-gray-200 bg-gray-50 opacity-65"
                            }`}
                        >
                          <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={sel.selected}
                              onChange={(e) =>
                                setRestockSelection((prev) => ({
                                  ...prev,
                                  [k]: { ...sel, selected: e.target.checked },
                                }))
                              }
                              className="h-4 w-4"
                            />
                            <div>
                              <div className="text-xs font-semibold text-gray-900">
                                {r.productTitle}
                              </div>
                              <div className="text-[11px] text-gray-500">
                                {r.variantName ? `${r.variantName} / ` : ""}
                                {r.attributeName} • Deducted:{" "}
                                <strong className="text-gray-700">
                                  x{r.restockableQty}
                                </strong>
                              </div>
                            </div>
                          </label>

                          <div className="flex items-center text-black gap-1.5">
                            <span className="text-[11px] ">Restock qty:</span>
                            <input
                              type="number"
                              min={1}
                              max={r.restockableQty}
                              disabled={!sel.selected}
                              value={sel.qty}
                              onChange={(e) => {
                                const q = Math.min(
                                  r.restockableQty,
                                  Math.max(1, Math.floor(Number(e.target.value) || 1))
                                );
                                setRestockSelection((prev) => ({
                                  ...prev,
                                  [k]: { ...sel, qty: q },
                                }));
                              }}
                              className="w-16 rounded border border-gray-300 bg-white px-2 py-1 text-xs disabled:bg-gray-100"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Reason & Note */}
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                        Restock Reason
                      </label>
                      <select
                        value={restockReason}
                        onChange={(e) =>
                          setRestockReason(
                            e.target.value as "return_restock" | "cancellation_restock"
                          )
                        }
                        className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-gray-600 text-xs"
                      >
                        <option value="return_restock">Return Restock</option>
                        <option value="cancellation_restock">Cancellation Restock</option>
                      </select>
                    </div>
                    <div className="sm:col-span-7 text-gray-600">
                      <label className="mb-1 block text-[11px] font-semibold ">
                        Note (optional)
                      </label>
                      <input
                        type="text"
                        value={restockNote}
                        onChange={(e) => setRestockNote(e.target.value)}
                        placeholder="e.g. Box damaged, restocked planner only"
                        className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>

          {activeTab === "edit" ? (
            <button
              type="button"
              disabled={loading || saving}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save & Update Stock"}
            </button>
          ) : (
            inventoryDeducted &&
            !inventoryRestocked &&
            restockableItems.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={loading || restocking || selectedRestockCount === 0}
                  onClick={() => handleRestock("partial")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {restocking
                    ? "Restocking..."
                    : `Restock Selected (${selectedRestockCount})`}
                </button>
                <button
                  type="button"
                  disabled={loading || restocking}
                  onClick={() => handleRestock("all")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {restocking ? "Restocking..." : "Restock All Order Items"}
                </button>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
