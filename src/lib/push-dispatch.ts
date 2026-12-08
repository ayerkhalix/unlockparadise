import "server-only";
import { z } from "zod";
import { databaseError } from "@/lib/http";
import { privilegedSupabase } from "@/lib/supabase/server";

const providerResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), id: z.string().optional() }),
  z.object({
    status: z.literal("error"),
    details: z
      .object({
        error: z
          .string()
          .regex(/^[A-Za-z0-9_]{1,60}$/)
          .optional(),
      })
      .optional(),
  }),
]);
type Delivery = {
  delivery_id: string;
  token: string;
  kind: string;
  title: string;
  body: string;
  data: object;
  expires_at: string;
};
type Receipt = { delivery_id: string; ticket_id: string };
type Result = {
  id: string;
  status: "submitted" | "accepted" | "failed" | "uncertain" | "retry";
  error_code?: string;
  ticket_id?: string;
  token?: string;
};

function expoRequest(path: "send" | "getReceipts", data: object) {
  const token = process.env.EXPO_PUSH_ACCESS_TOKEN;
  return fetch(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8000),
  });
}

async function submit(deliveries: Delivery[]): Promise<Result[]> {
  const live = deliveries.filter(
    (row) => Date.parse(row.expires_at) > Date.now(),
  );
  const results: Result[] = deliveries
    .filter((row) => !live.includes(row))
    .map((row) => ({
      id: row.delivery_id,
      status: "failed",
      error_code: "expired",
    }));
  if (!live.length) return results;

  try {
    const response = await expoRequest(
      "send",
      live.map((row) => {
        const { custom_sound, ...data } = row.data as Record<string, unknown>;
        const channel =
          row.kind === "promotion" || row.kind === "test"
            ? "travel-inspiration"
            : "trip-reminders";
        return {
          to: row.token,
          title: row.title,
          body: row.body,
          data,
          channelId: custom_sound === true ? `${channel}-v2` : channel,
          priority: ["next_stop", "stop_end", "trip_update"].includes(row.kind)
            ? "high"
            : "normal",
          sound:
            custom_sound === true ? "paradise_notification.wav" : "default",
          expiration: Math.floor(Date.parse(row.expires_at) / 1000),
        };
      }),
    );
    if (!response.ok) {
      return results.concat(
        live.map((row) => ({
          id: row.delivery_id,
          status:
            response.status === 429
              ? "retry"
              : response.status >= 500
                ? "uncertain"
                : "failed",
          error_code: `expo_http_${response.status}`,
        })),
      );
    }

    const tickets = z
      .object({ data: z.array(providerResult) })
      .parse(await response.json()).data;
    if (tickets.length !== live.length)
      throw new Error("Ticket count mismatch");
    return results.concat(
      live.map((row, index) => {
        const ticket = tickets[index];
        if (ticket.status === "error")
          return {
            id: row.delivery_id,
            status: "failed",
            error_code: ticket.details?.error || "expo_rejected",
            token: row.token,
          };
        if (!ticket.id)
          return {
            id: row.delivery_id,
            status: "uncertain",
            error_code: "missing_ticket",
          };
        return {
          id: row.delivery_id,
          status: "submitted",
          ticket_id: ticket.id,
        };
      }),
    );
  } catch {
    return results.concat(
      live.map((row) => ({
        id: row.delivery_id,
        status: "uncertain",
        error_code: "expo_response_unconfirmed",
      })),
    );
  }
}

async function checkReceipts(pending: Receipt[]): Promise<Result[]> {
  if (!pending.length) return [];
  try {
    const response = await expoRequest("getReceipts", {
      ids: pending.map((row) => row.ticket_id),
    });
    if (!response.ok) return [];
    const receipts = z
      .object({ data: z.record(z.string(), providerResult) })
      .parse(await response.json()).data;
    return pending.flatMap((row): Result[] => {
      const receipt = receipts[row.ticket_id];
      if (!receipt) return [];
      return [
        receipt.status === "ok"
          ? { id: row.delivery_id, status: "accepted" }
          : {
              id: row.delivery_id,
              status: "failed",
              error_code: receipt.details?.error || "provider_rejected",
            },
      ];
    });
  } catch {
    return [];
  }
}

export async function dispatchPush() {
  const db = privilegedSupabase();
  const checked_at = new Date().toISOString();
  const [claim, receipts] = await Promise.all([
    db.rpc("push_claim", { take: 80, checked_at }),
    db.rpc("push_receipts", { take: 300, checked_at }),
  ]);
  databaseError(claim.error);
  const [sent, resolved] = await Promise.all([
    submit((claim.data ?? []) as Delivery[]),
    checkReceipts((receipts.data ?? []) as Receipt[]),
  ]);
  const updates = [...sent, ...resolved];
  if (updates.length) {
    const response = await db.rpc("push_results", { results: updates });
    databaseError(response.error);
  }
  return {
    submitted: sent.filter((row) => row.status === "submitted").length,
    failed: sent.filter(
      (row) => row.status === "failed" || row.status === "uncertain",
    ).length,
    receipt_updates: resolved.length,
  };
}
