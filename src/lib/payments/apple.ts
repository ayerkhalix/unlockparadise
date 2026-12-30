import "server-only";
import {
  Environment,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
  SignedDataVerifier,
} from "@apple/app-store-server-library";
import { ApiError } from "@/lib/http";
import { privilegedSupabase } from "@/lib/supabase/server";

// https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
const root = Buffer.from(
  "MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==",
  "base64",
);
const bundle = "ph.unlockparadise.ios";
const appleId = Number("6845878996");
const products = new Map([
  ["ph.unlockparadise.ios.explorerplus.monthly", "monthly"],
  ["ph.unlockparadise.ios.explorerplus.quarterly", "quarterly"],
  ["ph.unlockparadise.ios.explorerplus.yearly", "yearly"],
]);
const verifier = new SignedDataVerifier(
  [root],
  true,
  Environment.PRODUCTION,
  bundle,
  appleId,
);

const recurring = new Map(
  Array.from(
    products,
    ([id, plan]) =>
      [id.replace(".explorerplus.", ".explorerplus.auto."), plan] as const,
  ),
);

const sandbox = new SignedDataVerifier(
  [root],
  true,
  Environment.SANDBOX,
  bundle,
  appleId,
);
// Sandbox passes are restricted to an explicit list of internal tester UUIDs.
// A TestFlight receipt alone must never unlock a paying production account.
function sandboxOwner(owner?: string) {
  return (
    !!owner &&
    !!process.env.APPLE_SANDBOX_TESTERS?.split(",").some(
      (id) => id.trim().toLowerCase() === owner.toLowerCase(),
    )
  );
}

export async function applePass(signed: string, owner: string) {
  const store = await verifier
    .verifyAndDecodeTransaction(signed)
    .then((tx) => ({ tx, env: Environment.PRODUCTION }))
    .catch(async () => {
      if (!sandboxOwner(owner))
        throw new ApiError(422, "Apple transaction could not be verified.");
      const tx = await sandbox.verifyAndDecodeTransaction(signed).catch(() => {
        throw new ApiError(422, "Invalid test receipt.");
      });
      return { tx, env: Environment.SANDBOX };
    });
  return applyTransaction(store.tx, store.env, owner);
}

async function applyTransaction(
  tx: JWSTransactionDecodedPayload,
  env: Environment,
  owner?: string,
  renewal?: JWSRenewalInfoDecodedPayload,
  notice?: string,
  issued?: number,
) {
  const sku = tx.productId ?? "";
  const auto = recurring.has(sku);
  const plan = auto ? recurring.get(sku) : products.get(sku);
  if (
    !tx.transactionId ||
    !tx.purchaseDate ||
    !tx.appAccountToken ||
    tx.bundleId !== bundle ||
    tx.environment !== env ||
    !plan ||
    tx.quantity !== 1 ||
    tx.inAppOwnershipType !== "PURCHASED" ||
    tx.purchaseDate > Date.now() + 60000 ||
    tx.type !==
      (auto ? "Auto-Renewable Subscription" : "Non-Renewing Subscription") ||
    (owner && tx.appAccountToken.toLowerCase() !== owner.toLowerCase()) ||
    (env === Environment.SANDBOX &&
      (!auto || !sandboxOwner(tx.appAccountToken)))
  )
    throw new ApiError(
      403,
      "This transaction does not match this Explorer account or plan.",
    );
  const db = privilegedSupabase();
  const base = {
    customer: tx.appAccountToken,
    receipt_id: tx.transactionId,
    product_plan: plan,
    purchased: new Date(tx.purchaseDate).toISOString(),
    refunded:
      !!tx.revocationDate ||
      !!tx.isUpgraded ||
      notice === "REFUND" ||
      notice === "REVOKE",
  };
  if (!auto) {
    const result = await db.rpc("record_apple_pass", base);
    if (result.error)
      throw new ApiError(
        503,
        "Unable to save Apple pass. Restore purchases to retry.",
      );
    return result.data;
  }
  if (
    !tx.expiresDate ||
    !tx.originalTransactionId ||
    !tx.signedDate ||
    tx.expiresDate <= tx.purchaseDate ||
    (renewal &&
      (renewal.originalTransactionId !== tx.originalTransactionId ||
        renewal.environment !== env))
  )
    throw new ApiError(422, "Missing or mismatched Apple renewal period.");
  const grace =
    notice === "DID_FAIL_TO_RENEW"
      ? renewal?.gracePeriodExpiresDate
      : undefined;
  const end = Math.max(tx.expiresDate, grace ?? 0);
  const result = await db.rpc("sync_apple_subscription", {
    ...base,
    chain_id: tx.originalTransactionId,
    ends: new Date(end).toISOString(),
    signed_at: new Date(issued ?? tx.signedDate).toISOString(),
    renewal_enabled:
      renewal?.autoRenewStatus == null ? null : renewal.autoRenewStatus === 1,
    environment_name: env,
  });
  if (result.error)
    throw new ApiError(
      503,
      "Unable to save Apple renewal. Restore purchases to retry.",
    );
  return result.data;
}

export async function appleNotification(payload: string) {
  const { event, store, env } = await verifier
    .verifyAndDecodeNotification(payload)
    .then((event) => ({ event, store: verifier, env: Environment.PRODUCTION }))
    .catch(async () => {
      if (!process.env.APPLE_SANDBOX_TESTERS?.trim())
        throw new ApiError(400, "Invalid Apple notification.");
      const event = await sandbox
        .verifyAndDecodeNotification(payload)
        .catch(() => {
          throw new ApiError(400, "Invalid sandbox notification.");
        });
      return { event, store: sandbox, env: Environment.SANDBOX };
    });
  const kind = event.notificationType;
  if (
    !kind ||
    ![
      "SUBSCRIBED",
      "DID_RENEW",
      "DID_CHANGE_RENEWAL_STATUS",
      "DID_CHANGE_RENEWAL_PREF",
      "DID_FAIL_TO_RENEW",
      "GRACE_PERIOD_EXPIRED",
      "EXPIRED",
      "REFUND",
      "REVOKE",
      "RENEWAL_EXTENDED",
      "OFFER_REDEEMED",
    ].includes(kind)
  )
    return;
  const data = event.data;
  if (!data?.signedTransactionInfo)
    throw new ApiError(400, "Missing Apple transaction.");
  const tx = await store
    .verifyAndDecodeTransaction(data.signedTransactionInfo)
    .catch(() => {
      throw new ApiError(400, "Invalid Apple transaction.");
    });
  if (env === Environment.SANDBOX && !sandboxOwner(tx.appAccountToken)) return;
  if (
    !recurring.has(tx.productId ?? "") &&
    kind !== "REFUND" &&
    kind !== "REVOKE"
  )
    return;
  const renewal = data.signedRenewalInfo
    ? await store
        .verifyAndDecodeRenewalInfo(data.signedRenewalInfo)
        .catch(() => {
          throw new ApiError(400, "Invalid Apple renewal.");
        })
    : undefined;
  await applyTransaction(tx, env, undefined, renewal, kind, event.signedDate);
}
