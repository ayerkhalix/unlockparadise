"use client";

import { useEffect, useRef, useState } from "react";
import { emailCodeLength } from "@/lib/auth/registration";
import { submitBackendForm } from "./backend-forms";
import styles from "./verify-email.module.css";

export function VerifyEmail({
  email,
  next,
  onChangeEmail,
}: {
  email: string;
  next: string;
  onChangeEmail: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!waiting) return;
    input.current?.focus();
    const timer = setTimeout(() => setWaiting(false), 60_000);
    return () => clearTimeout(timer);
  }, [waiting]);

  function insert(value: string) {
    const digits = value.replace(/\D/g, "");
    if (digits.length > emailCodeLength) return;
    setCode(digits);
    setCursor(digits.length);
    setNotice("");
  }

  return (
    <>
      <h1 id="auth-title">Verify your email</h1>
      <p className="p2-muted">
        Enter the {emailCodeLength}-digit code sent to{" "}
        <strong className={styles.email}>{email}</strong>.
      </p>
      <form
        className="p2-auth-form"
        data-endpoint="/api/auth/verify-email/"
        method="post"
        action="/api/auth/verify-email/"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || code.length !== emailCodeLength) return;
          setBusy(true);
          setNotice("");
          try {
            await submitBackendForm(event.currentTarget);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="redirect_to" value={next} />
        <label htmlFor="signup-code">Verification code</label>
        <div
          className={styles.digits}
          style={{
            gridTemplateColumns: `repeat(${emailCodeLength}, minmax(0,1fr))`,
          }}
        >
          {Array.from({ length: emailCodeLength }, (_, index) => (
            <span key={index} aria-hidden="true" data-active={index === cursor}>
              {code[index]}
            </span>
          ))}
          <input
            ref={input}
            id="signup-code"
            name="token"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            required
            pattern={`[0-9]{${emailCodeLength}}`}
            value={code}
            readOnly={busy}
            onChange={(event) => {
              const inserted = (event.nativeEvent as InputEvent).data?.replace(
                /\D/g,
                "",
              );
              insert(
                inserted?.length === emailCodeLength
                  ? inserted
                  : event.target.value,
              );
            }}
            onSelect={(event) =>
              setCursor(event.currentTarget.selectionStart ?? 0)
            }
            onClick={(event) => {
              const field = event.currentTarget;
              const rect = field.getBoundingClientRect();
              const index = Math.floor(
                ((event.clientX - rect.left) * emailCodeLength) / rect.width,
              );
              const start = Math.max(0, Math.min(code.length, index));
              field.setSelectionRange(start, Math.min(start + 1, code.length));
              setCursor(start);
            }}
            onPaste={(event) => {
              const digits = event.clipboardData
                .getData("text")
                .replace(/\D/g, "");
              if (digits.length === emailCodeLength) {
                event.preventDefault();
                insert(digits);
              }
            }}
          />
        </div>
        <p className="p2-auth-status" role="status" aria-live="polite" />
        <button
          className="p2-button"
          type="submit"
          disabled={busy || code.length !== emailCodeLength}
          data-pending-label="Verifying…"
        >
          Verify email
        </button>
      </form>
      <form
        className="p2-auth-form p2-auth-alt"
        data-endpoint="/api/auth/resend-code/"
        action="/api/auth/resend-code/"
        method="post"
        onSubmit={async (event) => {
          event.preventDefault();
          if (waiting || busy) return;
          setBusy(true);
          try {
            await submitBackendForm(event.currentTarget, () => {
              insert("");
              setWaiting(true);
              setNotice("Check your inbox and use the most recent code.");
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <input type="hidden" name="email" value={email} />
        <p className="p2-auth-status" role="status" aria-live="polite">
          {notice}
        </p>
        <button
          type="submit"
          className={styles.link}
          disabled={busy || waiting}
        >
          {waiting ? "Resend code in a minute" : "Resend code"}
        </button>
        <button
          type="button"
          className={styles.link}
          disabled={busy}
          onClick={onChangeEmail}
        >
          Change email
        </button>
      </form>
    </>
  );
}
