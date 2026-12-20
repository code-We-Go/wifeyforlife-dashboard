import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import NotificationModel from "@/app/models/notificationModel";
import NotificationStatsModel from "@/app/models/notificationStatsModel";

// One-time backfill: create notificationStats records for every existing notification
export async function POST() {
  try {
    await ConnectDB();

    const notifications = await NotificationModel.find()
      .select(
        "title targetType destinationType destinationId deliveryStats createdAt",
      )
      .lean();

    let created = 0;
    let skipped = 0;

    for (const n of notifications as any[]) {
      const partnerId =
        n.destinationType === "partner" &&
        typeof n.destinationId === "string" &&
        mongoose.Types.ObjectId.isValid(n.destinationId)
          ? new mongoose.Types.ObjectId(n.destinationId)
          : undefined;

      const res = await NotificationStatsModel.updateOne(
        { notificationId: n._id },
        {
          $setOnInsert: {
            notificationId: n._id,
            title: n.title,
            sentAt: n.createdAt ?? new Date(),
            targetType: n.targetType,
            ...(n.destinationType ? { destinationType: n.destinationType } : {}),
            ...(n.destinationId ? { destinationId: n.destinationId } : {}),
            ...(partnerId ? { partnerId } : {}),
            requested: n.deliveryStats?.requested ?? 0,
            delivered: n.deliveryStats?.delivered ?? 0,
            failed: n.deliveryStats?.failed ?? 0,
            openedFromPush: 0,
            openedFromInbox: 0,
            tapped: 0,
            booked: 0,
          },
        },
        { upsert: true },
      );

      if (res.upsertedCount === 1) {
        created++;
      } else {
        skipped++;
      }
    }

    return NextResponse.json({
      data: {
        message: "Notification stats backfill completed",
        totalNotifications: notifications.length,
        created,
        skipped,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Backfill failed";
    console.error("Error backfilling notification stats:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
