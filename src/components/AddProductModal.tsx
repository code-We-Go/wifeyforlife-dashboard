"use client";

import {
  AddProductType,
  Category,
  SubCategory,
} from "@/interfaces/interfaces";
import axios from "axios";
import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import ProductStockEditor from "./ProductStockEditor";

type ModalTab = "basic" | "pricing" | "variants" | "details";

const INITIAL_PRODUCT_STATE: AddProductType & { itemType?: string } = {
  title: "",
  description: "",
  price: { local: 0, global: 0 },
  comparedPrice: 0,
  variations: [],
  subCategoryID: {
    _id: "",
    categoryID: {} as Category,
    description: "",
    subCategoryName: "",
  },
  season: "all",
  productDimensions: [],
  productDetails: [],
  productCare: [],
  featured: false,
  showInShop: true,
  itemType: "product",
  ratings: 0,
  order: 0,
};

const AddProductModal = ({
  isModalOpen,
  setModalOpen,
  fetchProducts,
}: {
  isModalOpen: boolean;
  setModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  fetchProducts: () => Promise<void>;
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>("basic");
  const [submitting, setSubmitting] = useState(false);
  const [productState, setProduct] = useState<
    AddProductType & { itemType?: string }
  >(INITIAL_PRODUCT_STATE);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);

  const isInShop = productState.showInShop !== false;

  const updateVariant = async (index: number, field: string, value: any) => {
    setProduct((prev) => {
      const updatedVariations = [...prev.variations];
      updatedVariations[index] = {
        ...updatedVariations[index],
        [field]: value,
      };
      return { ...prev, variations: updatedVariations };
    });
  };

  useEffect(() => {
    if (isModalOpen) {
      setActiveTab("basic");
      setErrors({});
      if (productState.variations.length === 0) {
        setProduct((prev) => ({
          ...prev,
          variations: [
            {
              name: "Default",
              attributeName: "Option",
              price: 0,
              stock: 0,
              images: [],
              mobImages: [],
              attributes: [
                {
                  name: "Standard",
                  stock: 0,
                  price: 0,
                },
              ],
            },
          ],
        }));
      }
    }
  }, [isModalOpen]);

  // If user switches off Show in Shop while on Details tab, return to Basic Info
  useEffect(() => {
    if (!isInShop && activeTab === "details") {
      setActiveTab("basic");
    }
  }, [isInShop, activeTab]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await axios("/api/categories?type=product");
        if (res.status === 200) {
          setCategories(res.data.data);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchCategories();
  }, []);

  const fetchSubCategories = async (categoryId: string) => {
    try {
      const res = await axios(`/api/subcategories?categoryID=${categoryId}`);
      if (res.status === 200) {
        setSubCategories(res.data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCategoryChange = async (categoryId: string) => {
    setSelectedCategory(categoryId);
    await fetchSubCategories(categoryId);
    setProduct((prev) => ({ ...prev, subCategoryID: {} as SubCategory }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!productState.title.trim()) newErrors.title = "Title is required";
    if (isInShop && !productState.description.trim())
      newErrors.description = "Description is required";
    if (isInShop && (Number(productState.price.local) || 0) <= 0)
      newErrors.localPrice = "Local price must be greater than 0";
    if (productState.variations.length === 0)
      newErrors.variations = "At least one variation is required";
    if (isInShop && !productState.subCategoryID?._id)
      newErrors.subCategory = "Subcategory is required";

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      if (newErrors.title || newErrors.description || newErrors.subCategory) {
        setActiveTab("basic");
      } else if (newErrors.localPrice) {
        setActiveTab("pricing");
      } else if (newErrors.variations) {
        setActiveTab("variants");
      }
      return false;
    }
    return true;
  };

  const addProduct = async () => {
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload: any = { ...productState };
      if (!payload.subCategoryID || !payload.subCategoryID._id) {
        delete payload.subCategoryID;
      }
      const res = await axios.post("/api/products", payload);
      if (res.status === 200) {
        Swal.fire({
          background: "#FFFFF",
          color: "black",
          toast: false,
          iconColor: "#473728",
          position: "bottom-right",
          text: "PRODUCT HAS BEEN ADDED",
          showConfirmButton: false,
          timer: 2000,
          customClass: {
            popup: "no-rounded-corners small-popup",
          },
        });
        setProduct(INITIAL_PRODUCT_STATE);
        setSelectedCategory("");
        setSubCategories([]);
        await fetchProducts();
        setModalOpen(false);
      }
    } catch (error) {
      console.error("Error adding product:", error);
      Swal.fire({
        background: "#FFFFF",
        color: "black",
        toast: false,
        iconColor: "#473728",
        position: "bottom-right",
        text: "ERROR! Product could not be added.",
        showConfirmButton: false,
        timer: 2000,
        customClass: {
          popup: "no-rounded-corners small-popup",
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updateField = (field: string, value: any) => {
    setProduct((prev) => ({ ...prev, [field]: value }));
  };

  const updateArabicField = (field: string, value: any) => {
    setProduct((prev) => ({
      ...prev,
      translations: {
        ...prev.translations,
        ar: {
          ...prev.translations?.ar,
          [field]: value,
        },
      },
    }));
  };

  const addNewVariant = () => {
    updateField("variations", [
      ...productState.variations,
      {
        name: "",
        attributeName: "",
        attributes: [],
        images: [],
        mobImages: [],
        price: 0,
      },
    ]);
  };

  const deleteVariant = (index: number) => {
    const updatedVariations = productState.variations.filter(
      (_, i) => i !== index,
    );
    setProduct((prev) => ({ ...prev, variations: updatedVariations }));
  };

  const tabs: { key: ModalTab; label: string; hasError?: boolean }[] = [
    {
      key: "basic",
      label: "Basic Info",
      hasError: Boolean(
        errors.title || errors.description || errors.subCategory,
      ),
    },
    {
      key: "pricing",
      label: "Pricing",
      hasError: Boolean(errors.localPrice),
    },
    {
      key: "variants",
      label: "Stock & Images",
      hasError: Boolean(errors.variations),
    },
    ...(isInShop ? [{ key: "details" as ModalTab, label: "Details (EN / AR)" }] : []),
  ];

  if (!isModalOpen) return null;

  return (
    <div
      onClick={() => setModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 lg:pl-72.5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] max-h-[760px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-left shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Add New Product</h2>
            <p className="text-xs text-gray-500">
              {isInShop
                ? "Shop product — visible to customers"
                : "Component-only item — hidden from shop, tracked in inventory"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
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
                {tab.hasError && (
                  <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-red-500" />
                )}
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
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updateField("showInShop", checked);
                        if (!checked && productState.itemType === "product") {
                          updateField("itemType", "packaging");
                        } else if (checked && !productState.itemType) {
                          updateField("itemType", "product");
                        }
                      }}
                      className="mt-0.5 h-4 w-4"
                    />
                    <div>
                      <span className="block text-sm font-semibold text-gray-900">
                        Show in Shop
                      </span>
                      <span className="block text-xs text-gray-500">
                        Uncheck for component-only items (boxes, planners, cards)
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
                    onChange={(e) => updateField("itemType", e.target.value)}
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
                      updateField("order", Number(e.target.value) || 0)
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Titles */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Title (English) *
                  </label>
                  <input
                    type="text"
                    value={productState.title}
                    onChange={(e) => updateField("title", e.target.value)}
                    placeholder="e.g. Gehaz Bestie Planner"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  {errors.title && (
                    <p className="mt-1 text-xs text-red-600">{errors.title}</p>
                  )}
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
                        Description (English) *
                      </label>
                      <textarea
                        value={productState.description}
                        onChange={(e) =>
                          updateField("description", e.target.value)
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        rows={3}
                      />
                      {errors.description && (
                        <p className="mt-1 text-xs text-red-600">
                          {errors.description}
                        </p>
                      )}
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
                        Category *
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
                        Subcategory *
                      </label>
                      <select
                        value={
                          typeof productState.subCategoryID === "string"
                            ? productState.subCategoryID
                            : productState.subCategoryID?._id || ""
                        }
                        onChange={(e) => {
                          const found = subCategories.find(
                            (s) => s._id === e.target.value,
                          );
                          updateField(
                            "subCategoryID",
                            found || ({ _id: e.target.value } as SubCategory),
                          );
                        }}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:bg-gray-100"
                        disabled={!selectedCategory}
                      >
                        <option value="">Select a subcategory</option>
                        {subCategories.map((subCategory) => (
                          <option key={subCategory._id} value={subCategory._id}>
                            {subCategory.subCategoryName}
                          </option>
                        ))}
                      </select>
                      {errors.subCategory && (
                        <p className="mt-1 text-xs text-red-600">
                          {errors.subCategory}
                        </p>
                      )}
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={productState.featured}
                      onChange={(e) =>
                        updateField("featured", e.target.checked)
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
                    Price (LE) {isInShop ? "*" : "(optional)"}
                    <span className="ml-1 font-normal text-gray-400">
                      (shown on product card)
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productState.price.local}
                    onChange={(e) =>
                      updateField("price", {
                        ...productState.price,
                        local: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  {errors.localPrice && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.localPrice}
                    </p>
                  )}
                </div>

                {isInShop && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Compare Price (LE)
                      <span className="ml-1 font-normal text-gray-400">
                        (original price before discount)
                      </span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={productState.comparedPrice}
                      onChange={(e) =>
                        updateField(
                          "comparedPrice",
                          parseFloat(e.target.value) || 0,
                        )
                      }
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
              product={{ ...productState, _id: "" }}
              variations={productState.variations}
              onChangeVariations={(next) => updateField("variations", next)}
              updateVariant={updateVariant}
              deleteVariant={deleteVariant}
              error={errors.variations}
            />
          )}

          {/* TAB 4: DETAILS (EN / AR) */}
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
                          updateField("productDetails", newDetails);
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
                          updateField("productDetails", newDetails);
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
                    updateField("productDetails", [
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
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-3.5">
          <button
            type="button"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            onClick={() => setModalOpen(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            onClick={addProduct}
          >
            {submitting ? "Adding..." : "Add Product"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddProductModal;
