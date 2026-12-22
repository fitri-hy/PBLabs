// Background of the Cross lobby pages: the CReadyBg showroom (showroom.ts) with the player's character in it, drawn by the
// 2017 lobby's ItemPreview (screens/preview3d.ts) on one full-stage canvas under every window. The character / weapon is
// the one the Lobby2017 controller picks for the page (Lobby2017.showroom: team character, equipped primary, the inspected
// player in the room, the selected shop weapon...). The empty stage background drags: press it and pull left / right to
// turn the character / weapon (CrossShowroom.turn; presses on windows / panels / menus are above it and keep working).
import { loadCharaAsset } from "../assetLoader.ts";
import type { Lobby2017 } from "../core/controller.ts";
import type { Page } from "../core/model.ts";
import { ItemPreview, charaLod } from "../screens/preview3d.ts";
import type { ItemTab } from "../state/itemInfo.ts";
import { CrossShowroom, type CameraLook } from "./showroom.ts";

/** CStageReady::ChangeStep 0x5135d0: no step (servers, lobby, room) = Idle (0x513a04), profile = Left (0x513a87);
 * CStepInventory (0x842604) and CStepShop (0x84d697) ask Right */
const LOOK: Record<Page, CameraLook> = { channels: 0, lobby: 0, room: 0, inventory: 0 /* staged like the shop */, shop: 0 /* the shop stages him like the lobby (idle look + charaShiftFor), not the exe's Right look */, profile: 0, clan: 0 };

/**
 * COD staging of the character (novaSkin.ts/app.ts): the panels own the left of the screen, so he stands on the RIGHT.
 *  - server list / channel list: the panel (8..548) fills the left field, so he stands just right of it (2.5).
 *  - lobby: the room list (8..592) and the info / waiting-list column (600..859) fill most of the screen, so he stands
 *    further right, in the free field (x ~859..1024) under the Quick Live card (4.2). The number is the same showroom
 *    unit as the channel's 2.5 (setCharaShift): raise it to push him further right, lower it to bring him back.
 *  - room: the teams panel (8..592) takes the lobby room-list slot and the detailed-information card sits at the
 *    bottom of the right column (632..1016), so he stands at the same 2.5 between the two.
 * Every other page keeps the original holder position.
 */
const CHARA_SHIFT_CHANNELS = 2.5;
const CHARA_SHIFT_LOBBY = 2.5;
const CHARA_SHIFT_ROOM = 2.5;
/** shop: same stand as the lobby (right side of the screen, panels on the left) */
const CHARA_SHIFT_SHOP = CHARA_SHIFT_LOBBY;
function charaShiftFor(ctl: Lobby2017): number {
  if (ctl.page === "channels") return CHARA_SHIFT_CHANNELS;
  if (ctl.page === "lobby") return CHARA_SHIFT_LOBBY;
  if (ctl.page === "room") return CHARA_SHIFT_ROOM;
  if (ctl.page === "shop" || ctl.page === "inventory" || ctl.page === "profile") return CHARA_SHIFT_SHOP;
  return 0;
}

// Background fetch of the models a shop / inventory grid shows, before the player clicks one: the preview loads the clicked
// model only on click (showroom.ts / preview3d.ts show), so the first click waited for the download. Each grid paint replaces
// the queue (a page change or a scroll drops what has not started); two loads at a time. The click joins a load in flight
// (assetLoader.ts once, worldModel glbCache), so it never fetches twice. A failed id is not retried this session.
const LANES = 2;
let queue: [kind: "chara" | "weapon", id: number][] = [];
let lanes = 0;
const failed = new Set<string>();

/** `tab` of the grid: chara = the character (body + arms), weapon = the weapon the preview holds (createWeaponModel); item shows no 3D */
export function prefetchModels(tab: ItemTab, ids: number[]): void {
  const kind = tab === "chara" ? "chara" : tab === "weapon" ? "weapon" : null;
  queue = kind ? ids.filter((id) => id && !failed.has(`${kind}:${id}`)).map((id) => [kind, id]) : [];
  pump();
}

function pump(): void {
  while (lanes < LANES && queue.length) {
    const [kind, id] = queue.shift()!;
    lanes++;
    const load = kind === "chara"
      ? loadCharaAsset(id, charaLod()).then(() => true)
      : import("../../weapons/worldModel.ts").then((m) => m.createWeaponModel(id)).then((w) => !!w); // lazy: as preview3d does
    void load.catch(() => false).then((ok) => {
      if (!ok) failed.add(`${kind}:${id}`);
      lanes--;
      pump();
    });
  }
}

