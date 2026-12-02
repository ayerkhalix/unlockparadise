"use client";
import { useState, useTransition } from "react";
import { useReconnect } from "@/lib/use-reconnect";
import { LoadingCompass } from "@/components/ui/travel-loading";

export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [reconnecting, setReconnecting] = useState(false);
  function retry() {
    startTransition(reset);
  }
  useReconnect(() => {
    setReconnecting(true);
    retry();
  });
  return (
    <main className="upd-main" id="upd-main">
      <div className="upd-container">
        <div className="upd-auth-card">
          <h1>Couldn’t open this page</h1>
          <p>We’ll try again when your connection returns.</p>
          <button
            className="upd-btn upd-btn--primary"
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
          {reconnecting && (
            <span className="p2-sr-only" role="status">
              Connection restored. Retrying.
            </span>
          )}
        </div>
      </div>
    </main>
  );
}
