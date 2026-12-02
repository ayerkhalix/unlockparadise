"use client";
import { useEffect, useEffectEvent } from "react";

export function useReconnect(reload: () => void) {
  const reconnect = useEffectEvent(reload);
  useEffect(() => {
    const handleOnline = () => reconnect();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);
}
