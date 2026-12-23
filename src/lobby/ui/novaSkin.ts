// Lobby layout/skin of the Cross shell (src/lobby/screensCross): the same i3Gui windows, control names and
// controller wiring as the original Cross client, staged on the ONE grid the server/channel panels use
// (serverChannelPanels.ts): a 540x656 operations panel hard left at (8,38) with a 38 px gunmetal header and the
// #4cc3ff accent, the NOTICE strip on top (mbAnnounceBar, 1024x34) and the player HUD bar at the bottom
// (mbMenuBarBody, y=721) — skinMenuBar() in app.ts rebuilds those two bars as custom DOM in the same language.
// The lobby follows the same grid exactly: the room list takes the server/channel panel's own slot (540 wide at
// x=8, header aligned at y=38), Game Information + Waiting List stack in the right column on the same 8 px
// rhythm, and Live Now sits in the middle gap. The 3D stage (showroom.ts / preview.ts) is never repositioned or
// rescaled: the UI is restaged around the character, not the other way round (he keeps the original holder
// position on the lobby page; only the pre-lobby phases shift him — see charaShiftFor in preview.ts).
//   - skinFilter: CSS filter over every atlas sprite drawn through I3Gui (i3Gui.ts sprite()). A gentle blue
//     desaturation/darken keeps the pack art inside the gunmetal/blue family of the server/channel panels
//     (the old olive hue-rotate is gone). Text (.op-text) is NOT filtered: nick colours and the red/blue team
//     reads stay exact.
//   - stageTint: dark blue-grey wash behind each window (I3Gui.build inserts it under the window's own art:
//     tintWindow only), so panels read as flat military glass over the showroom.
//   - layout: every window keeps its internal layout and control names; it is MOVED and uniformly SCALED
//     (transform-origin 0 0) into a rail or card. Scaling is a pure visual transform: click handlers receive
//     real DOM events, and the few pointer-to-row conversions (rowAt, I3Gui.scrollList) divide by the
//     element's on-screen height, so they stay correct at any scale. The slide animation in app.ts writes
//     el.style.transform every frame, so the scale is composed there via codTransform() instead of living
//     only in a static style.
// The old shell (src/lobby/screens, `?lobby=web`) keeps the unfiltered art: filters are per-I3Gui-instance.
import type { I3Gui } from "./i3Gui.ts";

/** gunmetal-blue grade: keep the PB steel-blue, desaturate a touch and darken (server/channel family) */
export const SKIN_FILTER = "saturate(0.82) contrast(1.08) brightness(0.82) opacity(0.9)";

/** flat blue-grey wash behind each window (matte glass, matches .sc-root) */
export const STAGE_TINT = "linear-gradient(180deg, rgba(18,25,34,.70), rgba(12,17,23,.76))";

/** near-black blue stage behind the showroom (the 3D backdrop plane covers most of it; edges stay military black) */
export const STAGE_BACKDROP = "linear-gradient(180deg, #0b1017 0%, #070b10 100%)";

/** design size everything is laid out in (app.ts Stage) */
export const DESIGN_W = 1024;
export const DESIGN_H = 768;

/** thin chrome bars framing the 3D field (the top/bottom bars are the NOTICE strip and the HUD bar) */
export const TOP_BAR_H = 30;
export const BOTTOM_BAR_Y = 721;

/**
 * Staging (design px, 1024x768): `pos` is the window's top-left, `scale` the uniform shrink that makes the
 * original full-field windows fit a rail/card (1 = unscaled). Everything hangs on the server/channel grid:
 * panels start at x=8 / y=38 (below the 34 px NOTICE strip), widths are the pack's own (540 room frame, 254
 * info/waiting cards) and columns are separated by the same 8 px rhythm the .sc panels use internally, so the
 * lobby reads as one screen with servers/channels instead of a second, competing layout. The character field
 * is the right of the screen (x 847..1024), as on the channel page; the lobby's info / waiting-list column sits at x 600..847.
 * Overlapping entries are intentional where the original screens already stacked windows (profile card over
 * profile, clan popups over the full-screen clan window, the weapon detail over shop/inventory).
 * rrRecordWin folds between its shown/folded tops (app.ts paintRoom writes style.top): both are layout
 * positions here, so the fold keeps working as a slide between the two COD places.
 */
