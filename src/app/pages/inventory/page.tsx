"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import OrderFulfillmentRulesTab from "@/components/OrderFulfillmentRulesTab";
import MergeItemsModal from "@/components/MergeItemsModal";

type TabKey = "stock" | "alerts" | "package_boms" | "order_rules" | "movements" | "settings";

interface InventoryRow {
  productId: string;
  title: string;
  titleAr?: string;
  showInShop: boolean;
  itemType: string;
  variantName: string;
  attributeName: string;
  sku: string;
  stock: number;
  lowStockThreshold: number | null;
  status: "ok" | "low" | "out";
  usedInPackages: string[];
  bundleComponentsCount: number;
  imageUrl?: string;
}

interface PackageBomItem {
  productId: string;
  variantName?: string;
  attributeName?: string;
  quantity: number;
  edition: "all" | "ar" | "en";
  onlyWhenGift: boolean;
  outletMode: "all" | "outlet_only" | "standard_only";
  onlyOnProcess: ("new" | "renew" | "upgrade")[];
  variantSource?: "fixed" | "edition";
  optionMap?: { value: string; variantName?: string; attributeName: string }[];
}

interface PackageDoc {
  _id: string;
  name: string;
  slug?: string;
  tier?: string;
  enableArabicEdition?: boolean;
  enableOutlet?: boolean;
  inventoryComponents: PackageBomItem[];
}

interface MovementDoc {
  _id: string;
  productId: string;
  productTitle?: string;
  variantName: string;
  attributeName: string;
  type: string;
  delta: number;
  previousStock: number;
  newStock: number;
  soldWhileOutOfStock: boolean;
  sourceType: string;
  sourceId?: string;
  performedBy: string;
  note?: string;
  createdAt: string;
}

