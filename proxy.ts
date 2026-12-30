import { get } from "@vercel/global-config";
import { NextResponse, type NextRequest } from "next/server";
import { matchesListPath } from "./lib/club-friendlies";
import { isExcludedClubFriendlySlug } from "./lib/match-catalog";

const MAINTENANCE_CONFIG_KEY = "benMaintenance";

function shouldBypassMaintenance(pathname: string) {
  const lastSegment = pathname.split("/").pop() ?? "";
  const isPublicFile = lastSegment.includes(".");

  return (
    pathname === "/maintenance" ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    isPublicFile
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  const language = pathname === "/en-uk" || pathname.startsWith("/en-uk/")
    ? "en-GB"
    : "es-CL";
  requestHeaders.set("x-ben-language", language);

  const friendlyMatch = pathname.match(/^\/(en-uk\/)?matches\/([^/]+)\/?$/);
  if (friendlyMatch) {
    try {
      if (await isExcludedClubFriendlySlug(friendlyMatch[2])) {
        const destination = request.nextUrl.clone();
        destination.pathname = matchesListPath(friendlyMatch[1] ? "en-uk" : "es-cl");
        destination.search = "";
        return NextResponse.redirect(destination, 301);
      }
    } catch (error) {
      console.error("[club-friendly-redirect] lookup failed:", error);
    }
  }

  if (shouldBypassMaintenance(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  try {
    const enabled = await get(MAINTENANCE_CONFIG_KEY);

    if (enabled === true) {
      const destination = request.nextUrl.clone();
      destination.pathname = "/maintenance";
      destination.search = "";
      return NextResponse.rewrite(destination, { request: { headers: requestHeaders } });
    }
  } catch (error) {
    // Fail open if Global Config is temporarily unavailable.
    console.error("[maintenance-mode] Could not read site status:", error);
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    // Page routes only. Skip API, Next internals, and files with extensions.
    // Language, maintenance, and club-friendly redirects still run on pages.
    "/((?!api|_next/static|_next/image|.*\\..*).*)"
  ]
};
