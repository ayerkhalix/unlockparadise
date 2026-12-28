import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { backendConfigured, publicConfig } from "@/lib/supabase/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
let routing: Promise<Record<string, unknown>> | undefined;
export async function proxy(request: NextRequest) {
  // Use a single cookie origin for browser sign-in and checkout. API clients,
  // verified app links and payment callbacks must keep their original host.
  if (
    request.nextUrl.hostname === "unlockparadise.ph" &&
    ["GET","HEAD"].includes(request.method) &&
    !/^\/(?:api|\.well-known|_next|place)(?:\/|$)/.test(request.nextUrl.pathname)
  ) {
    const target = request.nextUrl.clone();
    target.hostname = "www.unlockparadise.ph";
    return NextResponse.redirect(target, 307);
  }
  if (
    request.nextUrl.pathname === "/.well-known/assetlinks.json" ||
    request.nextUrl.pathname === "/.well-known/apple-app-site-association"
  )
    return NextResponse.next();
  if (
    /^\/(?:src|reference|scripts|supabase|artifacts|node_modules)(?:\/|$)/.test(
      request.nextUrl.pathname,
    )
  )
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  if (request.nextUrl.pathname.startsWith("/original/wp-content/uploads/")) {
    routing ??= readFile(
      path.join(process.cwd(), "src/lib/generated/media-routing.json"),
      "utf8",
    )
      .then(JSON.parse)
      .catch(() => ({}));
    const rules = await routing;
    let pathname = request.nextUrl.pathname;
    try {
      pathname = decodeURI(pathname);
    } catch {
      /* Invalid path remains unavailable. */
    }
    if (rules[pathname]) {
      const target = new URL("/api/local-media/", request.url);
      target.searchParams.set("path", pathname);
      return NextResponse.rewrite(target, {
        headers: { "Cache-Control": "private,no-store" },
      });
    }
    return NextResponse.next();
  }
  let response = NextResponse.next({ request });
  // Preview publication is verified in the handler. Mobile bearer requests
  // authenticate independently and never need an extra cookie refresh here.
  if (
    request.nextUrl.pathname.startsWith("/api/previews/") ||
    request.nextUrl.pathname === "/api/health/" ||
    (/^\/api\/(?:v1|media)\//.test(request.nextUrl.pathname) &&
      !request.headers.has("cookie"))
  )
    return response;
  if (!backendConfigured()) return response;
  const { url, key } = publicConfig();
  // Keep the staging URL available for testing and admin access during launch.
  const { hostname, pathname } = request.nextUrl;
  if (
    ["unlockparadise.ph", "www.unlockparadise.ph"].includes(hostname) &&
    !/^\/(?:admin|login|forgot-password|reset-password|auth|api|_next|original|site|unlocking-soon)(?:\/|$)/.test(
      pathname,
    ) &&
    ["GET", "HEAD"].includes(request.method)
  ) {
    const settings = new URL("/rest/v1/app_settings", url);
    settings.searchParams.set("key", "eq.unlocking_soon");
    settings.searchParams.set("select", "value");
    let enabled = true;
    try {
      const result = await fetch(settings, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (result.ok)
        enabled = (await result.json())[0]?.value !== false;
    } catch {
      console.error("Launch setting unavailable");
    }
    if (enabled) {
      return NextResponse.rewrite(new URL("/unlocking-soon/", request.url), {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
  }
  const db = createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  const claims = await db.auth.getClaims();
  if (
    request.nextUrl.pathname.startsWith("/admin") &&
    !claims.data?.claims.sub
  ) {
    const target = new URL("/login/", request.url);
    target.searchParams.set(
      "redirect_to",
      request.nextUrl.pathname + request.nextUrl.search,
    );
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|original|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|css|js|woff2)$).*)",
    "/original/wp-content/uploads/:path*",
    "/src/:path*",
    "/reference/:path*",
    "/scripts/:path*",
    "/supabase/:path*",
    "/artifacts/:path*",
    "/node_modules/:path*",
  ],
};
