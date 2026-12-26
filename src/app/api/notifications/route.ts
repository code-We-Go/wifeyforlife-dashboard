import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import UserModel from "@/app/models/userModel";
import NotificationModel from "@/app/models/notificationModel";
import NotificationStatsModel from "@/app/models/notificationStatsModel";
import {
  resolveDestinationLabelsMap,
  validateAndResolveDestination,
} from "@/lib/notificationDestinations";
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

type ExpoPushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: "default" | null;
};

type ExpoPushTicket =
  | { status: "ok"; id: string }
  | {
    status: "error";
    message?: string;
    details?: { error?: string; expoPushToken?: string };
  };

type ExpoPushSendResponse = {
  data?: ExpoPushTicket[];
  errors?: Array<{ code?: string; message?: string }>;
};

type ExpoPushReceipt = {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
};

type ExpoPushReceiptsResponse = {
  data?: Record<string, ExpoPushReceipt>;
  errors?: Array<{ code?: string; message?: string }>;
};

type SendPayload = {
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: "default" | null;
};

type SendAndTrackResult = {
  requested: number;
  sendAccepted: number;
  sendRejected: number;
  delivered: number;
  failed: number;
  failures: Array<{
    ticketId: string;
    error: string;
  }>;
  ticketIds: string[];
};

const EXPO_SEND_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/** Receipts are not always ready immediately; a short delay improves accuracy. */
const sleep = async (ms: number) => {
  await new Promise((r) => setTimeout(r, ms));
};

const sendAndTrackExpoPush = async (
  tokens: string[],
  payload: SendPayload,
): Promise<SendAndTrackResult> => {
  const uniqueTokens = [...new Set(tokens.map((t) => t.trim()))].filter(Boolean);
  const messageChunks = chunkArray(uniqueTokens, 100);

  let sendAccepted = 0;
  let sendRejected = 0;
  const ticketIds: string[] = [];
  const failures: SendAndTrackResult["failures"] = [];

  const dataPayload =
    payload.data && Object.keys(payload.data).length > 0
      ? payload.data
      : undefined;

  for (const tokenChunk of messageChunks) {
    const messages: ExpoPushMessage[] = tokenChunk.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      ...(dataPayload ? { data: dataPayload } : {}),
      sound: payload.sound ?? "default",
    }));

    const res = await fetch(EXPO_SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(messages),
    });

    const json = (await res.json()) as ExpoPushSendResponse;

    if (!res.ok) {
      const httpError =
        json.errors?.map((e) => e.message || e.code).filter(Boolean).join("; ") ||
        `HTTP ${res.status}`;
      console.error("Expo push/send HTTP error:", res.status, json);
      sendRejected += tokenChunk.length;
      for (const token of tokenChunk) {
        failures.push({
          ticketId: token,
          error: `SendRequestFailed: ${httpError}`,
        });
      }
      continue;
    }

    if (json.errors?.length) {
      console.error("Expo push/send errors:", json.errors);
    }

    const tickets = json.data ?? [];

    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i];
      if (ticket.status === "ok") {
        sendAccepted++;
        ticketIds.push(ticket.id);
      } else {
        sendRejected++;
        const reason =
          ticket.details?.error ?? ticket.message ?? "UnknownSendError";
        console.error("Expo push ticket rejected:", {
          token: tokenChunk[i],
          reason,
          message: ticket.message,
          details: ticket.details,
        });
        failures.push({
          ticketId: ticket.details?.expoPushToken ?? tokenChunk[i] ?? "unknown",
          error: reason,
        });
      }
    }

    if (tickets.length !== tokenChunk.length) {
      console.warn(
        "Expo ticket count mismatch",
        tickets.length,
        "vs",
        tokenChunk.length,
      );
    }
  }

  // Give Expo time to finalize receipts (optional but helps delivered/failed counts)
  await sleep(1500);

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
      failed += ids.length;
      for (const id of ids) {
        failures.push({ ticketId: id, error: "ReceiptRequestFailed" });
      }
      continue;
    }

    const json = (await res.json()) as ExpoPushReceiptsResponse;

    if (json.errors?.length) {
      console.error("Expo getReceipts errors:", json.errors);
    }

    const receipts = json.data ?? {};

    for (const [ticketId, receipt] of Object.entries(receipts)) {
      if (receipt.status === "ok") {
        delivered++;
      } else {
        failed++;
        failures.push({
          ticketId,
          error: receipt.details?.error ?? receipt.message ?? "UnknownError",
        });
      }
    }
  }

  return {
    requested: uniqueTokens.length,
    sendAccepted,
    sendRejected,
    delivered,
    failed,
    failures,
    ticketIds,
  };
};

