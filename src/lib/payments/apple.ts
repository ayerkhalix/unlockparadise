import "server-only";
import {
  Environment,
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

export async function applePass(signed: string, owner?: string) {
  const tx = await verifier.verifyAndDecodeTransaction(signed).catch(() => {
    throw new ApiError(422, "Apple transaction could not be verified.");
  });
  const plan = products.get(tx.productId ?? "");
  if (
    !tx.transactionId ||
    !tx.purchaseDate ||
    !tx.appAccountToken ||
    tx.bundleId !== bundle ||
    tx.type !== "Non-Renewing Subscription" ||
    tx.environment !== Environment.PRODUCTION ||
    !plan ||
    tx.quantity !== 1 ||
    tx.inAppOwnershipType !== "PURCHASED" ||
    tx.purchaseDate > Date.now() + 60000 ||
    (owner && tx.appAccountToken.toLowerCase() !== owner.toLowerCase())
  )
    throw new ApiError(
      403,
      "This transaction does not match the account or pass.",
    );
  const { data, error } = await privilegedSupabase().rpc("record_apple_pass", {
    customer: tx.appAccountToken,
    receipt_id: tx.transactionId,
    product_plan: plan,
    purchased: new Date(tx.purchaseDate).toISOString(),
    refunded: !!tx.revocationDate,
  });
  if (error)
    throw new ApiError(
      503,
      "Could not save Apple purchase. Please restore purchases.",
    );
  return data;
}

export async function appleNotification(payload: string) {
  const event = await verifier
    .verifyAndDecodeNotification(payload)
    .catch(() => {
      throw new ApiError(400, "Apple notification could not be verified.");
    });
  if (
    event.notificationType === "REFUND" ||
    event.notificationType === "REVOKE"
  ) {
    if (!event.data?.signedTransactionInfo)
      throw new ApiError(400, "Missing Apple transaction.");
    await applePass(event.data.signedTransactionInfo);
  }
}
