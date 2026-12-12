"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import AddProductModal from "@/components/AddProductModal";
import ProductModal from "@/components/ProductModal";
import { Category, Product } from "@/interfaces/interfaces";

const ITEM_TYPE_LABELS: Record<string, string> = {
  product: "Shop Product",
  packaging: "Packaging",
  planner: "Planner",
  gift_card: "Gift Card",
  addon: "Add-on",
};

function getProductImage(product: any): string {
  const fromList = (list: any[]) =>
    Array.isArray(list)
      ? list.find((m: any) => m?.url && m?.type !== "video")?.url ||
      list.find((m: any) => m?.url)?.url ||
      ""
      : "";
  for (const v of product?.variations || []) {
    const img = fromList(v?.images) || fromList(v?.mobImages);
    if (img) return img;
  }
  return "";
}

function getStockStats(product: any) {
  let totalStock = 0;
  let attrCount = 0;
  let hasLow = false;

  for (const v of product?.variations || []) {
    for (const a of v?.attributes || []) {
      attrCount++;
      const st = Number(a?.stock) || 0;
      totalStock += st;
      if (
        st > 0 &&
        typeof a?.lowStockThreshold === "number" &&
        st <= a.lowStockThreshold
      ) {
        hasLow = true;
      }
    }
  }

  const status: "out" | "low" | "ok" =
    attrCount === 0 || totalStock <= 0 ? "out" : hasLow ? "low" : "ok";

  return {
    totalStock,
    variantCount: Array.isArray(product?.variations) ? product.variations.length : 0,
    attrCount,
    status,
  };
}

