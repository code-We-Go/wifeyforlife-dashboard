"use client";
import { IOrder } from "@/interfaces/interfaces";
import axios from "axios";
import { useRouter } from "next/navigation";
import React, { useState, useEffect, useRef } from "react";
import { CgDetailsMore } from "react-icons/cg";
import Swal from "sweetalert2";
import { IoMenuSharp } from "react-icons/io5";
import CartItemSmall from "./CartItemSmall";
import FulfillmentItemsModal from "./FulfillmentItemsModal";

const OrderComponent = ({
  order,
  setOrders,
  handleApproveInstapay,
  approvingId,
}: {
  order: IOrder;
  setOrders: React.Dispatch<React.SetStateAction<IOrder[]>>;
  handleApproveInstapay?: (paymentID: string) => Promise<void>;
  approvingId?: string | null;
}) => {
  const [status, setStatus] = useState(order.status);
  const [payment, setPayment] = useState(order.payment);

  const selectedEdition = order.edition || order.cart?.find((i: any) => i.edition)?.edition;
  const selectedEditionName = order.editionName || order.cart?.find((i: any) => i.editionName)?.editionName;
  const isGehaz = order.cart?.some((i: any) =>
    i.productName?.toLowerCase().includes("gehaz") ||
    i.productName?.toLowerCase().includes("full wifey") ||
    i.productName?.toLowerCase().includes("mini experience") ||
    i.productName?.includes("تجربة") ||
    i.productName?.includes("جهاز")
  );
  const editionDisplay = selectedEditionName || (
    selectedEdition === "ar" ? "النسخة العربية (Arabic Edition)" :
      selectedEdition === "en" ? "English Edition" :
        (isGehaz ? "English Edition" : null)
  );

  const updateOrder = async (field: keyof IOrder, value: string) => {
    if (!order) return;

    try {
      // Update local state optimistically
      const updateOdrder: IOrder = { ...order, [field]: value };

      // Send update request to backend
      const updatedOrder = await axios.put(`/api/orders?orderID=${order._id}`, {
        [field]: value,
      });

      setOrders((prev) =>
        prev.map((o) =>
          o._id === updatedOrder.data._id ? updatedOrder.data! : o,
        ),
      );

      Swal.fire({
        background: "#FFFFF",
        color: "black",
        toast: false,
        iconColor: "#473728",
        position: "bottom-right",
        text: "ORDER HAS BEEN UPDATED",
        showConfirmButton: false,
        timer: 2000,
        customClass: {
          popup: "no-rounded-corners small-popup",
        },
      });
    } catch (error) {
      console.error("Error updating order:", error);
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
    }
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [optionsModalIsOpen, setOptionsModal] = useState(false);
  const [isDetailsModalOpen, setDetailsModal] = useState(false);
  const [isFulfillmentModalOpen, setIsFulfillmentModalOpen] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Add effect to handle body scroll when modals are open
  useEffect(() => {
    if (isModalOpen || isDetailsModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isModalOpen, isDetailsModalOpen]);

  const deleteOrder = async () => {
    setIsModalOpen(false);
    try {
      const res = await axios.delete(`/api/orders`, {
        data: { orderID: order.paymentID || order._id },
      });
      if (res.status === 200) {
        setOrders((prev) =>
          prev.filter((o) => {
            if (order.paymentID && o.paymentID === order.paymentID) {
              return false;
            }
            return o._id !== order._id;
          })
        );
        // fetchOrders();
        Swal.fire({
          background: "#FFFFF",
          color: "black",
          toast: false,
          iconColor: "#473728",
          position: "bottom-right",
          text: "ORDER HAS BEEN DELETED",
          showConfirmButton: false,
          timer: 2000,
          customClass: {
            popup: "no-rounded-corners small-popup",
          },
        });
      }
    } catch (error) {
      console.error("Error deleting order:", error);
    }
  };

  // Close modal when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        modalRef.current &&
        !modalRef.current.contains(event.target as Node)
      ) {
        setOptionsModal(false);
      }
    }

    if (optionsModalIsOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [optionsModalIsOpen]);

  return (
    <div className="relative min-h-6 w-[97%] rounded-2xl border border-secondary bg-backgroundColor/25 bg-secondary px-4 py-8 text-sm text-creamey">
      <div className="flex w-full justify-between border-b border-white pb-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h1>Payment ID:</h1>
          <p
            onClick={() => setDetailsModal(true)}
            className="cursor-pointer font-bold underline hover:text-white"
          >
            {order.paymentID || order._id}
          </p>
          {order.isSubscriptionOrder && (
            <span
              onClick={() => setDetailsModal(true)}
              className="cursor-pointer rounded-full bg-purple-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm hover:bg-purple-700"
            >
              Subscription
            </span>
          )}
          {editionDisplay && (
            <span
              onClick={() => setDetailsModal(true)}
              className="ml-2 cursor-pointer rounded-full bg-white px-3 py-1 text-xs font-extrabold text-secondary shadow-md hover:bg-creamey"
            >
              📖 {editionDisplay}
            </span>
          )}
          {order.inventoryRestocked && (
            <span
              onClick={() => setIsFulfillmentModalOpen(true)}
              className="cursor-pointer rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-600"
              title="All deducted items for this order have been restocked"
            >
              Restocked
            </span>
          )}
        </div>

        {/* Clickable Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsFulfillmentModalOpen(true)}
            className="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-creamey hover:bg-white/25 transition-colors border border-white/20"
            title="Edit packaging / fulfillment items and quantities"
          >
            Items / Packaging
            {(() => {
              const fulfillmentQty = (order.fulfillmentItems || []).reduce(
                (sum, i) => sum + (Number(i.quantity) || 1),
                0
              );
              const pkgCompQty = (order.packageInventoryComponents || []).reduce(
                (sum, i) => sum + (Number(i.quantity) || 1),
                0
              );
              const totalQty = fulfillmentQty + pkgCompQty;
              return totalQty > 0 ? ` (${totalQty})` : "";
            })()}
          </button>
          <button
            type="button"
            onClick={() => setDetailsModal(true)}
            className="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-creamey hover:bg-white/25 transition-colors border border-white/20"
          >
            Order Details
          </button>
          <div className="relative">
            <IoMenuSharp
              onClick={() => setOptionsModal(true)}
              className="cursor-pointer text-lg"
            />

            {/* Options Modal */}
            {optionsModalIsOpen && (
              <div
                ref={modalRef}
                className="absolute right-0 top-0 z-30 flex h-auto w-auto flex-col gap-2 bg-backgroundColor p-2 px-2 py-2 text-primary shadow-xl"
              >
                <p
                  onClick={() => {
                    setDetailsModal(true);
                    setOptionsModal(false);
                  }}
                  className="flex items-center justify-center border-b border-primary px-4 pt-3 hover:cursor-pointer"
                >
                  DETAILS
                </p>
                <p
                  onClick={() => {
                    setIsFulfillmentModalOpen(true);
                    setOptionsModal(false);
                  }}
                  className="flex items-center justify-center border-b border-primary px-4 pt-3 hover:cursor-pointer"
                >
                  PACKAGING
                </p>
                <p
                  onClick={() => {
                    setIsModalOpen(true);
                    setOptionsModal(false);
                  }}
                  className="flex items-center justify-center border-b border-primary px-4 pt-3 hover:cursor-pointer"
                >
                  DELETE
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Other Order Details */}
      <div className="flex w-full  flex-nowrap items-center justify-between pt-1">
        <div className="flex flex-nowrap items-center justify-center gap-2">
          <p>
            {new Date(order.createdAt!).toLocaleString("en-EG", {
              timeZone: "Africa/Cairo",
            })}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <p>
            {`${order.billingFirstName || order.firstName || ""} ${order.billingLastName || order.lastName || ""}`.trim() || "-"}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <p>{((order.total ?? 0)).toFixed(2)} LE</p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <p>{order.state}</p>
        </div>
        <div className="flex items-center justify-center gap-4">
          {order.cash === "instapay" && (
            <>
              {order.instapayReciept ? (
                <a
                  href={order.instapayReciept}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-white underline"
                >
                  Receipt
                </a>
              ) : (
                <span className="italic text-gray-400">No receipt</span>
              )}
            </>
          )}
          <span className="text-xs text-gray-400">({status || "undefined"})</span>
          {!["confirmed", "order_created", "picked_up", "in_progress", "out_for_delivery", "delivered"].includes(status || "") && handleApproveInstapay && (
            <button
              disabled={approvingId === (order.paymentID || order._id)}
              onClick={(e) => {
                e.stopPropagation();
                handleApproveInstapay(order.paymentID || order._id || "");
              }}
              className={`rounded px-3 py-1 text-xs font-semibold text-white shadow-sm transition-all active:scale-95 disabled:opacity-50 ${approvingId === (order.paymentID || order._id)
                ? "cursor-not-allowed bg-gray-400"
                : "bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700"
                }`}
            >
              {approvingId === (order.paymentID || order._id) ? "..." : "Approve"}
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black  bg-opacity-50 text-primary"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-4/5 rounded-2xl bg-white p-6 text-center shadow-lg md:w-1/3"
          >
            <h2 className="mb-4 text-lg font-bold">CONFIRM DELETION</h2>
            <p className="mb-4">
              Are you sure you want to delete this order? This action cannot
              be undone.
            </p>
            {order.inventoryDeducted && !order.inventoryRestocked && (
              <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-left text-xs text-amber-900">
                <strong>Inventory Reminder:</strong> Stock was deducted for this order
                and has not been restocked yet.{" "}
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setIsFulfillmentModalOpen(true);
                  }}
                  className="font-bold underline hover:text-amber-700"
                >
                  Open Restock Items first
                </button>
              </div>
            )}
            <div className="flex justify-around">
              <button
                className="rounded-2xl border-[1px] border-primary px-4 py-2 text-primary  "
                onClick={deleteOrder}
              >
                Yes, Delete
              </button>
              <button
                className="rounded-2xl bg-accent px-4 py-2 text-white "
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {isDetailsModalOpen && (
        <div
          onClick={() => setDetailsModal(false)}
          className="fixed   inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 text-primary lg:ml-[290px] lg:w-[calc(100vw-290px)]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-[95%] w-[90%] max-w-3xl overflow-y-scroll rounded-2xl bg-creamey p-6 text-center text-secondary shadow-lg"
          >
            <div className="mb-2 flex w-full items-center justify-end">
              <span
                className="hover:cursor-pointer"
                onClick={() => setDetailsModal(false)}
              >
                x
              </span>
            </div>
            <h2 className="mb-4 text-lg font-bold">ORDER DETAILS</h2>

            {editionDisplay && (
              <div className="mb-4 rounded-xl border-2 border-primary bg-primary/10 p-3.5 text-primary">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold flex items-center gap-1.5">
                    <span className="text-base">📖</span> Planner Edition / لغة البلانر:
                  </span>
                  <span className="font-extrabold text-sm bg-white px-3 py-1 rounded-lg border border-primary/30 text-secondary shadow-sm">
                    {editionDisplay}
                  </span>
                </div>
              </div>
            )}

            {/* Order Info */}
            <div className="space-y-2  text-left">
              {/* <p>
                <strong>Order ID:</strong> {order._id || "N/A"}
              </p> */}
              {order.paymentID && (
                <p>
                  <strong>Payment ID:</strong> {order.paymentID}
                </p>
              )}

              <p>
                <strong>Email:</strong> {order.billingEmail || order.email || "N/A"}
              </p>
              <p>
                <strong>Customer:</strong> {`${order.billingFirstName || order.firstName || ""} ${order.billingLastName || order.lastName || ""}`.trim() || "-"}
              </p>
              <p>
                <strong>Cart:</strong>
              </p>

              <div className="flex flex-col gap-2">
                {order.cart?.map((item, index) => (
                  <CartItemSmall key={index} item={item} wishListBool={false} />
                ))}
              </div>

              {/* Fulfillment / Packaging Items */}
              <div className="mt-3 rounded-xl border border-secondary/20 bg-white/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">Packaging &amp; Fulfillment Items:</strong>
                  <button
                    type="button"
                    onClick={() => setIsFulfillmentModalOpen(true)}
                    className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Edit Items / Qty
                  </button>
                </div>
                {((order.packageInventoryComponents && order.packageInventoryComponents.length > 0) ||
                  (order.fulfillmentItems && order.fulfillmentItems.length > 0)) ? (
                  <ul className="mt-2 space-y-1 text-xs">
                    {(order.packageInventoryComponents || []).map((comp, idx) => (
                      <li
                        key={`pkg-${idx}`}
                        className="flex items-center justify-between border-b border-secondary/10 pb-1 last:border-b-0"
                      >
                        <span className="text-black">
                          <strong className="mr-1 text-primary">[Package]</strong>
                          {comp.productTitle || "Linked Product"}
                          {comp.attributeName
                            ? ` (${comp.variantName ? `${comp.variantName} / ` : ""}${comp.attributeName})`
                            : ""}
                        </span>
                        <span className="font-bold text-black">x{comp.quantity}</span>
                      </li>
                    ))}
                    {(order.fulfillmentItems || []).map((fi, idx) => (
                      <li key={`fi-${idx}`} className="flex items-center justify-between border-b border-secondary/10 pb-1 last:border-b-0">
                        <span className="text-black">
                          {fi.slotName ? <strong className="mr-1">[{fi.slotName}]</strong> : null}
                          {fi.productTitle || "Item"}
                          {fi.attributeName ? ` (${fi.variantName ? `${fi.variantName} / ` : ""}${fi.attributeName})` : ""}
                        </span>
                        <span className="font-bold text-black">x{fi.quantity}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-gray-500">
                    Using order defaults. Click &quot;Edit Items / Qty&quot; to customize items or quantities.
                  </p>
                )}
              </div>

              {order.giftCardName && (
                <p>
                  <strong>Gift Card Name:</strong> {order.giftCardName}
                </p>
              )}
              {order.specialMessage && (
                <p>
                  <strong>Special Message:</strong> {order.specialMessage}
                </p>
              )}

              <p>
                <strong>Phone:</strong> {order.phone || "N/A"}
              </p>
              <p>
                <strong>Address:</strong> {order.address}, {order.city},{" "}
                {order.state}, {order.country}
              </p>
              <p>
                <strong>Postal Code:</strong> {order.postalZip || "N/A"}
              </p>

              {/* Order Info */}

              {/* Status Dropdown */}
              <label className="mt-4 block font-semibold">Status:</label>
              <select
                className="w-full border bg-creamey p-2"
                value={status}
                onChange={(e) => {
                  const newStatus = e.target.value as
                    | "order_created"
                    | "picked_up"
                    | "in_progress"
                    | "out_for_delivery"
                    | "delivered"
                    | "cancelled"
                    | "returned"
                    | "exception"
                    | "investigation"
                    | "awaiting_action"
                    | "on_hold"
                    | "pending"
                    | "confirmed"
                    | "shipped"
                    | "failed";
                  setStatus(newStatus);
                  updateOrder("status", newStatus);
                }}
              >
                {[
                  "order_created",
                  "picked_up",
                  "in_progress",
                  "out_for_delivery",
                  "delivered",
                  "cancelled",
                  "returned",
                  "exception",
                  "investigation",
                  "awaiting_action",
                  "on_hold",
                  "pending",
                  "confirmed",
                  "shipped",
                  "failed",
                ].map((status) => (
                  <option key={status} value={status}>
                    {status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                  </option>
                ))}
              </select>

              <label className="mt-4 block font-semibold">
                Payment Method: {order.cash === "cash" ? "Cash on delivery" : order.cash === "instapay" ? "Instapay" : "Card"}
              </label>
              {order.cash === "instapay" && order.instapayReciept && (
                <p>
                  <strong>Instapay Receipt:</strong>{" "}
                  <a
                    href={order.instapayReciept}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline"
                  >
                    View Receipt
                  </a>
                </p>
              )}
              {/* Payment Dropdown */}
              <label className="mt-4 block font-semibold">Payment:</label>
              <select
                className="w-full border bg-creamey p-2"
                value={payment}
                onChange={(e) => {
                  const newPayment = e.target.value as
                    | "pending"
                    | "failed"
                    | "confirmed";
                  setPayment(newPayment);
                  updateOrder("payment", e.target.value);
                }}
              >
                {["pending", "failed", "confirmed"].map((payment) => (
                  <option key={payment} value={payment}>
                    {payment}
                  </option>
                ))}
              </select>
              {!["confirmed", "order_created", "picked_up", "in_progress", "out_for_delivery", "delivered"].includes(status || "") && handleApproveInstapay && (
                <button
                  disabled={approvingId === (order.paymentID || order._id)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApproveInstapay(order.paymentID || order._id || "");
                  }}
                  className={`mt-2 block rounded px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all active:scale-95 disabled:opacity-50 ${approvingId === (order.paymentID || order._id)
                    ? "cursor-not-allowed bg-gray-400"
                    : "bg-primary from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700"
                    }`}
                >
                  {approvingId === (order.paymentID || order._id) ? "..." : "Approve Payment"}
                </button>
              )}
              <p>
                <strong>Sub-Total:</strong> {order.subTotal?.toFixed(2)} LE
              </p>
              <p>
                <strong>Shipping:</strong> {order.shipping?.toFixed(2)} LE
              </p>
              {order.appliedDiscount && (
                <p>
                  <strong>Discount ({order.appliedDiscount.code}):</strong> -
                  {order.appliedDiscountAmount?.toFixed(2)} LE
                </p>
              )}
              {order.redeemedLoyaltyPoints ? (
                <p>
                  <strong>Loyalty Discount:</strong> -
                  {(order.redeemedLoyaltyPoints / 20).toFixed(2)} LE
                </p>
              ) : null}
              <p>
                {/* <strong>Total:</strong> {((order.subTotal ?? 0) - (order.appliedDiscountAmount ?? 0) - (order.redeemedLoyaltyPoints ? order.redeemedLoyaltyPoints / 20 : 0) + (order.shipping ?? 0)).toFixed(2)} LE */}
                <strong>Total:</strong> {(order.total ?? 0).toFixed(2)} LE
              </p>
              <p>
                <strong>Created At:</strong>{" "}
                {new Date(order.createdAt!).toLocaleString("en-EG", {
                  timeZone: "Africa/Cairo",
                })}
              </p>
            </div>

            {/* Buttons */}
            {/* <div className="flex justify-around mt-6">
        <button
          className="px-4 py-2 text-primary border-[1px] border-primary"
          onClick={deleteOrder}
        >
          Yes, Delete
        </button>
        <button
          className="px-4 py-2 text-white bg-primary"
          onClick={() => setDetailsModal(false)}
        >
          Close
        </button>
      </div> */}
          </div>
        </div>
      )}

      <FulfillmentItemsModal
        isOpen={isFulfillmentModalOpen}
        onClose={() => setIsFulfillmentModalOpen(false)}
        sourceType={order.isSubscriptionOrder ? "subscription" : "order"}
        sourceId={order._id}
        titleLabel={`Order ${order.orderID || order._id.slice(-6)}`}
        onSaved={(updatedItems) => {
          setOrders((prev) =>
            prev.map((o) =>
              o._id === order._id
                ? {
                  ...o,
                  fulfillmentItems: updatedItems,
                  fulfillmentItemsManuallySet: true,
                  packageInventoryComponents: [],
                }
                : o
            )
          );
        }}
        onRestocked={(fullyRestocked) => {
          if (fullyRestocked) {
            setOrders((prev) =>
              prev.map((o) =>
                o._id === order._id ? { ...o, inventoryRestocked: true } : o
              )
            );
          }
        }}
      />
    </div>
  );
};

export default OrderComponent;
