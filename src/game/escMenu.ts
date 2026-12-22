// In-battle ESC popup: Esc_PopupBG of the Point Blank Cross client (UI_Project_HUD.json, drawn by i3Gui like classicOptionWindow.ts;
// the same Cross atlases), styled to match the lobby's gunmetal-blue (#4cc3ff) panel and button design.
// Buttons: Option (opens the classic Option window), Report and Vote Kick (ForciblyRemove) only in an online room battle
// (setSocial, battleSocial.ts), Exit (Leave), Cancel (Cancel). The rows close up when the two social ones are hidden.
import { lockPointer } from "../lockPointer.ts";
import { Stage } from "../lobby/ui/LayoutRenderer.ts";
import { UI_BASE } from "../lobby/ui/assets.ts";
import { I3Gui, cloneNode, findNode, type GNode } from "../lobby/ui/i3Gui.ts";
import { loadStrings, tOr } from "../lobby/ui/i18n.ts";
import { jsonOnce } from "../jsonOnce.ts";
import { ClassicOptionWindow } from "./classicOptionWindow.ts";

const CROSS_BASE = `${UI_BASE}/cross`;
const WINDOW = "Esc_PopupBG";
const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";
const SKIN_FILTER = "saturate(0.82) contrast(1.08) brightness(0.82)";

/** button -> [STR key, fallback], in the order the Cross exe sets them (0x71992d..0x719a6d) */
const TEXT: Record<string, [key: string, fallback: string]> = {
  Esc_Popup_Option: ["STR_TBL_BATTLEGUI_OPTION_TEXT", "Settings"],
  Esc_Popup_Report: ["STR_TBL_BATTLEGUI_REPORT", "Report"],
  Esc_Popup_ForciblyRemove: ["STR_EXIT_POPUP_FORCIBLYREMOVE", "Kick"],
  Esc_Popup_Exit: ["STR_TBL_BATTLEGUI_EXIT_TEXT", "Leave"],
  Esc_Popup_Cancel: ["STR_TBL_BATTLEGUI_CANCEL_TEXT", "Cancel"],
};

