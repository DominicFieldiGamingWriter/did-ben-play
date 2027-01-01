import { get } from "@vercel/global-config";
import { NextResponse, type NextRequest } from "next/server";
import { matchesListPath } from "./lib/club-friendlies";
import { isExcludedClubFriendlySlug } from "./lib/match-catalog";

const MAINTENANCE_CONFIG_KEY = "benMaintenance";

const SOUTHAMPTON_MATCH_REDIRECTS: Record<string, string> = {
  "2026-08-08-colchester-united-vs-southampton-4926016": "2026-08-08-colchester-united-vs-southampton-212745",
  "2026-08-16-watford-vs-southampton-4911101": "2026-08-16-watford-vs-southampton-213983",
  "2026-08-22-southampton-vs-stoke-city-4911086": "2026-08-22-southampton-vs-stoke-city-213993",
  "2026-08-25-southampton-vs-west-ham-united-5016487": "2026-08-25-southampton-vs-west-ham-united-587798"
};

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
    const redirectedSlug = SOUTHAMPTON_MATCH_REDIRECTS[friendlyMatch[2]];
    if (redirectedSlug) {
      const destination = request.nextUrl.clone();
      destination.pathname = `/${friendlyMatch[1] ?? ""}matches/${redirectedSlug}`;
      destination.search = "";
      return NextResponse.redirect(destination, 301);
    }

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
