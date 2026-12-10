const betaFingerprint =
  "5D:A0:53:7F:7E:84:58:33:17:60:20:AF:9E:F7:2E:E4:17:DE:51:F0:DB:EB:15:D0:A2:8C:DA:A3:FD:D5:3B:E8";
const fingerprint = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function GET() {
  const certificates = new Set<string>();
  if (process.env.UPD_ENVIRONMENT === "staging")
    certificates.add(betaFingerprint);

  for (const value of (process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS ?? "").split(",")) {
    const normalized = value.trim().toUpperCase();
    if (fingerprint.test(normalized)) certificates.add(normalized);
  }

  const statements = certificates.size
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "ph.unlockparadise.mobile",
            sha256_cert_fingerprints: [...certificates],
          },
        },
      ]
    : [];

  return Response.json(statements, {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
