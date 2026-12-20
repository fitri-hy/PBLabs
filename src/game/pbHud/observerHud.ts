// HUD of the observer (a dead / late-joining player of a round mode, or a GM observer): the help band with its five lines, the HP
// list, the GM extras (seat icons, F9 badge of the target, F1 help image). Cross exe: band CHud+0x554
// (0x73d2e5..0x73d8f9), target line 0x745ec0, HP list CHUD_ObserverHPGauge (0x709250 / 0x70a2e0), F9 badge 0x7628e6, help 0x73f1a0.
// The numbers live in game/observer.ts; absolute window px (W / H = the view size, nothing scaled). Text nodes: hudText.ts.
import { CROSS_HUD } from "./crossAssets.ts";
import { applyScale, hudScale } from "./hudScale.ts";
import { HELP_BAND, HP_GAUGE, observedNickColor } from "../observer.ts";
import { idBadgeCell } from "../observerGm.ts";
import { placeBox, placeText } from "./charaPanel.ts";
import type { I3Text, RGB } from "./hudText.ts";

export interface ObsRow { id?: string; team: 0 | 1; nick: string; score: number; weapon: string; fill: number; seat?: number; alive?: boolean }
export interface ObsHelp { next: string; prev: string; weapon: string; view: string; title: string }

const WHITE: RGB = [255, 255, 255];
const HUD2 = `url("${CROSS_HUD}/hud/Hud2.png")`, HUD4 = `url("${CROSS_HUD}/hud/HUD4.png")`;

function box(parent: HTMLElement, css = ""): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent.appendChild(el);
  return el;
}

interface RowEls { frame: HTMLDivElement; bar: HTMLDivElement; seat: HTMLDivElement; nick: HTMLDivElement; score: HTMLDivElement; weapon: HTMLDivElement; hit?: HTMLButtonElement }
interface HeadEls { pieces: HTMLDivElement[]; title: HTMLDivElement }

export class ObserverHud {
  private root: HTMLDivElement;
  private band: HTMLDivElement;
  private nickEl: HTMLDivElement;
  private lines: HTMLDivElement[];
  private rows: RowEls[] = [];
  private heads: HeadEls[];
  /** Public live Watch exit: a spectator has no ESC menu, so this button is his way back to the lobby (wired by Game to onLeave) */
  private leaveBtn: HTMLButtonElement;
  /** set by Game: the Leave Live button + its onLeave callback (watchOnly spectators only) */
  private leaveHandler: (() => void) | null = null;
  /** GM extras: F9 badge of the observed target, F1 help image (outside root: they show in FLY too) */
  private extras: HTMLDivElement;
  private badge: HTMLDivElement;
  private help: HTMLDivElement;
  /** active row click callback (setRows); kept here so rows can be rebound without recreating the HUD */
  private rowClick: ((row: ObsRow) => void) | null = null;
  /** ids currently marked as the spectate target, so only the active row gets the highlighted background */
  private activeRowId: string | null = null;
  private helpText: ObsHelp = { next: "", prev: "", weapon: "", view: "", title: "" };
  /** the four control-hint lines under the nick: off for a public live Watch spectator */
  private helpOn = true;
  private nick = { text: "", team: 0 as 0 | 1, gm: false, set: false };
  private on = false;
  private since = 0;
  private u = 1;