const WINDOW_LAYOUT: Record<string, { pos: [number, number]; scale: number; scaleY?: number; bottom?: number }> = {
  // servers/channels: both phases use the same tall narrow operations panel hard left.
  // The character offset for each phase is in showroom.ts / preview.ts.
  ssServerListWin: { pos: [8, 38], scale: 1 },
  ssServerWin: { pos: [8, 38], scale: 1 },
  // lobby, staged like the channel page: the room list takes the server/channel panel's slot AND its full height.
  // The panel is 656 tall (38..694, 4 px under the NOTICE strip, 27 px over the HUD bar at 721); the window is
  // 593x666, so scale 656/666 = 0.985 fills it exactly (584 wide, x 8..592): the room cards and table run the whole
  // panel height. Game Information + Waiting List form a column right of it on the 8 px rhythm (x 600), scaled by
  // (656-8)/666 = 0.973 so the pair also spans 38..694 (247 wide, 600..847). The character stands on the RIGHT as on
  // the channel page (preview.ts charaShiftFor), with the Quick Live card in the top-right corner.
  // Room list runs down flush to the HUD bar (BOTTOM_BAR_Y = 721): height 721-38 = 683 -> vertical scale 683/666 = 1.0255,
  // while the horizontal scale stays 0.985 so it keeps its 584 px width and the info column at x 600 is not touched.
  lbRoomWin: { pos: [8, 38], scale: 0.985, scaleY: (BOTTOM_BAR_Y - 38) / 666 },
  lbInfoWin: { pos: [600, 38], scale: 0.973 },
  // Player List card (was "Waiting List"), shifted 12 px right of the info card. `bottom`: its on-screen bottom edge is the HUD bar
  // (721), like the room list; the vertical scale is measured from the built window's own height in placeWindow.
  lbUserListWin: { pos: [612, 433], scale: 0.973, bottom: BOTTOM_BAR_Y },
  // ready room, on the lobby grid: the teams panel takes the lobby room-list slot (584 wide at x=8, header at
  // y=38, flush to the HUD bar at 721). The detailed-information card (rrRecordWin) sits at the BOTTOM of the
  // right column under it — like the lobby's waiting-list card under Game Information — at scale 1 (no shrink:
  // its text stays the pack's own size, 384x277 at x 632..1016, bottom flush to the HUD bar at y=721).
  rrRoomWin: { pos: [8, 38], scale: 584 / 637, scaleY: (BOTTOM_BAR_Y - 38) / 673 },
  rrRecordWin: { pos: [632, BOTTOM_BAR_Y - 277], scale: 1 },
  // popups stay centred-ish over their parent screens (unscaled, still readable)
  rrAdvencedWin: { pos: [294, 58], scale: 1 },
  rrInviteWin: { pos: [418, 220], scale: 1 },
  // create-room modal: centred over the lobby panel field (8..847 x 38..721) at scale 1 — text stays pack size;
  // 486x500 -> x = 8 + (839-486)/2 = 184, y = 38 + (683-500)/2 = 129
  lbCreateWin: { pos: [184, 129], scale: 1 },
  lbJoinWin: { pos: [367, 294], scale: 1 },
  RandomMapWin: { pos: [262, 208], scale: 1 },
  UserInfoPopup: { pos: [365, 180], scale: 1 },
  rrCardComplateWin: { pos: [382, 242], scale: 1 },
  rrFinalComplateWin: { pos: [351, 213], scale: 1 },
  rrFinalComplateExWin: { pos: [351, 232], scale: 1 },
  rrFinalComplatePrizeWin: { pos: [351, 213], scale: 1 },
  lbSpecialWarWin: { pos: [65, 92], scale: 1 },
  // pages: narrow rails left, main panel right of them; the character stays in the field between/above.
  // inventory: equip/character rails, item grid right; shop: main panel left-anchored, popups centred over it
  ivEquipmentWin: { pos: [8, 46], scale: 1 },
  ivCharacterWin: { pos: [249, 46], scale: 1 },
  ivInvenWin: { pos: [424, 38], scale: 1 },
  shopWin: { pos: [0, 44], scale: 1 },
  shopBuyPopup: { pos: [359, 232], scale: 1 },
  shopGiftPopup: { pos: [318, 200], scale: 1 },
  // profile: main card left in the rail field, info card right of it (474+534=1008, inside the design);
  // the character is turned left into the gap the two cards leave
  prProfileWin: { pos: [0, 40], scale: 1 },
  prCardInfoWin: { pos: [474, 43], scale: 1 },
  prCardShopWin: { pos: [375, 207], scale: 1 },
  prCardComplateWin: { pos: [351, 213], scale: 1 },
  // weapon detail: centred over the shop/inventory field
  weExtensionWin: { pos: [193, 43], scale: 1 },
  // clan: full-screen windows keep their place; popups centre over them
  clanCreatePopup: { pos: [339, 200], scale: 1 },
  clanInputInfoPopup: { pos: [240, 170], scale: 1 },
  clanSubscriptionPopup: { pos: [356, 163], scale: 1 },
  clanSubscriberInfoPopup: { pos: [356, 180], scale: 1 },
  // community: friends panel right (was 582,271), nickname popup centred
  cmCommunityWin: { pos: [660, 200], scale: 1 },
  cmNicknameWin: { pos: [367, 294], scale: 1 },
};
/** the COD place + scale of a window (rrRecordWin: `pos` = shown, `foldedPos` = folded — see paintRoom) */
export function codLayout(name: string): { pos: [number, number]; scale: number; scaleY?: number } | undefined {
  return WINDOW_LAYOUT[name];
}