const ITEM_TYPE_LABELS: Record<string, string> = {
  product: "Shop Product",
  packaging: "Packaging",
  planner: "Planner",
  gift_card: "Gift Card",
  addon: "Add-on",
};

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("stock");
  const [loading, setLoading] = useState(true);

  // Stock tab state
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loadError, setLoadError] = useState<{
    message: string;
    isAuthError?: boolean;
  } | null>(null);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalSkus: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    componentOnlyCount: 0,
  });
  const [search, setSearch] = useState("");
  const [shopFilter, setShopFilter] = useState<"all" | "true" | "false">("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<string, string>>({});
  const [savingThresholdKey, setSavingThresholdKey] = useState<string | null>(null);

  // Alerts tab state
  const [alerts, setAlerts] = useState<any[]>([]);

  // Package BOMs tab state
  const [packages, setPackages] = useState<PackageDoc[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [bomDraft, setBomDraft] = useState<PackageBomItem[]>([]);
  const [savingBom, setSavingBom] = useState(false);

  // Movements tab state
  const [movements, setMovements] = useState<MovementDoc[]>([]);
  const [movPage, setMovPage] = useState(1);
  const [movTotalPages, setMovTotalPages] = useState(1);
  const [movTypeFilter, setMovTypeFilter] = useState("all");
  const [movOutOfStockOnly, setMovOutOfStockOnly] = useState(false);

  // Settings tab state
  const [settings, setSettings] = useState({
    alertsEnabled: true,
    alertRecipientEmails: ["orders@shopwifeyforlifey.com"],
    autoRestockOnReturn: false,
  });
  const [emailsInput, setEmailsInput] = useState("orders@shopwifeyforlifey.com");
  const [savingSettings, setSavingSettings] = useState(false);

  // Modals
  const [adjustTarget, setAdjustTarget] = useState<InventoryRow | null>(null);
  const [adjustMode, setAdjustMode] = useState<"delta" | "set">("set");
  const [adjustAmount, setAdjustAmount] = useState<string>("0");
  const [adjustNote, setAdjustNote] = useState<string>("");
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    title: "",
    titleAr: "",
    itemType: "packaging",
    showInShop: false,
    variantName: "Default",
    attributeName: "Standard",
    sku: "",
    stock: "0",
    lowStockThreshold: "20",
  });
  const [creatingItem, setCreatingItem] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (shopFilter !== "all") params.set("showInShop", shopFilter);
      if (typeFilter !== "all") params.set("itemType", typeFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await axios.get(`/api/inventory?${params.toString()}`, {
        withCredentials: true,
      });
      setRows(res.data.rows || []);
      setSummary(
        res.data.summary || {
          totalProducts: 0,
          totalSkus: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          componentOnlyCount: 0,
        }
      );
    } catch (err: any) {
      console.error(err);
      const status = err?.response?.status;
      const msg =
        err?.response?.data?.error ||
        (status === 401
          ? "Session expired. Please log out and log in again."
          : "Failed to load inventory");
      setLoadError({ message: msg, isAuthError: status === 401 });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [search, shopFilter, typeFilter, statusFilter]);

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await axios.get("/api/inventory/alerts");
      setAlerts(res.data.alerts || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchPackages = useCallback(async () => {
    try {
      const res = await axios.get("/api/inventory/package-bom");
      const list: PackageDoc[] = res.data.data || [];
      setPackages(list);
      if (list.length > 0 && !selectedPackageId) {
        setSelectedPackageId(list[0]._id);
        setBomDraft(
          (list[0].inventoryComponents || []).map((c) => ({
            productId: String(c.productId),
            variantName: c.variantName || "",
            attributeName: c.attributeName || "",
            quantity: c.quantity || 1,
            edition: c.edition || "all",
            onlyWhenGift: Boolean(c.onlyWhenGift),
            outletMode: c.outletMode || "all",
            onlyOnProcess:
              Array.isArray(c.onlyOnProcess) && c.onlyOnProcess.length > 0
                ? c.onlyOnProcess
                : ["new"],
            variantSource: c.variantSource === "edition" ? "edition" : "fixed",
            optionMap: Array.isArray(c.optionMap) ? c.optionMap : [],
          }))
        );
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedPackageId]);

  const fetchMovements = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(movPage),
        limit: "25",
        type: movTypeFilter,
        outOfStockOnly: String(movOutOfStockOnly),
      });
      const res = await axios.get(`/api/inventory/movements?${params.toString()}`);
      setMovements(res.data.data || []);
      setMovTotalPages(res.data.totalPages || 1);
    } catch (err) {
      console.error(err);
    }
  }, [movPage, movTypeFilter, movOutOfStockOnly]);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await axios.get("/api/inventory/settings");
      setSettings(res.data);
      setEmailsInput((res.data.alertRecipientEmails || []).join(", "));
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
    fetchAlerts();
  }, [fetchInventory, fetchAlerts]);

  useEffect(() => {
    if (activeTab === "package_boms" || activeTab === "order_rules") fetchPackages();
    if (activeTab === "movements") fetchMovements();
    if (activeTab === "settings") fetchSettings();
  }, [activeTab, fetchPackages, fetchMovements, fetchSettings]);

  const rowKey = (r: InventoryRow) =>
    `${r.productId}::${r.variantName}::${r.attributeName}`;

  const handleSaveThreshold = async (row: InventoryRow) => {
    const key = rowKey(row);
    const rawVal = thresholdDrafts[key];
    const parsed =
      rawVal === undefined
        ? row.lowStockThreshold
        : rawVal.trim() === ""
          ? null
          : Math.max(0, Math.floor(Number(rawVal)));

    setSavingThresholdKey(key);
    try {
      await axios.patch("/api/inventory", {
        productId: row.productId,
        variantName: row.variantName,
        attributeName: row.attributeName,
        lowStockThreshold: parsed,
      });

      const nextStatus: "out" | "low" | "ok" =
        row.stock <= 0
          ? "out"
          : parsed !== null && row.stock <= parsed
            ? "low"
            : "ok";

      // Update row in-place without reloading the whole table or losing scroll position
      setRows((prev) =>
        prev.map((r) =>
          rowKey(r) === key
            ? { ...r, lowStockThreshold: parsed, status: nextStatus }
            : r
        )
      );

      if (row.status !== nextStatus) {
        setSummary((prev) => ({
          ...prev,
          lowStockCount: Math.max(
            0,
            prev.lowStockCount +
            (nextStatus === "low" ? 1 : 0) -
            (row.status === "low" ? 1 : 0)
          ),
        }));
      }

      fetchAlerts();
      toast.success("Alert threshold saved successfully");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update alert threshold");
    } finally {
      setSavingThresholdKey(null);
    }
  };

  const handleToggleVisibility = async (row: InventoryRow) => {
    const nextShowInShop = !row.showInShop;
    try {
      await axios.patch("/api/inventory", {
        productId: row.productId,
        showInShop: nextShowInShop,
      });

      setRows((prev) =>
        prev.map((r) =>
          r.productId === row.productId ? { ...r, showInShop: nextShowInShop } : r
        )
      );
      setSummary((prev) => ({
        ...prev,
        componentOnlyCount: Math.max(
          0,
          prev.componentOnlyCount + (nextShowInShop ? -1 : 1)
        ),
      }));

      toast.success(
        nextShowInShop
          ? "Item is now visible in public shop"
          : "Item set to Component-Only (hidden from shop)"
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update visibility");
    }
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSubmittingAdjust(true);
    try {
      const res = await axios.post("/api/inventory/adjust", {
        productId: adjustTarget.productId,
        variantName: adjustTarget.variantName,
        attributeName: adjustTarget.attributeName,
        mode: adjustMode,
        amount: Number(adjustAmount),
        note: adjustNote,
      });

      const updatedStock =
        typeof res.data?.newStock === "number"
          ? res.data.newStock
          : adjustMode === "set"
            ? Math.max(0, Math.floor(Number(adjustAmount) || 0))
            : Math.max(0, adjustTarget.stock + Math.floor(Number(adjustAmount) || 0));

      const nextStatus: "out" | "low" | "ok" =
        updatedStock <= 0
          ? "out"
          : adjustTarget.lowStockThreshold !== null &&
            updatedStock <= adjustTarget.lowStockThreshold
            ? "low"
            : "ok";

      const targetKey = rowKey(adjustTarget);

      // Update row in-place without reloading the whole table or losing scroll position
      setRows((prev) =>
        prev.map((r) =>
          rowKey(r) === targetKey
            ? { ...r, stock: updatedStock, status: nextStatus }
            : r
        )
      );

      if (adjustTarget.status !== nextStatus) {
        setSummary((prev) => ({
          ...prev,
          outOfStockCount: Math.max(
            0,
            prev.outOfStockCount +
            (nextStatus === "out" ? 1 : 0) -
            (adjustTarget.status === "out" ? 1 : 0)
          ),
          lowStockCount: Math.max(
            0,
            prev.lowStockCount +
            (nextStatus === "low" ? 1 : 0) -
            (adjustTarget.status === "low" ? 1 : 0)
          ),
        }));
      }

      toast.success(`Stock updated to ${updatedStock}`);
      setAdjustTarget(null);
      setAdjustNote("");
      fetchAlerts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to adjust stock");
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingItem(true);
    try {
      await axios.post("/api/inventory", {
        ...newItem,
        stock: Number(newItem.stock) || 0,
        lowStockThreshold:
          newItem.lowStockThreshold.trim() === ""
            ? null
            : Number(newItem.lowStockThreshold),
      });
      toast.success("Inventory item created");
      setCreateOpen(false);
      setNewItem({
        title: "",
        titleAr: "",
        itemType: "packaging",
        showInShop: false,
        variantName: "Default",
        attributeName: "Standard",
        sku: "",
        stock: "0",
        lowStockThreshold: "20",
      });
      fetchInventory();
      fetchAlerts();
    } catch (err) {
      toast.error("Failed to create item");
    } finally {
      setCreatingItem(false);
    }
  };

  const handleSelectPackage = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    const pkg = packages.find((p) => p._id === pkgId);
    setBomDraft(
      (pkg?.inventoryComponents || []).map((c) => ({
        productId: String(c.productId),
        variantName: c.variantName || "",
        attributeName: c.attributeName || "",
        quantity: c.quantity || 1,
        edition: c.edition || "all",
        onlyWhenGift: Boolean(c.onlyWhenGift),
        outletMode: c.outletMode || "all",
        onlyOnProcess:
          Array.isArray(c.onlyOnProcess) && c.onlyOnProcess.length > 0
            ? c.onlyOnProcess
            : ["new"],
        variantSource: c.variantSource === "edition" ? "edition" : "fixed",
        optionMap: Array.isArray(c.optionMap) ? c.optionMap : [],
      }))
    );
  };

  const buildAutoEditionMapping = (pid: string) => {
    const attrs = rows.filter((r) => r.productId === pid);
    if (attrs.length <= 1) {
      return { variantSource: "fixed" as const, optionMap: [] as { value: string; variantName?: string; attributeName: string }[] };
    }
    const guess = (re: RegExp) => attrs.find((r) => re.test(r.attributeName));
    const ar = guess(/arab|عرب|\bar\b/i);
    const en = guess(/eng|\ben\b/i);
    const optionMap = [
      ar && { value: "ar", variantName: ar.variantName, attributeName: ar.attributeName },
      en && { value: "en", variantName: en.variantName, attributeName: en.attributeName },
    ].filter(Boolean) as { value: string; variantName?: string; attributeName: string }[];
    return { variantSource: "edition" as const, optionMap };
  };

  const handleAddBomRow = () => {
    const firstRow = rows[0];
    const auto = firstRow ? buildAutoEditionMapping(firstRow.productId) : { variantSource: "fixed" as const, optionMap: [] };
    setBomDraft((prev) => [
      ...prev,
      {
        productId: firstRow?.productId || "",
        variantName: firstRow?.variantName || "",
        attributeName: firstRow?.attributeName || "",
        quantity: 1,
        edition: "all",
        onlyWhenGift: false,
        outletMode: "all",
        onlyOnProcess: ["new"],
        variantSource: auto.variantSource,
        optionMap: auto.optionMap,
      },
    ]);
  };

  const handleSaveBom = async () => {
    if (!selectedPackageId) return;
    setSavingBom(true);
    try {
      await axios.put("/api/inventory/package-bom", {
        packageId: selectedPackageId,
        inventoryComponents: bomDraft,
      });
      toast.success("Package components saved!");
      fetchPackages();
      fetchInventory();
    } catch (err) {
      toast.error("Failed to save package BOM");
    } finally {
      setSavingBom(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const emails = emailsInput
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await axios.patch("/api/inventory/settings", {
        alertsEnabled: settings.alertsEnabled,
        alertRecipientEmails: emails,
        autoRestockOnReturn: settings.autoRestockOnReturn,
      });
      setSettings(res.data.data);
      setEmailsInput((res.data.data.alertRecipientEmails || []).join(", "));
      toast.success("Inventory settings saved");
    } catch (err) {
      toast.error("Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <DefaultLayout>
      <Toaster position="top-right" />
      <div className="min-h-screen w-full space-y-6 p-4 md:p-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Inventory & Package Components
            </h1>
            <p className="text-sm text-gray-500">
              Track standalone products &amp; component-only supplies (boxes, gift cards, planners), set per-item low-stock alerts, and manage package BOMs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* <button
              onClick={() => setMergeOpen(true)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              title="Combine separate items (e.g. Planner AR + EN) into one item with versions"
            >
              Merge into Versions
            </button> */}
            <button
              onClick={() => {
                fetchInventory();
                fetchAlerts();
              }}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Refresh
            </button>
            <Link
              href="/pages/products"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              Manage Products →
            </Link>
          </div>
        </div>

        {/* Error Banner */}
        {loadError && (
          <div className="flex flex-col gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-medium">
              <span>{loadError.message}</span>
            </div>
            {loadError.isAuthError && (
              <button
                onClick={async () => {
                  try {
                    await axios.post("/api/auth/logout");
                  } catch { }
                  window.location.href = "/login";
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Log in again
              </button>
            )}
          </div>
        )}

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="text-sm text-gray-500">
              Total Tracked SKUs
            </div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              {summary.totalSkus}
            </div>
            <div className="text-xs text-gray-500">
              {summary.componentOnlyCount} component-only item(s)
            </div>
          </div>

          <div
            onClick={() => setActiveTab("alerts")}
            className="cursor-pointer rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm transition hover:border-amber-300"
          >
            <div className="text-sm text-amber-800">
              Low Stock Alerts
            </div>
            <div className="mt-2 text-2xl font-bold text-amber-900">
              {summary.lowStockCount}
            </div>
            <div className="text-xs text-amber-700">
              At or below per-item threshold
            </div>
          </div>

          <div
            onClick={() => setActiveTab("alerts")}
            className="cursor-pointer rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm transition hover:border-red-300"
          >
            <div className="text-sm text-red-800">
              Out of Stock (0)
            </div>
            <div className="mt-2 text-2xl font-bold text-red-900">
              {summary.outOfStockCount}
            </div>
            <div className="text-xs text-red-700">
              Checkout stays open — restock needed
            </div>
          </div>

          <div
            onClick={() => setActiveTab("package_boms")}
            className="cursor-pointer rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-primary/40"
          >
            <div className="text-sm text-gray-500">
              Packages
            </div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              Configure
            </div>
            <div className="text-xs text-gray-500">
              Map boxes, planners &amp; gift cards to packages
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
          {[
            { key: "stock", label: "Stock & Thresholds" },
            {
              key: "alerts",
              label: `Low-Stock Alerts (${alerts.length})`,
            },
            { key: "package_boms", label: "Packages" },
            { key: "order_rules", label: "Order Rules" },
            { key: "movements", label: "Movement History" },
            { key: "settings", label: "Alert Settings" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabKey)}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${active
                  ? "bg-primary text-white"
                  : "bg-white text-gray-700 hover:bg-gray-100"
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STOCK & THRESHOLDS */}
        {activeTab === "stock" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
              <div className="flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item title"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <select
                value={shopFilter}
                onChange={(e) =>
                  setShopFilter(e.target.value as "all" | "true" | "false")
                }
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="all">All Visibility</option>
                <option value="true">Standalone (In Shop)</option>
                <option value="false">Component-Only (Hidden)</option>
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="product">Shop Product</option>
                <option value="packaging">Packaging</option>
                <option value="planner">Planner</option>
                <option value="gift_card">Gift Card</option>
                <option value="addon">Add-on</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="all">All Stock Status</option>
                <option value="out">Out of Stock (0)</option>
                <option value="low">Low Stock</option>
                <option value="ok">Healthy</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Item / Variant</th>
                    <th className="px-4 py-3">Visibility &amp; Type</th>
                    <th className="px-4 py-3 text-center">Stock</th>
                    <th className="px-4 py-3">Alert Threshold</th>
                    <th className="px-4 py-3">Used In Packages</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Loading inventory...
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        No inventory items match the current filters.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const key = rowKey(row);
                      const draftVal =
                        thresholdDrafts[key] !== undefined
                          ? thresholdDrafts[key]
                          : row.lowStockThreshold !== null
                            ? String(row.lowStockThreshold)
                            : "";
                      return (
                        <tr key={key} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {row.imageUrl ? (
                                <img
                                  src={row.imageUrl}
                                  alt={row.title}
                                  className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 object-cover bg-gray-50"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-[10px] font-medium text-gray-400">
                                  No img
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-gray-900">
                                  {row.title}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {row.variantName
                                    ? `${row.variantName} / ${row.attributeName}`
                                    : row.attributeName}
                                  {row.sku ? ` • SKU: ${row.sku}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                onClick={() => handleToggleVisibility(row)}
                                title="Click to toggle Shop vs Component-Only"
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${row.showInShop
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-purple-100 text-purple-800"
                                  }`}
                              >
                                {row.showInShop ? "In Shop" : "Component Only"}
                              </button>
                              <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                {ITEM_TYPE_LABELS[row.itemType] || row.itemType}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${row.status === "out"
                                ? "bg-red-100 text-red-800"
                                : row.status === "low"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-green-100 text-green-800"
                                }`}
                            >
                              {row.stock}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                placeholder="Off"
                                value={draftVal}
                                onChange={(e) =>
                                  setThresholdDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded border border-gray-300 px-2 py-1 text-xs"
                              />
                              <button
                                onClick={() => handleSaveThreshold(row)}
                                disabled={savingThresholdKey === key}
                                className="rounded bg-gray-900 px-2 py-1 text-xs font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                              >
                                {savingThresholdKey === key ? "Saving..." : "Save"}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-600">
                            {row.usedInPackages.length > 0
                              ? row.usedInPackages.join(", ")
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => {
                                setAdjustTarget(row);
                                setAdjustMode("set");
                                setAdjustAmount(String(row.stock));
                                setAdjustNote("");
                              }}
                              className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                            >
                              Restock / Adjust
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: LOW-STOCK ALERTS */}
        {activeTab === "alerts" && (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                <p className="font-medium">All tracked items are above their alert thresholds!</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {alerts.map((a) => (
                  <div
                    key={`${a.productId}-${a.variantName}-${a.attributeName}`}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      {a.imageUrl ? (
                        <img
                          src={a.imageUrl}
                          alt={a.title}
                          className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 object-cover bg-gray-50"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-[10px] font-medium text-gray-400">
                          No img
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${a.severity === "out_of_stock"
                              ? "bg-red-600"
                              : "bg-amber-600"
                              }`}
                          >
                            {a.severity === "out_of_stock"
                              ? "OUT OF STOCK"
                              : "LOW STOCK"}
                          </span>
                          <span className="font-semibold text-gray-900">
                            {a.title}
                          </span>
                          <span className="text-xs text-gray-500">
                            ({a.variantName ? `${a.variantName} / ` : ""}
                            {a.attributeName})
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-600">
                          Current stock: <strong>{a.stock}</strong> | Threshold:{" "}
                          <strong>
                            {a.lowStockThreshold !== null
                              ? a.lowStockThreshold
                              : "—"}
                          </strong>
                          {a.usedInPackages?.length > 0 && (
                            <> | Used in: {a.usedInPackages.join(", ")}</>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setAdjustTarget({
                          productId: a.productId,
                          title: a.title,
                          showInShop: a.showInShop,
                          itemType: a.itemType,
                          variantName: a.variantName,
                          attributeName: a.attributeName,
                          sku: a.sku,
                          stock: a.stock,
                          lowStockThreshold: a.lowStockThreshold,
                          status: a.severity === "out_of_stock" ? "out" : "low",
                          usedInPackages: a.usedInPackages || [],
                          bundleComponentsCount: 0,
                        });
                        setAdjustMode("set");
                        setAdjustAmount(String(a.stock));
                        setAdjustNote("Restock from alert");
                      }}
                      className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                    >
                      Restock Now
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PACKAGE BOMS */}
        {activeTab === "package_boms" && (
          <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <label className="text-sm font-semibold text-gray-700">
                  Select Package:
                </label>
                <select
                  value={selectedPackageId}
                  onChange={(e) => handleSelectPackage(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium"
                >
                  {packages.map((pkg) => (
                    <option key={pkg._id} value={pkg._id}>
                      {pkg.name} {pkg.tier ? `(${pkg.tier})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleAddBomRow}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  + Add Component
                </button>
                <button
                  onClick={handleSaveBom}
                  disabled={savingBom || !selectedPackageId}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingBom ? "Saving..." : "Save Package Components"}
                </button>
              </div>
            </div>

            {bomDraft.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                No inventory components attached to this package yet. Click &quot;Add Component&quot; to map boxes, planners, or gift cards.
              </p>
            ) : (
              <div className="space-y-3">
                {bomDraft.map((comp, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 md:grid-cols-12 md:items-end"
                  >
                    <div className="md:col-span-4">
                      <label className="block text-xs font-medium text-gray-600">
                        {comp.variantSource === "edition" ? "Product" : "Item / SKU"}
                      </label>
                      {comp.variantSource === "edition" ? (
                        (() => {
                          const uniqueProducts = Array.from(
                            rows.reduce((map, r) => {
                              const existing = map.get(r.productId);
                              if (existing) {
                                existing.count += 1;
                                existing.totalStock += r.stock;
                              } else {
                                map.set(r.productId, {
                                  productId: r.productId,
                                  title: r.title,
                                  count: 1,
                                  totalStock: r.stock,
                                  firstVariant: r.variantName,
                                  firstAttribute: r.attributeName,
                                });
                              }
                              return map;
                            }, new Map<string, { productId: string; title: string; count: number; totalStock: number; firstVariant: string; firstAttribute: string }>())
                              .values()
                          );
                          return (
                            <select
                              value={comp.productId}
                              onChange={(e) => {
                                const pid = e.target.value;
                                const attrs = rows.filter((r) => r.productId === pid);
                                const first = attrs[0];
                                const canStillMap = attrs.length > 1;
                                const guess = (re: RegExp) =>
                                  attrs.find((r) => re.test(r.attributeName));
                                const ar = guess(/arab|عرب|\bar\b/i);
                                const en = guess(/eng|\ben\b/i);
                                const auto = [
                                  ar && { value: "ar", variantName: ar.variantName, attributeName: ar.attributeName },
                                  en && { value: "en", variantName: en.variantName, attributeName: en.attributeName },
                                ].filter(Boolean) as { value: string; variantName?: string; attributeName: string }[];

                                setBomDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                        ...item,
                                        productId: pid,
                                        variantName: first?.variantName || "",
                                        attributeName: first?.attributeName || "",
                                        variantSource: canStillMap ? "edition" : "fixed",
                                        optionMap: canStillMap ? auto : [],
                                      }
                                      : item
                                  )
                                );
                              }}
                              className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              <option value="">Select a product...</option>
                              {uniqueProducts.map((p) => (
                                <option key={p.productId} value={p.productId}>
                                  {p.title} ({p.count} {p.count === 1 ? "version" : "versions"} — Total Stock: {p.totalStock})
                                </option>
                              ))}
                            </select>
                          );
                        })()
                      ) : (
                        <select
                          value={`${comp.productId}::${comp.variantName || ""}::${comp.attributeName || ""}`}
                          onChange={(e) => {
                            const [pid, vName, aName] = e.target.value.split("::");
                            setBomDraft((prev) =>
                              prev.map((item, i) => {
                                if (i !== idx) return item;
                                const switchedProduct = item.productId !== pid;
                                const auto = switchedProduct ? buildAutoEditionMapping(pid) : null;
                                return {
                                  ...item,
                                  productId: pid,
                                  variantName: vName,
                                  attributeName: aName,
                                  ...(auto
                                    ? {
                                      variantSource: auto.variantSource,
                                      optionMap: auto.optionMap,
                                      ...(auto.variantSource === "edition" ? { edition: "all" as const } : {}),
                                    }
                                    : {}),
                                };
                              })
                            );
                          }}
                          className="mt-1 w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="::::">Select an item...</option>
                          {rows.map((r) => (
                            <option
                              key={rowKey(r)}
                              value={`${r.productId}::${r.variantName}::${r.attributeName}`}
                            >
                              {r.title} ({r.variantName ? `${r.variantName} / ` : ""}
                              {r.attributeName}) — Stock: {r.stock}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="md:col-span-1">
                      <label className="block text-xs font-medium text-gray-600">
                        Qty
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={comp.quantity}
                        onChange={(e) =>
                          setBomDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                  ...item,
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                }
                                : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-gray-600">
                        Edition Rule
                      </label>
                      <select
                        value={comp.variantSource === "edition" ? "all" : comp.edition}
                        disabled={comp.variantSource === "edition"}
                        title={
                          comp.variantSource === "edition"
                            ? "Not needed: this line follows the edition toggle"
                            : ""
                        }
                        onChange={(e) =>
                          setBomDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                  ...item,
                                  edition: e.target.value as "all" | "ar" | "en",
                                }
                                : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="all">All Editions</option>
                        <option value="ar">Arabic Only (ar)</option>
                        <option value="en">English Only (en)</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-gray-600">
                        Outlet Rule
                      </label>
                      <select
                        value={comp.outletMode}
                        onChange={(e) =>
                          setBomDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                  ...item,
                                  outletMode: e.target.value as
                                    | "all"
                                    | "outlet_only"
                                    | "standard_only",
                                }
                                : item
                            )
                          )
                        }
                        className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="all">All</option>
                        <option value="standard_only">Standard Only</option>
                        <option value="outlet_only">Outlet Only</option>
                      </select>
                    </div>

                    {/* <div className="md:col-span-2 flex items-center gap-2 pb-1.5">
                      <input
                        id={`gift-${idx}`}
                        type="checkbox"
                        checked={comp.onlyWhenGift}
                        onChange={(e) =>
                          setBomDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, onlyWhenGift: e.target.checked }
                                : item
                            )
                          )
                        }
                      />
                      <label
                        htmlFor={`gift-${idx}`}
                        className="text-xs font-medium text-gray-700"
                      >
                        Only if Gift
                      </label>
                    </div> */}

                    <div className="md:col-span-1 text-right">
                      <button
                        onClick={() =>
                          setBomDraft((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        title="Remove component"
                      >
                        Remove
                      </button>
                    </div>

                    {/* Version source: fixed attribute vs. customer's edition toggle */}
                    {(() => {
                      const productAttrs = rows.filter(
                        (r) => r.productId === comp.productId
                      );
                      const canMap = productAttrs.length > 1;
                      const isMapped = comp.variantSource === "edition";
                      const mapFor = (val: "ar" | "en") =>
                        (comp.optionMap || []).find((m) => m.value === val);
                      const setMap = (val: "ar" | "en", key: string) => {
                        const [, vName, aName] = key.split("::");
                        setBomDraft((prev) =>
                          prev.map((item, i) => {
                            if (i !== idx) return item;
                            const others = (item.optionMap || []).filter(
                              (m) => m.value !== val
                            );
                            return {
                              ...item,
                              optionMap: aName
                                ? [...others, { value: val, variantName: vName, attributeName: aName }]
                                : others,
                            };
                          })
                        );
                      };

                      return (
                        <div className="md:col-span-12 flex flex-wrap items-end gap-3 rounded-md border border-dashed border-gray-300 bg-white px-3 py-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600">
                              Version deducted
                            </label>
                            <select
                              value={isMapped ? "edition" : "fixed"}
                              disabled={!canMap && !isMapped}
                              onChange={(e) => {
                                const nextSource = e.target.value as "fixed" | "edition";
                                setBomDraft((prev) =>
                                  prev.map((item, i) => {
                                    if (i !== idx) return item;
                                    if (nextSource === "fixed") {
                                      return { ...item, variantSource: "fixed" };
                                    }
                                    // Auto-guess AR/EN attributes by name
                                    const guess = (re: RegExp) =>
                                      productAttrs.find((r) => re.test(r.attributeName));
                                    const ar = guess(/arab|عرب|\bar\b/i);
                                    const en = guess(/eng|\ben\b/i);
                                    const auto = [
                                      ar && { value: "ar", variantName: ar.variantName, attributeName: ar.attributeName },
                                      en && { value: "en", variantName: en.variantName, attributeName: en.attributeName },
                                    ].filter(Boolean) as { value: string; variantName?: string; attributeName: string }[];
                                    return {
                                      ...item,
                                      variantSource: "edition",
                                      edition: "all",
                                      optionMap:
                                        (item.optionMap || []).length > 0 ? item.optionMap : auto,
                                    };
                                  })
                                );
                              }}
                              className="mt-1 rounded border border-gray-300 bg-white px-2 py-1.5 text-xs disabled:bg-gray-100"
                              title={
                                !canMap
                                  ? "This item has only one version. Use 'Merge into Versions' to combine AR/EN items first."
                                  : ""
                              }
                            >
                              <option value="fixed">Always the selected version above</option>
                              <option value="edition">Follow customer&apos;s Edition toggle (AR/EN)</option>
                            </select>
                          </div>

                          {isMapped &&
                            ([
                              { val: "ar" as const, label: "If Arabic Edition (ar) →" },
                              { val: "en" as const, label: "If English Edition (en) →" },
                            ]).map(({ val, label }) => {
                              const m = mapFor(val);
                              const current = m
                                ? `${comp.productId}::${m.variantName || ""}::${m.attributeName}`
                                : "";
                              return (
                                <div key={val}>
                                  <label className="block text-[11px] font-semibold text-gray-600">
                                    {label}
                                  </label>
                                  <select
                                    value={current}
                                    onChange={(e) => setMap(val, e.target.value)}
                                    className={`mt-1 rounded border px-2 py-1.5 text-xs ${m ? "border-gray-300 bg-white" : "border-amber-400 bg-amber-50"
                                      }`}
                                  >
                                    <option value="">Not mapped (uses version above)</option>
                                    {productAttrs.map((r) => (
                                      <option
                                        key={rowKey(r)}
                                        value={`${r.productId}::${r.variantName}::${r.attributeName}`}
                                      >
                                        {r.attributeName} — Stock: {r.stock}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}

                          {!canMap && !isMapped && (
                            <span className="text-[11px] text-gray-400">
                              Single-version item. To follow the AR/EN toggle, merge the AR &amp; EN items into one item with versions.
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: ORDER RULES */}
        <MergeItemsModal
          isOpen={mergeOpen}
          onClose={() => setMergeOpen(false)}
          rows={rows}
          onMerged={() => {
            fetchInventory();
            fetchAlerts();
            fetchPackages();
          }}
        />
        {activeTab === "order_rules" && (
          <OrderFulfillmentRulesTab skus={rows} packages={packages} />
        )}

        {/* TAB 4: MOVEMENT HISTORY */}
        {activeTab === "movements" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
              <select
                value={movTypeFilter}
                onChange={(e) => {
                  setMovTypeFilter(e.target.value);
                  setMovPage(1);
                }}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
              >
                <option value="all">All Movement Types</option>
                <option value="sale">Shop Sale</option>
                <option value="package_sale">Package Sale</option>
                <option value="bundle_component_sale">Bundle Component</option>
                <option value="order_fulfillment">Order Fulfillment (Box / Card)</option>
                <option value="restock">Restock</option>
                <option value="manual_adjustment">Manual Adjustment</option>
                <option value="return_restock">Return Restock</option>
                <option value="cancellation_restock">Cancellation Restock</option>
              </select>
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={movOutOfStockOnly}
                  onChange={(e) => {
                    setMovOutOfStockOnly(e.target.checked);
                    setMovPage(1);
                  }}
                />
                Sold while out of stock only
              </label>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-center">Delta</th>
                    <th className="px-4 py-3 text-center">Before → After</th>
                    <th className="px-4 py-3">By / Source</th>
                    <th className="px-4 py-3">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        No inventory movements logged yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m._id} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 text-gray-500">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-gray-900">
                          {m.productTitle || m.productId}
                          <div className="text-[11px] font-normal text-gray-500">
                            {m.variantName ? `${m.variantName} / ` : ""}
                            {m.attributeName}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="rounded bg-gray-100 px-2 py-0.5 font-medium text-gray-700">
                            {m.type}
                          </span>
                          {m.soldWhileOutOfStock && (
                            <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              OOS Sale
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-center font-bold ${m.delta > 0 ? "text-emerald-600" : "text-red-600"
                            }`}
                        >
                          {m.delta > 0 ? `+${m.delta}` : m.delta}
                        </td>
                        <td className="px-4 py-2.5 text-center text-gray-600">
                          {m.previousStock} → <strong>{m.newStock}</strong>
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">
                          {m.performedBy} ({m.sourceType})
                        </td>
                        <td className="px-4 py-2.5 text-gray-500">
                          {m.note || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {movTotalPages > 1 && (
              <div className="flex items-center justify-end gap-2">
                <button
                  disabled={movPage <= 1}
                  onClick={() => setMovPage((p) => p - 1)}
                  className="rounded border px-3 py-1 text-xs disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="text-xs text-gray-600">
                  Page {movPage} of {movTotalPages}
                </span>
                <button
                  disabled={movPage >= movTotalPages}
                  onClick={() => setMovPage((p) => p + 1)}
                  className="rounded border px-3 py-1 text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: ALERT SETTINGS */}
        {activeTab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-base font-bold text-gray-900">
              Notification &amp; Return Settings
            </h2>
            <p className="text-xs text-gray-500">
              Low-stock thresholds are configured per product/attribute in the Stock tab.
            </p>

            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={settings.alertsEnabled}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    alertsEnabled: e.target.checked,
                  }))
                }
              />
              Enable Low-Stock &amp; Out-of-Stock Email Alerts
            </label>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Alert Recipient Emails (comma-separated)
              </label>
              <textarea
                rows={3}
                value={emailsInput}
                onChange={(e) => setEmailsInput(e.target.value)}
                placeholder="orders@shopwifeyforlifey.com"
                className="mt-1 w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-primary"
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={settings.autoRestockOnReturn}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    autoRestockOnReturn: e.target.checked,
                  }))
                }
              />
              Automatically restock items when Bosta marks shipment Returned / Cancelled (excludes Lost/Damaged)
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
          </form>
        )}

        {/* MODAL: UPDATE STOCK */}
        {adjustTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">
                  Update Stock
                </h3>
                <button
                  onClick={() => setAdjustTarget(null)}
                  className="rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
              <p className="mb-4 text-sm text-gray-600">
                <strong>{adjustTarget.title}</strong> (
                {adjustTarget.variantName
                  ? `${adjustTarget.variantName} / `
                  : ""}
                {adjustTarget.attributeName})
              </p>
              <form onSubmit={handleSubmitAdjust} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Current Stock
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Note / Reason (optional)
                  </label>
                  <input
                    type="text"
                    value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)}
                    placeholder="e.g. New warehouse batch"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustTarget(null)}
                    className="rounded-lg border px-4 py-2 text-xs font-medium text-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAdjust}
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {submittingAdjust ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: CREATE COMPONENT-ONLY / SUPPLY ITEM */}
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">
                  Add Inventory Supply / Item
                </h3>
                <button
                  onClick={() => setCreateOpen(false)}
                  className="rounded border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
              <form onSubmit={handleCreateItem} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      Item Name (EN) *
                    </label>
                    <input
                      type="text"
                      required
                      value={newItem.title}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="e.g. Shipping Box"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      Item Name (AR)
                    </label>
                    <input
                      type="text"
                      value={newItem.titleAr}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, titleAr: e.target.value }))
                      }
                      placeholder="مثال: بوكس الشحن"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      Item Type
                    </label>
                    <select
                      value={newItem.itemType}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, itemType: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="packaging">Packaging (Box / Bag)</option>
                      <option value="gift_card">Gift Card</option>
                      <option value="planner">Planner</option>
                      <option value="addon">Add-on</option>
                      <option value="product">Shop Product</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      SKU (optional)
                    </label>
                    <input
                      type="text"
                      value={newItem.sku}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, sku: e.target.value }))
                      }
                      placeholder="e.g. BOX-STD-01"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      Initial Stock *
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={newItem.stock}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, stock: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700">
                      Low-Stock Alert Threshold
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newItem.lowStockThreshold}
                      onChange={(e) =>
                        setNewItem((p) => ({
                          ...p,
                          lowStockThreshold: e.target.value,
                        }))
                      }
                      placeholder="Leave blank to disable"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={newItem.showInShop}
                    onChange={(e) =>
                      setNewItem((p) => ({
                        ...p,
                        showInShop: e.target.checked,
                      }))
                    }
                  />
                  Show standalone in public shop (uncheck for component-only items like boxes &amp; gift cards)
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-lg border px-4 py-2 text-xs font-medium text-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingItem}
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {creatingItem ? "Creating..." : "Create Item"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}