// ─── GET: Fetch notification history from notificationStats ──────────────────
export async function GET(req: Request) {
  try {
    await ConnectDB();
    const { searchParams } = new URL(req.url);
    const partnerId = searchParams.get("partnerId")?.trim();

    const statsQuery: Record<string, unknown> = {};
    if (partnerId && partnerId !== "all") {
      if (!mongoose.Types.ObjectId.isValid(partnerId)) {
        return errorResponse("Invalid partnerId", 400);
      }
      statsQuery.partnerId = new mongoose.Types.ObjectId(partnerId);
    }

    const statsList = await NotificationStatsModel.find(statsQuery)
      .sort({ sentAt: -1 })
      .lean();

    const notificationIds = statsList.map((s: any) => s.notificationId);
    const liveNotifications = notificationIds.length
      ? await NotificationModel.find({ _id: { $in: notificationIds } })
        .select(
          "body link destinationType destinationId destinationUrl buttonLabel recipients ticketIds",
        )
        .lean()
      : [];

    const liveMap = new Map<string, any>();
    for (const n of liveNotifications as any[]) {
      liveMap.set(String(n._id), n);
    }

    const labelMap = await resolveDestinationLabelsMap(
      statsList.map((s: any) => {
        const live = liveMap.get(String(s.notificationId));
        return {
          destinationType: s.destinationType ?? live?.destinationType,
          destinationId: s.destinationId ?? live?.destinationId,
        };
      }),
    );

    const mapped = statsList.map((s: any) => {
      const idStr = String(s.notificationId);
      const live = liveMap.get(idStr);
      const destType = s.destinationType ?? live?.destinationType;
      const destId = s.destinationId ?? live?.destinationId;
      const destinationLabel =
        destType && destId ? labelMap.get(`${destType}:${destId}`) : undefined;

      const isDeleted = Boolean(s.deletedAt);
      const isExpired = !isDeleted && !live;
      const status: "active" | "deleted" | "expired" = isDeleted
        ? "deleted"
        : isExpired
          ? "expired"
          : "active";

      const openedFromPush = s.openedFromPush ?? 0;
      const openedFromInbox = s.openedFromInbox ?? 0;
      const openedTotal = openedFromPush + openedFromInbox;
      const tapped = s.tapped ?? 0;
      const booked = s.booked ?? 0;
      const tapRate = openedTotal > 0 ? tapped / openedTotal : 0;

      return {
        _id: idStr,
        title: s.title,
        body: live?.body ?? "",
        link: live?.link,
        destinationType: destType,
        destinationId: destId,
        destinationUrl: live?.destinationUrl,
        destinationLabel,
        buttonLabel: live?.buttonLabel,
        partnerId: s.partnerId ? String(s.partnerId) : undefined,
        targetType: s.targetType,
        totalRecipients:
          s.targetType === "specific" ? (live?.recipients?.length ?? 0) : 0,
        deliveryStats: {
          requested: s.requested ?? 0,
          delivered: s.delivered ?? 0,
          failed: s.failed ?? 0,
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
        deletedAt: s.deletedAt,
        createdAt: s.sentAt,
      };
    });

    return successResponse({ notifications: mapped });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch notifications";
    console.error("Error fetching notifications:", error);
    return errorResponse(message);
  }
}

// ─── POST: Create notification + stats first, then send push via Expo ────────
export async function POST(req: Request) {
  try {
    await ConnectDB();
    const data = await req.json();
    const {
      userIds,
      title,
      message,
      destinationType,
      destinationId,
      destinationUrl,
      buttonLabel,
    } = data as {
      userIds?: unknown;
      title?: string;
      message?: string;
      destinationType?: string;
      destinationId?: string;
      destinationUrl?: string;
      buttonLabel?: string;
    };

    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanMessage = typeof message === "string" ? message.trim() : "";
    const cleanButtonLabel =
      typeof buttonLabel === "string" ? buttonLabel.trim() : "";

    if (!cleanTitle || !cleanMessage) {
      return errorResponse("Title and message are required", 400);
    }

    if (cleanButtonLabel.length > 24) {
      return errorResponse("Button label must be 24 characters or fewer", 400);
    }

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return errorResponse("User selection is required", 400);
    }

    // Validate destination against the matching collection
    const { destination, error: destinationError } =
      await validateAndResolveDestination({
        destinationType,
        destinationId,
        destinationUrl,
      });

    if (destinationError) {
      return errorResponse(destinationError, 400);
    }

    const isAll = userIds.includes("all");
    const targetType: "all" | "specific" = isAll ? "all" : "specific";

    const query: Record<string, unknown> = {
      pushToken: { $exists: true, $nin: [null, ""] },
    };

    if (!isAll) {
      query._id = { $in: userIds };
    }

    const users = await UserModel.find(query).select("pushToken");
    const tokens = users.map((u) => u.pushToken as string).filter(Boolean);

    if (tokens.length === 0) {
      return errorResponse("No valid push tokens found for selected users", 404);
    }

    // 1. Create the notification record FIRST (so its _id goes into the push payload)
    //    For "all" sends, stop writing recipients[].
    const notification = await NotificationModel.create({
      title: cleanTitle,
      body: cleanMessage,
      ...(destination
        ? {
          destinationType: destination.destinationType,
          destinationId: destination.destinationId,
          ...(destination.destinationUrl
            ? { destinationUrl: destination.destinationUrl }
            : {}),
        }
        : {}),
      ...(cleanButtonLabel ? { buttonLabel: cleanButtonLabel } : {}),
      targetType,
      recipients: isAll
        ? []
        : users.map((u) => ({
          userId: u._id,
          seen: false,
        })),
      deliveryStats: {
        requested: 0,
        delivered: 0,
        failed: 0,
      },
      ticketIds: [],
    });

    const sentAt = notification.createdAt ?? new Date();

    // 2. Create the permanent notificationStats record alongside it
    await NotificationStatsModel.create({
      notificationId: notification._id,
      title: cleanTitle,
      sentAt,
      targetType,
      ...(destination
        ? {
          destinationType: destination.destinationType,
          destinationId: destination.destinationId,
          ...(destination.partnerId ? { partnerId: destination.partnerId } : {}),
        }
        : {}),
      requested: 0,
      delivered: 0,
      failed: 0,
      openedFromPush: 0,
      openedFromInbox: 0,
      tapped: 0,
      booked: 0,
    });

    // 3. Build flat-string Expo data payload (omit empty keys)
    const expoData: Record<string, string> = {
      notificationId: String(notification._id),
    };
    if (destination) {
      expoData.destinationType = destination.destinationType;
      expoData.destinationId = destination.destinationId;
      if (destination.destinationUrl) {
        expoData.destinationUrl = destination.destinationUrl;
      }
      if (destination.partnerLink) {
        expoData.partnerLink = destination.partnerLink;
      }
    }
    if (cleanButtonLabel) {
      expoData.buttonLabel = cleanButtonLabel;
    }

    // 4. Send push notifications and collect receipts
    const result = await sendAndTrackExpoPush(tokens, {
      title: cleanTitle,
      body: cleanMessage,
      data: expoData,
    });
    console.log("Expo push result:", JSON.stringify(result));

    // 5. Update delivery stats and ticket IDs on both records
    await Promise.all([
      NotificationModel.updateOne(
        { _id: notification._id },
        {
          $set: {
            deliveryStats: {
              requested: result.requested,
              delivered: result.delivered,
              failed: result.failed,
            },
            ticketIds: result.ticketIds,
          },
        },
      ),
      NotificationStatsModel.updateOne(
        { notificationId: notification._id },
        {
          $set: {
            requested: result.requested,
            delivered: result.delivered,
            failed: result.failed,
          },
        },
      ),
    ]);

    return successResponse({
      message: "Notifications sent",
      tokenCount: tokens.length,
      notificationId: notification._id,
      destinationLabel: destination?.displayLabel,
      ...result,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to send notification";
    console.error("Error sending push notification:", error);
    return errorResponse(message);
  }
}

// ─── DELETE: Remove notification from inbox, keep stats with deletedAt ───────
export async function DELETE(req: Request) {
  try {
    await ConnectDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return errorResponse("Notification ID is required", 400);
    }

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
