import { Input } from "./input";

/** Public live Watch controls on touch devices: PREV / CAMERA / NEXT, nothing else.
 *
 * The full virtual key mapping (joystick, fire, weapons, ...) is for fighters; a spectator only needs
 * three actions, and those already exist in the observer camera (game.ts spectateCam reads them):
 *   - left click  = next watched player, right click = previous watched player, Space = next camera view.
 * The buttons therefore just press those virtual inputs, and touch-lock makes `input.locked` true on
 * mobile (no Pointer Lock there), exactly like the fighter mapping does. On desktop this mounts nothing:
 * physical Space / left / right already drive the same code paths. */
export class WatchControls {
  private root: HTMLDivElement | null = null;
  private abort = new AbortController();

  constructor(private readonly input: Input) {}

  mount(): void {
    if (this.root || typeof document === "undefined") return;
    const root = document.createElement("div");
    root.className = "pb-watch-controls pb-virtual-controls";
    root.setAttribute("aria-label", "Watch controls");
    root.innerHTML = `
      <button type="button" data-watch="prev" aria-label="Previous player">&#9664;</button>
      <button type="button" data-watch="camera" aria-label="Change camera">&#9673;</button>
      <button type="button" data-watch="next" aria-label="Next player">&#9654;</button>`;
    const style = document.createElement("style");
    style.textContent = `
      .pb-watch-controls{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:10px;z-index:2147483000;pointer-events:none}
      .pb-watch-controls button{pointer-events:auto;width:58px;height:58px;border-radius:50%;border:2px solid rgba(255,255,255,.75);background:rgba(8,12,20,.62);color:#fff;font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none}
      .pb-watch-controls button:active{background:rgba(255,190,40,.82);color:#10131a}
    `;
    root.appendChild(style);
    document.body.appendChild(root);
    this.root = root;
    this.input.setTouchLock(true);
    const signal = this.abort.signal;
    root.querySelectorAll<HTMLButtonElement>("button[data-watch]").forEach((btn) => {
      const action = btn.dataset.watch;
      const press = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        this.input.setTouchLock(true);
        if (action === "camera") this.input.setVirtualKey("Space", true);
        else if (action === "next") this.input.setVirtualButton(0, true);
        else if (action === "prev") this.input.setVirtualButton(2, true);
      };
      const release = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        if (action === "camera") this.input.setVirtualKey("Space", false);
        else if (action === "next") this.input.setVirtualButton(0, false);
        else if (action === "prev") this.input.setVirtualButton(2, false);
      };
      btn.addEventListener("pointerdown", press, { signal, passive: false });
      btn.addEventListener("pointerup", release, { signal, passive: false });
      btn.addEventListener("pointercancel", release, { signal, passive: false });
      btn.addEventListener("pointerleave", release, { signal, passive: false });
      btn.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    });
  }

  destroy(): void {
    this.abort.abort();
    this.root?.remove();
    this.root = null;
    this.input.setTouchLock(false);
    this.input.releaseVirtual();
  }
}
