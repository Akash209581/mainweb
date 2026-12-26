import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { applySecurityHeaders } from "@/lib/security/headers";
import { getClientIp } from "@/lib/security/rate-limit";

const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const LIMIT = 60; // 60 requests per minute
const WINDOW_MS = 60 * 1000; // 1 minute window

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if it is an API route (under /hanvo)
  if (pathname.startsWith("/hanvo")) {
    const headers = request.headers;
    const acceptHeader = headers.get("accept") || "";
    const secFetchDest = headers.get("sec-fetch-dest") || "";

    // 1. Direct browser access protection
    // Browsers navigating directly will have Accept containing text/html and sec-fetch-dest of document
    if (acceptHeader.includes("text/html") || secFetchDest === "document") {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Direct browser access to API endpoints is strictly restricted." },
          { status: 403 }
        )
      );
    }

    // 2. In-memory Rate Limiting
    const ip = getClientIp(request.headers);
    const now = Date.now();
    if (rateLimitMap.size >= 10_000) {
      for (const [key, state] of rateLimitMap) {
        if (state.resetTime <= now) rateLimitMap.delete(key);
      }
      if (!rateLimitMap.has(ip) && rateLimitMap.size >= 10_000) {
        return applySecurityHeaders(NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 }));
      }
    }
    const record = rateLimitMap.get(ip);

    if (!record) {
      rateLimitMap.set(ip, { count: 1, resetTime: now + WINDOW_MS });
    } else if (now > record.resetTime) {
      rateLimitMap.set(ip, { count: 1, resetTime: now + WINDOW_MS });
    } else {
      record.count += 1;
      if (record.count > LIMIT) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Too many requests. Please try again later." },
            { status: 429 }
          )
        );
      }
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  // With a basePath the pattern does not match the homepage, so "/" is listed too.
  matcher: ["/", "/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"]
};
