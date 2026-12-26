import ordersModel from "@/app/models/ordersModel";
import subscriptionsModel from "@/app/models/subscriptionsModel";
import subscriptionPaymentModel from "@/app/models/subscriptionPaymentModel";
import packageModel from "@/app/models/packageModel";
import productsModel from "@/app/models/productsModel";
import { ConnectDB } from "@/config/db";
import { DiscountModel } from "@/models/Discount";
import { NextResponse } from "next/server";
import mongoose from "mongoose";

const loadDB = async () => {
  await ConnectDB();
};

loadDB();

function formatSubsAsOrder(subs: any[], productTitleMap?: Map<string, string>) {
  // Sort subs by createdAt ascending so the earliest one (which holds discounts/points) is processed first
  const sortedSubs = [...subs].sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

  // Find the master subscription that contains the full checkout details
  let master = sortedSubs.find(sub => !sub.isGift && (sub.total || 0) > 0 && (sub.billingFirstName || sub.email));
  if (!master) {
    const nonZeroSubs = sortedSubs.filter(sub => (sub.total || 0) > 0);
    const candidates = nonZeroSubs.length > 0 ? nonZeroSubs : sortedSubs;
    master = candidates.reduce((max, sub) => ((sub.total || 0) > (max.total || 0) ? sub : max), candidates[0]);
  }

  const cart: any[] = [];
  const pkgComponentsMap = new Map<
    string,
    {
      packageName?: string;
      productId: string;
      productTitle: string;
      variantName?: string;
      attributeName?: string;
      quantity: number;
    }
  >();

  sortedSubs.forEach((sub) => {
    if (sub.packageID) {
      const pkg = sub.packageID;
      const prodId = pkg._id?.toString() || pkg.toString();

      // Collect matching package inventoryComponents (linked products)
      if (Array.isArray(pkg.inventoryComponents) && pkg.inventoryComponents.length > 0) {
        const effectiveProcess = sub.process || "new";
        const effectiveEdition = sub.edition === "ar" ? "ar" : "en";
        const effectiveGift = Boolean(sub.isGift || sub.giftCardName);
        const effectiveOutlet = Boolean(sub.isOutlet);

        for (const comp of pkg.inventoryComponents) {
          const allowedProcesses =
            Array.isArray(comp.onlyOnProcess) && comp.onlyOnProcess.length > 0
              ? comp.onlyOnProcess
              : ["new"];
          if (!allowedProcesses.includes(effectiveProcess)) continue;
          if (comp.edition && comp.edition !== "all" && comp.edition !== effectiveEdition) continue;
          if (comp.onlyWhenGift && !effectiveGift) continue;
          if (comp.outletMode === "outlet_only" && !effectiveOutlet) continue;
          if (comp.outletMode === "standard_only" && effectiveOutlet) continue;

          const cid = comp.productId?._id?.toString() || comp.productId?.toString();
          if (!cid) continue;

          let targetVariantName: string = comp.variantName || "";
          let targetAttributeName: string = comp.attributeName || "";
          if (comp.variantSource === "edition" && Array.isArray(comp.optionMap)) {
            const mapped = comp.optionMap.find((m: any) => m?.value === effectiveEdition);
            if (mapped?.attributeName) {
              targetVariantName = mapped.variantName ?? targetVariantName;
              targetAttributeName = mapped.attributeName;
            }
          }

          const qty = Math.max(1, Number(comp.quantity) || 1);
          const key = `${cid}::${targetVariantName}::${targetAttributeName}`;
          const existingComp = pkgComponentsMap.get(key);
          if (existingComp) {
            existingComp.quantity += qty;
          } else {
            pkgComponentsMap.set(key, {
              packageName: pkg.name || "Package",
              productId: cid,
              productTitle:
                comp.productId?.title ||
                productTitleMap?.get(cid) ||
                "Linked Product",
              variantName: targetVariantName,
              attributeName: targetAttributeName,
              quantity: qty,
            });
          }
        }
      }
      const attrName = sub.isGift
        ? `Gift to: ${sub.giftRecipientEmail || "Gift Recipient Email not provided"}`
        : `For: ${sub.email || "Self"}`;

      const existing = cart.find(
        (item) => item.productId === prodId && item.attributes?.name === attrName
      );

      if (existing) {
        existing.quantity += 1;
      } else {
        let price = pkg.price || 0;
        if (!sub.cart || sub.cart.length === 0) {
          price = sub.subTotal !== undefined ? sub.subTotal : price;
        }

        cart.push({
          productId: prodId,
          productName: pkg.name || "Package Subscription",
          price: price,
          originalPrice: pkg.price || 0,
          quantity: 1,
          imageUrl: (sub.edition === "ar" && (pkg.arabicImgUrl || (pkg.arabicImages && pkg.arabicImages[0]))) || pkg.imgUrl || (pkg.images && pkg.images[0]) || "",
          attributes: {
            name: attrName,
            stock: 1,
          },
          variant: {
            name: "",
            attributeName: "",
            attributes: [],
            images: [],
          },
          edition: sub.edition,
          editionName: sub.editionName,
        });
      }
    }

    if (sub.cart && Array.isArray(sub.cart)) {
      sub.cart.forEach((item: any) => {
        const prodId = item.productId || "";
        const attrName = item.attributes?.name || "";

        const existing = cart.find(
          (cItem) => cItem.productId === prodId && cItem.attributes?.name === attrName
        );

        if (existing) {
          existing.quantity += (item.quantity || 1);
        } else {
          cart.push({
            productId: prodId,
            productName: item.productName || "",
            price: item.price || 0,
            originalPrice: item.originalPrice || item.price || 0,
            quantity: item.quantity || 1,
            imageUrl: item.imageUrl || "",
            attributes: item.attributes || { name: "", stock: 0 },
            variant: item.variant || { name: "", attributeName: "", attributes: [], images: [] },
            edition: item.edition || sub.edition,
            editionName: item.editionName || sub.editionName,
          });
        }
      });
    }
  });

  const subTotal = master.subTotal || 0;
  const shipping = master.shipping || 0;
  const appliedDiscountAmount = master.appliedDiscountAmount || 0;
  const total = master.total || 0;

  let paymentMethod = master.paymentMethod || "card";
  if (paymentMethod === "paymob") paymentMethod = "card";

  return {
    _id: master._id.toString(),
    orderID: master.paymentID,
    paymentID: master.paymentID,
    email: master.email || master.giftRecipientEmail || "",
    country: master.country || "",
    firstName: master.firstName || "",
    lastName: master.lastName || "",
    address: master.address || "",
    apartment: master.apartment || "",
    postalZip: master.postalZip || "",
    city: master.city || "",
    state: master.state || "",
    phone: master.phone || "",
    cash: paymentMethod,
    cart,
    subTotal,
    shipping,
    appliedDiscount: master.appliedDiscount || null,
    appliedDiscountAmount,
    redeemedLoyaltyPoints: master.redeemedLoyaltyPoints || 0,
    total,
    currency: master.currency || "EGP",
    status: master.status || "pending",
    payment: master.subscribed ? "confirmed" : "pending",
    billingCountry: master.billingCountry || "",
    billingFirstName: master.billingFirstName || "",
    billingState: master.billingState || "",
    billingLastName: master.billingLastName || "",
    billingAddress: master.billingAddress || "",
    billingApartment: master.billingApartment || "",
    billingPostalZip: master.billingPostalZip || "",
    billingCity: master.billingCity || "",
    billingPhone: master.billingPhone || "",
    billingEmail: master.billingEmail || master.email || "",
    instapayReciept: master.instapayReciept || "",
    giftCardName: sortedSubs.find(s => s.giftCardName)?.giftCardName || "",
    specialMessage: sortedSubs.find(s => s.specialMessage)?.specialMessage || "",
    isSubscriptionOrder: true,
    inventoryDeducted: Boolean(master.inventoryDeducted),
    inventoryRestocked: Boolean(master.inventoryRestocked),
    fulfillmentItemsManuallySet: Boolean(master.fulfillmentItemsManuallySet),
    fulfillmentItems: Array.isArray(master.fulfillmentItems) ? master.fulfillmentItems : [],
    packageInventoryComponents:
      master.fulfillmentItemsManuallySet ||
        (Array.isArray(master.fulfillmentItems) &&
          master.fulfillmentItems.some((fi: any) =>
            String(fi?.slotId || "").startsWith("pkg_")
          ))
        ? []
        : Array.from(pkgComponentsMap.values()),
    edition: master.edition || sortedSubs.find(s => s.edition)?.edition,
    editionName: master.editionName || sortedSubs.find(s => s.editionName)?.editionName,
    createdAt: master.createdAt,
    updatedAt: master.updatedAt,
  };
}

