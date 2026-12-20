"use client";

import DefaultLayout from "@/components/Layouts/DefaultLayout";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import axios from "axios";
import { toast, Toaster } from "react-hot-toast";
import { IUser } from "@/app/models/userModel";

// ─── Types ───────────────────────────────────────────────────────────────────
type DestinationType =
  | ""
  | "product"
  | "playlist"
  | "session"
  | "blog"
  | "experience"
  | "partner";

interface DestinationOption {
  value: string; // _id for most types, slug for blog
  label: string;
  sublabel?: string;
  link?: string; // for partner
}

interface EngagementStats {
  openedFromPush: number;
  openedFromInbox: number;
  openedTotal: number;
  tapped: number;
  booked: number;
  tapRate: number;
}

interface NotificationSummary {
  _id: string;
  title: string;
  body: string;
  link?: string;
  destinationType?: string;
  destinationId?: string;
  destinationUrl?: string;
  destinationLabel?: string;
  buttonLabel?: string;
  partnerId?: string;
  targetType: "all" | "specific";
  totalRecipients: number;
  deliveryStats: {
    requested: number;
    delivered: number;
    failed: number;
  };
  engagementStats: EngagementStats;
  status: "active" | "deleted" | "expired";
  deletedAt?: string;
  createdAt: string;
}

interface RecipientDetail {
  userId: {
    _id: string;
    username: string;
    email: string;
    firstName?: string;
    lastName?: string;
    imageURL?: string;
  };
  seen: boolean;
  seenAt?: string;
}

interface NotificationDetail {
  _id: string;
  title: string;
  body: string;
  link?: string;
  destinationType?: string;
  destinationId?: string;
  destinationUrl?: string;
  destinationLabel?: string;
  buttonLabel?: string;
  partnerId?: string;
  targetType: "all" | "specific";
  recipients: RecipientDetail[];
  deliveryStats: {
    requested: number;
    delivered: number;
    failed: number;
  };
  engagementStats: EngagementStats;
  status: "active" | "deleted" | "expired";
  deletedAt?: string;
  createdAt: string;
}

const DESTINATION_OPTIONS: Array<{ value: DestinationType; label: string }> = [
  { value: "", label: "None (title & message only)" },
  { value: "product", label: "Product" },
  { value: "playlist", label: "Playlist" },
  { value: "session", label: "Session" },
  { value: "blog", label: "Blog post" },
  { value: "experience", label: "Experience (Package)" },
  { value: "partner", label: "Partner" },
];

const formatPercent = (rate: number) => `${(rate * 100).toFixed(1)}%`;

