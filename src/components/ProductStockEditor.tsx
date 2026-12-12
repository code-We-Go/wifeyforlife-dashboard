"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import axios from "axios";
import { Product, Variant, media } from "@/interfaces/interfaces";
import UploadProductsImagesButton from "./UploadProductImagesButton";
import ProductVariant from "./ProductVariant";

interface Props {
  product: Product;
  variations: Variant[];
  onChangeVariations: (next: Variant[]) => void;
  updateVariant: (index: number, field: string, value: any) => Promise<void>;
  deleteVariant: (index: number) => void;
  error?: string;
}

function isSimpleCompatible(variations: Variant[]): boolean {
  if (!Array.isArray(variations) || variations.length === 0) return true;
  if (variations.length > 1) return false;
  const attrs = variations[0]?.attributes || [];
  return attrs.length <= 1;
}

export default function ProductStockEditor({
  product,
  variations,
  onChangeVariations,
  updateVariant,
  deleteVariant,
  error,
}: Props) {
  const [mode, setMode] = useState<"simple" | "options">(() =>
    isSimpleCompatible(variations) ? "simple" : "options",
  );
  const [modeWarning, setModeWarning] = useState<string | null>(null);

  // Sync mode when switching to a different product in Edit modal
  useEffect(() => {
    setMode(isSimpleCompatible(variations) ? "simple" : "options");
    setModeWarning(null);
  }, [product._id]);

  // Ensure at least 1 variant + 1 attribute exist in simple mode while preserving existing names
  const ensureSimpleStructure = (): Variant => {
    const v0 = variations[0];
    const a0 = v0?.attributes?.[0];
    return {
      ...(v0 || {}),
      name: v0 && v0.name !== undefined && v0.name !== "" ? v0.name : "Default",
      attributeName:
        v0 && v0.attributeName !== undefined && v0.attributeName !== ""
          ? v0.attributeName
          : "Option",
      price: v0?.price ?? 0,
      images: v0?.images || [],
      mobImages: v0?.mobImages || [],
      attributes: [
        {
          ...(a0 || {}),
          name: a0 && a0.name !== undefined && a0.name !== "" ? a0.name : "Standard",
          stock: Number(a0?.stock) || 0,
          price: Number(a0?.price) || 0,
          sku: (a0 as any)?.sku || "",
          lowStockThreshold: (a0 as any)?.lowStockThreshold ?? null,
        } as any,
      ],
    };
  };

  const handleSwitchMode = (nextMode: "simple" | "options") => {
    setModeWarning(null);
    if (nextMode === "simple") {
      if (!isSimpleCompatible(variations)) {
        setModeWarning(
          "This product has multiple options. Remove extra options first before switching to Simple product so no stock is lost.",
        );
        return;
      }
      const simpleVar = ensureSimpleStructure();
      onChangeVariations([simpleVar]);
      setMode("simple");
    } else {
      if (variations.length === 0) {
        onChangeVariations([ensureSimpleStructure()]);
      }
      setMode("options");
    }
  };

  const simpleVar = ensureSimpleStructure();
  const simpleAttr: any = simpleVar.attributes[0];

  const updateSimpleAttrField = (field: string, value: any) => {
    const nextVar: Variant = {
      ...simpleVar,
      attributes: [
        {
          ...simpleAttr,
          [field]: value,
        },
      ],
    };
    onChangeVariations([nextVar]);
  };

  const handleDeleteSimpleImage = async (url: string, isMob = false) => {
    try {
      await axios.delete("/api/uploadthing", { data: { url } });
    } catch (err) {
      console.error("Error deleting media:", err);
    }
    const nextVar: Variant = {
      ...simpleVar,
      ...(isMob
        ? { mobImages: (simpleVar.mobImages || []).filter((m) => m.url !== url) }
        : { images: (simpleVar.images || []).filter((m) => m.url !== url) }),
    };
    onChangeVariations([nextVar]);
  };

  const addOptionGroup = () => {
    onChangeVariations([
      ...variations,
      {
        name: "",
        attributeName: "Option",
        attributes: [{ name: "", stock: 0, price: 0 }],
        images: [],
        mobImages: [],
        price: 0,
      },
    ]);
  };

  return (
    <div className="space-y-4">
      {/* Mode Switch */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-gray-900">Product Type</p>
          <p className="text-xs text-gray-500">
            {mode === "simple"
              ? "Single stock count — no colors, sizes, or editions."
              : "Multiple options (e.g. Arabic / English, Colors, Sizes) with separate stock each."}
          </p>
        </div>
        <div className="inline-flex shrink-0 rounded-lg border border-gray-300 bg-white p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => handleSwitchMode("simple")}
            className={`rounded-md px-3 py-1.5 transition ${
              mode === "simple"
                ? "bg-primary text-white shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Simple product
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode("options")}
            className={`rounded-md px-3 py-1.5 transition ${
              mode === "options"
                ? "bg-primary text-white shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Product with options
          </button>
        </div>
      </div>

      {modeWarning && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          {modeWarning}
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}

      {mode === "simple" ? (
        /* SIMPLE PRODUCT MODE */
        <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Stock Quantity
              </label>
              <input
                type="number"
                min={0}
                value={simpleAttr.stock ?? 0}
                onChange={(e) =>
                  updateSimpleAttrField(
                    "stock",
                    Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  )
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Low-Stock Alert Below
                <span className="ml-1 font-normal text-gray-400">(optional)</span>
              </label>
              <input
                type="number"
                min={0}
                placeholder="Off"
                value={
                  simpleAttr.lowStockThreshold === null ||
                  simpleAttr.lowStockThreshold === undefined
                    ? ""
                    : simpleAttr.lowStockThreshold
                }
                onChange={(e) => {
                  const raw = e.target.value;
                  updateSimpleAttrField(
                    "lowStockThreshold",
                    raw === "" ? null : Math.max(0, Math.floor(Number(raw) || 0)),
                  );
                }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                SKU <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. BOX-SM-01"
                value={simpleAttr.sku || ""}
                onChange={(e) => updateSimpleAttrField("sku", e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Desktop Images */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-gray-700">
              Product Images
            </label>
            <div className="mb-2 flex flex-wrap gap-3">
              {(simpleVar.images || []).map((m: media, i: number) => (
                <div
                  key={`${m.url}-${i}`}
                  className="relative h-28 w-24 overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                >
                  <button
                    type="button"
                    onClick={() => handleDeleteSimpleImage(m.url, false)}
                    className="absolute right-1 top-1 z-10 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-red-700"
                  >
                    Remove
                  </button>
                  {m.type === "video" ? (
                    <video
                      src={m.url}
                      className="h-full w-full object-cover"
                      muted
                      playsInline
                    />
                  ) : (
                    <Image
                      fill
                      alt={product.title || "Product"}
                      src={m.url}
                      className="object-cover"
                    />
                  )}
                </div>
              ))}
            </div>
            <UploadProductsImagesButton
              imagesUrl={simpleVar.images || []}
              setImagesUrl={(next) => {
                const resolved =
                  typeof next === "function"
                    ? next(simpleVar.images || [])
                    : next;
                onChangeVariations([{ ...simpleVar, images: resolved }]);
              }}
            />
          </div>

          {/* Mobile Images */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-gray-700">
              Mobile Images{" "}
              <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <div className="mb-2 flex flex-wrap gap-3">
              {(simpleVar.mobImages || []).map((m: media, i: number) => (
                <div
                  key={`${m.url}-${i}`}
                  className="relative h-28 w-24 overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                >
                  <button
                    type="button"
                    onClick={() => handleDeleteSimpleImage(m.url, true)}
                    className="absolute right-1 top-1 z-10 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-red-700"
                  >
                    Remove
                  </button>
                  {m.type === "video" ? (
                    <video
                      src={m.url}
                      className="h-full w-full object-cover"
                      muted
                      playsInline
                    />
                  ) : (
                    <Image
                      fill
                      alt={product.title || "Product"}
                      src={m.url}
                      className="object-cover"
                    />
                  )}
                </div>
              ))}
            </div>
            <UploadProductsImagesButton
              imagesUrl={simpleVar.mobImages || []}
              setImagesUrl={(next) => {
                const resolved =
                  typeof next === "function"
                    ? next(simpleVar.mobImages || [])
                    : next;
                onChangeVariations([{ ...simpleVar, mobImages: resolved }]);
              }}
            />
          </div>
        </div>
      ) : (
        /* PRODUCT WITH OPTIONS MODE */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">
              Each option group can hold multiple choices (e.g. Arabic / English,
              Small / Large) with individual stock counts.
            </p>
            <button
              type="button"
              onClick={addOptionGroup}
              className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800"
            >
              + Add Option Group
            </button>
          </div>

          {variations.map((variant, index) => (
            <ProductVariant
              key={index}
              index={index}
              product={product}
              variant={variant}
              updateVariant={updateVariant}
              onVariantChange={updateVariant}
              onDeleteVariant={deleteVariant}
            />
          ))}
        </div>
      )}
    </div>
  );
}
