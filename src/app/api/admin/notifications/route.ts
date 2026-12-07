import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import {
  api,
  ApiError,
  databaseError,
  input,
  json,
  verifyOrigin,
} from "@/lib/http";
import { pushDeliveryConfigured } from "@/lib/push-config";
import { rateLimit } from "@/lib/rate-limit";

const draft = z.object({
  id: z.uuid(),
  kind: z.enum(["promotion", "trip_update"]),
  title: z.string().trim().min(1).max(70),
  body: z.string().trim().min(1).max(180),
  audience: z.enum(["all", "area", "bucketlist", "interest"]),
  area_id: z.uuid().nullable(),
  interest: z
    .enum(["beach", "river", "mountain", "culture", "food", "coffee"])
    .nullable(),
  place_id: z.uuid().nullable(),
  verification: z.string().trim().max(300),
});
const pushAdminInput = z
  .discriminatedUnion("action", [
    draft.extend({ action: z.literal("save") }),
    draft.extend({ action: z.literal("preview") }),
    z.object({ action: z.literal("test"), id: z.uuid() }),
    z.object({
      action: z.literal("schedule"),
      id: z.uuid(),
      scheduled_at: z.iso.datetime({ offset: true }).optional(),
    }),
    z.object({ action: z.literal("cancel"), id: z.uuid() }),
    z.object({
      action: z.literal("cap"),
      weekly_promotions: z.union([z.literal(2), z.literal(3)]),
    }),
  ])
  .superRefine((change, context) => {
    if (change.action !== "save" && change.action !== "preview") return;
    if (
      change.kind === "trip_update" &&
      (!change.place_id || change.verification.length < 5)
    )
      context.addIssue({
        code: "custom",
        path: ["verification"],
        message: "Choose a destination and record how the update was verified.",
      });
    if (
      change.kind === "promotion" &&
      ["area", "bucketlist"].includes(change.audience) &&
      !change.area_id
    )
      context.addIssue({
        code: "custom",
        path: ["area_id"],
        message: "Choose an area for the audience.",
      });
    if (
      change.kind === "promotion" &&
      change.audience === "interest" &&
      !change.interest
    )
      context.addIssue({
        code: "custom",
        path: ["interest"],
        message: "Choose a traveler interest.",
      });
  });

export function GET(request: Request) {
  return api(async () => {
    const { db } = await requireStaff(request, true);
    const response = await db.rpc("push_admin", {
      action: "list",
      payload: {},
    });
    if (response.error?.code === "PGRST202" && response.error.message.includes("push_admin"))
      throw new ApiError(503, "Apply the push notifications migration to set up this workspace.");
    databaseError(response.error);
    return json({ ...response.data, delivery_ready: pushDeliveryConfigured() });
  });
}

export function POST(request: Request) {
  return api(async () => {
    verifyOrigin(request);
    const { db, user } = await requireStaff(request, true);
    const { action, ...payload } = await input(request, pushAdminInput, 4096);
    if (action === "test" || action === "schedule") {
      if (!pushDeliveryConfigured())
        throw new ApiError(503, "Push delivery setup is pending.");
      await rateLimit(`push-${action}`, user.id, 12, 600);
    }
    const result = await db.rpc("push_admin", { action, payload });
    if (result.error?.code === "P0002")
      throw new ApiError(
        404,
        "This campaign is no longer available for that action.",
      );
    if (result.error?.code === "40001")
      throw new ApiError(
        409,
        "This campaign changed. Reload it before saving.",
      );
    if (result.error?.code === "22023" && action === "test")
      throw new ApiError(
        400,
        "Enable notifications on your phone to send yourself a test.",
      );
    databaseError(result.error);
    return json(result.data);
  });
}
