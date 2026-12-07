import { api, ApiError, json } from "@/lib/http";
import { trustedPushWorker } from "@/lib/push-config";
import { dispatchPush } from "@/lib/push-dispatch";

export const runtime = "nodejs";
export const maxDuration = 30;

export function POST(request: Request) {
  return api(async () => {
    if (!trustedPushWorker(request.headers.get("authorization")))
      throw new ApiError(404, "Not found.");
    return json(await dispatchPush());
  });
}
