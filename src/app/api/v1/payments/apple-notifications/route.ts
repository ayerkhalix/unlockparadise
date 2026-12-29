import { z } from "zod";
import { api, input, json } from "@/lib/http";
import { appleNotification } from "@/lib/payments/apple";
export function POST(request: Request) {
  return api(async () => {
    const body = await input(
      request,
      z.object({ signedPayload: z.string().min(100).max(60000) }),
    );
    await appleNotification(body.signedPayload);
    return json({ received: true });
  });
}
