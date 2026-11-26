let onUnauthorized: (() => void) | null = null;

/** 401 on an authenticated call. Sign-in wires this to clear the stored session. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export function notifyUnauthorized() {
  onUnauthorized?.();
}
