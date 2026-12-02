"use client";
export class RequestFailure extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function requestJSON<T>(
  url: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(url, {
    method,
    signal,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch((error) => {
    if (signal?.aborted) throw error;
    throw new RequestFailure(
      "Could not connect. Check your connection and try again.",
      0,
    );
  });
  let data;
  try {
    data = await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new RequestFailure(
      "The service is unavailable. Please try again.",
      response.status,
    );
  }
  if (!response.ok)
    throw new RequestFailure(
      (typeof data?.error === "string"
        ? data.error
        : "Could not complete this request.") +
        (Array.isArray(data?.fields)
          ? " " +
            data.fields.map((f: { message: string }) => f.message).join(" ")
          : ""),
      response.status,
    );
  return data;
}
/** Time-limit and retry reads. Writes remain controlled by their callers. */
export async function recoverableRead<T>(
  url: string,
  signal: AbortSignal,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(10_000);
    try {
      return await requestJSON<T>(
        url,
        "GET",
        undefined,
        AbortSignal.any([signal, timeout]),
      );
    } catch (error) {
      signal.throwIfAborted();
      const transient =
        timeout.aborted ||
        (error instanceof RequestFailure &&
          (error.status === 0 || error.status >= 500));
      if (!transient) throw error;
      if (attempt === 1 || !navigator.onLine)
        throw new RequestFailure(
          "Couldn’t connect. We’ll try again when you’re back online.",
          0,
        );
    }
  }
}
export type NoticeAction = { label: string; run: () => void | Promise<void> };
export function notify(message: string, error = false, action?: NoticeAction) {
  window.dispatchEvent(
    new CustomEvent("upd:notice", { detail: { message, error, action } }),
  );
}
export function notifyUndo(message: string, run: NoticeAction["run"]) {
  notify(message, false, { label: "Undo", run });
}
