"use client";

import {
  Category,
  Product,
  SubCategory,
} from "@/interfaces/interfaces";
import axios from "axios";
import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import ProductStockEditor from "./ProductStockEditor";
import DeleteProductModal from "./DeleteProductModal";

type ModalTab = "basic" | "pricing" | "variants" | "packages" | "details";

interface PackageLinkOption {
  _id: string;
  name: string;
  tier?: string;
  inventoryComponents?: {
    productId: string;
    variantName?: string;
    attributeName?: string;
    quantity?: number;
    edition?: "all" | "ar" | "en";
    onlyWhenGift?: boolean;
    outletMode?: string;
    onlyOnProcess?: string[];
    variantSource?: "fixed" | "edition";
    optionMap?: { value: string; variantName?: string; attributeName: string }[];
  }[];
}

interface ProductPackageLink {
  packageId: string;
  variantName: string;
  attributeName: string;
  quantity: number;
  edition: "all" | "ar" | "en";
  variantSource: "fixed" | "edition";
  optionMap: { value: string; variantName?: string; attributeName: string }[];
  onlyWhenGift?: boolean;
  outletMode?: string;
  onlyOnProcess?: string[];
}

const ProductModal = ({
  isDetailsModalOpen,
  product,
  setProducts,
  setDetailsModal,
}: {
  isDetailsModalOpen: boolean;
  product: Product;
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  setDetailsModal: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>("basic");
  const [saving, setSaving] = useState(false);
  const [productState, setProduct] = useState<Product & { itemType?: string }>(
    product as Product & { itemType?: string },
  );
  const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [allPackages, setAllPackages] = useState<PackageLinkOption[]>([]);
  const [packageLinks, setPackageLinks] = useState<ProductPackageLink[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesLoaded, setPackagesLoaded] = useState(false);

  const isInShop = productState.showInShop !== false;

  useEffect(() => {
    if (isDetailsModalOpen) {
      setActiveTab("basic");
      setProduct({
        ...(product as Product & { itemType?: string }),
        productDetails: Array.isArray(product.productDetails)
          ? product.productDetails
          : [],
      });

      // Load packages & current links for this product
      let cancelled = false;
      setPackagesLoading(true);
      setPackagesLoaded(false);
      axios
        .get("/api/inventory/package-bom")
        .then((res) => {
          if (cancelled) return;
          const pkgs: PackageLinkOption[] = Array.isArray(res.data?.data)
            ? res.data.data
            : [];
          setAllPackages(pkgs);
          const initialLinks: ProductPackageLink[] = [];
          for (const pkg of pkgs) {
            const matches = (pkg.inventoryComponents || []).filter(
              (c) => String(c.productId) === String(product._id),
            );
            for (const m of matches) {
              initialLinks.push({
                packageId: pkg._id,
                variantName: m.variantName || "",
                attributeName: m.attributeName || "",
                quantity: Math.max(1, Number(m.quantity) || 1),
                edition: (m.edition as "all" | "ar" | "en") || "all",
                variantSource: m.variantSource === "edition" ? "edition" : "fixed",
                optionMap: Array.isArray(m.optionMap) ? m.optionMap : [],
                onlyWhenGift: m.onlyWhenGift,
                outletMode: m.outletMode,
                onlyOnProcess: m.onlyOnProcess,
              });
            }
          }
          setPackageLinks(initialLinks);
          setPackagesLoaded(true);
        })
        .catch((err) => {
          console.error("Failed to load packages for linking:", err);
        })
        .finally(() => {
          if (!cancelled) setPackagesLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }
  }, [isDetailsModalOpen, product]);

  useEffect(() => {
    if (!isInShop && activeTab === "details") {
      setActiveTab("basic");
    }
  }, [isInShop, activeTab]);

  const fetchSubCategories = async (categoryId: string) => {
    if (!categoryId) {
      setSubCategories([]);
      return;
    }
    try {
      const res = await axios(`/api/subcategories?categoryID=${categoryId}`);
      if (res.status === 200) {
        setSubCategories(res.data.data);
      }
    } catch (err) {
      console.error(err);
      setSubCategories([]);
    }
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await axios("/api/categories?type=product");
        if (res.status === 200) {
          setCategories(res.data.data);
          const categoryId = product.subCategoryID?.categoryID?._id || "";
          if (categoryId) {
            setSelectedCategory(categoryId);
            await fetchSubCategories(categoryId);
          } else {
            setSelectedCategory("");
            setSubCategories([]);
          }
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchCategories();
  }, [product._id]);

  const handleCategoryChange = async (categoryId: string) => {
    setSelectedCategory(categoryId);
    await fetchSubCategories(categoryId);
    setProduct((prev) => ({
      ...prev,
      subCategoryID: {
        _id: "",
        categoryID: {
          _id: "",
          categoryName: "",
          description: "",
          imageURL: "",
        },
        description: "",
        subCategoryName: "",
      },
    }));
  };

  const updateFeild = async (field: string, value: any) => {
    if (field === "subCategoryID") {
      const selectedSubCategory = subCategories.find(
        (sub) => sub._id === value,
      );
      if (selectedSubCategory) {
        setProducts((prevProducts) =>
          prevProducts.map((p) =>
            p._id === product._id ? { ...p, [field]: selectedSubCategory } : p,
          ),
        );
        setProduct((prev) => ({ ...prev, [field]: selectedSubCategory }));
      }
    } else {
      setProducts((prevProducts) =>
        prevProducts.map((p) =>
          p._id === product._id ? { ...p, [field]: value } : p,
        ),
      );
      setProduct((prev) => ({ ...prev, [field]: value }));
    }
  };

  const updateArabicField = (field: string, value: any) => {
    const updated = {
      ...productState,
      translations: {
        ...productState.translations,
        ar: {
          ...productState.translations?.ar,
          [field]: value,
        },
      },
    };
    setProduct(updated);
    setProducts((prev) =>
      prev.map((p) => (p._id === product._id ? updated : p)),
    );
  };

  const updateProduct = async () => {
    setSaving(true);
    try {
      const payload: any = { ...productState };
      if (!payload.subCategoryID || !payload.subCategoryID._id) {
        delete payload.subCategoryID;
      }
      const updatedProduct = await axios.put(
        `/api/products?productID=${product._id}`,
        payload,
      );

      if (packagesLoaded) {
        await axios.patch("/api/inventory/package-bom", {
          productId: product._id,
          links: packageLinks,
        });
      }

      setProducts((prevProducts) =>
        prevProducts.map((p) =>
          p._id === updatedProduct.data?.data?._id
            ? updatedProduct.data.data
            : p,
        ),
      );

      Swal.fire({
        background: "#FFFFF",
        color: "black",
        toast: false,
        iconColor: "#473728",
        position: "bottom-right",
        text: "PRODUCT HAS BEEN UPDATED",
        showConfirmButton: false,
        timer: 2000,
        customClass: {
          popup: "no-rounded-corners small-popup",
        },
      });
      setDetailsModal(false);
    } catch (error) {
      console.error("Error updating product:", error);
      Swal.fire({
        background: "#FFFFF",
        color: "black",
        toast: false,
        iconColor: "#473728",
        position: "bottom-right",
        text: "UPDATE FAILED",
        showConfirmButton: false,
        timer: 2000,
        customClass: {
          popup: "no-rounded-corners small-popup",
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const updateVariant = async (index: number, field: string, value: any) => {
    setProduct((prev) => {
      const updatedVariations = [...prev.variations];
      updatedVariations[index] = {
        ...updatedVariations[index],
        [field]: value,
      };
      return { ...prev, variations: updatedVariations };
    });

    setProducts((prevProducts) =>
      prevProducts.map((p) => {
        if (p._id === product._id) {
          const updatedVariations = [...p.variations];
          updatedVariations[index] = {
            ...updatedVariations[index],
            [field]: value,
          };
          return { ...p, variations: updatedVariations };
        }
        return p;
      }),
    );
  };

  const deleteVariant = (index: number) => {
    setProduct((prev) => {
      const updatedVariations = prev.variations.filter((_, i) => i !== index);
      return { ...prev, variations: updatedVariations };
    });

    setProducts((prevProducts) =>
      prevProducts.map((p) => {
        if (p._id === product._id) {
          const updatedVariations = p.variations.filter((_, i) => i !== index);
          return { ...p, variations: updatedVariations };
        }
        return p;
      }),
    );
  };

  const tabs: { key: ModalTab; label: string }[] = [
    { key: "basic", label: "Basic Info" },
    { key: "pricing", label: "Pricing" },
    {
      key: "variants",
      label: "Stock & Images",
    },
    {
      key: "packages",
      label: `Linked Packages (${packageLinks.length})`,
    },
    ...(isInShop ? [{ key: "details" as ModalTab, label: "Details (EN / AR)" }] : []),
  ];

  if (!isDetailsModalOpen) return null;

  return (
    <div
      onClick={() => setDetailsModal(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 lg:pl-72.5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] max-h-[760px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-left text-gray-700 shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-gray-900">
              Edit Product: {productState.title || "Untitled"}
            </h2>
            <p className="text-xs text-gray-500">
              ID: {product._id} •{" "}
              {isInShop ? "In Shop" : "Component Only"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDetailsModal(false)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-gray-200 bg-gray-50 px-6 py-2.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "bg-white text-gray-700 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* TAB 1: BASIC INFO */}
          {activeTab === "basic" && (
            <div className="space-y-4">
              {/* Visibility & Type Strip */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 md:grid-cols-12 md:items-center">
                <div className="md:col-span-6">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={isInShop}
                      onChange={(e) =>
                        updateFeild("showInShop", e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4"
                    />
                    <div>
                      <span className="block text-sm font-semibold text-gray-900">
                        Show in Shop
                      </span>
                      <span className="block text-xs text-gray-500">
                        Uncheck if only consumed inside packages/bundles
                      </span>
                    </div>
                  </label>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Item Type
                  </label>
                  <select
                    value={productState.itemType || "product"}
                    onChange={(e) => updateFeild("itemType", e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800"
                  >
                    <option value="product">Shop Product</option>
                    <option value="packaging">Packaging (Box / Bag)</option>
                    <option value="planner">Planner</option>
                    <option value="gift_card">Gift Card / Insert</option>
                    <option value="addon">Add-on</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productState.order ?? 0}
                    onChange={(e) =>
                      updateFeild("order", Number(e.target.value) || 0)
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Titles */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Title (English)
                  </label>
                  <input
                    type="text"
                    value={productState.title}
                    onChange={(e) => updateFeild("title", e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-semibold text-gray-700">
                    <span>Arabic Title</span>
                    <span className="font-normal text-primary">
                      عنوان المنتج بالعربية
                    </span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={productState.translations?.ar?.title || ""}
                    onChange={(e) => updateArabicField("title", e.target.value)}
                    className="w-full rounded-lg border border-amber-200 bg-amber-50/30 px-3 py-2 text-right text-sm"
                    placeholder="عنوان المنتج باللغة العربية"
                  />
                </div>
              </div>

              {/* Shop-only fields */}
              {isInShop && (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Description (English)
                      </label>
                      <textarea
                        value={productState.description}
                        onChange={(e) =>
                          updateFeild("description", e.target.value)
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        rows={3}
                      />
                    </div>
                    <div>
                      <label className="mb-1 flex items-center justify-between text-xs font-semibold text-gray-700">
                        <span>Arabic Description</span>
                        <span className="font-normal text-primary">
                          وصف المنتج بالعربية
                        </span>
                      </label>
                      <textarea
                        dir="rtl"
                        value={productState.translations?.ar?.description || ""}
                        onChange={(e) =>
                          updateArabicField("description", e.target.value)
                        }
                        className="w-full rounded-lg border border-amber-200 bg-amber-50/30 px-3 py-2 text-right text-sm"
                        rows={3}
                        placeholder="وصف المنتج باللغة العربية"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Category
                      </label>
                      <select
                        value={selectedCategory}
                        onChange={(e) => handleCategoryChange(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select a category</option>
                        {categories.map((category) => (
                          <option key={category._id} value={category._id}>
                            {category.categoryName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Subcategory
                      </label>
                      <select
                        value={productState.subCategoryID?._id || ""}
                        onChange={(e) =>
                          updateFeild("subCategoryID", e.target.value)
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:bg-gray-100"
                        disabled={!selectedCategory}
                      >
                        <option value="">
                          {selectedCategory
                            ? "Select a subcategory"
                            : "Select a category first"}
                        </option>
                        {subCategories.map((subCategory) => (
                          <option key={subCategory._id} value={subCategory._id}>
                            {subCategory.subCategoryName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={Boolean(productState.featured)}
                      onChange={(e) =>
                        updateFeild("featured", e.target.checked)
                      }
                      className="h-4 w-4"
                    />
                    <span>Featured product in shop</span>
                  </label>
                </>
              )}
            </div>
          )}

          {/* TAB 2: PRICING */}
          {activeTab === "pricing" && (
            <div className="space-y-4">
              {!isInShop && (
                <div className="rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-xs text-purple-800">
                  This item is set to <strong>Component Only</strong>. Pricing
                  is optional and can stay at 0 LE.
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Price (LE)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productState.price?.local ?? 0}
                    onChange={(e) => {
                      const newPrice = {
                        ...productState.price,
                        local: parseFloat(e.target.value) || 0,
                      };
                      updateFeild("price", newPrice);
                    }}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>

                {isInShop && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Compare Price (LE)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={productState.comparedPrice || ""}
                      onChange={(e) => {
                        updateFeild(
                          "comparedPrice",
                          parseFloat(e.target.value) || 0,
                        );
                      }}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: STOCK & IMAGES */}
          {activeTab === "variants" && (
            <ProductStockEditor
              product={productState}
              variations={productState.variations || []}
              onChangeVariations={(next) => updateFeild("variations", next)}
              updateVariant={updateVariant}
              deleteVariant={deleteVariant}
            />
          )}

          {/* TAB 4: LINKED PACKAGES */}
          {activeTab === "packages" && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Link Product to Packages
                </h3>
                <p className="text-xs text-gray-500">
                  Select which packages include this product. When a customer buys a
                  linked package, this product&apos;s stock will be automatically deducted.
                </p>
              </div>

              {packagesLoading ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 text-center text-xs text-gray-500">
                  Loading packages...
                </div>
              ) : allPackages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-xs text-gray-500">
                  No packages found.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(() => {
                    const skuOptions = (productState.variations || []).flatMap((v) =>
                      (v.attributes || []).map((a) => ({
                        variantName: v.name || "",
                        attributeName: a.name || "",
                        stock: a.stock ?? 0,
                      })),
                    );
                    const defaultSku = skuOptions[0] || {
                      variantName: "",
                      attributeName: "",
                      stock: 0,
                    };
                    const guessMap = () => {
                      const find = (re: RegExp) =>
                        skuOptions.find(
                          (o) => re.test(o.attributeName) || re.test(o.variantName),
                        );
                      const ar = find(/arab|عرب|\bar\b/i);
                      const en = find(/eng|انجليز|إنجليز|\ben\b/i);
                      return [
                        ar && { value: "ar", variantName: ar.variantName, attributeName: ar.attributeName },
                        en && { value: "en", variantName: en.variantName, attributeName: en.attributeName },
                      ].filter(Boolean) as { value: string; variantName?: string; attributeName: string }[];
                    };
                    const updateLink = (pkgId: string, patch: Partial<ProductPackageLink>) =>
                      setPackageLinks((prev) =>
                        prev.map((l) => (l.packageId === pkgId ? { ...l, ...patch } : l)),
                      );

                    return allPackages.map((pkg) => {
                      const link = packageLinks.find((l) => l.packageId === pkg._id);
                      const isLinked = Boolean(link);

                      return (
                        <div
                          key={pkg._id}
                          className={`rounded-xl border p-3.5 transition ${
                            isLinked
                              ? "border-primary/40 bg-primary/5"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isLinked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    const autoMap = skuOptions.length > 1 ? guessMap() : [];
                                    setPackageLinks((prev) => [
                                      ...prev,
                                      {
                                        packageId: pkg._id,
                                        variantName: defaultSku.variantName,
                                        attributeName: defaultSku.attributeName,
                                        quantity: 1,
                                        edition: "all",
                                        variantSource: autoMap.length > 0 ? "edition" : "fixed",
                                        optionMap: autoMap,
                                      },
                                    ]);
                                  } else {
                                    setPackageLinks((prev) =>
                                      prev.filter((l) => l.packageId !== pkg._id),
                                    );
                                  }
                                }}
                                className="h-4 w-4"
                              />
                              <span className="text-sm font-semibold text-gray-900">
                                {pkg.name}
                              </span>
                              {pkg.tier && (
                                <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] uppercase text-gray-600">
                                  {pkg.tier}
                                </span>
                              )}
                            </label>
                          </div>

                          {isLinked && link && (
                            <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-primary/15 pt-3 sm:grid-cols-12">
                              <div className="sm:col-span-12">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Version deducted
                                </label>
                                <select
                                  value={link.variantSource}
                                  disabled={skuOptions.length <= 1 && link.variantSource !== "edition"}
                                  onChange={(e) => {
                                    if (e.target.value === "edition") {
                                      updateLink(pkg._id, {
                                        variantSource: "edition",
                                        edition: "all",
                                        optionMap: link.optionMap.length > 0 ? link.optionMap : guessMap(),
                                      });
                                    } else {
                                      updateLink(pkg._id, { variantSource: "fixed" });
                                    }
                                  }}
                                  className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-gray-100 sm:w-auto"
                                >
                                  <option value="fixed">Always the selected version</option>
                                  <option value="edition">Follow customer&apos;s edition (AR / EN)</option>
                                </select>
                              </div>

                              {link.variantSource === "edition" ? (
                                <>
                                  {([
                                    { val: "ar", label: "Arabic order (ar) →" },
                                    { val: "en", label: "English order (en) →" },
                                  ] as const).map(({ val, label }) => {
                                    const m = link.optionMap.find((x) => x.value === val);
                                    return (
                                      <div key={val} className="sm:col-span-5">
                                        <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                          {label}
                                        </label>
                                        <select
                                          value={m ? `${m.variantName || ""}::${m.attributeName}` : ""}
                                          onChange={(e) => {
                                            const [vName, aName] = e.target.value.split("::");
                                            const others = link.optionMap.filter((x) => x.value !== val);
                                            updateLink(pkg._id, {
                                              optionMap: aName
                                                ? [...others, { value: val, variantName: vName, attributeName: aName }]
                                                : others,
                                            });
                                          }}
                                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${m ? "border-gray-300 bg-white" : "border-amber-400 bg-amber-50"}`}
                                        >
                                          <option value="">Not mapped (uses fallback)</option>
                                          {skuOptions.map((opt) => (
                                            <option
                                              key={`${opt.variantName}::${opt.attributeName}`}
                                              value={`${opt.variantName}::${opt.attributeName}`}
                                            >
                                              {opt.variantName ? `${opt.variantName} / ${opt.attributeName}` : opt.attributeName}{" "}
                                              (Stock: {opt.stock})
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    );
                                  })}
                                  <div className="sm:col-span-2">
                                    <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                      Qty
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      value={link.quantity}
                                      onChange={(e) =>
                                        updateLink(pkg._id, {
                                          quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                </>
                              ) : (
                              <>
                              <div className="sm:col-span-6">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Version / Option
                                </label>
                                <select
                                  value={`${link.variantName}::${link.attributeName}`}
                                  onChange={(e) => {
                                    const [vName, aName] = e.target.value.split("::");
                                    setPackageLinks((prev) =>
                                      prev.map((l) =>
                                        l.packageId === pkg._id
                                          ? {
                                              ...l,
                                              variantName: vName,
                                              attributeName: aName,
                                            }
                                          : l,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                                >
                                  {skuOptions.map((opt) => (
                                    <option
                                      key={`${opt.variantName}::${opt.attributeName}`}
                                      value={`${opt.variantName}::${opt.attributeName}`}
                                    >
                                      {opt.variantName
                                        ? `${opt.variantName} / ${opt.attributeName}`
                                        : opt.attributeName}{" "}
                                      (Stock: {opt.stock})
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-2">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Qty
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  value={link.quantity}
                                  onChange={(e) => {
                                    const q = Math.max(
                                      1,
                                      Math.floor(Number(e.target.value) || 1),
                                    );
                                    setPackageLinks((prev) =>
                                      prev.map((l) =>
                                        l.packageId === pkg._id
                                          ? { ...l, quantity: q }
                                          : l,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                                />
                              </div>

                              <div className="sm:col-span-4">
                                <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                                  Edition
                                </label>
                                <select
                                  value={link.edition}
                                  onChange={(e) => {
                                    const ed = e.target.value as "all" | "ar" | "en";
                                    setPackageLinks((prev) =>
                                      prev.map((l) =>
                                        l.packageId === pkg._id
                                          ? { ...l, edition: ed }
                                          : l,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                                >
                                  <option value="all">All Editions</option>
                                  <option value="ar">Arabic Only (ar)</option>
                                  <option value="en">English Only (en)</option>
                                </select>
                              </div>
                              </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: DETAILS (EN / AR) */}
          {activeTab === "details" && isInShop && (
            <div className="space-y-4">
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
                <label className="mb-2 block text-xs font-bold uppercase text-gray-700">
                  Product Details (English)
                </label>
                {!productState.productDetails ||
                productState.productDetails.length === 0 ? (
                  <p className="mb-2 text-xs italic text-gray-400">
                    No product details added yet.
                  </p>
                ) : (
                  productState.productDetails.map((detail, index) => (
                    <div key={index} className="mb-2 flex items-center gap-2">
                      <input
                        type="text"
                        value={detail}
                        onChange={(e) => {
                          const newDetails = [
                            ...(productState.productDetails || []),
                          ];
                          newDetails[index] = e.target.value;
                          updateFeild("productDetails", newDetails);
                        }}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                        placeholder="e.g. 100% Cotton Canvas"
                      />
                      <button
                        type="button"
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        onClick={() => {
                          const newDetails = (
                            productState.productDetails || []
                          ).filter((_, i) => i !== index);
                          updateFeild("productDetails", newDetails);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateFeild("productDetails", [
                      ...(productState.productDetails || []),
                      "",
                    ])
                  }
                  className="mt-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  + Add Detail (English)
                </button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/20 p-4">
                <label className="mb-2 flex items-center justify-between text-xs font-bold uppercase text-gray-700">
                  <span>Arabic Product Details</span>
                  <span className="font-normal text-primary">
                    تفاصيل المنتج بالعربية
                  </span>
                </label>
                {(productState.translations?.ar?.productDetails || []).map(
                  (detail, index) => (
                    <div key={index} className="mb-2 flex items-center gap-2">
                      <input
                        type="text"
                        dir="rtl"
                        value={detail}
                        onChange={(e) => {
                          const newDetails = [
                            ...(productState.translations?.ar?.productDetails ||
                              []),
                          ];
                          newDetails[index] = e.target.value;
                          updateArabicField("productDetails", newDetails);
                        }}
                        className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-right text-sm"
                        placeholder="تفصيل باللغة العربية"
                      />
                      <button
                        type="button"
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        onClick={() => {
                          const newDetails = (
                            productState.translations?.ar?.productDetails || []
                          ).filter((_, i) => i !== index);
                          updateArabicField("productDetails", newDetails);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ),
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateArabicField("productDetails", [
                      ...(productState.translations?.ar?.productDetails || []),
                      "",
                    ])
                  }
                  className="mt-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-amber-50"
                >
                  + Add Arabic Detail / إضافة تفصيل بالعربية
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50 px-6 py-3.5">
          <div>
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Delete Product
            </button>
            <DeleteProductModal
              setBigModal={setDetailsModal}
              productID={product._id}
              isModalOpen={isDeleteModalOpen}
              setModalOpen={setDeleteModalOpen}
              setProducts={setProducts}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDetailsModal(false)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={updateProduct}
              className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductModal;
