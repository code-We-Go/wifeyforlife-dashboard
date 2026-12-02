import { NextRequest } from "next/server";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

export interface AuthenticatedAdmin {
  id: string;
  username: string;
}

export interface AuthCheckResult {
  admin: AuthenticatedAdmin | null;
  reason?: "missing" | "expired" | "invalid";
}

/**
 * Verifies the dashboard admin session cookie (`token`) or Bearer header.
 */
export function checkAdminAuth(req: NextRequest): AuthCheckResult {
  const cookieToken = req.cookies.get("token")?.value;
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : undefined;
  const token = cookieToken || bearerToken;

  if (!token) {
    return { admin: null, reason: "missing" };
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id?: string;
      userId?: string;
      _id?: string;
      username?: string;
    };
    const adminId = decoded?.id || decoded?.userId || decoded?._id;
    if (!adminId) {
      return { admin: null, reason: "invalid" };
    }
    return {
      admin: {
        id: String(adminId),
        username: String(decoded.username || "admin"),
      },
    };
  } catch (err: any) {
    if (err?.name === "TokenExpiredError") {
      return { admin: null, reason: "expired" };
    }
    return { admin: null, reason: "invalid" };
  }
}

export function getAuthenticatedAdmin(
  req: NextRequest
): AuthenticatedAdmin | null {
  return checkAdminAuth(req).admin;
}
