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

type ModalTab = "basic" | "pricing" | "variants" | "details";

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
