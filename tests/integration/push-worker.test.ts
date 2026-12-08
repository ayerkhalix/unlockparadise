import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatchPush } from "../../src/lib/push-dispatch";
import { trustedPushWorker } from "../../src/lib/push-config";

const server = "https://test-push-project.supabase.co";
const provider = "https://exp.host/--/api/v2/push/";
const originId = "00000000-0000-4000-8000-000000000101";
const receiptId = "00000000-0000-4000-8000-000000000102";
const expiredId = "00000000-0000-4000-8000-000000000103";
const soundId = "00000000-0000-4000-8000-000000000104";
const fakeToken = "ExpoPushToken[fixture-phone]";

test("worker authenticates, hands off valid alerts, expires stale alerts and records provider results", async (t) => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: server,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-publishable-key",
    SUPABASE_SECRET_KEY: "synthetic-secret-key",
    PUSH_CRON_SECRET: "synthetic-cron-secret-used-only-for-qa",
    EXPO_PUSH_ACCESS_TOKEN: "synthetic-expo-access-token",
  };
  const old = new Map(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of old) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  assert.equal(trustedPushWorker(null), false);
  assert.equal(
    trustedPushWorker("Bearer " + "x".repeat(env.PUSH_CRON_SECRET.length)),
    false,
  );
  assert.equal(trustedPushWorker("Bearer " + env.PUSH_CRON_SECRET), true);
  const delivery = {
    delivery_id: originId,
    token: fakeToken,
    kind: "next_stop",
    title: "Your next stop is at noon",
    body: "Open your itinerary.",
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    data: { type: "trip" },
  };

  let submitted: unknown;
  let responseCode = 200;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (url === server + "/rest/v1/rpc/push_claim")
        return Response.json([
          delivery,
          {
            ...delivery,
            delivery_id: soundId,
            kind: "test",
            data: { type: "area", area_slug: "el-nido", custom_sound: true },
          },
          {
            ...delivery,
            delivery_id: expiredId,
            expires_at: "2025-01-01T00:00:00Z",
          },
        ]);
      if (url === server + "/rest/v1/rpc/push_receipts")
        return Response.json([
          { delivery_id: receiptId, ticket_id: "sent-before" },
        ]);
      if (url === provider + "send") {
        assert.equal(
          new Headers(init?.headers).get("authorization"),
          "Bearer " + env.EXPO_PUSH_ACCESS_TOKEN,
        );
        assert.equal(body.length, 2);
        assert.equal(body[0].channelId, "trip-reminders");
        assert.equal(body[0].sound, "default");
        assert.equal(body[1].channelId, "travel-inspiration-v2");
        assert.equal(body[1].sound, "paradise_notification.wav");
        assert.equal(body[1].data.area_slug, "el-nido");
        assert.equal(body[1].data.custom_sound, undefined);
        assert.equal(body[0].to, fakeToken);
        assert.ok(body[0].expiration > Date.now() / 1000);
        return Response.json(
          {
            data: [
              { status: "ok", id: "sent-now" },
              { status: "ok", id: "sent-with-chime" },
            ],
          },
          { status: responseCode },
        );
      }
      if (url === provider + "getReceipts")
        return Response.json({
          data: {
            "sent-before": {
              status: "error",
              details: { error: "DeviceNotRegistered" },
            },
          },
        });
      if (url === server + "/rest/v1/rpc/push_results") {
        submitted = body.results;
        return Response.json(null);
      }
      throw new Error("Unexpected network destination");
    },
  );

  assert.deepEqual(await dispatchPush(), {
    submitted: 2,
    failed: 1,
    receipt_updates: 1,
  });
  assert.deepEqual(submitted, [
    { id: expiredId, status: "failed", error_code: "expired" },
    { id: originId, status: "submitted", ticket_id: "sent-now" },
    { id: soundId, status: "submitted", ticket_id: "sent-with-chime" },
    { id: receiptId, status: "failed", error_code: "DeviceNotRegistered" },
  ]);

  responseCode = 429;
  await dispatchPush();
  assert.ok(
    (submitted as { id: string; status: string }[]).some(
      (result) => result.id === originId && result.status === "retry",
    ),
  );
  responseCode = 502;
  await dispatchPush();
  assert.ok(
    (submitted as { id: string; status: string }[]).some(
      (result) => result.id === originId && result.status === "uncertain",
    ),
  );
});