export async function DELETE(request: Request) {
  const req = await request.json();
  const orderID = req.orderID;

  try {
    let isOrder = false;

    if (orderID && mongoose.Types.ObjectId.isValid(orderID)) {
      const exists = await ordersModel.findById(orderID);
      if (exists) {
        isOrder = true;
      }
    }

    if (isOrder) {
      const res = await ordersModel.findByIdAndDelete(orderID);
      return new Response(JSON.stringify(res), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    } else {
      let sub = null;
      if (orderID && mongoose.Types.ObjectId.isValid(orderID)) {
        sub = await subscriptionsModel.findById(orderID);
        if (!sub) {
          sub = await subscriptionPaymentModel.findById(orderID);
        }
      }

      let pId = orderID;
      if (sub && sub.paymentID) {
        pId = sub.paymentID;
      }

      const resSub = await subscriptionsModel.deleteMany({ paymentID: pId });
      const resPay = await subscriptionPaymentModel.deleteMany({ paymentID: pId });

      return new Response(
        JSON.stringify({
          deletedCount: (resSub.deletedCount || 0) + (resPay.deletedCount || 0),
        }),
        {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }
      );
    }
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderID = searchParams.get("orderID");
  const req = await request.json();

  try {
    let res = null;
    let isOrder = false;

    if (orderID && mongoose.Types.ObjectId.isValid(orderID)) {
      res = await ordersModel.findById(orderID);
      if (res) {
        isOrder = true;
      }
    }

    if (isOrder) {
      const updated = await ordersModel.findByIdAndUpdate(orderID, req, {
        new: true,
        runValidators: true,
      });
      return NextResponse.json({ data: updated }, { status: 200 });
    } else {
      let pId = orderID;
      let sub = await subscriptionsModel.findById(orderID);
      if (!sub) {
        sub = await subscriptionPaymentModel.findById(orderID);
      }
      if (sub && sub.paymentID) {
        pId = sub.paymentID;
      }

      const updateFields: any = {};
      if (req.status !== undefined) updateFields.status = req.status;
      if (req.payment !== undefined) {
        updateFields.subscribed = req.payment === "confirmed";
        updateFields.status = req.payment;
      }

      await subscriptionsModel.updateMany(
        { paymentID: pId },
        { $set: updateFields }
      );
      await subscriptionPaymentModel.updateMany(
        { paymentID: pId },
        { $set: updateFields }
      );

      let subs = await subscriptionsModel
        .find({ paymentID: pId })
        .populate({
          path: "packageID",
          model: packageModel,
          options: { strictPopulate: false },
        })
        .populate({
          path: "appliedDiscount",
          model: DiscountModel,
          options: { strictPopulate: false },
        });

      if (subs.length === 0) {
        subs = await subscriptionPaymentModel
          .find({ paymentID: pId })
          .populate({
            path: "packageID",
            model: packageModel,
            options: { strictPopulate: false },
          })
          .populate({
            path: "appliedDiscount",
            model: DiscountModel,
            options: { strictPopulate: false },
          });
      }

      if (subs.length > 0) {
        const formatted = formatSubsAsOrder(subs);
        return NextResponse.json({ data: formatted }, { status: 200 });
      }

      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pageParam = searchParams.get("page");
  const search = searchParams.get("search") || "";
  const discountCode = searchParams.get("discountCode");
  const orderDate = searchParams.get("orderDate");
  const email = searchParams.get("email");
  const statusParam = searchParams.get("status");
  const orderType = searchParams.get("orderType"); // "subscription" | "standard" | null

  if (email) {
    try {
      const orders = await ordersModel.find({ email }).populate({
        path: "appliedDiscount",
        model: DiscountModel,
        options: { strictPopulate: false },
      });
      const subs = await subscriptionsModel.find({ email }).populate({
        path: "packageID",
        model: packageModel,
        options: { strictPopulate: false },
      }).populate({
        path: "appliedDiscount",
        model: DiscountModel,
        options: { strictPopulate: false },
      });
      const paymentSubs = await subscriptionPaymentModel.find({ email }).populate({
        path: "packageID",
        model: packageModel,
        options: { strictPopulate: false },
      }).populate({
        path: "appliedDiscount",
        model: DiscountModel,
        options: { strictPopulate: false },
      });

      const groupedSubs: { [paymentID: string]: any[] } = {};
      const confirmedPaymentIDs = new Set<string>();

      subs.forEach((sub) => {
        const pId = sub.paymentID || sub._id.toString();
        confirmedPaymentIDs.add(pId);
        if (!groupedSubs[pId]) {
          groupedSubs[pId] = [];
        }
        groupedSubs[pId].push(sub);
      });

      paymentSubs.forEach((sub) => {
        const pId = sub.paymentID || sub._id.toString();
        if (!confirmedPaymentIDs.has(pId)) {
          if (!groupedSubs[pId]) {
            groupedSubs[pId] = [];
          }
          groupedSubs[pId].push(sub);
        }
      });

      // Preload product titles for package inventoryComponents in a single query
      const componentProductIds = new Set<string>();
      for (const group of Object.values(groupedSubs)) {
        for (const sub of group) {
          const comps = sub?.packageID?.inventoryComponents;
          if (Array.isArray(comps)) {
            for (const c of comps) {
              const cid = c?.productId?._id?.toString() || c?.productId?.toString();
              if (cid && mongoose.Types.ObjectId.isValid(cid)) {
                componentProductIds.add(cid);
              }
            }
          }
        }
      }
      const productTitleMap = new Map<string, string>();
      if (componentProductIds.size > 0) {
        const compProds = await productsModel
          .find({ _id: { $in: Array.from(componentProductIds) } })
          .select("_id title")
          .lean();
        for (const prod of compProds as any[]) {
          productTitleMap.set(prod._id.toString(), prod.title || "Linked Product");
        }
      }

      const subOrders = Object.values(groupedSubs).map((group) =>
        formatSubsAsOrder(group, productTitleMap)
      );

      const mappedOrders = orders.map((order: any) => {
        const obj = order.toObject ? order.toObject() : order;
        return {
          ...obj,
          paymentID: obj.orderID || "",
          isSubscriptionOrder: false,
        };
      });

      const combined = [
        ...(orderType === "subscription" ? [] : mappedOrders),
        ...(orderType === "standard" ? [] : subOrders),
      ].sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });

      return NextResponse.json({ data: combined }, { status: 200 });
    } catch (error) {
      console.error("Error fetching orders for user:", error);
      return NextResponse.json(
        { error: "Failed to fetch orders for user" },
        { status: 500 },
      );
    }
  }

  const limitParam = searchParams.get("limit");
  const limit = limitParam ? parseInt(limitParam) : 10;
  const page = pageParam ? parseInt(pageParam) : 1;
  const skip = (page - 1) * limit;

  const cash = searchParams.get("cash");
  const filter: any = {};
  if (cash) {
    filter.cash = cash;
  }
  if (statusParam) {
    filter.status = statusParam;
  }
  if (discountCode) {
    try {
      const discount = await DiscountModel.findOne({
        code: { $regex: new RegExp(discountCode, "i") },
      });
      if (discount) {
        filter.appliedDiscount = discount._id;
      } else {
        filter.appliedDiscount = new mongoose.Types.ObjectId();
      }
    } catch (error) {
      console.error("Error searching discount code:", error);
    }
  }

  if (search) {
    const searchRegex = new RegExp(search, "i");
    filter.$or = [
      { firstName: searchRegex },
      { lastName: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
    ];
    try {
      if (mongoose.Types.ObjectId.isValid(search)) {
        filter.$or.push({ _id: new mongoose.Types.ObjectId(search) });
      }
    } catch (error) {
      console.log("Invalid ObjectId format:", search);
    }
  }
  if (orderDate) {
    const startOfDay = new Date(orderDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(orderDate);
    endOfDay.setHours(23, 59, 59, 999);
    filter.createdAt = {
      $gte: startOfDay,
      $lte: endOfDay,
    };
  }

  const subFilter: any = {};
  if (cash) {
    if (cash === "card") {
      subFilter.paymentMethod = "paymob";
    } else {
      subFilter.paymentMethod = cash;
    }
  }
  if (discountCode) {
    try {
      const discount = await DiscountModel.findOne({
        code: { $regex: new RegExp(discountCode, "i") },
      });
      if (discount) {
        subFilter.appliedDiscount = discount._id;
      } else {
        subFilter.appliedDiscount = new mongoose.Types.ObjectId();
      }
    } catch (error) {
      console.error("Error searching discount code:", error);
    }
  }

  if (search) {
    const searchRegex = new RegExp(search, "i");
    subFilter.$or = [
      { firstName: searchRegex },
      { lastName: searchRegex },
      { email: searchRegex },
      { giftSenderEmail: searchRegex },
      { giftRecipientEmail: searchRegex },
      { phone: searchRegex },
      { paymentID: searchRegex },
    ];
  }

  if (orderDate) {
    const startOfDay = new Date(orderDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(orderDate);
    endOfDay.setHours(23, 59, 59, 999);
    subFilter.createdAt = {
      $gte: startOfDay,
      $lte: endOfDay,
    };
  }

  if (statusParam) {
    subFilter.status = statusParam;
  }

  try {
    let mappedStandardOrders: any[] = [];
    if (orderType !== "subscription") {
      const standardOrders = await ordersModel
        .find(filter)
        .populate({
          path: "appliedDiscount",
          model: DiscountModel,
          options: { strictPopulate: false },
        })
        .sort({ createdAt: -1 });

      mappedStandardOrders = standardOrders.map((order: any) => {
        const obj = order.toObject ? order.toObject() : order;
        return {
          ...obj,
          paymentID: obj.orderID || "",
          isSubscriptionOrder: false,
        };
      });
    }

    let subOrders: any[] = [];
    if (orderType !== "standard") {
      const subscriptions = await subscriptionsModel
        .find(subFilter)
        .populate({
          path: "packageID",
          model: packageModel,
          options: { strictPopulate: false },
        })
        .populate({
          path: "appliedDiscount",
          model: DiscountModel,
          options: { strictPopulate: false },
        })
        .sort({ createdAt: -1 });

      const paymentSubscriptions = await subscriptionPaymentModel
        .find(subFilter)
        .populate({
          path: "packageID",
          model: packageModel,
          options: { strictPopulate: false },
        })
        .populate({
          path: "appliedDiscount",
          model: DiscountModel,
          options: { strictPopulate: false },
        })
        .sort({ createdAt: -1 });

      const groupedSubs: { [paymentID: string]: any[] } = {};
      const confirmedPaymentIDs = new Set<string>();

      subscriptions.forEach((sub) => {
        const pId = sub.paymentID || sub._id.toString();
        confirmedPaymentIDs.add(pId);
        if (!groupedSubs[pId]) {
          groupedSubs[pId] = [];
        }
        groupedSubs[pId].push(sub);
      });

      paymentSubscriptions.forEach((sub) => {
        const pId = sub.paymentID || sub._id.toString();
        if (!confirmedPaymentIDs.has(pId)) {
          if (!groupedSubs[pId]) {
            groupedSubs[pId] = [];
          }
          groupedSubs[pId].push(sub);
        }
      });

      // Preload product titles for package inventoryComponents in a single query
      const componentProductIds = new Set<string>();
      for (const group of Object.values(groupedSubs)) {
        for (const sub of group) {
          const comps = sub?.packageID?.inventoryComponents;
          if (Array.isArray(comps)) {
            for (const c of comps) {
              const cid = c?.productId?._id?.toString() || c?.productId?.toString();
              if (cid && mongoose.Types.ObjectId.isValid(cid)) {
                componentProductIds.add(cid);
              }
            }
          }
        }
      }
      const productTitleMap = new Map<string, string>();
      if (componentProductIds.size > 0) {
        const compProds = await productsModel
          .find({ _id: { $in: Array.from(componentProductIds) } })
          .select("_id title")
          .lean();
        for (const prod of compProds as any[]) {
          productTitleMap.set(prod._id.toString(), prod.title || "Linked Product");
        }
      }

      subOrders = Object.values(groupedSubs).map((group) =>
        formatSubsAsOrder(group, productTitleMap)
      );
    }

    const allCombined = [...mappedStandardOrders, ...subOrders];
    allCombined.sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    const totalOrders = allCombined.length;
    const paginated = limit === 0 ? allCombined : allCombined.slice(skip, skip + limit);

    return NextResponse.json(
      {
        data: paginated,
        total: totalOrders,
        currentPage: page,
        totalPages: Math.ceil(totalOrders / limit),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error fetching orders:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 },
    );
  }
}
