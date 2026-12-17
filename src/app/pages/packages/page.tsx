"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import PackageModal from "@/components/PackageModal";
import { Ipackage } from "@/interfaces/interfaces";

type PackageDoc = Ipackage & { _id: string };

const PackagesPage = () => {
  const [packages, setPackages] = useState<PackageDoc[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters, sorting & view mode
  const [searchInput, setSearchInput] = useState("");
  const [featureFilter, setFeatureFilter] = useState<
    "all" | "arabic" | "outlet" | "linked"
  >("all");
  const [sortBy, setSortBy] = useState<
    "default" | "name_asc" | "price_asc" | "price_desc"
  >("default");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Modal & row action states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<PackageDoc | undefined>(
    undefined,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchPackages = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await axios.get("/api/packages?all=true");
      setPackages(Array.isArray(response.data?.data) ? response.data.data : []);
    } catch (error) {
      console.error("Error fetching packages:", error);
      toast.error("Failed to load packages");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPackages();
  }, [fetchPackages]);

  const summary = useMemo(() => {
    let arabicEnabled = 0;
    let outletEnabled = 0;
    let withLinkedProducts = 0;
    for (const pkg of packages) {
      if (pkg.enableArabicEdition) arabicEnabled++;
      if (pkg.enableOutlet) outletEnabled++;
      if (Array.isArray(pkg.inventoryComponents) && pkg.inventoryComponents.length > 0) {
        withLinkedProducts++;
      }
    }
    return {
      total: packages.length,
      arabicEnabled,
      outletEnabled,
      withLinkedProducts,
    };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    let list = packages.filter((pkg) => {
      if (q) {
        const matchEn = (pkg.name || "").toLowerCase().includes(q);
        const matchAr = (pkg.translations?.ar?.name || "").toLowerCase().includes(q);
        const matchSlug = (pkg.slug || "").toLowerCase().includes(q);
        if (!matchEn && !matchAr && !matchSlug) return false;
      }
      if (featureFilter === "arabic" && !pkg.enableArabicEdition) return false;
      if (featureFilter === "outlet" && !pkg.enableOutlet) return false;
      if (
        featureFilter === "linked" &&
        (!Array.isArray(pkg.inventoryComponents) || pkg.inventoryComponents.length === 0)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === "name_asc") {
      list = [...list].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    } else if (sortBy === "price_asc") {
      list = [...list].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortBy === "price_desc") {
      list = [...list].sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    }
    return list;
  }, [packages, searchInput, featureFilter, sortBy]);

  const hasActiveFilters =
    Boolean(searchInput.trim()) || featureFilter !== "all" || sortBy !== "default";

  const clearFilters = () => {
    setSearchInput("");
    setFeatureFilter("all");
    setSortBy("default");
  };

  const handleAddPackage = () => {
    setSelectedPackage(undefined);
    setIsModalOpen(true);
  };

  const handleEditPackage = (pkg: PackageDoc) => {
    setSelectedPackage(pkg);
    setIsModalOpen(true);
  };

  const handleDelete = async (pkg: PackageDoc) => {
    const result = await Swal.fire({
      title: "Delete package?",
      text: `Are you sure you want to permanently delete "${pkg.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, delete",
    });
    if (!result.isConfirmed) return;

    setBusyId(pkg._id);
    try {
      const response = await axios.delete(`/api/packages?packageID=${pkg._id}`);
      if (response.status === 200) {
        setPackages((prev) => prev.filter((p) => p._id !== pkg._id));
        toast.success(`Deleted "${pkg.name}"`);
      }
    } catch (error) {
      console.error("Error deleting package:", error);
      toast.error("Failed to delete package");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DefaultLayout>
      <Toaster position="top-right" />
      <div className="min-h-screen w-full space-y-5 bg-whiten p-4 md:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Packages</h1>
            <p className="text-sm text-gray-500">
              Manage subscription packages, pricing, Arabic &amp; outlet editions, content access, and linked inventory products.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchPackages}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Refresh
            </button>
            <Link
              href="/pages/products"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Products →
            </Link>
            <Link
              href="/pages/inventory"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Inventory →
            </Link>
            <button
              type="button"
              onClick={handleAddPackage}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              + Add New Package
            </button>
          </div>
        </div>

        {/* Summary KPI Cards (click to filter) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setFeatureFilter("all")}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${featureFilter === "all"
                ? "border-primary bg-primary/5"
                : "border-gray-200 bg-white hover:border-gray-300"
              }`}
          >
            <div className="text-xs font-medium text-gray-500">Total Packages</div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.total}
            </div>
            <div className="text-[11px] text-gray-500">All configured packages</div>
          </button>

          <button
            type="button"
            onClick={() => setFeatureFilter("arabic")}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${featureFilter === "arabic"
                ? "border-emerald-400 bg-emerald-50"
                : "border-gray-200 bg-white hover:border-emerald-300"
              }`}
          >
            <div className="text-xs font-medium text-emerald-700">
              Arabic Edition
            </div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.arabicEnabled}
            </div>
            <div className="text-[11px] text-gray-500">AR/EN toggle enabled</div>
          </button>

          <button
            type="button"
            onClick={() => setFeatureFilter("outlet")}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${featureFilter === "outlet"
                ? "border-amber-400 bg-amber-50"
                : "border-gray-200 bg-white hover:border-amber-300"
              }`}
          >
            <div className="text-xs font-medium text-amber-700">Outlet Enabled</div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.outletEnabled}
            </div>
            <div className="text-[11px] text-gray-500">Discounted outlet option</div>
          </button>

          <button
            type="button"
            onClick={() => setFeatureFilter("linked")}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${featureFilter === "linked"
                ? "border-purple-400 bg-purple-50"
                : "border-gray-200 bg-white hover:border-purple-300"
              }`}
          >
            <div className="text-xs font-medium text-purple-700">
              Linked Products
            </div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">
              {summary.withLinkedProducts}
            </div>
            <div className="text-[11px] text-gray-500">
              Auto-deducts stock on purchase
            </div>
          </button>
        </div>

        {/* Filter, Sort & View Mode Bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
          <div className="min-w-[210px] flex-1">
            <input
              type="text"
              placeholder="Search by package name, Arabic name, or slug..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={featureFilter}
            onChange={(e) =>
              setFeatureFilter(
                e.target.value as "all" | "arabic" | "outlet" | "linked",
              )
            }
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="all">All Features</option>
            <option value="arabic">Arabic Edition Enabled</option>
            <option value="outlet">Outlet Enabled</option>
            <option value="linked">Has Linked Products</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as "default" | "name_asc" | "price_asc" | "price_desc",
              )
            }
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700"
          >
            <option value="default">Sort: Newest</option>
            <option value="name_asc">Sort: Name A–Z</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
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
            {[1, 2, 3, 4].map((i) => (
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
                <div className="h-6 w-24 rounded-full bg-gray-200" />
                <div className="h-6 w-20 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        ) : filteredPackages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center">
            <p className="text-base font-semibold text-gray-800">
              No packages match your filters
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Try clearing your search or filters, or add a new package.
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
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Editions &amp; Options</th>
                  <th className="px-4 py-3 text-center">Duration / Variants</th>
                  <th className="px-4 py-3 text-center">Linked Products</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPackages.map((pkg) => {
                  const isBusy = busyId === pkg._id;
                  const linkedCount = Array.isArray(pkg.inventoryComponents)
                    ? pkg.inventoryComponents.length
                    : 0;
                  const variantsCount = Array.isArray(pkg.variants)
                    ? pkg.variants.length
                    : 0;

                  return (
                    <tr
                      key={pkg._id}
                      className="transition hover:bg-gray-50/80"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleEditPackage(pkg)}
                          className="flex items-center gap-3 text-left"
                        >
                          {pkg.imgUrl ? (
                            <img
                              src={pkg.imgUrl}
                              alt={pkg.name}
                              className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-gray-50 object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-[10px] font-medium text-gray-400">
                              No img
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold text-gray-900 hover:text-primary">
                              <span className="max-w-[260px] truncate">
                                {pkg.name}
                              </span>
                              {pkg.badgeLabel && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  {pkg.badgeLabel}
                                </span>
                              )}
                            </div>
                            {pkg.translations?.ar?.name && (
                              <div
                                className="max-w-[260px] truncate text-xs text-gray-500"
                                dir="rtl"
                              >
                                {pkg.translations.ar.name}
                              </div>
                            )}
                            {pkg.slug && (
                              <div className="text-[11px] text-gray-400">
                                {pkg.slug}
                              </div>
                            )}
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {pkg.enableArabicEdition ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              AR / EN
                            </span>
                          ) : (
                            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                              EN Only
                            </span>
                          )}
                          {pkg.enableOutlet && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                              Outlet ({pkg.outletDiscountPercent ?? 30}%)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-center text-xs text-gray-600">
                        <div className="font-medium text-gray-800">
                          {pkg.duration} {pkg.duration === 1 ? "Month" : "Months"}
                        </div>
                        <div className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-gray-500">
                          {variantsCount > 0 && (
                            <span className="rounded bg-gray-100 px-1.5 py-0.5">
                              {variantsCount} {variantsCount === 1 ? "variant" : "variants"}
                            </span>
                          )}
                          <span className="rounded bg-gray-100 px-1.5 py-0.5">
                            {pkg.items?.length || 0} items
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${linkedCount > 0
                              ? "bg-purple-100 text-purple-800"
                              : "bg-gray-100 text-gray-500"
                            }`}
                        >
                          {linkedCount} {linkedCount === 1 ? "product" : "products"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="font-semibold text-gray-900">
                          {Number(pkg.price || 0).toLocaleString()} LE
                        </div>
                        {Number(pkg.discountedFrom) > Number(pkg.price || 0) && (
                          <div className="text-[11px] text-gray-400 line-through">
                            {Number(pkg.discountedFrom).toLocaleString()} LE
                          </div>
                        )}
                        {pkg.translations?.ar?.price !== undefined &&
                          pkg.translations.ar.price > 0 && (
                            <div className="mt-0.5 text-[11px] font-medium text-amber-700">
                              AR: {Number(pkg.translations.ar.price).toLocaleString()} LE
                            </div>
                          )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditPackage(pkg)}
                            className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(pkg)}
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
            {filteredPackages.map((pkg) => {
              const isBusy = busyId === pkg._id;
              const linkedCount = Array.isArray(pkg.inventoryComponents)
                ? pkg.inventoryComponents.length
                : 0;

              return (
                <div
                  key={pkg._id}
                  className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => handleEditPackage(pkg)}
                    className="relative h-44 w-full bg-gray-100 text-left"
                  >
                    {pkg.imgUrl ? (
                      <img
                        src={pkg.imgUrl}
                        alt={pkg.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-medium text-gray-400">
                        No image
                      </div>
                    )}
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
                      {pkg.enableArabicEdition && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                          AR / EN
                        </span>
                      )}
                      {pkg.enableOutlet && (
                        <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                          Outlet
                        </span>
                      )}
                    </div>
                    <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-gray-800 shadow-sm">
                      {pkg.duration} mo
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <button
                        type="button"
                        onClick={() => handleEditPackage(pkg)}
                        className="line-clamp-1 text-left text-sm font-bold text-gray-900 hover:text-primary"
                      >
                        {pkg.name}
                      </button>
                      {pkg.translations?.ar?.name && (
                        <p
                          className="line-clamp-1 text-xs text-gray-500"
                          dir="rtl"
                        >
                          {pkg.translations.ar.name}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                        <span className="rounded bg-gray-100 px-2 py-0.5">
                          {pkg.items?.length || 0} items
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 font-medium ${linkedCount > 0
                              ? "bg-purple-100 text-purple-800"
                              : "bg-gray-100 text-gray-500"
                            }`}
                        >
                          {linkedCount} linked
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2.5">
                      <div>
                        <div className="text-sm font-bold text-gray-900">
                          {Number(pkg.price || 0).toLocaleString()} LE
                        </div>
                        {Number(pkg.discountedFrom) > Number(pkg.price || 0) && (
                          <div className="text-[11px] text-gray-400 line-through">
                            {Number(pkg.discountedFrom).toLocaleString()} LE
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditPackage(pkg)}
                          className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(pkg)}
                          className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Package Add/Edit Modal */}
        <PackageModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedPackage(undefined);
          }}
          package={selectedPackage}
          setPackages={setPackages}
        />
      </div>
    </DefaultLayout>
  );
};

export default PackagesPage;
