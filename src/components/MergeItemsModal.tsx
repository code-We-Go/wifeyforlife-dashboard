"use client";

import React, { useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

interface Row {
  productId: string;
  title: string;
  showInShop: boolean;
  itemType: string;
  variantName: string;
  attributeName: string;
  stock: number;
}

interface SourceDraft {
  key: string; // productId::variant::attribute
  newAttributeName: string;
  editionValue: "" | "ar" | "en";
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  rows: Row[];
  onMerged: () => void;
}

const rowKey = (r: { productId: string; variantName: string; attributeName: string }) =>
  `${r.productId}::${r.variantName}::${r.attributeName}`;

export default function MergeItemsModal({ isOpen, onClose, rows, onMerged }: Props) {
  const [title, setTitle] = useState("Gehaz Bestie Planner");
  const [titleAr, setTitleAr] = useState("");
  const [itemType, setItemType] = useState("planner");
  const [variantName, setVariantName] = useState("Edition");
  const [rewriteBoms, setRewriteBoms] = useState(true);
  const [sources, setSources] = useState<SourceDraft[]>([
    { key: "", newAttributeName: "Arabic", editionValue: "ar" },
    { key: "", newAttributeName: "English", editionValue: "en" },
  ]);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.showInShop !== b.showInShop) return a.showInShop ? 1 : -1;
        return a.title.localeCompare(b.title);
      }),
    [rows]
  );

  if (!isOpen) return null;

  const buildPayload = (dryRun: boolean) => ({
    title,
    titleAr,
    itemType,
    variantName,
    rewriteBoms,
    dryRun,
    sources: sources
      .filter((s) => s.key)
      .map((s) => {
        const [productId, vName, aName] = s.key.split("::");
        return {
          productId,
          variantName: vName,
          attributeName: aName,
          newAttributeName: s.newAttributeName,
          editionValue: s.editionValue,
        };
      }),
  });

  const handlePreview = async () => {
    setBusy(true);
    try {
      const res = await axios.post("/api/inventory/merge", buildPayload(true));
      setPreview(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Preview failed");
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleMerge = async () => {
    setBusy(true);
    try {
      const res = await axios.post("/api/inventory/merge", buildPayload(false));
      const rewired = (res.data.rewiredPackages || [])
        .map((p: any) => p.packageName)
        .join(", ");
      toast.success(
        `Merged into "${res.data.title}"${rewired ? ` • BOM updated: ${rewired}` : ""}`
      );
      setPreview(null);
      onMerged();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Merge failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-gray-900">Merge Items into Versions</h3>
            <p className="text-xs text-gray-500">
              Combine separate items (e.g. Planner AR + Planner EN) into one item with a
              version per stock. Old items are kept but zeroed.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-gray-700">New item title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700">Arabic title (optional)</label>
              <input
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                dir="rtl"
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700">Item type</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              >
                <option value="planner">Planner</option>
                <option value="packaging">Packaging</option>
                <option value="gift_card">Gift Card</option>
                <option value="addon">Add-on</option>
                <option value="product">Product</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700">Variant group name</label>
              <input
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-gray-600">Versions</span>
              <button
                onClick={() =>
                  setSources((prev) => [...prev, { key: "", newAttributeName: "", editionValue: "" }])
                }
                className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                + Add version
              </button>
            </div>

            {sources.map((s, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2.5 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold text-gray-600">From existing item</label>
                  <select
                    value={s.key}
                    onChange={(e) =>
                      setSources((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x))
                      )
                    }
                    className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">Select item...</option>
                    {sortedRows.map((r) => (
                      <option key={rowKey(r)} value={rowKey(r)}>
                        {!r.showInShop ? `[${r.itemType}] ` : ""}
                        {r.title} — {r.variantName ? `${r.variantName} / ` : ""}
                        {r.attributeName} (Stock: {r.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-gray-600">Version name</label>
                  <input
                    value={s.newAttributeName}
                    onChange={(e) =>
                      setSources((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, newAttributeName: e.target.value } : x
                        )
                      )
                    }
                    placeholder="e.g. Arabic"
                    className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-gray-600">Edition toggle</label>
                  <select
                    value={s.editionValue}
                    onChange={(e) =>
                      setSources((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, editionValue: e.target.value as "" | "ar" | "en" }
                            : x
                        )
                      )
                    }
                    className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">None</option>
                    <option value="ar">Arabic (ar)</option>
                    <option value="en">English (en)</option>
                  </select>
                </div>
                <div className="text-right sm:col-span-1">
                  <button
                    onClick={() => setSources((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-gray-700">
            <input
              type="checkbox"
              checked={rewriteBoms}
              onChange={(e) => setRewriteBoms(e.target.checked)}
            />
            Update Package BOMs automatically (replace old lines with one line that follows the
            edition toggle)
          </label>

          {preview && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
              <p className="mb-1 font-bold">Preview — nothing saved yet</p>
              <p>
                New item: <strong>{preview.newProduct?.title}</strong>
              </p>
              <ul className="ml-4 list-disc">
                {(preview.newProduct?.attributes || []).map((a: any) => (
                  <li key={a.name}>
                    <strong>{a.name}</strong> ← {a.from} • stock {a.stock}
                    {a.editionValue ? ` • toggle = ${a.editionValue}` : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-1">
                Packages affected:{" "}
                {(preview.affectedPackages || []).length === 0
                  ? "none"
                  : preview.affectedPackages
                      .map((p: any) => `${p.packageName} (${p.matchedComponents} line(s))`)
                      .join(", ")}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={handlePreview}
            className="rounded-lg border border-primary px-4 py-2 text-xs font-semibold text-primary disabled:opacity-50"
          >
            Preview
          </button>
          <button
            disabled={busy || !preview}
            onClick={handleMerge}
            title={!preview ? "Run Preview first" : ""}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Working..." : "Confirm Merge"}
          </button>
        </div>
      </div>
    </div>
  );
}
