import "server-only";
import { timingSafeEqual } from "node:crypto";

export function pushDeliveryConfigured() {
  return Boolean(
    process.env.SUPABASE_SECRET_KEY &&
    (process.env.PUSH_CRON_SECRET?.length ?? 0) >= 24,
  );
}

export function trustedPushWorker(value: string | null) {
  if (!pushDeliveryConfigured() || !value) return false;
  const expected = Buffer.from(`Bearer ${process.env.PUSH_CRON_SECRET}`);
  const supplied = Buffer.from(value);
  return (
    supplied.length === expected.length && timingSafeEqual(expected, supplied)
  );
}