// ─── Component ───────────────────────────────────────────────────────────────
const NotificationsPage = () => {
  // Send form state
  const [targetType, setTargetType] = useState<"all" | "specific">("all");
  const [users, setUsers] = useState<IUser[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  // Destination state
  const [destinationType, setDestinationType] = useState<DestinationType>("");
  const [destinationId, setDestinationId] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [buttonLabel, setButtonLabel] = useState("");
  const [destinationSearch, setDestinationSearch] = useState("");
  const [destinationItems, setDestinationItems] = useState<DestinationOption[]>([]);
  const [destinationLoading, setDestinationLoading] = useState(false);

  // Partners list (reused for history partner filter)
  const [partners, setPartners] = useState<DestinationOption[]>([]);
  const [partnerFilter, setPartnerFilter] = useState<string>("all");

  const [loading, setLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [lastResult, setLastResult] = useState<any | null>(null);

  // User selection filters
  const [userSearch, setUserSearch] = useState("");
  const [packageFilter, setPackageFilter] = useState<string>("all");

  // History state
  const [notifications, setNotifications] = useState<NotificationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Detail modal state
  const [detailNotification, setDetailNotification] =
    useState<NotificationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);

  // Delete confirmation state
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // ─── Data Fetching ───────────────────────────────────────────────────────
  const fetchNotifications = useCallback(async (selectedPartner = partnerFilter) => {
    setHistoryLoading(true);
    try {
      const qs =
        selectedPartner && selectedPartner !== "all"
          ? `?partnerId=${encodeURIComponent(selectedPartner)}`
          : "";
      const res = await axios.get(`/api/notifications${qs}`);
      setNotifications(
        Array.isArray(res.data?.data?.notifications)
          ? res.data.data.notifications
          : [],
      );
    } catch (error) {
      console.error("Error fetching notification history:", error);
      toast.error("Failed to load notification history.");
    } finally {
      setHistoryLoading(false);
    }
  }, [partnerFilter]);

  const fetchPartners = useCallback(async () => {
    try {
      const res = await axios.get("/api/partners");
      const raw = Array.isArray(res.data?.data) ? res.data.data : [];
      const mapped: DestinationOption[] = raw.filter(Boolean).map((p: any) => ({
        value: String(p._id),
        label: p.brand || "Unnamed Partner",
        sublabel: p.offer || "",
        link: typeof p.link === "string" ? p.link.trim() : "",
      }));
      setPartners(mapped);
      return mapped;
    } catch (error) {
      console.error("Error fetching partners:", error);
      return [];
    }
  }, []);

  useEffect(() => {
    fetchNotifications(partnerFilter);
  }, [fetchNotifications, partnerFilter]);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  useEffect(() => {
    if (targetType === "specific" && users.length === 0) {
      fetchUsers();
    }
  }, [targetType]);

  // Load items whenever destinationType changes
  useEffect(() => {
    setDestinationId("");
    setDestinationSearch("");
    if (destinationType !== "partner") {
      setDestinationUrl("");
    }
    if (!destinationType) {
      setDestinationItems([]);
      return;
    }

    let cancelled = false;
    const loadDestinationItems = async () => {
      setDestinationLoading(true);
      try {
        if (destinationType === "partner") {
          const list = partners.length > 0 ? partners : await fetchPartners();
          if (!cancelled) setDestinationItems(list);
          return;
        }

        const endpointMap: Record<Exclude<DestinationType, "" | "partner">, string> = {
          product: "/api/products?all=true",
          playlist: "/api/playlists",
          session: "/api/partner-sessions",
          blog: "/api/blogs?all=true",
          experience: "/api/packages?all=true",
        };

        const res = await axios.get(endpointMap[destinationType]);
        const raw = Array.isArray(res.data?.data) ? res.data.data : [];

        const mapped: DestinationOption[] = raw
          .filter(Boolean)
          .map((item: any) => {
            if (destinationType === "product") {
              return { value: String(item._id), label: item.title || String(item._id) };
            }
            if (destinationType === "playlist") {
              return { value: String(item._id), label: item.title || String(item._id) };
            }
            if (destinationType === "session") {
              return {
                value: String(item._id),
                label: item.title || String(item._id),
                sublabel: item.partnerName || "",
              };
            }
            if (destinationType === "blog") {
              return {
                value: String(item.slug || ""),
                label: item.title || String(item.slug || ""),
                sublabel: item.slug || "",
              };
            }
            // experience (package)
            return { value: String(item._id), label: item.name || String(item._id) };
          })
          .filter((o: DestinationOption) => Boolean(o.value));

        if (!cancelled) setDestinationItems(mapped);
      } catch (error) {
        console.error(`Error loading ${destinationType} options:`, error);
        if (!cancelled) {
          toast.error(`Failed to load ${destinationType} list.`);
          setDestinationItems([]);
        }
      } finally {
        if (!cancelled) setDestinationLoading(false);
      }
    };

    loadDestinationItems();
    return () => {
      cancelled = true;
    };
  }, [destinationType, partners, fetchPartners]);

  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await axios.get("/api/users?all=true&hasPushToken=true");
      setUsers(Array.isArray(res.data?.data?.users) ? res.data.data.users : []);
    } catch (error) {
      console.error("Error fetching users:", error);
      toast.error("Failed to load users for selection.");
    } finally {
      setUsersLoading(false);
    }
  };

  // ─── Derived values ──────────────────────────────────────────────────────
  const filteredDestinationItems = useMemo(() => {
    const q = destinationSearch.trim().toLowerCase();
    if (!q) return destinationItems;
    return destinationItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel || "").toLowerCase().includes(q),
    );
  }, [destinationItems, destinationSearch]);

  const selectedDestinationItem = useMemo(
    () => destinationItems.find((i) => i.value === destinationId) || null,
    [destinationItems, destinationId],
  );

  const partnerMissingLinkWarning =
    destinationType === "partner" &&
    selectedDestinationItem !== null &&
    !selectedDestinationItem.link &&
    !destinationUrl.trim();

  const offerUrlInvalid =
    destinationType === "partner" &&
    destinationUrl.trim() !== "" &&
    !destinationUrl.trim().startsWith("https://");

  const availablePackages = useMemo(() => {
    const pkgMap = new Map<string, string>();
    users.forEach((u) => {
      const subs = (u as any).subscriptions ?? [];
      subs.forEach((sub: any) => {
        const pkg = sub.packageID;
        if (pkg && pkg._id && pkg.name) {
          pkgMap.set(String(pkg._id), pkg.name);
        }
      });
    });
    return Array.from(pkgMap.entries()).map(([id, name]) => ({ id, name }));
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = userSearch.toLowerCase();
      const matchSearch =
        !q ||
        (u.username || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        ((u.firstName || "") + " " + (u.lastName || "")).toLowerCase().includes(q);

      if (!matchSearch) return false;
      if (packageFilter === "all") return true;

      const subs = (u as any).subscriptions ?? [];
      return subs.some(
        (sub: any) =>
          sub.packageID && String(sub.packageID._id) === packageFilter,
      );
    });
  }, [users, userSearch, packageFilter]);

  const displayedUsers = useMemo(() => filteredUsers.slice(0, 80), [filteredUsers]);

  // ─── Handlers ────────────────────────────────────────────────────────────
  const handleUserToggle = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleSelectAll = () => {
    const filteredIds = filteredUsers.map((u) => String(u._id));
    setSelectedUserIds((prev) => {
      const existing = new Set(prev);
      filteredIds.forEach((id) => existing.add(id));
      return Array.from(existing);
    });
  };

  const handleSelectNone = () => {
    const filteredIds = new Set(filteredUsers.map((u) => String(u._id)));
    setSelectedUserIds((prev) => prev.filter((id) => !filteredIds.has(id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !message.trim()) {
      toast.error("Please provide both a title and a message.");
      return;
    }

    if (targetType === "specific" && selectedUserIds.length === 0) {
      toast.error("Please select at least one user.");
      return;
    }

    if (destinationType && !destinationId) {
      toast.error(`Please select a ${destinationType}.`);
      return;
    }

    if (offerUrlInvalid) {
      toast.error("Offer link must start with https://");
      return;
    }

    if (buttonLabel.trim().length > 24) {
      toast.error("Button label must be 24 characters or fewer.");
      return;
    }

    setLoading(true);
    setLastResult(null);
    try {
      const payload: Record<string, unknown> = {
        userIds: targetType === "all" ? ["all"] : selectedUserIds,
        title: title.trim(),
        message: message.trim(),
      };
      if (destinationType && destinationId) {
        payload.destinationType = destinationType;
        payload.destinationId = destinationId;
        if (destinationType === "partner" && destinationUrl.trim()) {
          payload.destinationUrl = destinationUrl.trim();
        }
      }
      if (buttonLabel.trim()) {
        payload.buttonLabel = buttonLabel.trim();
      }

      const res = await axios.post("/api/notifications", payload);
      const data = res.data.data;
      setLastResult(data);

      toast.success(
        `Notifications sent! Delivered: ${data.delivered}, Failed: ${data.failed}`,
      );

      // Reset form
      setTitle("");
      setMessage("");
      setDestinationType("");
      setDestinationId("");
      setDestinationUrl("");
      setButtonLabel("");
      setDestinationSearch("");
      if (targetType === "specific") {
        setSelectedUserIds([]);
        setTargetType("all");
      }

      fetchNotifications(partnerFilter);
    } catch (error: any) {
      console.error("Error sending notifications:", error);
      toast.error(
        error.response?.data?.error || "Failed to send notifications.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetail = async (id: string) => {
    setDetailLoading(true);
    setShowDetailModal(true);
    try {
      const res = await axios.get(`/api/notifications/${id}`);
      setDetailNotification(res.data.data.notification);
    } catch (error) {
      console.error("Error fetching notification detail:", error);
      toast.error("Failed to load notification details.");
      setShowDetailModal(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRefreshDelivery = async (id: string) => {
    setRefreshLoading(true);
    try {
      const res = await axios.patch(`/api/notifications/${id}`);
      const updatedStats = res.data.data.deliveryStats;
      toast.success(
        `Updated: ${updatedStats.delivered} delivered, ${updatedStats.failed} failed`,
      );

      setNotifications((prev) =>
        prev.map((n) =>
          n._id === id ? { ...n, deliveryStats: updatedStats } : n,
        ),
      );

      if (detailNotification && detailNotification._id === id) {
        setDetailNotification((prev) =>
          prev ? { ...prev, deliveryStats: updatedStats } : null,
        );
      }
    } catch (error: any) {
      console.error("Error refreshing delivery status:", error);
      toast.error(
        error.response?.data?.error || "Failed to refresh delivery status",
      );
    } finally {
      setRefreshLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleteLoading(true);
    try {
      await axios.delete(`/api/notifications?id=${deleteId}`);
      toast.success("Notification deleted (totals kept in stats).");
      setDeleteId(null);
      fetchNotifications(partnerFilter);
    } catch (error) {
      console.error("Error deleting notification:", error);
      toast.error("Failed to delete notification.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const renderStatusBadge = (status: "active" | "deleted" | "expired") => {
    if (status === "deleted") {
      return (
        <span className="ml-1.5 inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-600">
          deleted
        </span>
      );
    }
    if (status === "expired") {
      return (
        <span className="ml-1.5 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-500">
          expired
        </span>
      );
    }
    return null;
  };

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <DefaultLayout>
      <Toaster position="top-right" />
      <div className="flex h-auto min-h-screen w-full flex-col items-center justify-start gap-6 bg-backgroundColor px-4 py-6 md:px-8">
        {/* ═══ SEND FORM ═══ */}
        <div className="w-full max-w-6xl rounded-2xl bg-white p-8 shadow-sm">
          <h2 className="mb-1 text-2xl font-bold text-gray-800">
            Push Notifications
          </h2>
          <p className="mb-8 text-gray-500">
            Send push notifications to your mobile app users.
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Target Selection */}
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-gray-700">
                Target Audience
              </label>
              <div className="flex items-center gap-6">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="targetType"
                    value="all"
                    checked={targetType === "all"}
                    onChange={() => setTargetType("all")}
                    className="h-4 w-4 border-gray-300 text-accent focus:ring-accent"
                  />
                  <span>All Users (with active push tokens)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="targetType"
                    value="specific"
                    checked={targetType === "specific"}
                    onChange={() => setTargetType("specific")}
                    className="h-4 w-4 border-gray-300 text-accent focus:ring-accent"
                  />
                  <span>Specific Users</span>
                </label>
              </div>
            </div>

            {/* User Selection Panel */}
            {targetType === "specific" && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/50">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
                  <span className="text-sm font-semibold text-gray-700">
                    Select Users (with active mobile tokens)
                    {selectedUserIds.length > 0 && (
                      <span className="ml-2 inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-white">
                        {selectedUserIds.length}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50"
                    >
                      Select All ({filteredUsers.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectNone}
                      className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-3">
                  <div className="relative flex-1 min-w-[180px]">
                    <svg
                      className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-4.35-4.35M17 11A6 6 0 105 11a6 6 0 0012 0z"
                      />
                    </svg>
                    <input
                      type="text"
                      placeholder="Search by name or email…"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  {availablePackages.length > 0 && (
                    <select
                      value={packageFilter}
                      onChange={(e) => setPackageFilter(e.target.value)}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      <option value="all">All users</option>
                      {availablePackages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto p-2">
                  {usersLoading ? (
                    <div className="flex items-center justify-center py-8 text-gray-500">
                      <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"></div>
                      Loading users…
                    </div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="py-8 text-center text-sm text-gray-400">
                      {userSearch || packageFilter !== "all"
                        ? "No users match your filters."
                        : "No users found."}
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {displayedUsers.map((user) => {
                        const id = String(user._id);
                        const isChecked = selectedUserIds.includes(id);
                        const subs = (user as any).subscriptions ?? [];
                        const pkgNames: string[] = Array.from(
                          new Set(
                            subs
                              .filter((s: any) => s.packageID?.name)
                              .map((s: any) => s.packageID.name as string),
                          ),
                        );
                        return (
                          <label
                            key={id}
                            className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                              isChecked ? "bg-accent/10" : "hover:bg-white"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleUserToggle(id)}
                              className="h-4 w-4 rounded border-gray-300 text-accent focus:ring-accent"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="truncate text-sm font-medium text-gray-800">
                                {user.firstName || user.lastName
                                  ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim()
                                  : user.username}
                              </p>
                              <p className="truncate text-xs text-gray-500">
                                {user.email}
                              </p>
                            </div>
                            {pkgNames.length > 0 && (
                              <div className="flex flex-wrap justify-end gap-1 shrink-0">
                                {pkgNames.slice(0, 2).map((name) => (
                                  <span
                                    key={name}
                                    className="inline-block rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-medium text-purple-700"
                                  >
                                    {name}
                                  </span>
                                ))}
                                {pkgNames.length > 2 && (
                                  <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                                    +{pkgNames.length - 2}
                                  </span>
                                )}
                              </div>
                            )}
                          </label>
                        );
                      })}
                      {filteredUsers.length > displayedUsers.length && (
                        <p className="py-2 text-center text-xs text-gray-400">
                          Showing first {displayedUsers.length} of{" "}
                          {filteredUsers.length} matching users. Type to search
                          specifically.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-200 px-4 py-2 text-xs text-gray-400">
                  Showing {displayedUsers.length} of {filteredUsers.length}{" "}
                  matching users ({users.length} total with active mobile tokens)
                  {selectedUserIds.length > 0
                    ? ` · ${selectedUserIds.length} selected`
                    : ""}
                </div>
              </div>
            )}

            {/* Title */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-sm font-semibold text-gray-700">
                  Notification Title
                </label>
                <span className="text-xs text-gray-400">
                  {title.length} chars
                </span>
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="e.g., New Workshop Available!"
                required
              />
              {destinationType && (
                <p className="mt-1 text-xs text-amber-600">
                  Keep it short: about 30 characters for the title and 80 for the
                  message.
                </p>
              )}
            </div>

            {/* Message */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-sm font-semibold text-gray-700">
                  Message
                </label>
                <span className="text-xs text-gray-400">
                  {message.length} chars
                </span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="min-h-[120px] w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="Enter the notification message here..."
                required
              />
              {destinationType && (
                <p className="mt-1 text-xs text-amber-600">
                  With a button, the popup shows 2 lines of title and 2–3 lines of
                  message before scrolling.
                </p>
              )}
            </div>

            {/* Destination Picker */}
            <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-semibold text-gray-700">
                  Destination
                </label>
                <select
                  value={destinationType}
                  onChange={(e) =>
                    setDestinationType(e.target.value as DestinationType)
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {DESTINATION_OPTIONS.map((opt) => (
                    <option key={opt.value || "none"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {destinationType && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Select {destinationType}
                    </label>
                    <input
                      type="text"
                      value={destinationSearch}
                      onChange={(e) => setDestinationSearch(e.target.value)}
                      placeholder={`Search ${destinationType}s…`}
                      className="mb-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    {destinationLoading ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-gray-500">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"></div>
                        Loading {destinationType}s…
                      </div>
                    ) : (
                      <select
                        value={destinationId}
                        onChange={(e) => setDestinationId(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                        required
                      >
                        <option value="">
                          Choose a {destinationType} ({filteredDestinationItems.length}{" "}
                          found)
                        </option>
                        {filteredDestinationItems.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                            {item.sublabel ? ` — ${item.sublabel}` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Partner optional offer link */}
                  {destinationType === "partner" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-600">
                        Offer link (Optional, https:// only)
                      </label>
                      <input
                        type="url"
                        value={destinationUrl}
                        onChange={(e) => setDestinationUrl(e.target.value)}
                        className={`w-full rounded-lg border bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent ${
                          offerUrlInvalid ? "border-red-400" : "border-gray-300"
                        }`}
                        placeholder="https://partner-website.com/offer"
                      />
                      {offerUrlInvalid && (
                        <p className="mt-1 text-xs text-red-600">
                          Offer link must start with https://
                        </p>
                      )}
                      {partnerMissingLinkWarning && (
                        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                          This partner has no website link, so the notification
                          will have no button.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Button label */}
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-semibold uppercase tracking-wide text-gray-600">
                        Button Label (Optional)
                      </label>
                      <span className="text-xs text-gray-400">
                        {buttonLabel.length}/24
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={24}
                      value={buttonLabel}
                      onChange={(e) => setButtonLabel(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                      placeholder={
                        destinationType === "partner"
                          ? "Default: See the offer"
                          : "Default: Take a look"
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Submit */}
            <div className="flex justify-end border-t border-gray-100 pt-4">
              <button
                type="submit"
                disabled={loading || offerUrlInvalid}
                className="flex items-center gap-2 rounded-xl bg-primary px-8 py-3 font-semibold text-white transition-all hover:bg-opacity-90 disabled:opacity-50"
              >
                {loading && (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                )}
                Send Notification
              </button>
            </div>
          </form>

          {/* Send Result */}
          {lastResult && (
            <div className="mt-8 rounded-xl border border-gray-100 bg-gray-50 p-6">
              <h3 className="mb-4 text-lg font-bold text-gray-800">
                Expo Push Delivery Result
              </h3>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-lg bg-white p-3 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Tokens
                  </p>
                  <p className="text-xl font-bold text-primary">
                    {lastResult.tokenCount}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-3 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Accepted
                  </p>
                  <p className="text-xl font-bold text-green-600">
                    {lastResult.sendAccepted}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-3 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Rejected
                  </p>
                  <p className="text-xl font-bold text-red-500">
                    {lastResult.sendRejected}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-3 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Delivered
                  </p>
                  <p className="text-xl font-bold text-green-700">
                    {lastResult.delivered}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-3 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Failed
                  </p>
                  <p className="text-xl font-bold text-red-700">
                    {lastResult.failed}
                  </p>
                </div>
              </div>

              {lastResult.failures && lastResult.failures.length > 0 && (
                <div className="mt-6">
                  <p className="mb-2 text-sm font-semibold text-gray-700">
                    Detailed Failures:
                  </p>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-200 bg-white p-3 text-xs">
                    {lastResult.failures.map((f: any, i: number) => (
                      <div
                        key={i}
                        className="mb-1 border-b border-gray-50 pb-1 last:border-0"
                      >
                        <span className="font-mono text-gray-500">
                          {f.ticketId}:
                        </span>{" "}
                        <span className="text-red-600">{f.error}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ═══ NOTIFICATION HISTORY ═══ */}
        <div className="w-full max-w-6xl rounded-2xl bg-white p-8 shadow-sm">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">
                Sent Notifications
              </h2>
              <p className="text-sm text-gray-500">
                Permanent campaign stats across push and inbox.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {/* Partner filter */}
              <select
                value={partnerFilter}
                onChange={(e) => setPartnerFilter(e.target.value)}
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="all">All campaigns</option>
                {partners.map((p) => (
                  <option key={p.value} value={p.value}>
                    Partner: {p.label}
                  </option>
                ))}
              </select>

              <button
                onClick={() => fetchNotifications(partnerFilter)}
                disabled={historyLoading}
                className="flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                {historyLoading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-400 border-t-transparent"></div>
                ) : (
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                )}
                Refresh
              </button>
            </div>
          </div>

          {historyLoading && notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="h-8 w-8 animate-spin rounded-full border-3 border-accent border-t-transparent"></div>
              <p className="mt-3 text-sm text-gray-500">
                Loading notifications...
              </p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16">
              <svg
                className="mb-3 h-12 w-12 text-gray-300"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              <p className="text-gray-500">No notifications found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <th className="px-3 py-3">Sent</th>
                    <th className="px-3 py-3">Title</th>
                    <th className="px-3 py-3">Destination</th>
                    <th className="px-3 py-3 text-center">Req / Deliv</th>
                    <th className="px-3 py-3 text-center">Opened</th>
                    <th className="px-3 py-3 text-center">Tapped</th>
                    <th className="px-3 py-3 text-center">Tap Rate</th>
                    <th className="px-3 py-3 text-center">Booked</th>
                    <th className="px-3 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {notifications.map((n) => {
                    const eng = n.engagementStats ?? {
                      openedFromPush: 0,
                      openedFromInbox: 0,
                      openedTotal: 0,
                      tapped: 0,
                      booked: 0,
                      tapRate: 0,
                    };
                    return (
                      <tr
                        key={n._id}
                        className="border-b border-gray-50 transition-colors hover:bg-gray-50/50"
                      >
                        <td className="whitespace-nowrap px-3 py-4 text-xs text-gray-500">
                          {formatDate(n.createdAt)}
                        </td>
                        <td className="max-w-[210px] px-3 py-4 font-medium text-gray-800">
                          <div className="flex items-center">
                            <span className="truncate">{n.title}</span>
                            {renderStatusBadge(n.status)}
                          </div>
                        </td>
                        <td className="max-w-[200px] px-3 py-4 text-xs text-gray-600">
                          {n.destinationLabel ? (
                            <span className="block truncate font-medium text-primary">
                              {n.destinationLabel}
                            </span>
                          ) : n.link ? (
                            <span className="block truncate text-gray-500">
                              {n.link}
                            </span>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                          {n.buttonLabel && (
                            <span className="block truncate text-[10px] text-gray-400">
                              Button: {n.buttonLabel}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-center text-xs">
                          <span className="font-medium text-gray-600">
                            {n.deliveryStats.requested}
                          </span>
                          <span className="mx-1 text-gray-300">/</span>
                          <span
                            className="font-semibold text-green-600"
                            title="Delivered"
                          >
                            {n.deliveryStats.delivered}
                          </span>
                          {n.deliveryStats.failed > 0 && (
                            <span
                              className="ml-1.5 text-red-500"
                              title="Failed"
                            >
                              (✗{n.deliveryStats.failed})
                            </span>
                          )}
                        </td>
                        <td
                          className="whitespace-nowrap px-3 py-4 text-center font-medium text-gray-800"
                          title={`Push: ${eng.openedFromPush} · Inbox: ${eng.openedFromInbox}`}
                        >
                          {eng.openedTotal}
                          <span className="block text-[10px] font-normal text-gray-400">
                            P:{eng.openedFromPush} / I:{eng.openedFromInbox}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-center font-medium text-blue-700">
                          {eng.tapped}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-center text-xs font-semibold text-gray-700">
                          {eng.openedTotal > 0 ? formatPercent(eng.tapRate) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-center font-medium text-purple-700">
                          {eng.booked}
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex items-center justify-center gap-1">
                            {/* View Detail */}
                            <button
                              onClick={() => handleViewDetail(n._id)}
                              className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-accent/10 hover:text-accent"
                              title="View details"
                            >
                              <svg
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                />
                              </svg>
                            </button>
                            {/* Refresh receipts (only for active notifications) */}
                            {n.status === "active" && (
                              <button
                                onClick={() => handleRefreshDelivery(n._id)}
                                disabled={refreshLoading}
                                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-amber-50 hover:text-amber-600 disabled:opacity-50"
                                title="Refresh delivery receipts from Expo"
                              >
                                <svg
                                  className={`h-4 w-4 ${refreshLoading ? "animate-spin" : ""}`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                  />
                                </svg>
                              </button>
                            )}
                            {/* Delete (only if not already deleted) */}
                            {n.status !== "deleted" && (
                              <button
                                onClick={() => setDeleteId(n._id)}
                                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500"
                                title="Delete notification"
                              >
                                <svg
                                  className="h-4 w-4"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ═══ DETAIL MODAL ═══ */}
      {showDetailModal && (
        <div
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => {
            setShowDetailModal(false);
            setDetailNotification(null);
          }}
        >
          <div
            className="relative max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="border-b border-gray-100 px-6 py-5">
              <div className="flex items-start justify-between">
                <div className="flex-1 pr-4">
                  {detailLoading ? (
                    <div className="h-6 w-48 animate-pulse rounded bg-gray-200"></div>
                  ) : (
                    <>
                      <div className="flex items-center">
                        <h3 className="text-lg font-bold text-gray-800">
                          {detailNotification?.title}
                        </h3>
                        {detailNotification &&
                          renderStatusBadge(detailNotification.status)}
                      </div>
                      {detailNotification?.body ? (
                        <p className="mt-1 text-sm text-gray-500">
                          {detailNotification.body}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs italic text-gray-400">
                          Message content expired or deleted; permanent stats are
                          preserved below.
                        </p>
                      )}
                      {detailNotification?.destinationLabel && (
                        <p className="mt-1.5 text-xs font-medium text-primary">
                          {detailNotification.destinationLabel}
                          {detailNotification.buttonLabel
                            ? ` · Button: "${detailNotification.buttonLabel}"`
                            : ""}
                        </p>
                      )}
                      {detailNotification?.destinationUrl && (
                        <p className="mt-0.5 text-xs text-accent">
                          {detailNotification.destinationUrl}
                        </p>
                      )}
                      {!detailNotification?.destinationLabel &&
                        detailNotification?.link && (
                          <p className="mt-1 text-xs text-accent">
                            {detailNotification.link}
                          </p>
                        )}
                    </>
                  )}
                </div>
                <button
                  onClick={() => {
                    setShowDetailModal(false);
                    setDetailNotification(null);
                  }}
                  className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                >
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              {/* Delivery & Engagement Stats */}
              {detailNotification && (
                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <div className="rounded-lg bg-gray-50 px-3 py-1.5">
                      <span className="text-xs text-gray-500">Target: </span>
                      <span className="text-xs font-semibold text-gray-700">
                        {detailNotification.targetType === "all"
                          ? "All Users"
                          : "Specific"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-1.5">
                      <span className="text-xs text-gray-500">Requested: </span>
                      <span className="text-xs font-semibold text-gray-700">
                        {detailNotification.deliveryStats.requested}
                      </span>
                    </div>
                    <div className="rounded-lg bg-green-50 px-3 py-1.5">
                      <span className="text-xs text-gray-500">Delivered: </span>
                      <span className="text-xs font-semibold text-green-700">
                        {detailNotification.deliveryStats.delivered}
                      </span>
                    </div>
                    {detailNotification.deliveryStats.failed > 0 && (
                      <div className="rounded-lg bg-red-50 px-3 py-1.5">
                        <span className="text-xs text-gray-500">Failed: </span>
                        <span className="text-xs font-semibold text-red-600">
                          {detailNotification.deliveryStats.failed}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Opened (Push)
                      </p>
                      <p className="text-base font-bold text-gray-800">
                        {detailNotification.engagementStats.openedFromPush}
                      </p>
                    </div>
                    <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Opened (Inbox)
                      </p>
                      <p className="text-base font-bold text-gray-800">
                        {detailNotification.engagementStats.openedFromInbox}
                      </p>
                    </div>
                    <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-blue-600">
                        Tapped
                      </p>
                      <p className="text-base font-bold text-blue-700">
                        {detailNotification.engagementStats.tapped}
                      </p>
                    </div>
                    <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Tap Rate
                      </p>
                      <p className="text-base font-bold text-gray-800">
                        {detailNotification.engagementStats.openedTotal > 0
                          ? formatPercent(
                              detailNotification.engagementStats.tapRate,
                            )
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-purple-100 bg-purple-50 px-3 py-2 text-center">
                      <p className="text-[10px] font-semibold uppercase text-purple-600">
                        Booked
                      </p>
                      <p className="text-base font-bold text-purple-700">
                        {detailNotification.engagementStats.booked}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Body: Recipients only for specific sends */}
            <div className="max-h-[45vh] overflow-y-auto px-6 py-4">
              {detailLoading ? (
                <div className="flex flex-col items-center py-10">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent"></div>
                  <p className="mt-2 text-sm text-gray-500">Loading details...</p>
                </div>
              ) : detailNotification ? (
                detailNotification.targetType === "all" ? (
                  <p className="py-6 text-center text-sm text-gray-500">
                    “Everyone” sends store totals only (no per-user recipient
                    list).
                  </p>
                ) : detailNotification.recipients.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-400">
                    Recipient list is unavailable (expired or deleted).
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Recipients ({detailNotification.recipients.length})
                    </p>
                    {detailNotification.recipients.map((r, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-3 transition-colors hover:bg-gray-50/50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-xs font-bold text-accent">
                            {r.userId?.username
                              ? r.userId.username.charAt(0).toUpperCase()
                              : "?"}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-800">
                              {r.userId?.username || "Unknown User"}
                            </p>
                            <p className="text-xs text-gray-500">
                              {r.userId?.email || "—"}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-100 px-6 py-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-400">
                  Sent:{" "}
                  {detailNotification
                    ? formatDate(detailNotification.createdAt)
                    : "—"}
                </p>
                <div className="flex items-center gap-2">
                  {detailNotification?.status === "active" && (
                    <button
                      onClick={() => handleRefreshDelivery(detailNotification._id)}
                      disabled={refreshLoading}
                      className="flex items-center gap-1.5 rounded-lg bg-accent/10 px-3 py-2 text-sm font-semibold text-accent hover:bg-accent/20 transition-colors disabled:opacity-50"
                    >
                      <svg
                        className={`h-4 w-4 ${refreshLoading ? "animate-spin" : ""}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        />
                      </svg>
                      {refreshLoading ? "Refreshing..." : "Refresh Delivery Status"}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setShowDetailModal(false);
                      setDetailNotification(null);
                    }}
                    className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ DELETE CONFIRMATION MODAL ═══ */}
      {deleteId && (
        <div
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => setDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
              <svg
                className="h-6 w-6 text-red-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </div>
            <h3 className="mb-1 text-lg font-bold text-gray-800">
              Delete Notification
            </h3>
            <p className="mb-6 text-sm text-gray-500">
              This removes the notification from every user’s inbox. Its permanent
              totals (sent, delivered, opened, tapped, booked) will be kept.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteId(null)}
                disabled={deleteLoading}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteLoading}
                className="flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-600 disabled:opacity-50"
              >
                {deleteLoading && (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </DefaultLayout>
  );
};

export default NotificationsPage;