const ProductsPage = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Summary KPIs
  const [summary, setSummary] = useState({
    total: 0,
    inShop: 0,
    componentOnly: 0,
    outOfStock: 0,
    lowStock: 0,
  });

  // Filters & sorting
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showInShopFilter, setShowInShopFilter] = useState<"all" | "true" | "false">("all");
  const [itemTypeFilter, setItemTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [sortBy, setSortBy] = useState("default");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  const [categories, setCategories] = useState<Category[]>([]);

  // Modals & row action busy states
  const [addModalisOpen, setAddModalisOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Debounce search input (300ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Load product categories once
  useEffect(() => {
    axios
      .get("/api/categories?type=product")
      .then((res) => {
        if (Array.isArray(res.data?.data)) setCategories(res.data.data);
      })
      .catch((err) => console.error("Failed to fetch categories:", err));
  }, []);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
        includeSummary: "true",
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (showInShopFilter !== "all") params.set("showInShop", showInShopFilter);
      if (itemTypeFilter !== "all") params.set("itemType", itemTypeFilter);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (stockFilter !== "all") params.set("stockStatus", stockFilter);
      if (sortBy !== "default") params.set("sort", sortBy);

      const res = await axios.get(`/api/products?${params.toString()}`);
      setProducts(Array.isArray(res.data?.data) ? res.data.data : []);
      setTotalCount(Number(res.data?.total) || 0);
      setTotalPages(Math.max(1, Number(res.data?.totalPages) || 1));
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
    } catch (error) {
      console.error("Error fetching products:", error);
      toast.error("Failed to load products");
    } finally {
      setIsLoading(false);
    }
  }, [
    page,
    debouncedSearch,
    showInShopFilter,
    itemTypeFilter,
    categoryFilter,
    stockFilter,
    sortBy,
  ]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    showInShopFilter !== "all" ||
    itemTypeFilter !== "all" ||
    Boolean(categoryFilter) ||
    stockFilter !== "all" ||
    sortBy !== "default";

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setShowInShopFilter("all");
    setItemTypeFilter("all");
    setCategoryFilter("");
    setStockFilter("all");
    setSortBy("default");
    setPage(1);
  };

  // Quick action: toggle In Shop vs Component Only
  const handleToggleVisibility = async (product: any) => {
    const nextVal = product.showInShop === false;
    setBusyId(product._id);
    try {
      await axios.put(`/api/products?productID=${product._id}`, {
        showInShop: nextVal,
      });
      setProducts((prev) =>
        prev.map((p: any) =>
          p._id === product._id ? { ...p, showInShop: nextVal } : p
        )
      );
      setSummary((prev) => ({
        ...prev,
        inShop: prev.inShop + (nextVal ? 1 : -1),
        componentOnly: prev.componentOnly + (nextVal ? -1 : 1),
      }));
      toast.success(
        nextVal ? "Product is now visible in Shop" : "Set to Component-Only (hidden from Shop)"
      );
    } catch (err) {
      console.error(err);
      toast.error("Failed to update visibility");
    } finally {
      setBusyId(null);
    }
  };

  // Quick action: duplicate product
  const handleDuplicate = async (product: any) => {
    setBusyId(product._id);
    try {
      const payload: any = {
        title: `${product.title} (Copy)`,
        description: product.description || "",
        showInShop: product.showInShop !== false,
        itemType: product.itemType || "product",
        price: product.price || { local: 0, global: 0 },
        comparedPrice: product.comparedPrice || 0,
        season: product.season || "all",
        featured: false,
        productDimensions: product.productDimensions || [],
        productDetails: product.productDetails || [],
        productCare: product.productCare || [],
        variations: (product.variations || []).map((v: any) => ({
          name: v.name || "",
          attributeName: v.attributeName || "Option",
          price: v.price,
          images: (v.images || []).map((m: any) => ({ url: m.url, type: m.type || "image" })),
          mobImages: (v.mobImages || []).map((m: any) => ({
            url: m.url,
            type: m.type || "image",
          })),
          attributes: (v.attributes || []).map((a: any) => ({
            name: a.name,
            stock: Number(a.stock) || 0,
            price: a.price,
            translations: a.translations,
          })),
          translations: v.translations,
        })),
        translations: product.translations
          ? {
            ar: {
              ...product.translations.ar,
              title: product.translations.ar?.title
                ? `${product.translations.ar.title} (نسخة)`
                : undefined,
            },
          }
          : undefined,
      };
      if (product.subCategoryID?._id) {
        payload.subCategoryID = product.subCategoryID._id;
      } else if (typeof product.subCategoryID === "string" && product.subCategoryID) {
        payload.subCategoryID = product.subCategoryID;
      }

      await axios.post("/api/products", payload);
      toast.success(`Duplicated "${product.title}"`);
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error("Failed to duplicate product");
    } finally {
      setBusyId(null);
    }
  };

  // Quick action: delete product with confirmation
  const handleDelete = async (product: any) => {
    const result = await Swal.fire({
      title: "Delete product?",
      text: `Are you sure you want to permanently delete "${product.title}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, delete",
    });
    if (!result.isConfirmed) return;

    setBusyId(product._id);
    try {
      await axios.delete("/api/products", { data: { productID: product._id } });
      toast.success(`Deleted "${product.title}"`);
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete product");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DefaultLayout>
      <Toaster position="top-right" />
      <div className="min-h-screen w-full bg-whiten space-y-5 p-4 md:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Products</h1>
            <p className="text-sm text-gray-500">
              Manage shop products and component-only items (planners, boxes, cards), pricing, and visibility.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={fetchProducts}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Refresh
            </button>
            <Link
              href="/pages/inventory"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Inventory →
            </Link>
            <button
              onClick={() => setAddModalisOpen(true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              + Add New Product
            </button>
          </div>
        </div>

        {/* Summary KPI Cards (click to filter) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              setShowInShopFilter("all");
              setStockFilter("all");
              setPage(1);
            }}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${showInShopFilter === "all" && stockFilter === "all"
              ? "border-primary bg-primary/5"
              : "border-gray-200 bg-white hover:border-gray-300"
              }`}
          >
            <div className="text-xs font-medium text-gray-500">
              Total Products
            </div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.total}
            </div>
            <div className="text-[11px] text-gray-500">All shop &amp; internal items</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowInShopFilter("true");
              setStockFilter("all");
              setPage(1);
            }}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${showInShopFilter === "true"
              ? "border-emerald-400 bg-emerald-50"
              : "border-gray-200 bg-white hover:border-emerald-300"
              }`}
          >
            <div className="text-xs font-medium text-emerald-700">
              In Shop
            </div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.inShop}
            </div>
            <div className="text-[11px] text-gray-500">Visible to customers</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowInShopFilter("false");
              setStockFilter("all");
              setPage(1);
            }}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${showInShopFilter === "false"
              ? "border-purple-400 bg-purple-50"
              : "border-gray-200 bg-white hover:border-purple-300"
              }`}
          >
            <div className="text-xs font-medium text-purple-700">
              Component Only
            </div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.componentOnly}
            </div>
            <div className="text-[11px] text-gray-500">Boxes, planners, cards</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowInShopFilter("all");
              setStockFilter("out_of_stock");
              setPage(1);
            }}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${stockFilter === "out_of_stock"
              ? "border-red-400 bg-red-50"
              : "border-red-200 bg-red-50/40 hover:border-red-300"
              }`}
          >
            <div className="text-xs font-medium text-red-700">
              Out of Stock
            </div>
            <div className="mt-1.5 text-2xl font-bold text-red-700">
              {summary.outOfStock}
            </div>
            <div className="text-[11px] text-red-600">
              {summary.lowStock > 0
                ? `+ ${summary.lowStock} low stock`
                : "0 stock across all variants"}
            </div>
          </button>
        </div>

        {/* Filter, Sort & View Mode Bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          <div className="min-w-[210px] flex-1">
            <input
              type="text"
              placeholder="Search by title, Arabic title, or SKU..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={showInShopFilter}
            onChange={(e) => {
              setShowInShopFilter(e.target.value as "all" | "true" | "false");
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="all">All Visibility</option>
            <option value="true">In Shop</option>
            <option value="false">Component Only</option>
          </select>

          <select
            value={itemTypeFilter}
            onChange={(e) => {
              setItemTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="all">All Types</option>
            <option value="product">Shop Product</option>
            <option value="packaging">Packaging</option>
            <option value="planner">Planner</option>
            <option value="gift_card">Gift Card</option>
            <option value="addon">Add-on</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.categoryName}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="all">All Stock</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="default">Sort: Default Order</option>
            <option value="newest">Sort: Newest</option>
            <option value="title_asc">Sort: Title A–Z</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
            <option value="stock_asc">Sort: Stock Low → High</option>
            <option value="stock_desc">Sort: Stock High → Low</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              Reset
            </button>
          )}

          {/* Table / Grid toggle */}
          <div className="ml-auto flex items-center rounded-lg border border-gray-300 bg-gray-50 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-md px-2.5 py-1 transition ${viewMode === "table"
                ? "bg-white text-primary shadow-sm"
                : "text-gray-500 hover:text-gray-800"
                }`}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-md px-2.5 py-1 transition ${viewMode === "grid"
                ? "bg-white text-primary shadow-sm"
                : "text-gray-500 hover:text-gray-800"
                }`}
            >
              Grid
            </button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {isLoading ? (
          <div className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex animate-pulse items-center justify-between gap-4 rounded-lg border border-gray-100 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-lg bg-gray-200" />
                  <div className="space-y-2">
                    <div className="h-4 w-44 rounded bg-gray-200" />
                    <div className="h-3 w-28 rounded bg-gray-100" />
                  </div>
                </div>
                <div className="h-6 w-20 rounded-full bg-gray-200" />
                <div className="h-6 w-16 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center">
            <p className="text-base font-semibold text-gray-800">
              No products match your filters
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Try clearing your search or filters, or add a new product.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-lg border border-gray-300 px-4 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : viewMode === "table" ? (
          /* TABLE VIEW */
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Visibility &amp; Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-center">Variants</th>
                  <th className="px-4 py-3 text-center">Total Stock</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((product: any) => {
                  const img = getProductImage(product);
                  const stats = getStockStats(product);
                  const isInShop = product.showInShop !== false;
                  const itemType = product.itemType || "product";
                  const categoryName = product.subCategoryID?.categoryID?.categoryName;
                  const subCatName = product.subCategoryID?.subCategoryName;
                  const isBusy = busyId === product._id;

                  return (
                    <tr
                      key={product._id}
                      className="transition hover:bg-gray-50/80"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(product)}
                          className="flex items-center gap-3 text-left"
                        >
                          {img ? (
                            <img
                              src={img}
                              alt={product.title}
                              className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-gray-50 object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-[10px] font-medium text-gray-400">
                              No img
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold text-gray-900 hover:text-primary">
                              <span className="truncate max-w-[240px]">
                                {product.title}
                              </span>
                              {product.featured && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Featured
                                </span>
                              )}
                            </div>
                            {product.translations?.ar?.title && (
                              <div
                                className="truncate max-w-[240px] text-xs text-gray-500"
                                dir="rtl"
                              >
                                {product.translations.ar.title}
                              </div>
                            )}
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleVisibility(product)}
                            title="Click to toggle Shop vs Component-Only"
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition disabled:opacity-50 ${isInShop
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-purple-100 text-purple-800 hover:bg-purple-200"
                              }`}
                          >
                            {isInShop ? "In Shop" : "Component Only"}
                          </button>
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                            {ITEM_TYPE_LABELS[itemType] || itemType}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        {categoryName || subCatName ? (
                          <div>
                            {categoryName && (
                              <div className="font-medium text-gray-800">
                                {categoryName}
                              </div>
                            )}
                            {subCatName && (
                              <div className="text-[11px] text-gray-500">
                                {subCatName}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center text-xs text-gray-600">
                        <span className="rounded bg-gray-100 px-2 py-0.5 font-medium text-gray-700">
                          {stats.attrCount} {stats.attrCount === 1 ? "option" : "options"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${stats.status === "out"
                            ? "bg-red-100 text-red-800"
                            : stats.status === "low"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-green-100 text-green-800"
                            }`}
                        >
                          {stats.totalStock}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold text-gray-900">
                          {Number(product.price?.local || 0).toLocaleString()} LE
                        </div>
                        {Number(product.comparedPrice) >
                          Number(product.price?.local || 0) && (
                            <div className="text-[11px] text-gray-400 line-through">
                              {Number(product.comparedPrice).toLocaleString()} LE
                            </div>
                          )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingProduct(product)}
                            className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDuplicate(product)}
                            className="rounded-lg border border-gray-200 px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(product)}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* GRID VIEW */
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product: any) => {
              const img = getProductImage(product);
              const stats = getStockStats(product);
              const isInShop = product.showInShop !== false;
              const itemType = product.itemType || "product";
              const isBusy = busyId === product._id;

              return (
                <div
                  key={product._id}
                  className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setEditingProduct(product)}
                    className="relative h-44 w-full bg-gray-100 text-left"
                  >
                    {img ? (
                      <img
                        src={img}
                        alt={product.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-medium text-gray-400">
                        No image
                      </div>
                    )}
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${isInShop
                          ? "bg-emerald-600 text-white"
                          : "bg-purple-600 text-white"
                          }`}
                      >
                        {isInShop ? "In Shop" : "Component Only"}
                      </span>
                      {product.featured && (
                        <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                          Featured
                        </span>
                      )}
                    </div>
                    <span
                      className={`absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] font-bold shadow-sm ${stats.status === "out"
                        ? "bg-red-600 text-white"
                        : stats.status === "low"
                          ? "bg-amber-500 text-white"
                          : "bg-white/90 text-gray-800"
                        }`}
                    >
                      Stock: {stats.totalStock}
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-1 font-semibold text-gray-900">
                          {product.title}
                        </h3>
                        <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                          {ITEM_TYPE_LABELS[itemType] || itemType}
                        </span>
                      </div>
                      {product.translations?.ar?.title && (
                        <p
                          className="mt-0.5 line-clamp-1 text-xs text-gray-500"
                          dir="rtl"
                        >
                          {product.translations.ar.title}
                        </p>
                      )}
                      <div className="mt-2 flex items-baseline justify-between">
                        <div>
                          <span className="text-base font-bold text-gray-900">
                            {Number(product.price?.local || 0).toLocaleString()} LE
                          </span>
                          {Number(product.comparedPrice) >
                            Number(product.price?.local || 0) && (
                              <span className="ml-1.5 text-xs text-gray-400 line-through">
                                {Number(product.comparedPrice).toLocaleString()} LE
                              </span>
                            )}
                        </div>
                        <span className="text-xs text-gray-500">
                          {stats.attrCount} {stats.attrCount === 1 ? "option" : "options"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-gray-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(product)}
                        className="flex-1 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(product)}
                        className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                      >
                        {isInShop ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDuplicate(product)}
                        className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(product)}
                        className="rounded-lg border border-red-200 px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm sm:flex-row">
          <span className="text-xs text-gray-500">
            Showing <strong>{products.length}</strong> of{" "}
            <strong>{totalCount}</strong> matching product(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-2 text-xs font-semibold text-gray-700">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add Product Modal */}
      <AddProductModal
        isModalOpen={addModalisOpen}
        setModalOpen={setAddModalisOpen}
        fetchProducts={fetchProducts}
      />

      {/* Edit Product Modal */}
      {editingProduct && (
        <ProductModal
          product={editingProduct}
          setProducts={setProducts}
          isDetailsModalOpen={Boolean(editingProduct)}
          setDetailsModal={(open) => {
            if (!open) setEditingProduct(null);
          }}
        />
      )}
    </DefaultLayout>
  );
};

export default ProductsPage;
