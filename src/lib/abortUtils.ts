import { useEffect, useRef } from 'react';

export function isAbortError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object' && error !== null) {
    const name = 'name' in error ? String((error as { name?: unknown }).name) : '';
    const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
    if (name === 'AbortError') return true;
    if (/aborted|AbortError|The user aborted/i.test(message)) return true;
  }
  return false;
}

/** Starts a fresh AbortController per request; aborts the prior one and cleans up on unmount. */
export function useAbortableRequest() {
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);

  const begin = () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller;
  };

  const abort = () => {
    controllerRef.current?.abort();
  };

  const isMounted = () => mountedRef.current;

  return { begin, abort, isMounted };
}
