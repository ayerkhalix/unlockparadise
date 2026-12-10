import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import {
  api,
  ApiError,
  databaseError,
  input,
  json,
  verifyOrigin,
} from "@/lib/http";
import { pushDeliveryConfigured } from "@/lib/push-config";

const installation = z.object({ installation_id: z.uuid() });
const changes = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("preferences"),
      trip_reminders: z.boolean().optional(),
      inspiration: z.boolean().optional(),
    })
    .strict(),
  installation
    .extend({
      action: z.literal("register"),
      token: z
        .string()
        .max(128)
        .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/),
      platform: z.enum(["android", "ios"]),
      custom_sound: z.literal(true).optional(),
    })
    .strict(),
  installation.extend({ action: z.literal("unregister") }).strict(),
  z.object({ action: z.literal("open"), delivery_id: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("trip"),
      trip_id: z.uuid(),
      enabled: z.boolean().optional(),
      lead_minutes: z
        .union([z.literal(30), z.literal(60), z.literal(180)])
        .nullable()
        .optional(),
      checklist: z.boolean().optional(),
      active_stop_id: z.uuid().nullable().optional(),
      snooze: z.boolean().optional(),
      finish_stop: z.boolean().optional(),
    })
    .strict(),
]);

async function account(request: Request, action: string, payload: object) {
  const { db } = await requireSession(request);
  const result = await db.rpc("push_account", { action, payload });
  if (result.error?.code === "P0002")
    throw new ApiError(404, "Trip unavailable.");
  databaseError(result.error);
  if (action === "inbox") return json(result.data);
  return json({ ...result.data, delivery_ready: pushDeliveryConfigured() });
}

export function GET(request: Request) {
  return api(async () => {
    const query = new URL(request.url).searchParams;
    if (query.get("inbox") === "1") {
      const before = query.get("before");
      return account(
        request,
        "inbox",
        before === null ? {} : { before: z.uuid().parse(before) },
      );
    }
    const trip = query.get("trip");
    return account(
      request,
      "status",
      trip ? { trip_id: z.uuid().parse(trip) } : {},
    );
  });
}

export function POST(request: Request) {
  return api(async () => {
    verifyOrigin(request);
    const { action, ...payload } = await input(request, changes, 4096);
    return account(request, action, payload);
  });
}
