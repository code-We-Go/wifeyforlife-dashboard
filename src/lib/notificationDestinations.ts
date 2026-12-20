import mongoose from "mongoose";
import productsModel from "@/app/models/productsModel";
import playlistModel from "@/app/models/playlistModel";
import PartnerSessionModel from "@/app/models/partnerSessionModel";
import BlogModel from "@/app/models/blogModel";
import packageModel from "@/app/models/packageModel";
import { PartnerModel } from "@/app/models/partnersModel";
import {
  NOTIFICATION_DESTINATION_TYPES,
  NotificationDestinationType,
} from "@/app/models/notificationModel";

export const DESTINATION_TYPE_LABELS: Record<NotificationDestinationType, string> = {
  product: "Product",
  playlist: "Playlist",
  session: "Session",
  blog: "Blog",
  experience: "Experience",
  partner: "Partner",
};

export function isValidDestinationType(
  value: unknown,
): value is NotificationDestinationType {
  return (
    typeof value === "string" &&
    (NOTIFICATION_DESTINATION_TYPES as string[]).includes(value)
  );
}

export function isHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export interface ValidatedDestination {
  destinationType: NotificationDestinationType;
  destinationId: string;
  destinationUrl?: string;
  partnerId?: mongoose.Types.ObjectId;
  partnerLink?: string;
  displayLabel: string;
}

export async function validateAndResolveDestination(params: {
  destinationType?: string;
  destinationId?: string;
  destinationUrl?: string;
}): Promise<{ destination?: ValidatedDestination; error?: string }> {
  const rawType = params.destinationType?.trim();
  const rawId = params.destinationId?.trim();
  const rawUrl = params.destinationUrl?.trim();

  if (!rawType) {
    return {};
  }

  if (!isValidDestinationType(rawType)) {
    return {
      error: `Invalid destinationType. Must be one of: ${NOTIFICATION_DESTINATION_TYPES.join(", ")}`,
    };
  }

  if (!rawId) {
    return { error: "destinationId is required when destinationType is set." };
  }

  if (rawUrl && rawType !== "partner") {
    return { error: "destinationUrl is only supported for partner notifications." };
  }

  if (rawUrl && !isHttpsUrl(rawUrl)) {
    return { error: "Offer link (destinationUrl) must start with https://" };
  }

  if (rawType === "product") {
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return { error: "Invalid product ID." };
    }
    const doc = (await productsModel
      .findById(rawId)
      .select("title")
      .lean()) as { _id: mongoose.Types.ObjectId; title?: string } | null;
    if (!doc) return { error: "Selected product no longer exists." };
    return {
      destination: {
        destinationType: "product",
        destinationId: String(doc._id),
        displayLabel: `Product: ${doc.title || rawId}`,
      },
    };
  }

  if (rawType === "playlist") {
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return { error: "Invalid playlist ID." };
    }
    const doc = (await playlistModel
      .findById(rawId)
      .select("title")
      .lean()) as { _id: mongoose.Types.ObjectId; title?: string } | null;
    if (!doc) return { error: "Selected playlist no longer exists." };
    return {
      destination: {
        destinationType: "playlist",
        destinationId: String(doc._id),
        displayLabel: `Playlist: ${doc.title || rawId}`,
      },
    };
  }

  if (rawType === "session") {
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return { error: "Invalid session ID." };
    }
    const doc = (await PartnerSessionModel.findById(rawId)
      .select("title")
      .lean()) as { _id: mongoose.Types.ObjectId; title?: string } | null;
    if (!doc) return { error: "Selected session no longer exists." };
    return {
      destination: {
        destinationType: "session",
        destinationId: String(doc._id),
        displayLabel: `Session: ${doc.title || rawId}`,
      },
    };
  }

  if (rawType === "blog") {
    const doc = (await BlogModel.findOne({ slug: rawId })
      .select("title slug")
      .lean()) as { title?: string; slug: string } | null;
    if (!doc) return { error: "Selected blog post no longer exists." };
    return {
      destination: {
        destinationType: "blog",
        destinationId: doc.slug,
        displayLabel: `Blog: ${doc.title || doc.slug}`,
      },
    };
  }

  if (rawType === "experience") {
    const query = mongoose.Types.ObjectId.isValid(rawId)
      ? { _id: rawId }
      : { slug: rawId };
    const doc = (await packageModel
      .findOne(query)
      .select("name slug")
      .lean()) as { _id: mongoose.Types.ObjectId; name?: string } | null;
    if (!doc) return { error: "Selected experience no longer exists." };
    return {
      destination: {
        destinationType: "experience",
        destinationId: String(doc._id),
        displayLabel: `Experience: ${doc.name || rawId}`,
      },
    };
  }

  // partner
  if (!mongoose.Types.ObjectId.isValid(rawId)) {
    return { error: "Invalid partner ID." };
  }
  const partner = (await PartnerModel.findById(rawId)
    .select("brand offer link")
    .lean()) as {
    _id: mongoose.Types.ObjectId;
    brand?: string;
    offer?: string;
    link?: string;
  } | null;
  if (!partner) return { error: "Selected partner no longer exists." };

  const cleanPartnerLink =
    typeof partner.link === "string" && partner.link.trim() !== ""
      ? partner.link.trim()
      : undefined;

  return {
    destination: {
      destinationType: "partner",
      destinationId: String(partner._id),
      partnerId: partner._id,
      ...(rawUrl ? { destinationUrl: rawUrl } : {}),
      ...(cleanPartnerLink ? { partnerLink: cleanPartnerLink } : {}),
      displayLabel: `Partner: ${partner.brand || rawId}`,
    },
  };
}

