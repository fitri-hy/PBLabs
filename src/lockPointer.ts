// Pointer lock with raw mouse counts (no OS acceleration): the original reads raw DirectInput counts
// (i3InputDx 0x100ae220). `unadjustedMovement` is Chromium-only (Chrome/Edge/Brave/Opera), so it must be
// requested ONLY there. Detecting Chromium via `"userAgentData" in navigator` is wrong: Firefox >=112 also
// exposes navigator.userAgentData, so the option reached a browser that does not understand it and the lock
// was refused — no pointer lock, no look, no fire, in every non-Chrome browser. Brand check instead.
const chromium =
  typeof navigator !== "undefined" &&
  "userAgentData" in navigator &&
  Array.isArray((navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands) &&
  ((navigator as Navigator & { userAgentData: { brands: { brand: string }[] } }).userAgentData.brands.some(
    (b) => /Google Chrome|Microsoft Edge|Opera|Brave|Chromium/i.test(b.brand)
  ));

let errorHooked = false;
function hookErrors(): void {
  if (errorHooked || typeof document === "undefined") return;
  errorHooked = true;
  // Firefox / Safari report a refused lock only through this event (their requestPointerLock returns no Promise).
  document.addEventListener("pointerlockerror", () => {
    console.warn(
      "[lockPointer] browser refused the pointer lock: needs a fresh click / key press (not Escape) on the page,"
      + ` document.hasFocus()=${document.hasFocus()}, visibility=${document.visibilityState}`
    );
  });
}

type LockableBody = HTMLElement & {
  requestPointerLock(o?: { unadjustedMovement: boolean }): Promise<void> | void;
  webkitRequestPointerLock?(o?: { unadjustedMovement: boolean }): Promise<void> | void;
  mozRequestPointerLock?(o?: { unadjustedMovement: boolean }): Promise<void> | void;
};

/** Raw request with the vendor spellings, so Safari / older Firefox lock too. `plain` skips the Chromium-only option. */
function request(plain = false): Promise<void> | void {
  const body = document.body as LockableBody;
  const fn = body.requestPointerLock ?? body.webkitRequestPointerLock ?? body.mozRequestPointerLock;
  if (!fn) throw new Error("Pointer Lock API unavailable");
  return fn.call(body, chromium && !plain ? { unadjustedMovement: true } : undefined);
}

export function lockPointer(): Promise<void> {
  hookErrors();
  if (document.pointerLockElement) return Promise.resolve(); // already locked: a second request only raises pointerlockerror
  // A refused lock must never surface as an unhandled rejection (callers `void` this promise in gesture
  // handlers, and a legacy browser that throws synchronously would escape the handler). The failure is
  // reported via pointerlockerror above; the next genuine click / key press re-requests the lock.
  try {
    return Promise.resolve(request()).catch(() => {
      if (chromium) {
        // `unadjustedMovement` refused (older Chromium / OS setting): retry the plain lock once, still
        // inside the same user gesture if the caller invoked us from one.
        try { return Promise.resolve(request(true)); } catch { return; }
      }
    });
  } catch {
    if (chromium) {
      try { return Promise.resolve(request(true)); } catch { return Promise.resolve(); }
    }
    return Promise.resolve();
  }
}