/** rrRecordWin fold places in the COD layout (shown at the bottom of the right column, flush to the HUD bar;
 *  folded so only its caption bar shows) */
export const RECORD_COD = { shownY: BOTTOM_BAR_Y - 277, foldedY: 686 } as const;

/**
 * The transform of a window in the COD layout: its slide offset (app.ts, design px) composed with the
 * layout scale about the window's top-left. applySlides writes this every frame, so a scaled window keeps
 * its scale while sliding; windows without a layout entry get the raw slide transform (today's behaviour).
 */
/** vertical scale of the windows that declare `bottom`, measured at placement (codTransform runs per frame without the element) */
const BOTTOM_SCALE_Y = new Map<string, number>();

export function codTransform(name: string, axis: "x" | "y", d: number): string {
  const layout = WINDOW_LAYOUT[name];
  const slide = d ? `translate${axis.toUpperCase()}(${d}px)` : "";
  const sy = layout?.scaleY ?? BOTTOM_SCALE_Y.get(name) ?? layout?.scale ?? 1;
  const scale = layout && (layout.scale !== 1 || sy !== 1) ? (sy === layout.scale ? `scale(${layout.scale})` : `scale(${layout.scale}, ${sy})`) : "";
  return [slide, scale].filter(Boolean).join(" ");
}

/**
 * Moves (and scales) the named built window to its COD place. The scale goes into el.style.transform via
 * codTransform's static form, with transform-origin at the window's top-left so `pos` is the on-screen
 * top-left at any scale. applySlides recomposes the same scale with the live slide offset, so calling this
 * once after build is enough; it is idempotent (direct sets, never accumulated deltas).
 */
export function placeWindow(el: HTMLElement, name: string): void {
  const layout = WINDOW_LAYOUT[name];
  if (!layout) return;
  el.style.left = `${layout.pos[0]}px`;
  el.style.top = `${layout.pos[1]}px`;
  el.style.transformOrigin = "0 0";
  if (layout.bottom !== undefined) {
    // offsetHeight / style.height are the unscaled design height, so the stretch is (bottom - top) / height
    const h = el.offsetHeight || parseFloat(el.style.height) || 0;
    if (h > 0) BOTTOM_SCALE_Y.set(name, (layout.bottom - layout.pos[1]) / h);
  }
  const tr = codTransform(name, "x", 0);
  if (tr) el.style.transform = tr;
}

/** Applies the COD layout to every WINDOW_LAYOUT window known to this gui. Unknown windows untouched. */
export function relayoutWindows(gui: I3Gui): void {
  for (const name of Object.keys(WINDOW_LAYOUT)) {
    const built = gui.get(name);
    if (built) placeWindow(built.el, name);
  }
}

/**
 * Applies the COD layout to every already-built `[data-name]` element under `root`. This is the reliable
 * entry point for page windows whose I3Gui instance differs from the main lobby gui: buildWindows finds the
 * top-level element it just built and moves that exact element. It is a direct set, hence idempotent.
 */
export function relayoutElements(root: ParentNode, names?: Iterable<string>): void {
  const wanted = names ? new Set(names) : null;
  for (const name of Object.keys(WINDOW_LAYOUT)) {
    if (wanted && !wanted.has(name)) continue;
    const el = root.querySelector<HTMLElement>(`[data-name="${name}"]`);
    if (el) placeWindow(el, name);
  }
}

/**
 * COD chrome: thin bars pinning the top and bottom edges of the design stage, drawn UNDER every window
 * (inserted first in the design box, so windows paint over it; the menu bar at y=721 stays untouched and
 * sits on the bottom bar). Purely decorative and pointer-transparent: the 3D character shows through the
 * translucent gradient, and clicks pass to whatever is under them.
 */
export function buildCodChrome(design: HTMLElement): void {
  if (design.querySelector("[data-cod-chrome]")) return;
  const bar = (css: string): HTMLElement => {
    const d = document.createElement("div");
    d.dataset.codChrome = "";
    d.style.cssText = `position:absolute;left:0;right:0;pointer-events:none;${css}`;
    return d;
  };
  const top = bar(`top:0;height:${TOP_BAR_H}px;background:linear-gradient(180deg,rgba(13,20,30,.92),rgba(13,20,30,.55) 70%,transparent);border-bottom:1px solid rgba(76,195,255,.35);`);
  const bottom = bar(`top:${BOTTOM_BAR_Y}px;height:${DESIGN_H - BOTTOM_BAR_Y}px;background:linear-gradient(0deg,rgba(13,20,30,.85),transparent);border-top:1px solid rgba(76,195,255,.35);`);
  design.insertBefore(bottom, design.firstChild);
  design.insertBefore(top, design.firstChild);
}