export async function resolveDestinationLabelsMap(
  items: Array<{ destinationType?: string; destinationId?: string }>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const productIds: string[] = [];
  const playlistIds: string[] = [];
  const sessionIds: string[] = [];
  const blogSlugs: string[] = [];
  const experienceIds: string[] = [];
  const partnerIds: string[] = [];

  for (const item of items) {
    if (!item.destinationType || !item.destinationId) continue;
    const id = item.destinationId;
    switch (item.destinationType) {
      case "product":
        if (mongoose.Types.ObjectId.isValid(id)) productIds.push(id);
        break;
      case "playlist":
        if (mongoose.Types.ObjectId.isValid(id)) playlistIds.push(id);
        break;
      case "session":
        if (mongoose.Types.ObjectId.isValid(id)) sessionIds.push(id);
        break;
      case "blog":
        blogSlugs.push(id);
        break;
      case "experience":
        if (mongoose.Types.ObjectId.isValid(id)) experienceIds.push(id);
        break;
      case "partner":
        if (mongoose.Types.ObjectId.isValid(id)) partnerIds.push(id);
        break;
    }
  }

  const [products, playlists, sessions, blogs, experiences, partners] =
    await Promise.all([
      productIds.length
        ? productsModel
            .find({ _id: { $in: [...new Set(productIds)] } })
            .select("title")
            .lean()
        : Promise.resolve([]),
      playlistIds.length
        ? playlistModel
            .find({ _id: { $in: [...new Set(playlistIds)] } })
            .select("title")
            .lean()
        : Promise.resolve([]),
      sessionIds.length
        ? PartnerSessionModel.find({ _id: { $in: [...new Set(sessionIds)] } })
            .select("title")
            .lean()
        : Promise.resolve([]),
      blogSlugs.length
        ? BlogModel.find({ slug: { $in: [...new Set(blogSlugs)] } })
            .select("title slug")
            .lean()
        : Promise.resolve([]),
      experienceIds.length
        ? packageModel
            .find({ _id: { $in: [...new Set(experienceIds)] } })
            .select("name")
            .lean()
        : Promise.resolve([]),
      partnerIds.length
        ? PartnerModel.find({ _id: { $in: [...new Set(partnerIds)] } })
            .select("brand")
            .lean()
        : Promise.resolve([]),
    ]);

  for (const p of products as any[]) {
    result.set(`product:${p._id}`, `Product: ${p.title || p._id}`);
  }
  for (const pl of playlists as any[]) {
    result.set(`playlist:${pl._id}`, `Playlist: ${pl.title || pl._id}`);
  }
  for (const s of sessions as any[]) {
    result.set(`session:${s._id}`, `Session: ${s.title || s._id}`);
  }
  for (const b of blogs as any[]) {
    result.set(`blog:${b.slug}`, `Blog: ${b.title || b.slug}`);
  }
  for (const e of experiences as any[]) {
    result.set(`experience:${e._id}`, `Experience: ${e.name || e._id}`);
  }
  for (const pt of partners as any[]) {
    result.set(`partner:${pt._id}`, `Partner: ${pt.brand || pt._id}`);
  }

  return result;
}
