import { androidRelease } from "@/lib/mobile-download";

export function GET() {
  return new Response(null, {
    status: 302,
    headers: {
      Location: androidRelease.assetUrl,
      "Cache-Control": "no-store",
    },
  });
}
