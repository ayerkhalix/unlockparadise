import { z } from "zod";
import { api, input, json, verifyOrigin, ApiError } from "@/lib/http";
import { applePass } from "@/lib/payments/apple";
import { requireSession } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";

export function POST(request: Request) {
  return api(async () => {
    verifyOrigin(request);
    if (!request.headers.get("authorization")?.startsWith("Bearer "))
      throw new ApiError(401, "Sign in required.");
    const { user } = await requireSession(request);
    await rateLimit("ios-pass", user.id, 45);
    const body = await input(
      request,
      z.object({ receipt: z.string().min(100).max(30000) }),
    );
    return json({ expiresAt: await applePass(body.receipt, user.id) });
  });
}
