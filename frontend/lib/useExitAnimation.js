"use client";

import { useEffect, useRef, useState } from "react";

export function useExitAnimation(open, duration = 180) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const timerRef = useRef(null);
  const mountedRef = useRef(open);

  useEffect(() => {
    if (open) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      mountedRef.current = true;
      setMounted(true);
      setClosing(false);
      return;
    }

    if (!mountedRef.current) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    setClosing(true);
    timerRef.current = setTimeout(() => {
      mountedRef.current = false;
      setMounted(false);
      setClosing(false);
      timerRef.current = null;
    }, duration);
  }, [open, duration]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  return { mounted, closing };
}
