import { NextRequest } from "next/server";
import { getAdminAuth } from "./firebase-admin";

export const LOCAL_DEV_UID = "local-dev-user";

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  isLocalDevelopment: boolean;
}

function isLocalDevelopmentRequest(request: NextRequest): boolean {
  return process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(request.nextUrl.hostname);
}

/**
 * Verifies a Firebase ID token. The development identity is only available on
 * a local development server; production fails closed when auth is missing or
 * misconfigured.
 */
export async function verifyAuthToken(request: NextRequest): Promise<AuthenticatedUser | null> {
  if (isLocalDevelopmentRequest(request)) {
    return { uid: LOCAL_DEV_UID, email: "local@jeff.ai", isLocalDevelopment: true };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: typeof decoded.email === "string" ? decoded.email : undefined,
      isLocalDevelopment: false,
    };
  } catch (error) {
    console.error("Firebase token verification failed:", error);
    return null;
  }
}
