import type { NextRequest } from "next/server";

export function getAppBaseUrl(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim();
  if (!configured) return request.nextUrl.origin;

  const url = new URL(configured);
  const isLocalHttp = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !isLocalHttp) {
    throw new Error("APP_URL must use HTTPS outside local development");
  }
  return url.origin;
}