export class CrossPreview {
  private showroom = new CrossShowroom();
  private view: ItemPreview;
  private ro: ResizeObserver;
  /** pointer x while the player drags the stage background to turn the character (null = not dragging) */
  private dragX: number | null = null;
  /** the model the turn was last reset for: a new item starts from the exe's facing again */
  private shown: string | null = null;

  /** `design`: the stage's design element. The canvas goes into the stage itself (the whole window), under the stretched
   * design box: fixed vertical FOV, aspect of the window (showroom.ts FOV_DEG), as the exe's viewer */
  constructor(design: HTMLElement, private ctl: Lobby2017) {
    const host = design.parentElement ?? design;
    this.view = new ItemPreview(1024, 768, this.showroom);
    this.view.el.style.left = "0px";
    this.view.el.style.top = "0px";
    host.insertBefore(this.view.el, host.firstChild);
    const fit = () => this.view.resize(host.clientWidth, host.clientHeight);
    this.ro = new ResizeObserver(fit);
    this.ro.observe(host);
    fit();
    void this.view.show(0, true).catch(() => {});
    this.bindTurn(design);
  }

  /** Turn the character / weapon left - right by dragging the empty stage background, like the standalone preview's
   *  hold-and-drag (preview3d.ts). The design box sits over the canvas and takes the press on its empty areas (its
   *  decorative pieces are pointer-transparent), so the listener lives here and only acts when the target IS the
   *  background: presses inside windows / panels / menus bubble up with their own target and are ignored.
   *  The showroom owns the yaw (CrossShowroom.turn): its frame() re-aims the holder at the camera every frame, so a
   *  rotation written on the holder directly would not survive the next frame. Same 0.012 rad/px as preview3d. */
  private bindTurn(design: HTMLElement): void {
    const move = (e: PointerEvent) => {
      if (this.dragX === null) return;
      this.showroom.turn((e.clientX - this.dragX) * 0.012);
      this.dragX = e.clientX;
    };
    const release = () => {
      if (this.dragX === null) return;
      this.dragX = null;
      design.style.cursor = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
    // grab cursor only over the background itself: over a control its own cursor (or the default) stays
    const hover = (e: PointerEvent) => {
      const c = this.dragX !== null ? "grabbing" : (e.target === design || e.target === this.view.el ? "grab" : "");
      if (design.style.cursor !== c) design.style.cursor = c;
    };
    design.addEventListener("pointermove", hover);
    design.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return; // left button only
      const t = e.target;
      if (t !== design && t !== this.view.el) return; // a window / panel / menu press: not ours
      this.dragX = e.clientX;
      design.style.cursor = "grabbing";
      // window-level move/up: a drag leaves the background (and the view is re-laid out) mid-drag
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
    });
  }

  paint(): void {
    const c = this.ctl;
    this.showroom.setLook(LOOK[c.page]);
    this.showroom.setCharaShift(charaShiftFor(c));
    if (c.loading) return; // the character on screen stays until the page has loaded
    // no character before a channel is entered (the server list has no preview3d overlay) [INFERIDO]
    // the room shows its character on the 2017 MapInfo scene's "chara" tab only: the Cross room always has it
    if (c.page === "room" && c.roomTab !== "chara") { c.roomTab = "chara"; queueMicrotask(() => c.draw()); }
    const pv = c.showroom();
    // the Cross profile keeps the showroom character (CStepProfile 0x867000-0x86a000 only calls the look wrapper 0x6fb8d0,
    // nothing hides it): the lobby's character and weapon (team red chara, primary) [INFERIDO]
    const s = c.page === "profile" ? c.session : null;
    const itemId = s ? s.player.teamCharas().red : pv.itemId;
    const weaponId = s ? s.player.weaponLoadout().primary : pv.weaponId;
    // a model the player has not seen yet starts from the exe's facing: the turn given to the old one does not carry over
    const key = `${itemId}:${weaponId}`;
    if (this.shown !== key) { this.shown = key; this.showroom.resetTurn(); }
    void this.view.show(itemId, true, weaponId).catch(() => {});
  }

  dispose(): void {
    this.ro.disconnect();
    this.view.dispose();
  }
}