const ROW_ICONS: Record<string, string> = {
  Esc_Popup_Option: `<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>`,
  Esc_Popup_Report: `<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>`,
  Esc_Popup_ForciblyRemove: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" x2="22" y1="8" y2="13"/><line x1="22" x2="17" y1="8" y2="13"/>`,
  Esc_Popup_Exit: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>`,
  Esc_Popup_Cancel: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
};

/** rows top to bottom */
const ROWS = ["Esc_Popup_Option", "Esc_Popup_Report", "Esc_Popup_ForciblyRemove", "Esc_Popup_Exit", "Esc_Popup_Cancel"];
const SOCIAL_ROWS = ["Esc_Popup_Report", "Esc_Popup_ForciblyRemove"];
const ROW_TOP = 54;
const ROW_GAP = 38;
const PANEL_W = 256;
const HEADER_H = 38;
const BOTTOM_PAD = 14;

export interface EscSocial { report(): void; banVote(): void; leaderVote(): void; bug(): void }

export class EscMenu {
  private stage: Stage;
  private gui: I3Gui;
  private options: ClassicOptionWindow;
  private open = false;
  onLeave: (() => void) | null = null;
  /** Dipanggil setiap menu ESC dibuka / ditutup (termasuk tombol Cancel game). */
  onOpenChange: ((open: boolean) => void) | null = null;
  private social: EscSocial | null = null;
  private reportWired = false;
  private kickWired = false;

  private constructor(host: HTMLElement, root: GNode, options: ClassicOptionWindow) {
    this.gui = new I3Gui({
      base: CROSS_BASE,
      skinFilter: SKIN_FILTER,
      text: (n) => { const t = TEXT[n.name]; return t ? tOr(t[0], t[1]) : undefined; },
    });
    this.stage = new Stage(host, 1024, 768, true);
    this.stage.el.style.cssText = "position:fixed;inset:0;background:rgba(7,11,16,0.62);z-index:55;display:none;";
    this.injectLobbyStyles();
    this.gui.build(root, this.stage.design);
    this.options = options;
    this.skinPopup();
    this.layout();
    this.wire();
  }

  /** Match preload (game/matchPreload.ts): the HUD layout decoded so the first ESC draws at once. */
  static async preload(): Promise<void> {
    await Promise.all([loadStrings(), jsonOnce(`${CROSS_BASE}/UI_Project_HUD.json`)]);
  }

  static async create(host: HTMLElement): Promise<EscMenu> {
    await loadStrings();
    const root = findNode((await jsonOnce<{ root: GNode }>(`${CROSS_BASE}/UI_Project_HUD.json`)).root, WINDOW);
    if (!root) throw new Error(`[esc] no ${WINDOW} in UI_Project_HUD.json`);
    // the window is built from a copy: the cached object stays as exported
    return new EscMenu(host, cloneNode(root), await ClassicOptionWindow.create(host, true));
  }

  private injectLobbyStyles(): void {
    if (this.stage.el.querySelector("style[data-esc-lobby-skin]")) return;
    const style = document.createElement("style");
    style.dataset.escLobbySkin = "1";
    style.textContent = `
.esc-lb-panel{
  width:${PANEL_W}px !important;
  background:linear-gradient(180deg,rgba(18,25,34,.97),rgba(12,17,23,.98) 58%,rgba(15,21,29,.97)) !important;
  border:1px solid #3a4a60 !important;
  border-top:2px solid #2b3a4e !important;
  border-radius:2px !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.12),inset 0 -18px 34px rgba(0,0,0,.42),0 18px 44px rgba(0,0,0,.72) !important;
  box-sizing:border-box !important;
}
.esc-lb-head{
  position:absolute !important;
  left:0 !important;
  top:0 !important;
  width:100% !important;
  height:${HEADER_H}px !important;
  display:flex !important;
  align-items:center !important;
  justify-content:flex-start !important;
  padding:0 14px !important;
  box-sizing:border-box !important;
  background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e) !important;
  border-bottom:2px solid #4cc3ff !important;
  box-shadow:inset 0 1px 0 rgba(180,220,255,.22),inset 0 -6px 14px rgba(0,0,0,.5),inset 4px 0 0 #4cc3ff !important;
}
.esc-lb-head .op-text{
  position:static !important;
  inset:auto !important;
  width:auto !important;
  height:auto !important;
  color:#eaf4ff !important;
  font-family:${FONT} !important;
  font-weight:900 !important;
  font-size:12px !important;
  letter-spacing:2px !important;
  text-transform:uppercase !important;
  white-space:nowrap !important;
  text-shadow:0 1px 2px rgba(0,0,0,.75) !important;
}
.esc-lb-btn{
  position:absolute !important;
  left:16px !important;
  width:${PANEL_W - 32}px !important;
  height:30px !important;
  display:flex !important;
  align-items:center !important;
  justify-content:center !important;
  gap:8px !important;
  padding:0 12px !important;
  box-sizing:border-box !important;
  border:1px solid #3a4a60 !important;
  border-radius:2px !important;
  clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);
  background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e) !important;
  color:#cfe2f2 !important;
  cursor:pointer !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 5px 12px rgba(0,0,0,.45) !important;
  transition:transform .1s,background .1s,border-color .1s,box-shadow .1s,color .1s !important;
}
.esc-lb-btn:hover{
  background:linear-gradient(180deg,#31465f,#182635 52%,#101926) !important;
  border-color:#4cc3ff !important;
  color:#ffffff !important;
  transform:translateY(-1px);
  box-shadow:inset 0 1px 0 rgba(138,180,220,.22),inset 0 -4px 10px rgba(0,0,0,.5),0 0 16px rgba(76,195,255,.22),0 6px 14px rgba(0,0,0,.45) !important;
}
.esc-lb-btn:active{
  transform:translateY(1px);
  background:linear-gradient(180deg,#182635,#0d141e 55%,#0a0f16) !important;
  box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.5) !important;
}
.esc-lb-btn--social{
  border-color:#3d5673 !important;
  background:linear-gradient(180deg,#223449,#111a26 52%,#0b1119) !important;
  color:#d9ecff !important;
}
.esc-lb-btn--social:hover{
  border-color:#4cc3ff !important;
  background:linear-gradient(180deg,#2e4663,#172536 52%,#0f1824) !important;
  color:#ffffff !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.24),inset 0 -4px 10px rgba(0,0,0,.52),0 0 16px rgba(76,195,255,.26),0 6px 14px rgba(0,0,0,.45) !important;
}
.esc-lb-btn--primary{
  border-color:#7ad3ff !important;
  background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8) !important;
  color:#06121c !important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -4px 10px rgba(6,18,28,.32),0 0 16px rgba(76,195,255,.3),0 6px 14px rgba(0,0,0,.5) !important;
}
.esc-lb-btn--primary:hover{
  background:linear-gradient(180deg,#b3e6ff,#62caff 48%,#2593d4 52%,#45b6f0) !important;
  border-color:#b3e6ff !important;
  color:#06121c !important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -4px 10px rgba(6,18,28,.3),0 0 22px rgba(76,195,255,.45),0 8px 16px rgba(0,0,0,.5) !important;
}
.esc-lb-btn--primary:active{
  background:linear-gradient(180deg,#4cc3ff,#2f9bd8 55%,#1c6ea8) !important;
  box-shadow:inset 0 2px 10px rgba(6,18,28,.5),0 2px 6px rgba(0,0,0,.55) !important;
}
.esc-lb-btn .esc-lb-ic{
  display:inline-flex !important;
  align-items:center !important;
  justify-content:center !important;
  flex:none !important;
  pointer-events:none !important;
}
.esc-lb-btn .esc-lb-ic svg{
  display:block !important;
  width:13px !important;
  height:13px !important;
}
.esc-lb-btn .op-text{
  position:static !important;
  inset:auto !important;
  width:auto !important;
  height:auto !important;
  display:block !important;
  color:inherit !important;
  font-family:${FONT} !important;
  font-weight:900 !important;
  font-size:11px !important;
  letter-spacing:1.4px !important;
  text-transform:uppercase !important;
  white-space:nowrap !important;
  line-height:1 !important;
}
.esc-lb-btn[style*="display: none"]{
  display:none !important;
}
`;
    this.stage.el.appendChild(style);
  }

  private applyButtonIcon(btnEl: HTMLElement, name: string): void {
    const path = ROW_ICONS[name];
    if (!path || btnEl.querySelector(":scope > .esc-lb-ic")) return;
    const ic = document.createElement("span");
    ic.className = "esc-lb-ic";
    ic.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    btnEl.insertBefore(ic, btnEl.firstChild);
  }

  private skinPopup(): void {
    const win = this.gui.get(WINDOW);
    if (!win) return;

    // Hide raw atlas sprites on the container and children so lobby CSS chrome renders cleanly
    for (const s of win.shapes) s.style.display = "none";
    win.el.classList.add("esc-lb-panel");

    // Hide any decorative/frame sibling nodes that are not the caption or action buttons
    const knownNames = new Set(["Esc_Popup_Caption", ...ROWS]);
    for (const child of Array.from(win.el.children) as HTMLElement[]) {
      const n = child.dataset.name ?? "";
      if (!knownNames.has(n)) {
        child.style.display = "none";
      }
    }

    const cap = this.gui.get("Esc_Popup_Caption");
    if (cap) {
      for (const sh of cap.shapes) sh.style.display = "none";
      cap.el.classList.add("esc-lb-head");
      const capText = cap.el.querySelector<HTMLElement>(":scope > .op-text");
      if (capText && !capText.textContent?.trim()) {
        capText.textContent = tOr("STR_TBL_BATTLEGUI_MENU_TEXT", "MENU");
      }
    }

    for (const name of ROWS) {
      const btn = this.gui.get(name);
      if (!btn) continue;
      for (const sh of btn.shapes) sh.style.display = "none";
      btn.shapes = [];
      btn.states = [];
      btn.el.classList.add("esc-lb-btn");
      if (SOCIAL_ROWS.includes(name)) {
        btn.el.classList.add("esc-lb-btn--social");
      }
      if (name === "Esc_Popup_Cancel") {
        btn.el.classList.add("esc-lb-btn--primary");
      }
      this.applyButtonIcon(btn.el, name);
    }
  }

  /** shows the rows that apply, stacks them cleanly, and sizes/centers the panel */
  private layout(): void {
    let y = ROW_TOP;
    let visibleCount = 0;
    for (const name of ROWS) {
      const on = !SOCIAL_ROWS.includes(name) || this.social !== null;
      this.gui.show(name, on);
      const b = this.gui.get(name);
      if (on && b) {
        b.el.style.top = `${y}px`;
        y += ROW_GAP;
        visibleCount++;
      }
    }

    const win = this.gui.get(WINDOW);
    if (win) {
      const lastBottom = visibleCount > 0 ? ROW_TOP + (visibleCount - 1) * ROW_GAP + 30 : ROW_TOP + 30;
      const totalH = lastBottom + BOTTOM_PAD;
      win.node.w = PANEL_W;
      win.node.h = totalH;
      win.el.style.width = `${PANEL_W}px`;
      win.el.style.height = `${totalH}px`;
      win.el.style.left = `${Math.round((1024 - PANEL_W) / 2)}px`;
      win.el.style.top = `${Math.round((768 - totalH) / 2)}px`;
    }
  }

  private wire(): void {
    // main.ts: a body click re-locks the pointer. Clicks on the dim around the popup must not reach it either, or the
    // pointer locks with the menu still open (player can't move, menu stays up).
    this.stage.el.addEventListener("click", (e) => e.stopPropagation());
    this.gui.button("Esc_Popup_Cancel", () => this.close());
    this.gui.button("Esc_Popup_Exit", () => this.onLeave?.());
    this.gui.button("Esc_Popup_Option", () => { this.options.open(); });
  }

  /**
   * Online room battle: Report (Esc_Popup_Report) and Vote Kick (Esc_Popup_ForciblyRemove) show up in the rows above Exit.
   */
  setSocial(h: EscSocial | null): void {
    this.social = h;
    if (h) {
      if (!this.reportWired) {
        this.reportWired = true;
        this.gui.button("Esc_Popup_Report", () => { this.hideForModal(); this.social?.report(); });
      }
      if (!this.kickWired) {
        this.kickWired = true;
        this.gui.button("Esc_Popup_ForciblyRemove", () => { this.hideForModal(); this.social?.banVote(); });
      }
    }
    this.skinPopup();
    this.layout();
  }

  /** closes the menu without asking for the pointer lock back: a popup that needs the mouse opens right after */
  private hideForModal(): void {
    this.open = false;
    this.stage.el.style.display = "none";
    this.options.close();
    this.onOpenChange?.(false);
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(): void {
    if (this.open) this.close();
    else this.openMenu();
  }

  openMenu(): void {
    this.open = true;
    this.stage.el.style.display = "block";
    this.onOpenChange?.(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  close(): void {
    this.open = false;
    this.stage.el.style.display = "none";
    this.options.close();
    this.onOpenChange?.(false);
    if (document.pointerLockElement !== document.body) {
      try { void lockPointer(); } catch { /* no user gesture: main.ts blocker click re-locks */ }
    }
  }

  dispose(): void {
    this.options.dispose();
    this.stage.destroy();
  }
}