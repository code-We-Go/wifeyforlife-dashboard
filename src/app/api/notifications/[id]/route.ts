import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import NotificationModel from "@/app/models/notificationModel";
import NotificationStatsModel from "@/app/models/notificationStatsModel";
import { resolveDestinationLabelsMap } from "@/lib/notificationDestinations";
import { NextResponse } from "next/server";

const loadDB = async () => {
  await ConnectDB();
};

void loadDB();

const errorResponse = (message: string, status: number = 500) => {
  return NextResponse.json({ error: message }, { status });
};

const successResponse = (data: unknown, status: number = 200) => {
  return NextResponse.json({ data }, { status });
};

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

// ─── GET: Fetch notification detail from stats + live doc (if still exists) ──
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ConnectDB();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse("Invalid notification ID", 400);
    }

    const objId = new mongoose.Types.ObjectId(id);
    const [stats, live] = await Promise.all([
      NotificationStatsModel.findOne({ notificationId: objId }).lean() as Promise<any>,
      NotificationModel.findById(objId)
        .populate("recipients.userId", "username email firstName lastName imageURL")
        .lean() as Promise<any>,
    ]);

    if (!stats && !live) {
      return errorResponse("Notification not found", 404);
    }

    const destType = stats?.destinationType ?? live?.destinationType;
    const destId = stats?.destinationId ?? live?.destinationId;
    const labelMap = await resolveDestinationLabelsMap([
      { destinationType: destType, destinationId: destId },
    ]);
    const destinationLabel =
      destType && destId ? labelMap.get(`${destType}:${destId}`) : undefined;

    const isDeleted = Boolean(stats?.deletedAt);
    const isExpired = !isDeleted && !live;
    const status: "active" | "deleted" | "expired" = isDeleted
      ? "deleted"
      : isExpired
        ? "expired"
        : "active";

    const openedFromPush = stats?.openedFromPush ?? 0;
    const openedFromInbox = stats?.openedFromInbox ?? 0;
    const openedTotal = openedFromPush + openedFromInbox;
    const tapped = stats?.tapped ?? 0;
    const booked = stats?.booked ?? 0;
    const tapRate = openedTotal > 0 ? tapped / openedTotal : 0;

    const targetType = stats?.targetType ?? live?.targetType;

    const notification = {
      _id: id,
      title: stats?.title ?? live?.title,
      body: live?.body ?? "",
      link: live?.link,
      destinationType: destType,
      destinationId: destId,
      destinationUrl: live?.destinationUrl,
      destinationLabel,
      buttonLabel: live?.buttonLabel,
      partnerId: stats?.partnerId ? String(stats.partnerId) : undefined,
      targetType,
      recipients:
        targetType === "specific" && Array.isArray(live?.recipients)
          ? live.recipients
          : [],
      deliveryStats: {
        requested: stats?.requested ?? live?.deliveryStats?.requested ?? 0,
        delivered: stats?.delivered ?? live?.deliveryStats?.delivered ?? 0,
        failed: stats?.failed ?? live?.deliveryStats?.failed ?? 0,
      },
      engagementStats: {
        openedFromPush,
        openedFromInbox,
        openedTotal,
        tapped,
        booked,
        tapRate,
      },
      ticketCount: live?.ticketIds?.length ?? 0,
      status,
      deletedAt: stats?.deletedAt,
      createdAt: stats?.sentAt ?? live?.createdAt,
    };

    return successResponse({ notification });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch notification";
    console.error("Error fetching notification:", error);
    return errorResponse(message);
  }
}

// ─── PATCH: Refresh delivery receipts from Expo ──────────────────────────────
export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ConnectDB();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse("Invalid notification ID", 400);
    }

    const notification = await NotificationModel.findById(id);
    if (!notification) {
      return errorResponse(
        "Notification no longer exists (deleted or expired), so receipts cannot be refreshed.",
        404,
      );
    }

    const ticketIds: string[] = notification.ticketIds || [];
    if (!ticketIds || ticketIds.length === 0) {
      return errorResponse(
        "No Expo ticket IDs recorded for this notification. (Detailed tracking is active for all newly sent notifications)",
        400,
      );
    }

    const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
    let delivered = 0;
    let failed = 0;

    const receiptIdChunks = chunkArray(ticketIds, 300);

    for (const ids of receiptIdChunks) {
      const res = await fetch(EXPO_RECEIPTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });

      if (!res.ok) {
        continue;
      }

      const json = (await res.json()) as {
        data?: Record<string, { status: string; details?: { error?: string } }>;
      };
      const receipts = json.data ?? {};

      for (const [, receipt] of Object.entries(receipts)) {
        if (receipt.status === "ok") {
          delivered++;
        } else {
          failed++;
        }
      }
    }

    // Update deliveryStats on both Notification and NotificationStats
    if (delivered > 0 || failed > 0) {
      const updatedDelivery = {
        requested: ticketIds.length,
        delivered,
        failed,
      };
      notification.deliveryStats = updatedDelivery;
      await Promise.all([
        notification.save(),
        NotificationStatsModel.updateOne(
          { notificationId: notification._id },
          { $set: updatedDelivery },
        ),
      ]);
    }

    return successResponse({
      message: "Delivery status refreshed successfully",
      deliveryStats: notification.deliveryStats,
      notification,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to refresh delivery status";
    console.error("Error refreshing delivery status:", error);
    return errorResponse(message);
  }
}

// ─── DELETE: Remove notification from inbox, keep stats with deletedAt ───────
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ConnectDB();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse("Invalid notification ID", 400);
    }

    const deleted = await NotificationModel.findByIdAndDelete(id);
    const statsUpdate = await NotificationStatsModel.updateOne(
      { notificationId: new mongoose.Types.ObjectId(id) },
      { $set: { deletedAt: new Date() } },
    );

    if (!deleted && statsUpdate.matchedCount === 0) {
      return errorResponse("Notification not found", 404);
    }

    return successResponse({ message: "Notification deleted" });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to delete notification";
    console.error("Error deleting notification:", error);
    return errorResponse(message);
  }
}