  constructor() {
    this.root = box(document.body, "pointer-events:none;overflow:hidden;z-index:19;display:none;position:fixed");
    this.root.dataset.pbObshud = ""; // main.ts must not re-lock the pointer for clicks on MLive table rows
    this.band = box(this.root);
    this.nickEl = box(this.root);
    this.lines = Array.from({ length: 4 }, () => box(this.root));
    this.heads = [0, 1].map(() => ({ pieces: [0, 1, 2].map(() => box(this.root)), title: box(this.root) }));
    // Leave Live (watchOnly only): top-right, clear of the two HP columns. A separate fixed element
    // (not inside the scaled root) so it stays easy to tap/click at any HUD scale; Game shows it
    // only while a public live Watch spectator is in the battle.
    this.leaveBtn = document.createElement("button");
    this.leaveBtn.type = "button";
    this.leaveBtn.textContent = "Leave Live";
    this.leaveBtn.setAttribute("aria-label", "Leave live match");
    this.leaveBtn.style.cssText = "position:fixed;top:12px;right:12px;z-index:2147483000;display:none;padding:8px 14px;font:700 13px Arial,sans-serif;color:#fff;background:rgba(8,12,20,.72);border:2px solid rgba(255,255,255,.75);border-radius:6px;cursor:pointer;pointer-events:auto";
    this.leaveBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.leaveHandler?.();
    });
    document.body.appendChild(this.leaveBtn);
    this.extras = box(document.body, "position:fixed;pointer-events:none;overflow:hidden;z-index:21");
    this.badge = box(this.extras, "display:none");
    this.help = box(this.extras, "display:none");
    this.fit();
  }

  get width(): number { return window.innerWidth / this.u; }
  get height(): number { return window.innerHeight / this.u; }

  /** window -> UI scale (hudScale): root and extras get a virtual size W/u x H/u and scale(u) */
  private fit(): void {
    const W = window.innerWidth, H = window.innerHeight, u = hudScale(W, H);
    this.u = u;
    for (const el of [this.root, this.extras]) applyScale(el, W, H, u);
  }

  /** the four help lines (STBL_IDX_OBSERVER_NEXT / _PREV / _WEAPON "%s %s" with the key / _VIEW) and the HP list title */
  setHelp(t: ObsHelp): void { this.helpText = t; }

  /** show / hide the four help lines (the band and the observed nick stay either way) */
  setHelpVisible(on: boolean): void { this.helpOn = on; this.layoutBand(); }

  /** Leave Live button (public live Watch only): `onLeave` null hides it for good; the button itself
   *  follows the HUD block (shown while observing, hidden in FLY / when the observer HUD is off). */
  setLeave(onLeave: (() => void) | null): void {
    this.leaveHandler = onLeave;
    this.leaveBtn.style.display = onLeave && (this.on || this.leaveAlways) ? "" : "none";
  }

  /** Leave Live beyond the HUD block: a public watcher gets it even while nobody is followable yet
   *  (the 15 s watch delay), when Game hides the whole observer HUD block. Game's own onLeave
   *  handler / dispose still removes it; setLeave(null) turns it off for good. */
  private leaveAlways = false;
  setLeaveAlways(on: boolean): void {
    this.leaveAlways = on;
    this.leaveBtn.style.display = this.leaveHandler && (this.on || on) ? "" : "none";
  }

  /** the Leave Live button's client rect, or null while hidden: Game's capture-phase pointerdown
   *  (pointer locked, events retargeted to <body>) uses it to spot the click that must leave. */
  leaveButtonRect(): { left: number; top: number; right: number; bottom: number } | null {
    if (!this.leaveHandler || this.leaveBtn.style.display === "none") return null;
    const r = this.leaveBtn.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
  }

  /** whole block on / off (CHud::SetMode 0x73f3f0: mode 3 = observing with the HUD, mode 4 = FLY hides it) */
  setVisible(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.root.style.display = on ? "block" : "none";
    this.leaveBtn.style.display = this.leaveHandler && (on || this.leaveAlways) ? "" : "none"; // Leave Live follows the HUD block (or stays for a watcher with no target yet)
    if (on) { this.since = performance.now(); this.fit(); }
  }

  /** observed player line (0x745ec0): H-68 once set, colour by team / GM observer, GM font 25 */
  setNick(text: string, team: 0 | 1, gm = false): void {
    this.nick = { text, team, gm, set: true };
    this.layoutBand();
  }

  /** F9 seat badge of the observed target (CStageBattle+0x358, hud4 24x24 at (W/2-12, H-93), 0x7628e6); null = off */
  setBadge(seat: number | null): void {
    const cell = seat === null ? null : idBadgeCell(seat);
    if (cell) placeBox(this.badge, (this.width >> 1) - 12, this.height - 93, 24, 24, `${HUD4} -${cell.x}px -${cell.y}px`);
    this.badge.style.display = cell ? "" : "none";
  }

  /** F1 held: help image (W/2-326, H/2-256) 652x512 (0x73f1a0): help_observer.i3i for a GM observer, else help.i3i */
  setHelpImage(on: boolean, gm = true): void {
    if (on) placeBox(this.help, (this.width >> 1) - 326, (this.height >> 1) - 256, 652, 512, `url("${CROSS_HUD}/hud/${gm ? "help_observer" : "help"}.png") 0 0`);
    this.help.style.display = on ? "" : "none";
  }

  private layoutBand(): void {
    this.fit();
    const W = this.width, H = this.height, b = HELP_BAND, n = this.nick;
    placeBox(this.band, 0, H - b.height, W, b.height, `rgba(0,0,0,${b.alpha.toFixed(3)})`);
    const nt: I3Text = {
      text: n.text, x: (W >> 1) - 200, y: H - (n.set ? b.nick.y : 90), w: b.nick.w, h: n.gm ? b.nick.gmH : b.nick.h,
      face: "Arial", size: n.gm ? b.nick.gmSize : b.nick.size, weight: 700, color: observedNickColor(n.team, n.gm), ax: 1,
    };
    placeText(this.nickEl, nt);
    const h = this.helpText;
    const line = (text: string, x: number, y: number): I3Text => ({ text, x, y: H - y, w: 400, h: 20, face: "Arial", size: b.next.size, color: WHITE });
    if (this.helpOn) {
      [line(h.next, b.next.x, b.next.y), line(h.prev, b.prev.x, b.prev.y), line(h.weapon, W - b.weapon.fromRight, b.weapon.y), line(h.view, W - b.view.fromRight, b.view.y)]
        .forEach((t, i) => placeText(this.lines[i], t));
    } else {
      for (const el of this.lines) el.textContent = "";
    }
  }

  /** Press on the row under a viewport point while Pointer Lock is on: follows that player right away and
   *  returns true (the caller swallows the event). The pointer is NOT released, so there is no unlock/relock dance
   *  that can leave the cursor free with no ESC menu. false = no row under the point. */
  pressRowAt(clientX: number, clientY: number): boolean {
    const row = this.rowAtPoint(clientX, clientY);
    if (!row) return false;
    this.rowClick?.(row);
    return true;
  }

  /** the visible row under a viewport point (client px), in the HUD's scaled coordinates; null off-row */
  rowAtPoint(clientX: number, clientY: number): ObsRow | null {
    if (!this.on || !this.rowClick) return null;
    const g = HP_GAUGE, W = this.width;
    const x = clientX / this.u, y = clientY / this.u;
    // row frames are placed with placeBox(frame, px, rowY, frame.w, frame.h): Rebels at leftX, CT at W-rightInset
    for (const e of this.rows) {
      if (e.frame.style.display === "none" || !e.hit || e.hit.style.display === "none") continue;
      const fx = parseFloat(e.frame.style.left), fy = parseFloat(e.frame.style.top);
      if (!Number.isFinite(fx) || !Number.isFinite(fy)) continue;
      if (x >= fx && x < fx + g.frame.w && y >= fy && y < fy + g.frame.h) return (e.hit as unknown as { __row?: ObsRow }).__row ?? null;
    }
    return null;
  }

  /** mark which player id the camera currently follows (its row gets a cyan outline); called by spectateCam */
  setActiveRow(id: string | null): void { this.activeRowId = id; }

  /** the list (rows ordered by slot); `y(n, i)` = game/observer.ts hpRowY; `gm` draws the hud4 seat icons.
   *  `onRowClick` (optional): clicking any row (Rebels left / CT right) asks to follow that player.
   *  Rows carry an invisible <button> hit-area so the click works even when pointer lock is released
   *  (the caller unlocks the pointer on mousedown over the HP list, then the click lands here). */
  setRows(rows: readonly ObsRow[], y: (n: number, i: number) => number, gm = false, onRowClick?: (row: ObsRow) => void): void {
    this.rowClick = onRowClick ?? this.rowClick;
    this.layoutBand();
    // 0x70a32f: the list waits 0.5 s after the HUD switches on
    const ready = performance.now() - this.since > 500;
    const per: [ObsRow[], ObsRow[]] = [[], []];
    for (const r of rows) per[r.team].push(r);
    const W = this.width, g = HP_GAUGE;
    let k = 0;
    for (const team of [0, 1] as const) {
      const list = ready ? per[team] : [];
      const px = team === 0 ? g.leftX : W - g.rightInset;
      list.forEach((r, i) => {
        const e = (this.rows[k] ??= this.makeRow());
        this.place(e, r, team, px, y(list.length, i), gm);
        k++;
      });
      // team header + title, 34 px above the top row (moved by the update)
      const hd = this.heads[team], on = list.length > 0;
      hd.pieces.forEach((p, j) => {
        p.style.display = on ? "" : "none";
        if (!on) return;
        const dx = (team === 0 ? g.header.dxRed : g.header.dxBlue)[j], v = team === 0 ? g.header.vRed : g.header.vBlue;
        const sx = g.header.w[j] / g.header.uw[j];
        placeBox(p, px + dx, y(list.length, 0) + g.header.dy, g.header.w[j], g.header.h, `${HUD2} -${g.header.u[j] * sx}px -${v}px / ${1024 * sx}px 512px`);
      });
      hd.title.style.display = on ? "" : "none";
      if (on) placeText(hd.title, { text: this.helpText.title, x: px + (team === 0 ? g.title.dxRed : g.title.dxBlue), y: y(list.length, 0) + g.header.dy + g.title.dy, w: g.title.w, h: g.title.h, face: "Arial", size: g.title.size, weight: 700, color: WHITE });
    }
    for (; k < this.rows.length; k++) this.rows[k].frame.style.display = "none";
  }

  private makeRow(): RowEls {
    const frame = box(this.root);
    const bar = box(frame), seat = box(frame), nick = box(frame), score = box(frame), weapon = box(frame);
    // invisible click target covering the whole row frame (pointer-events only on this button, so the
    // rest of the HUD band stays click-through for the game canvas / blocker)
    const hit = document.createElement("button");
    hit.type = "button";
    hit.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;margin:0;padding:0;border:0;background:transparent;cursor:pointer;pointer-events:auto";
    hit.setAttribute("aria-label", "Follow player");
    hit.addEventListener("click", () => { const r = (hit as unknown as { __row?: ObsRow }).__row; if (r && this.rowClick) this.rowClick(r); });
    frame.appendChild(hit);
    return { frame, bar, seat, nick, score, weapon, hit };
  }

  private place(e: RowEls, r: ObsRow, team: 0 | 1, x: number, y: number, gm: boolean): void {
    const g = HP_GAUGE;
    e.frame.style.display = "block";
    placeBox(e.frame, x, y, g.frame.w, g.frame.h, `${HUD2} -${g.frame.u}px -${g.frame.v}px`);
    const wpx = Math.round(r.fill * g.bar.w);
    placeBox(e.bar, g.barDx, g.barDy, wpx, g.bar.h, `${HUD2} -${g.bar.u}px -${team === 0 ? g.bar.vRed : g.bar.vBlue}px`);
    e.bar.style.display = wpx > 0 ? "" : "none";
    const cell = gm && r.seat !== undefined ? idBadgeCell(r.seat) : null;
    if (cell) placeBox(e.seat, team === 0 ? g.seat.dxRed : g.seat.dxBlue, g.seat.dy, 24, 24, `${HUD4} -${cell.x}px -${cell.y}px`);
    e.seat.style.display = cell ? "" : "none";
    placeText(e.nick, { text: r.nick, x: g.nick.dx, y: g.nick.dy, w: g.nick.w, h: g.nick.h, face: "Arial", size: g.nick.size, color: WHITE });
    placeText(e.score, { text: String(r.score), x: team === 0 ? g.score.dx : g.score.dxBlue, y: g.score.dy, w: g.score.w, h: g.score.h, face: "Gunplay", size: g.score.size, color: WHITE, ax: 1, ay: 1 });
    placeText(e.weapon, { text: r.weapon, x: g.weapon.dx, y: g.weapon.dy, w: g.weapon.w, h: g.weapon.h, face: "Arial", size: g.weapon.size, color: WHITE });
    for (const t of [e.nick, e.weapon]) { t.style.overflow = "hidden"; t.style.textOverflow = "ellipsis"; }
    // click-to-follow wiring: remember the row on the hit button; dim it when dead, highlight when it is the camera target
    if (e.hit) {
      (e.hit as unknown as { __row?: ObsRow }).__row = r;
      e.hit.style.display = this.rowClick ? "" : "none";
      e.hit.style.opacity = r.alive === false ? "0.45" : "1";
      const isActive = this.activeRowId !== null && r.id === this.activeRowId;
      e.frame.style.outline = isActive ? "2px solid #4cc3ff" : "";
      e.frame.style.outlineOffset = isActive ? "-2px" : "";
      e.hit.title = r.alive === false ? `${r.nick} (dead)` : `Watch ${r.nick}`;
    }
  }

  dispose(): void {
    this.root.remove();
    this.leaveBtn.remove();
    this.extras.remove();
  }
}