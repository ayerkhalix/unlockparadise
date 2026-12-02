"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useReconnect } from "@/lib/use-reconnect";
import { LoadingCompass } from "./travel-loading";

export function RefreshContent({ message }: { message: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const retry = () => startTransition(() => router.refresh());
  useReconnect(retry);
  return (
    <div className="p2-error" role="status">
      <p>{message}</p>
      <button
        type="button"
        className="p2-button p2-button--quiet"
        disabled={pending}
        onClick={retry}
      >
        {pending ? (
          <>
            <LoadingCompass /> Reconnecting…
          </>
        ) : (
          "Try again"
        )}
      </button>
    </div>
  );
}
