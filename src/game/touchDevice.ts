/**
 * Which input the browser actually drives this battle with.
 *
 * Touchscreen laptops / desktop PCs with a touch display always report
 * `navigator.maxTouchPoints > 0` and `(any-pointer: coarse)`, even while the user plays with a
 * physical mouse + keyboard. Those devices must keep the desktop path (Pointer Lock): mounting the
 * virtual controls there blocks `requestPointerLock`, flips the game into touch-lock and every
 * physical mouse button / look direction stops working. Only a device whose PRIMARY pointer is
 * coarse (a phone / tablet with no mouse) gets the touch path.
 */

/** True when the primary pointer is a fine pointer (mouse / precision trackpad). */
export function hasFinePointer(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(pointer: fine)").matches) return true;
  // Firefox on a Windows / Linux touchscreen laptop reports the TOUCH screen as the primary pointer
  // ((pointer: coarse)) even with a mouse plugged in, while Chrome reports fine. A desktop OS that also has a
  // fine, hovering pointer is a mouse + keyboard machine: it must keep the Pointer Lock path, or the click-to-lock
  // is skipped, the cursor stays and neither look nor ESC work. Phones / tablets (Android, iPadOS) are excluded.
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const mobileOs = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return !mobileOs && window.matchMedia("(any-pointer: fine)").matches && window.matchMedia("(any-hover: hover)").matches;
}

/** True when this session should run in touch play mode (virtual controls, no Pointer Lock). */
export function isTouchPlayDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (hasFinePointer()) return false; // a mouse is driving: desktop Pointer Lock path, touch hardware is irrelevant
  // [web] A desktop OS that can hover with a fine pointer (mouse/trackpad attached) is never touch
  // play, even if (pointer: fine) misreports in some Firefox builds and the primary pointer reads
  // coarse: mounting VirtualKeyMapping there replaces requestPointerLock with a no-op and the
  // click-to-lock never happens (no lock, no look, no fire — reported as "Firefox only").
  const ua = navigator.userAgent;
  const mobileOs = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!mobileOs && window.matchMedia("(any-pointer: fine)").matches && window.matchMedia("(any-hover: hover)").matches) {
    return false;
  }
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    navigator.maxTouchPoints > 0 ||
    "ontouchstart" in window
  );
}