"use client";

import {
  AddProductType,
  Category,
  Product,
  SubCategory,
} from "@/interfaces/interfaces";
import axios from "axios";
import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import Image from "next/image";
import ProductVariant from "./ProductVariant";
import CheckboxOne from "./Checkboxes/CheckboxOne";

const AddProductModal = ({
  isModalOpen,
  setModalOpen,
  fetchProducts,
}: {
  isModalOpen: boolean;
  setModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  fetchProducts: () => Promise<void>;
}) => {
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
  // testtest test
  const [productState, setProduct] = useState<AddProductType>({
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
    ratings: 0,
    order: 0,
  });

  const [errors, setErrors] = useState<any>({}); // For validation errors
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);

  // Validation function
  const validate = () => {
    const newErrors: any = {};
    const isInShop = productState.showInShop !== false;
    if (!productState.title) newErrors.title = "Title is required";
    if (isInShop && !productState.description)
      newErrors.description = "Description is required";
    if (isInShop && productState.price.local <= 0)
      newErrors.localPrice = "Local price must be greater than 0";
    if (productState.variations.length === 0)
      newErrors.variations = "At least one variation is required";
    if (isInShop && !productState.subCategoryID?._id)
      newErrors.subCategory = "Subcategory is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  useEffect(() => {
    if (isModalOpen && productState.variations.length === 0) {
      setProduct((prev) => ({
        ...prev,
        variations: [
          {
            name: "",
            attributeName: "",
            price: 0,
            stock: 0,
            images: [],
            mobImages: [],
            attributes: [
              {
                name: "",
                stock: 0,
                price: 0,
              },
            ],
          },
        ],
      }));
    }
  }, [isModalOpen]);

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
    // Reset subcategory when category changes
    setProduct((prev) => ({ ...prev, subCategoryID: {} as SubCategory }));
  };

  // Create Product Function
  const addProduct = async () => {
    if (!validate()) return; // If validation fails, do not submit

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
        await fetchProducts();
        setModalOpen(false); // Close modal on success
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
    }
  };

  // Update product fields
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

  // Update the variant structure when adding a new variant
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

  // Add this function to handle variant deletion
  const deleteVariant = (index: number) => {
    const updatedVariations = productState.variations.filter(
      (_, i) => i !== index,
    );
    setProduct((prev) => ({ ...prev, variations: updatedVariations }));
  };

  return (
    isModalOpen && (
      <div
        onClick={() => setModalOpen(false)}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 lg:pl-72.5"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-h-[90vh] w-[90%] overflow-y-scroll bg-white p-6 text-center shadow-lg max-lg:mt-16"
        >
          <h2 className="mb-4 text-lg font-bold">ADD PRODUCT</h2>

          {/* Product Info */}
          <div className="space-y-2 text-left">
            {/* Title Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold">Title (English):</label>
                <input
                  type="text"
                  value={productState.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  className="w-full border p-2 rounded"
                />
                {errors.title && (
                  <p className="text-sm text-red-500">{errors.title}</p>
                )}
              </div>
              <div>
                <label className="block font-semibold flex items-center justify-between">
                  <span>Arabic Title:</span>
                  <span className="text-xs text-primary font-normal">عنوان المنتج بالعربية</span>
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={productState.translations?.ar?.title || ""}
                  onChange={(e) => updateArabicField("title", e.target.value)}
                  className="w-full border border-amber-200 bg-amber-50/30 p-2 rounded text-right"
                  placeholder="عنوان المنتج باللغة العربية"
                />
              </div>
            </div>

            {/* Description Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold">Description (English):</label>
                <textarea
                  value={productState.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  className="w-full border p-2 rounded"
                  rows={3}
                />
                {errors.description && (
                  <p className="text-sm text-red-500">{errors.description}</p>
                )}
              </div>
              <div>
                <label className="block font-semibold flex items-center justify-between">
                  <span>Arabic Description:</span>
                  <span className="text-xs text-primary font-normal">وصف المنتج بالعربية</span>
                </label>
                <textarea
                  dir="rtl"
                  value={productState.translations?.ar?.description || ""}
                  onChange={(e) => updateArabicField("description", e.target.value)}
                  className="w-full border border-amber-200 bg-amber-50/30 p-2 rounded text-right"
                  rows={3}
                  placeholder="وصف المنتج باللغة العربية"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <div>
                <label className="block font-semibold">Featured:</label>
                <input
                  type="checkbox"
                  checked={productState.featured}
                  onChange={(e) => updateField("featured", e.target.checked)}
                  className="border p-2"
                />
                {errors.featured && (
                  <p className="text-sm text-red-500">{errors.featured}</p>
                )}
              </div>

              <div>
                <label className="block font-semibold">
                  Show alone in Shop:
                </label>
                <label className="mt-1 inline-flex items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={productState.showInShop !== false}
                    onChange={(e) =>
                      updateField("showInShop", e.target.checked)
                    }
                    className="border p-2"
                  />
                  <span>
                    Uncheck for component-only items (e.g. Box, Gift Card) used
                    inside packages/bundles
                  </span>
                </label>
              </div>

              {/* Order */}
              <div className="w-40">
                <label className="block font-semibold">Order:</label>
                <input
                  type="number"
                  value={productState.order ?? 0}
                  onChange={(e) => updateField("order", Number(e.target.value))}
                  className="w-full border p-2"
                  min={0}
                />
              </div>
            </div>

            {/* Category and Subcategory */}
            <div className="flex gap-10">
              <div className="w-1/2">
                <label className="block font-semibold">Category:</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full border p-2"
                >
                  <option value="">Select a category</option>
                  {categories.map((category, index) => (
                    <option key={index} value={category._id}>
                      {category.categoryName}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="text-sm text-red-500">{errors.category}</p>
                )}
              </div>

              <div className="w-1/2">
                <label className="block font-semibold">Subcategory:</label>
                <select
                  value={productState.subCategoryID._id}
                  onChange={(e) => updateField("subCategoryID", e.target.value)}
                  className="w-full border p-2"
                  disabled={!selectedCategory}
                >
                  <option value="">Select a subcategory</option>
                  {subCategories.map((subCategory, index) => (
                    <option key={index} value={subCategory._id}>
                      {subCategory.subCategoryName}
                    </option>
                  ))}
                </select>
                {errors.subCategory && (
                  <p className="text-sm text-red-500">{errors.subCategory}</p>
                )}
              </div>
            </div>

            {/* collections */}
            {/* <div>
              <label className="block font-semibold">Season:</label>
              <div className="flex gap-4">
                <div className="flex gap-2">
                  <label className="block font-semibold">Summer</label>
                  <input
                    type="radio"
                    name="season"
                    value="summer"
                    checked={productState.season === "summer"}
                    onChange={(e) => updateField("season", e.target.value)}
                  ></input>
                </div>
                <div className="flex gap-2">
                  <label className="block font-semibold">Winter</label>
                  <input
                    type="radio"
                    name="season"
                    checked={productState.season === "winter"}
                    value="winter"
                    onChange={(e) => updateField("season", e.target.value)}
                  ></input>
                </div>
                <div className="flex gap-2">
                  <label className="block font-semibold">All</label>
                  <input
                    type="radio"
                    name="season"
                    checked={productState.season === "all"}
                    value="all"
                    onChange={(e) => updateField("season", e.target.value)}
                  ></input>
                </div>
              </div>

              {errors.collection && (
                <p className="text-sm text-red-500">{errors.collection}</p>
              )}
            </div> */}

            {/* Price */}
            <div className="flex gap-10">
              <div className="w-1/2">
                <label className="block font-semibold">
                  Price :{" "}
                  <span className="text-sm font-normal text-gray-400">
                    appears only on product card{" "}
                  </span>
                </label>
                <input
                  type="number"
                  value={productState.price.local}
                  onChange={(e) =>
                    updateField("price", {
                      ...productState.price,
                      local: parseFloat(e.target.value),
                    })
                  }
                  className="w-full border p-2"
                />
                {errors.localPrice && (
                  <p className="text-sm text-red-500">{errors.localPrice}</p>
                )}
              </div>

              {/* Compare Price */}
              <div className="w-1/2">
                <label className="block font-semibold">Compare Price:</label>
                <input
                  type="number"
                  value={productState.comparedPrice}
                  onChange={(e) =>
                    updateField("comparedPrice", parseFloat(e.target.value))
                  }
                  className="w-full border p-2"
                />
              </div>
            </div>

            {/* Product Variants */}
            <div>
              <label className="block font-semibold">Product Variants:</label>
              {productState.variations.map((variant, index) => (
                <ProductVariant
                  key={index}
                  index={index}
                  product={{ ...productState, _id: "" }}
                  variant={variant}
                  updateVariant={updateVariant}
                  onVariantChange={updateVariant}
                  onDeleteVariant={deleteVariant}
                />
              ))}
              {errors.variations && (
                <p className="text-sm text-red-500">{errors.variations}</p>
              )}
              <button
                onClick={addNewVariant}
                className="px-4 py-2 text-accent underline"
              >
                Add Variant
              </button>
            </div>
            {/* Product Details */}
            <div className="p-4 border border-gray-200 bg-gray-50/50 rounded-lg">
              <label className="block font-semibold mb-2">Product Details (English):</label>
              {(!productState.productDetails || productState.productDetails.length === 0) ? (
                <p className="text-sm text-gray-400 italic mb-2">No product details added yet.</p>
              ) : (
                (productState.productDetails || []).map((detail, index) => (
                  <div key={index} className="mb-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={detail}
                      onChange={(e) => {
                        const newDetails = [...(productState.productDetails || [])];
                        newDetails[index] = e.target.value;
                        updateField("productDetails", newDetails);
                      }}
                      className="w-full border p-2 rounded bg-white text-sm"
                      placeholder="e.g. 100% Cotton Canvas"
                    />
                    <span
                      className="cursor-pointer text-red-500 font-bold px-1"
                      onClick={() => {
                        const newDetails = (productState.productDetails || []).filter(
                          (_, i) => i !== index,
                        );
                        updateField("productDetails", newDetails);
                      }}
                    >
                      &#10006;
                    </span>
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
                className="px-4 py-2 text-secondary underline text-sm font-medium"
              >
                + Add Detail (English)
              </button>
            </div>

            {/* Arabic Product Details */}
            <div className="mt-4 p-4 border border-amber-200 bg-amber-50/20 rounded-lg">
              <label className="block font-semibold mb-2 flex items-center justify-between">
                <span>Arabic Product Details:</span>
                <span className="text-xs text-primary font-normal">تفاصيل المنتج بالعربية</span>
              </label>
              {(productState.translations?.ar?.productDetails || []).map((detail, index) => (
                <div key={index} className="mb-2 flex items-center gap-2">
                  <input
                    type="text"
                    dir="rtl"
                    value={detail}
                    onChange={(e) => {
                      const newDetails = [...(productState.translations?.ar?.productDetails || [])];
                      newDetails[index] = e.target.value;
                      updateArabicField("productDetails", newDetails);
                    }}
                    className="w-full border border-amber-200 bg-white p-2 text-right rounded"
                    placeholder="تفصيل باللغة العربية"
                  />
                  <span
                    className="cursor-pointer text-red-500 font-bold px-1"
                    onClick={() => {
                      const newDetails = (productState.translations?.ar?.productDetails || []).filter(
                        (_, i) => i !== index,
                      );
                      updateArabicField("productDetails", newDetails);
                    }}
                  >
                    &#10006;
                  </span>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateArabicField("productDetails", [
                    ...(productState.translations?.ar?.productDetails || []),
                    "",
                  ])
                }
                className="px-4 py-2 text-secondary underline text-sm"
              >
                + Add Arabic Detail / إضافة تفصيل بالعربية
              </button>
            </div>

            {/* Product Care */}
            {/* <div>
  <label className="block font-semibold">Product Care:</label>
  {productState.productCare.map((care, index) => (
    <div key={index} className="flex items-center gap-2 mb-2">
      <input
        type="text"
        value={care}
        onChange={(e) => {
          const newCare = [...productState.productCare];
          newCare[index] = e.target.value;
          updateField("productCare", newCare);
        }}
        className="border p-2 w-full"
      />
      <span 
        className="cursor-pointer text-red-500" 
        onClick={() => {
          const newCare = productState.productCare.filter((_, i) => i !== index);
          updateField("productCare", newCare);
        }}
      >
        &#10006;
      </span>
    </div>
  ))}
  <button 
    onClick={() => updateField("productCare", [...productState.productCare, ""])} 
    className="underline text-primary px-4 py-2"
  >
    Add More
  </button>
</div> */}
          </div>

          {/* Buttons */}
          <div className="mt-6 flex justify-around">
            <button
              className="rounded-2xl border-[1px] bg-secondary px-4 py-2 text-creamey"
              onClick={addProduct}
            >
              Add Product
            </button>
            <button
              className="rounded-2xl border-[1px] border-secondary px-4 py-2 text-secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    )
  );
};

export default AddProductModal;
