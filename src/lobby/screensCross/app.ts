// Browser shell of the Point Blank Cross lobby: the Lobby2017 controller (core/controller.ts: state, stores and network,
// no drawing) shown with the classic i3Gui windows of the Cross client (lobby/ui/i3Gui.ts). Pages: server / channel list (Ready_PhaseServer ssServerWin), lobby (Ready_PhaseLobby lbRoomWin / lbInfoWin /
// lbUserListWin / lbCreateWin), ready room (Ready_PhaseReadyRoom_New rrRoomWin), menu bar (Ready_MenuBar), join password
// (Ready_Popup lbJoinWin). Every control name -> text / action lives in crossMap.ts. Inventory / shop / profile are not
// drawn here yet (their menu-bar buttons are hidden). Same surface as LobbyScreen2017 for boot.ts.
import { bgmGain, onSettings } from "../../gameplay/settings.ts";
import type { PbBattleNet } from "../../net/battle.ts";
import type { RoomClient } from "../../net/roomClient.ts";
import type { LobbyPlayer, RoomInfoAdd } from "../../net/gameClient.ts";
import { WIRE_READY } from "../../net/roomClient.ts";
import { defaultServerUrl, GW_OVERRIDE } from "../../net/connection.ts";
import { clearSession } from "../../net/accountApi.ts";
import type { LandingWatchTarget } from "../../ui/accountScreen.ts";
import { allowLeave } from "../../ui/fullscreen.ts";
import { ClassicOptionWindow } from "../../game/classicOptionWindow.ts";
import { jsonOnce } from "../../jsonOnce.ts";
import { Stage } from "../ui/LayoutRenderer.ts";
import { UI_BASE } from "../ui/assets.ts";
import { I3Gui, TEXT_FONT, cloneNode, guiFont, renameTree, type GNode, type Img } from "../ui/i3Gui.ts";
import { DESIGN_H, DESIGN_W, RECORD_COD, SKIN_FILTER, STAGE_BACKDROP, STAGE_TINT, buildCodChrome, codTransform, relayoutWindows } from "../ui/novaSkin.ts";
import type { PlayerStore } from "../state/PlayerStore.ts";
import type { MissionClient } from "../../net/missionClient.ts";
import type { MapId } from "../../config.ts";
import { AI_COUNT_MAX, AI_LEVEL_MAX, Lobby2017, modeGroups, modeStageChoices, randomDefaultMaps, stageChoices } from "../core/controller.ts";
import { CHAT_TABS, MAIN_BUTTONS, sortRooms, stageName, type Page } from "../core/model.ts";
import { DEFAULT_KILLTIME, ROOM_MODES, conditionText, defaultKillTimeOf, killsText, modeIndex, modeLabel, modeText, roundsText, stepKillTime, timeText } from "../core/roomModes.ts";
import { DEFAULT_WATCH, STAGE_PASSWORD, STAGE_RANDOM_MAP, WATCH, randomMapIds, randomMapMask, weaponChecksOf, weaponsFlagOf, type WeaponChecks } from "../core/roomRules.ts";
import { WIRE_SLOT } from "../core/slotBadge.ts";
import { T } from "../core/strings.ts";
import { UI_CLICK_SELECT, UI_POPUP_CLOSE, UI_POPUP_OPEN, UI_SCROLL_IN, UI_SCROLL_OUT, playUiSound } from "../../ui/uiClick.ts";
import { CrossPages } from "./pages/index.ts";
import { nickCss, setIcon } from "./pages/common.ts";
import { CROSS_SLIDE_WINDOWS, CrossStage, type CrossPhase, type CrossStep, type CrossTarget } from "./slide.ts";
import { LiveNowPanel } from "./liveNowPanel.ts";
import { ServerChannelPanels } from "./serverChannelPanels.ts";
import { AI_GRADE_KEYS, CHAT_TAB, CLOCK_MODES, CROSS_CLICK, CROSS_HIDDEN, CROSS_PACKS, CROSS_SOUND, CROSS_TEXT, CROSS_WINDOWS, LEVEL_ICON, MAP_SHAPE, PC_CAFE_SHAPE, RECORD_WIN, ROOM_SELECT_SOUND, ROUND_WIN_MODES, SORT_COLUMN, LIST_MODE, SERVER_CARDS, infoMode, SERVER_CARD_COLS, SERVER_CARD_COLOR, SERVER_KIND, SERVER_TABS, SERVER_TAB_TEXT, type ServerTab, ANNOUNCE_SPEED, GAUGE_LEVELS, expBar, gaugeState, SPECIAL_WAR, STAGE_SHAPE, modeTag } from "./crossMap.ts";
import { mapFromRoomMapId, mapIndexEntry } from "../../config.ts";
import { NICK_COLORS } from "../../game/battleChatModel.ts";
import { markAtlas, paintMark } from "./clanMarkView.ts";
import { setNationFlag } from "./nationFlag.ts";
import { paintShapeIndex, setIconRedraw } from "./iconCanvas.ts";
import { chat } from "../../net/chatClient.ts";
import { CrossState, FriendErr, crossState, findUser, friendList, requestFriend } from "../../net/friendClient.ts";
import { noteList } from "../../net/noteClient.ts";
import { CMC, CMC_TEXT, canClanInvite, lobbyMenuItems, roomMenuItems } from "./contextMenu.ts";

/** channels shown in the channel list (user choice 2026-10-12: the first one only) */
const VISIBLE_CHANNELS = 11;
const BASE = `${UI_BASE}/cross`;
/** the band between the NOTICE strip (mbAnnounceBar, 0..34) and the bottom HUD (mbMenuBarBody, from 721) */
const BAR_TOP = 34, BAR_BOTTOM = 721;
/** lobby buttons drawn in code (no atlas art), same look as the server/channel panels' .sc-btn (serverChannelPanels.ts) */
const lbSvg = (inner: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const LB_ICON: Record<string, string> = {
  left: lbSvg(`<path d="m15 18-6-6 6-6"/>`),
  right: lbSvg(`<path d="m9 18 6-6-6-6"/>`),
  up: lbSvg(`<path d="m18 15-6-6-6 6"/>`),
  down: lbSvg(`<path d="m6 9 6 6 6-6"/>`),
  enter: lbSvg(`<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>`),
  refresh: lbSvg(`<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>`),
  server: lbSvg(`<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>`),
  plus: lbSvg(`<path d="M5 12h14"/><path d="M12 5v14"/>`),
  bolt: lbSvg(`<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>`),
  target: lbSvg(`<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`),
  star: lbSvg(`<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`),
  check: lbSvg(`<path d="M20 6 9 17l-5-5"/>`),
  x: lbSvg(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`),
  play: lbSvg(`<polygon points="6 3 20 12 6 21 6 3"/>`),
  stop: lbSvg(`<rect x="5" y="5" width="14" height="14" rx="2"/>`),
  settings: lbSvg(`<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>`),
  userPlus: lbSvg(`<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>`),
  search: lbSvg(`<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`),
  swap: lbSvg(`<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>`),
  info: lbSvg(`<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`),
  leave: lbSvg(`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>`),
  lock: lbSvg(`<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`),
  chat: lbSvg(`<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`),
  shield: lbSvg(`<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>`),
  ban: lbSvg(`<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>`),
  dice: lbSvg(`<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><circle cx="16" cy="8" r="1"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/><circle cx="12" cy="12" r="1"/>`),
};
/** gap between the buttons of one group (design px) */
const BTN_GAP = 4;
/** the room list's action row: left group and right group, in on-screen order */
const LB_ROW_LEFT = ["lbServer", "lbRefresh", "lbCreate", "lbEnter"];
const LB_ROW_RIGHT = ["lbDino", "lbSpecialWar", "lbQuickStart"]; // Quick Start is the rightmost; hidden Dino takes no slot
/** icon + tone of a button by its control name: the exact table first, then keywords of the name (Cancel before Start/Ready: "rrCancelReady" is a cancel) */
function iconFor(name: string): [string, boolean] {
  const t = LB_BTN[name];
  if (t) return t;
  if (/Cancel|Close|No$/i.test(name)) return ["x", false];
  if (/Confirm|OK$|Yes$/i.test(name)) return ["check", true];
  if (/Start/i.test(name)) return ["play", true];
  if (/Ready/i.test(name)) return ["check", true];
  if (/Invite/i.test(name)) return ["userPlus", false];
  if (/Option|Setting/i.test(name)) return ["settings", false];
  if (/Change|Swap/i.test(name)) return ["swap", false];
  if (/Search|Find/i.test(name)) return ["search", false];
  if (/Random/i.test(name)) return ["dice", false];
  if (/Password|Key|Lock/i.test(name)) return ["lock", false];
  if (/Join|Enter/i.test(name)) return ["enter", true];
  if (/Info|Detail/i.test(name)) return ["info", false];
  if (/Refresh|Reload/i.test(name)) return ["refresh", false];
  if (/Create|Add/i.test(name)) return ["plus", false];
  if (/Leave|Exit|Logout/i.test(name)) return ["leave", false];
  if (/Back|Prev/i.test(name)) return ["left", false];
  return ["star", false];
}
/** label of a lobby button whose control carries no text in the layout (CROSS_TEXT): same upper-case style as BACK / REFRESH / CONNECT */
const LB_LABEL: Record<string, string> = {
  lbEnter: "Enter", lbQuickStart: "Quick Start", lbCreate: "Create", lbRefresh: "Refresh", lbServer: "Server", lbSpecialWar: "Special War", lbDino: "Dino",
};
/** label of a ready-room button whose control carries no text in the layout (Ready / Start / Invite / Change team / Exit) */
function roomLabel(name: string): string {
  if (/^rr(Cancel)(Ready|Start)/i.test(name)) return "Cancel";
  if (/^rrReady$/i.test(name)) return "Ready";
  if (/^rrStart$/i.test(name)) return "Start";
  if (/^rrInvite$/i.test(name)) return "Invite";
  if (/^rrChange$/i.test(name)) return "Change Team";
  if (/^rr(Exit|Leave|Out|Quit|Close)/i.test(name)) return "Exit";
  return "";
}
/** ready-room action row, primary (Ready / Start and their cancels) goes to the far right */
const RR_PRIMARY = ["rrStart", "rrCancelStart", "rrReady", "rrCancelReady"];
/** Ready / Start (+ cancels) and Exit are drawn this many design px further left */
const RR_START_SHIFT = 25;
/** control name -> [icon, primary (cyan) instead of ghost (steel)] */
const LB_BTN: Record<string, [string, boolean]> = {
  lbEnter: ["enter", true], lbQuickStart: ["bolt", true], lbCreate: ["plus", false], lbRefresh: ["refresh", false],
  lbServer: ["server", false], lbSpecialWar: ["target", false], lbDino: ["star", false],
};
/** row pitch of ctList (the context menu's list template is not decoded) [INFERIDO] */
const CTX_ROW_H = 16;
/** icon of each context menu command (CMC order) */
const CTX_ICON: Record<number, string> = { 0: "star", 1: "leave", 2: "info", 3: "chat", 4: "userPlus", 5: "search", 6: "userPlus", 7: "ban", 8: "shield", 9: "info", 10: "search" };
/** design width of the restyled menu (room for icon + label) */
const CTX_W = 132;
/** Opções avançadas (rrAdvencedWin): the owner's copy of the rules until Confirmar / Cancelar */
interface AdvState { weapons: WeaponChecks; limit: boolean; balance: number; watch: number }
/** rrInviteWin rows (rrInviteCheck1..8) */
const INVITE_ROWS = 8;
/** rows of the lists, from the layouts: lbColumnN every 33 px (10), ssColumnN every 29 px (15), lbUserListSlotN every 25 px (8), rrRedSlotN every 24 px (8) */
const ROOM_ROWS = 10, ROOM_ROW_H = 33, SERVER_ROWS = 15, SERVER_ROW_H = 29, USER_ROWS = 8, TEAM_ROWS = 8, TEAM_ROW_H = 24, TEAM_ROW_Y = 10, USER_ROW_H = 25;
/** chat lines drawn in the text box (lbTextBox 109 px / rrTextBox 123 px) [INFERIDO line height] */
const CHAT_LINE_H = 15;
/** rows of the drop lists [INFERIDO]: the engine sizes a row to the font height + 2 (_ResizePopUp 0x1001e202) and the font of
 * these lists is not read; the map list (rrCreateMapPopup 120 px) shows 8 rows of 15, the difficulty list (240 px) its 10 levels */
const MAP_POPUP_ROW_H = 15;
/** DropdownWithScroll pieces of rrCreateMapPopup: 0..8 frame, 9 track, 10 down arrow (y 96), 11 up arrow (y 0), 12 thumb (60 px) */
const MAP_POPUP_THUMB = { y0: 24, y1: 36 };
/** RandomMapWin MapCheck0..39 (4 columns, x 15 / 140 / 265 / 382, rows every 22 px from y 45) */
const RANDOM_MAP_ROWS = 40;
/** the same pieces of the ready room's rrMapPopup (147 x 120: list area 127 px, arrows 20 px, thumb 48 px at y 20) */
const ROOM_MAP_POPUP_THUMB = { y0: 20, y1: 52 };

export interface LobbyScreenCrossOptions {
  session: { token: Uint8Array; username: string; guestWatch?: boolean; guestExpiresAt?: string };
  onBattle(net: PbBattleNet, room: RoomClient): void;
  onLocalPlay(map: MapId, bots: { botCount: number; botSkill: number }): void;
}

type Pack = { root: GNode };

/** localStorage "pbweb.gw" only in the Vite dev build, as the 2017 shell */
function savedServerUrl(): string {
  if (!GW_OVERRIDE) return defaultServerUrl();
  try { return localStorage.getItem("pbweb.gw") || defaultServerUrl(); } catch { return defaultServerUrl(); }
}

/** a node and the summed offset of its ancestors (the windows are built at their absolute place) */
function locate(n: GNode, name: string, ox = 0, oy = 0): { node: GNode; ox: number; oy: number } | null {
  if (n.name === name) return { node: n, ox, oy };
  for (const c of n.children ?? []) { const f = locate(c, name, ox + n.x, oy + n.y); if (f) return f; }
  return null;
}

const pad3 = (n: number): string => String(n).padStart(3, "0");

/** Key of the tab a select-server card sits under: its own category when the central config gives one (the tab the
 *  servers hosted on another VPS are kept in), otherwise the tab of its type (the classic Public -> Normal map). */
const tabKeyOf = (sv: { type: number; category?: string }): string => {
  const cat = (sv.category ?? "").trim();
  return cat ? `cat:${cat}` : SERVER_KIND[sv.type]?.tab ?? "normal";
};
/** A tab key: one of the fixed ServerListTab kinds, or a category coming from system_servers.category. */
type ServerTabKey = ServerTab | `cat:${string}`;

/** ready-room slot badge (SlotState, UI_Source03 157..245,379..421): 0 PRONTO, 1 JOGAR, 2 inventory, 3 INFO, 4 shop, 5 CLAN;
 * -1 = none. 0x7d0c20: Cross state > 8 -> 1, else switch 0x7d0de8 on state - 2 (2 shop -> 4, 3 info -> 3, 4 clan -> 5,
 * 5 inventory -> 2, 8 ready -> 0), here on the 2017 server's numbering; gacha / gift shop (no Cross state) [INFERIDO] -> shop */
function slotState(wire: number): number {
  if (wire >= WIRE_SLOT.LOAD) return 1;
  switch (wire) {
    case WIRE_READY: return 0;
    case WIRE_SLOT.INVENTORY: return 2;
    case WIRE_SLOT.INFO: return 3;
    case WIRE_SLOT.CLAN: return 5;
    case WIRE_SLOT.SHOP: case WIRE_SLOT.GIFTSHOP: case WIRE_SLOT.GACHA: return 4;
    default: return -1;
  }
}

export class LobbyScreenCross {
  private host: HTMLDivElement;
  private stage: Stage;
  readonly ctl: Lobby2017;
  private gui: I3Gui | null = null;
  /** replaces one pack CheckBox by the CSS box (skinLobbyPanels sets it; used for the RandomMapWin popup checks too) */
  private makeCssCheck: ((n: GNode) => void) | null = null;
  /** control name -> tick/untick handler queued by wireCreate (its label child included), run by fireCssCheck */
  private cssCheckHits = new Map<string, () => void>();
  private strings: Record<string, string> = {};
  private repaints: (() => void)[] = [];
  /** mbCommunity alarm frame (true = sprite state 3) and its timer */
  private commFrame = false;
  private commBlink: ReturnType<typeof setInterval> | undefined;
  /** "Live Now" strip on the lobby page (liveNowPanel.ts): live matches from /api/live, Watch enters as a spectator */
  private liveNow: LiveNowPanel | null = null;
  /** dark veil behind the open create-room modal (built once in build, shown by paint while c.create) */
  private createBackdrop: HTMLDivElement | null = null;
  /** veil behind the ready room modals (rrAdvencedWin / rrInviteWin) */
  private roomBackdrop: HTMLDivElement | null = null;
  /** veil behind the notice modal (cxMsgWin) */
  private msgBackdrop: HTMLDivElement | null = null;
  /** custom DOM panels for the two pre-lobby phases (serverChannelPanels.ts): same data-name roots and slide
   *  groups as the pack windows ssServerListWin / ssServerWin, plain CSS geometry instead of atlas sprites */
  private scPanels: ServerChannelPanels | null = null;
  /** GET_ROOMINFOADD of the picked lobby room (2567 / 2568) and the room id of the request in flight (-1 = none) */
  private roomAdd: RoomInfoAdd | null = null;
  private roomAddFor = -1;
  private roomAddPending = false;
  private optionWindow: ClassicOptionWindow | null = null;
  /** inventory / shop / profile pages and the 3D character (pages/) */
  private pages: CrossPages | null = null;
  private bgm: HTMLAudioElement | null = null;
  private bgmName = "";
  private bgmVol = 1;
  private bgmFade: ReturnType<typeof setInterval> | undefined;
  /** first row shown by the room / user lists, chat lines scrolled back */
  private roomTop = 0;
  private userTop = 0;
  private chatBack = 0;
  private serverHover = -1;
  /** server cards: open tab, first row shown, card under the pointer (ssServerListWin) */
  private serverTab: ServerTabKey = "all";
  private serverTop = 0;
  private cardHover = -1;
  private roomHover = -1;
  /** popups opened since the last paint (inputs are filled once per opening) */
  private wasCreate = false;
  private wasPwd = false;
  private inputs: Record<string, HTMLInputElement | null> = {};
  /** open drop lists: the create window's map list (first row shown) and the ready room's AI difficulty */
  private mapPopup = false;
  /** lbSpecialWarWin open (0x831520(1) / (0)) */
  private specialWar = false;
  private mapTop = 0;
  private diffPopup = false;
  private mapRows: HTMLElement[] = [];
  private diffRows: HTMLElement[] = [];
  /** ready room map list (rrMapPopup, rrMapCombo 0x7ca650): open, first row shown, its rows */
  private roomMapPopup = false;
  private roomMapTop = 0;
  private roomMapRows: HTMLElement[] = [];
  /** map picture sprite drawn in each map box (lb / rr / rrCreate ImageDummy) and its atlas cell */
  private mapSprites = new Map<string, { key: string; el: HTMLElement }>();
  /** CMessageBox built for the current text / buttons ("" = none shown) */
  private msgKey = "";
  /** rrRecordWin unfolded (this+0x878; 0x7d5ed0 opens it so on entering the room), the page of the last paint */
  private recordShown = true;
  private wasRoom = false;
  /** Opções avançadas / Convidar of the owner, open until Confirmar or Cancelar (null = closed) */
  private adv: AdvState | null = null;
  private inv: { rows: LobbyPlayer[]; picks: boolean[] } | null = null;
  /** end of a mission in the room: the card (rrCardComplateWin), then the set window (rrFinalComplateWin / rrFinalComplateExWin), from the 2361 the controller holds */
  private roomDone: { step: "card" | "final" | "ex"; done: NonNullable<Lobby2017["missionDone"]> } | null = null;
  /** ready-room row under the pointer (rrRedList / rrBlueList ev1 focus 0x7ca760 / 0x7ca980) */
  private teamHover: { team: number; row: number } = { team: -1, row: -1 };
  /** phase / step slides (slide.ts): CStageReady swap + each window group's built elements and the ones on screen when it
   * last stood (an exit keeps showing what the page logic already hid) */
  private slideFx = new CrossStage((s) => playUiSound(s === "in" ? UI_SCROLL_IN : UI_SCROLL_OUT));
  private slideEls = new Map<CrossPhase | CrossStep, HTMLElement[]>();
  private slideShown = new Map<CrossPhase | CrossStep, HTMLElement[]>();
  /** windows the page logic showed but a hidden slide (state 1) took off: drawn again when that slide starts moving */
  private slideHidden = new Set<HTMLElement>();
  private slideLoop = false;
  /** CPopupBase windows open at the last paint (lbJoinWin = CPopupQueryPassword, RandomMapWin = CPopupRandomMap,
   * shopBuyPopup = CPopupShopBuy: their OnOpenPopup / OnClosePopup call the base 0x870ae0 / 0x870b30) */
  private popupsOpen = new Set<string>();
  /** right-click menu open now (null = closed) */
  private ctx: { nick: string; items: number[]; slot: number } | null = null;
  /** the exe's one shared menu state (CContextMenu at [holder+0x369c]): the target and items the last list builder
   *  (lobby row, room slot, friend row) left. Closing does not clear it, and a chat right-click shows it again. */
  private menu: { nick: string; items: number[]; slot: number } | null = null;
  private ctxRows: HTMLElement[] = [];
  /** UserInfoPopup: the nick it shows, null = closed */
  private userInfo: string | null = null;
  private ctxOutside = (e: PointerEvent): void => { const el = this.gui?.get("ContextMenu")?.el; if (el && !el.contains(e.target as Node)) this.closeContext(); };

  constructor(opts: LobbyScreenCrossOptions) {
    this.host = document.createElement("div");
    this.host.id = "pbcross";
    this.host.style.cssText = "position:fixed;inset:0;z-index:49;background:#000";
    document.body.appendChild(this.host);
    // the emblem sheets load in the background; the controls that show a mark repaint when they are in (clanMarkView.ts)
    markAtlas(() => this.ctl.draw());
    // the rank / grade icon sheets repaint the same way (iconCanvas.ts)
    setIconRedraw(() => this.ctl.draw());
    this.stage = new Stage(this.host, 1024, 768, true); // i3GuiRoot SetViewer(viewer, 1): X / Y stretched to the window
    this.ctl = new Lobby2017({
      serverUrl: savedServerUrl(),
      username: opts.session.username,
      token: opts.session.token,
      guestWatch: opts.session.guestWatch,
      guestExpiresAt: opts.session.guestExpiresAt,
      render: () => { this.paint(); this.syncBgm(); },
      onBattle: (net, room) => { this.bgm?.pause(); opts.onBattle(net, room); },
      onLocalPlay: (map, bots) => { this.bgm?.pause(); opts.onLocalPlay(map, bots); },
      onOptions: () => { void this.openOptions(); },
      onExit: () => { this.bgm?.pause(); this.ctl.dispose(); clearSession(); allowLeave(); location.reload(); },
    });
    for (const ev of ["pointerdown", "keydown", "wheel"]) window.addEventListener(ev, () => this.ctl.touch(), { capture: true, passive: true });
    void this.boot();
    this.startBgm();
  }

  private async openOptions(): Promise<void> {
    // the Cross client's own Popup_Option (same controls as the Blackout window; Cross atlases + exe text attributes)
    this.optionWindow ??= await ClassicOptionWindow.create(document.body);
    this.optionWindow.open();
  }

  /**
   * Cross exe UIMainFrame phase BGM (pb-extract-tools export-cross-bgm.mjs, Sound_UI.i3Pack): SetPhase 0x7994c0 picks the track index of
   * 0x799392 (phases from the meta table 0x79a55c): SelectServer / SelectChannel / Lobby = NO1, ReadyRoom = NO4_2 (NO2 when
   * g(0xd85d70)->+0x314->+0x50 is set: [INFERIDO] clan-match room, none here), ClanMatch = NO2 (no page here). Sub-phases
   * (inventory / shop / profile) keep the track (0x799539). A change fades the old one out in 0.5 s (0x79935e -> 0x690f30),
   * then plays the new one looped at volume 1.0 (0x690ed0 args 1, 1, 1.0); NO2 / NO3_x / NO4_1 are otherwise unused.
   * [INFERIDO] this build never sets the table's gate byte +0x382c (only the ctor 0x79847c writes it), so the original only
   * plays NO1 on the login screen (UIPhaseLogin OnCreate 0x8e2779, faded 0.5 s when its scene unloads 0x8e263c) and the lobby
   * is silent; the phase table is played here anyway.
   */
  private syncBgm(): void {
    const a = this.bgm, page = this.ctl.page;
    if (!a || (this.bgmName && (page === "inventory" || page === "shop" || page === "profile"))) return;
    // [INFERIDO] user choice 2026-10-12: PB_BGM_NO4_2 (the exe ReadyRoom track) on every page; the exe phase table 0x799392 plays NO1 on
    // servers / channels / lobby. Kept as a one-name switch so the table can come back.
    const name = "PB_BGM_NO4_2";
    if (name === this.bgmName) return;
    const swap = () => {
      const playing = !a.paused;
      a.src = `/assets/sfx/cross/${name}.ogg`;
      a.volume = this.bgmVol;
      if (playing) void a.play().catch(() => {});
    };
    clearInterval(this.bgmFade);
    if (!this.bgmName || a.paused) { this.bgmName = name; swap(); return; }
    this.bgmName = name;
    const t0 = performance.now(), v0 = a.volume;
    this.bgmFade = setInterval(() => {
      const k = (performance.now() - t0) / 500;
      if (k < 1) { a.volume = v0 * (1 - k); return; }
      clearInterval(this.bgmFade);
      swap();
    }, 30);
  }

  private startBgm(): void {
    try {
      const a = new Audio();
      a.loop = true;
      this.bgm = a;
      this.syncBgm();
      onSettings((s) => { a.volume = this.bgmVol = bgmGain(s); });
      const kick = () => { void a.play().catch(() => {}); document.removeEventListener("pointerdown", kick); document.removeEventListener("keydown", kick); };
      void a.play().catch(() => { document.addEventListener("pointerdown", kick); document.addEventListener("keydown", kick); });
    } catch { /* audio is a nicety */ }
  }

  private async boot(): Promise<void> {
    const [packs, strings] = await Promise.all([
      Promise.all(CROSS_PACKS.map((p) => jsonOnce<Pack>(`${BASE}/${p}.json`))),
      jsonOnce<Record<string, string>>(`${BASE}/strings.json`).catch(() => ({})),
    ]);
    this.strings = strings;
    this.stage.design.style.visibility = "hidden"; // every window is visible until the first paint: no stacked flash on load
    this.build(Object.fromEntries(CROSS_PACKS.map((p, i) => [p, packs[i]])));
    this.stage.fit();
    await this.ctl.start();
  }

  /** text of a STR key (strings.json, the {col:...} colour tags dropped), the fallback without it */
  private str(key: string, fallback: string): string {
    const s = key ? this.strings[key] : undefined;
    return (s ?? fallback).replace(/\{\/?col[^}]*\}/g, "");
  }

  private textOf(name: string): string | undefined {
    if (name === "lbUserListWinCaption") return "Player List"; // was "Waiting List"
    const t = CROSS_TEXT[name];
    // the exe's colour markup ({col:...}) of the notice texts is dropped (the layout text has no colour run here)
    return t ? this.str(t[0], t[1]).replace(/\{col:[^}]*\}|\{\/col\}/g, "") : undefined;
  }

  // ---- building ---------------------------------------------------------------------------------------------------
  private passThroughAnnounceCover(): void {
    const el = this.gui?.get("mbAnnounceBarCover")?.el;
    // total custom chrome: the cover redrew the pack atlas bar (incl. the title art beside the
    // notice text) over the skinned plate — hide it whole, not just pointer-through. The NOTICE
    // chip sits on top of the plate (see skinMenuBar), so hiding the cover can no longer be what
    // clipped the marquee; clipping is set on mbAnnounceBar itself there.
    if (el) { el.style.pointerEvents = "none"; el.style.display = "none"; }
  }

  /** MenuBar chrome, rebuilt as total custom DOM (like serverChannelPanels.ts), no pack assets at
   *  all: the pack atlas sprites of every MenuBar element are hidden and replaced by CSS plates,
   *  SVG icons and labels on the FPS gunmetal/blue language — clipped corners, blue hairlines. This
   *  covers the whole bar: the announcement strip at the very top (mbAnnounceBar, 1024x34, above the
   *  server/channel panels, incl. its NOTICE title label) and the bottom HUD (mbMenuBarBody at y=721:
   *  player info card, separators, exp track, and the icon buttons clan/profile/inventory/shop/
   *  community/option/exit). Text colours are set on the dark plates in paint() (nick name keeps its
   *  nick colour, gold = #ffd24a, cash = #7ad3ff, notice text = #ffe9a8). The ticker slide
   *  (startAnnounce), the exp gage pieces and every click wiring (CROSS_CLICK buttons, mbCommunity)
   *  stay untouched; rank/nation/e-sports state marks keep their art (they are icons, not chrome).
   *  Idempotent: guarded by the data-skin marker. */
  private skinMenuBar(): void {
    const gui = this.gui;
    if (!gui) return;
    // square (kotak penuh) background for the top/bottom bars only — no clip-path pangkas, no rounding
    const plateCss = "position:absolute;inset:0;pointer-events:none;"
      + "background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e);border-bottom:2px solid #4cc3ff;"
      + "box-shadow:inset 0 1px 0 rgba(180,220,255,.22),inset 0 -8px 16px rgba(0,0,0,.55),0 4px 14px rgba(0,0,0,.5);";
    const skin = (name: string, css: string, tag?: string): HTMLElement | null => {
      const b = gui.get(name);
      if (!b || b.el.dataset.skin) return b?.el ?? null;
      b.el.dataset.skin = "1";
      const plate = document.createElement("div");
      plate.dataset.skinPlate = "";
      plate.style.cssText = css;
      b.el.insertBefore(plate, b.el.firstChild);
      if (tag) {
        const t = document.createElement("div");
        t.dataset.skinPlate = "";
        t.textContent = tag;
        t.style.cssText = "position:absolute;left:0;top:0;height:100%;display:flex;align-items:center;padding:0 14px 0 18px;pointer-events:none;"
          + "font:800 9px 'Barlow','Segoe UI',Arial,Helvetica,sans-serif;letter-spacing:2px;color:#7ad3ff;text-shadow:0 1px 3px rgba(0,0,0,.8);"
          + "border-right:1px solid rgba(76,195,255,.35);background:linear-gradient(90deg,rgba(19,30,44,.85),rgba(19,30,44,0));";
        b.el.insertBefore(t, plate.nextSibling);
      }
      for (const s of b.shapes) s.style.display = "none";
      return b.el;
    };
    // announcement ticker (top strip, above the panels) — total custom DOM: the plate, the NOTICE
    // title chip and the notice text colour are all ours now (the pack title art beside the text is
    // hidden with the rest of the atlas, and the cover sibling is hidden whole above)
    skin("mbAnnounceBar", plateCss, "NOTICE");
    gui.setColor("mbAnnounce", "#ffe9a8");
    // marquee must disappear exactly at the NOTICE chip's vertical border (layout notice): the
    // per-frame clip in startAnnounce() measures the chip live and cuts there; here only the
    // bar overflow is set so text entering from the right edge is clipped by the bar itself
    const annBar = gui.get("mbAnnounceBar");
    if (annBar && !annBar.el.dataset.clipMarquee) {
      annBar.el.dataset.clipMarquee = "1";
      annBar.el.style.overflow = "hidden";
    }
    // bottom HUD body + player info card. The body's 2px top border is the full-width line the menu
    // buttons (clan / inventory / shop / ...) hang under — it must stay visible all the way to the far
    // left and never be covered by the player card, so: the body is raised above the card, and the
    // card starts 2px below the bar top (its top edge sits under the border, not over it)
    const bodyEl = skin("mbMenuBarBody", "position:absolute;inset:0;pointer-events:none;"
      + "background:linear-gradient(180deg,#2b3d55,#141f2c 52%,#0c1219);border-top:2px solid #4cc3ff;"
      + "box-shadow:inset 0 1px 0 rgba(180,220,255,.18),inset 0 -10px 20px rgba(0,0,0,.55),0 -4px 14px rgba(0,0,0,.5);");
    if (bodyEl) { bodyEl.style.zIndex = "3"; }
    const infoEl = skin("mbInfoBar", "position:absolute;inset:0;pointer-events:none;"
      + "background:linear-gradient(180deg,#1a2432,#0d131b 55%,#0a0f16);box-shadow:inset 0 1px 0 rgba(138,180,220,.16),inset 0 -4px 10px rgba(0,0,0,.55),0 4px 10px rgba(0,0,0,.45);");
    if (infoEl) { infoEl.style.zIndex = "1"; }
    // player card flush to the far left (full kiri): the pack puts mbInfoBar at x=14, so pull the card
    // and every child inside it 14px left — plate, nickname, separators, exp and cash/point all move
    // together, no padding or margin left between the card and the screen edge; the rank icon alone
    // keeps a 20px left padding
    const info = gui.get("mbInfoBar");
    if (info && !info.el.dataset.flushLeft) {
      info.el.dataset.flushLeft = "1";
      info.node.x = 0;
      info.el.style.left = "0px";
      info.el.style.margin = "0";
      info.el.style.padding = "0";
      // card height (exp / rank / gold / cash) 2px shorter AND started 2px lower, so the top border
      // of the menu bar stays uncovered from the left edge all the way to the right buttons
      info.node.h = Math.max(1, info.node.h - 2);
      info.el.style.height = `${info.node.h}px`;
      info.node.y = 2;
      info.el.style.top = "2px";
      const shift = (n: string, dx: number) => {
        const b = gui.get(n);
        if (!b) return;
        b.node.x += dx;
        b.el.style.left = `${b.node.x}px`;
        b.el.style.margin = "0";
        b.el.style.padding = "0";
      };
      for (const n of ["mbSeparate1", "mbSeparate2", "mbRankMark", "mbNickname", "mbExp", "mbExpBar", "mbExpText", "mbPinoKey", "mbPinoValue", "mbNcCoinKey", "mbNcCoinValue", "mbESport", "mbNation"]) shift(n, -14);
      // rank icon: 20px padding on the left; the nickname column moves with it (+20) so the icon
      // never overlaps the username — trimmed at the separator instead of running under it
      const rank = gui.get("mbRankMark");
      if (rank) { rank.node.x += 20; rank.el.style.left = `${rank.node.x}px`; }
      const nick = gui.get("mbNickname");
      if (nick) {
        nick.node.x += 20;
        nick.el.style.left = `${nick.node.x}px`;
        const sep1 = gui.get("mbSeparate1");
        if (sep1 && nick.node.w > 0) {
          nick.node.w = Math.max(40, sep1.node.x - nick.node.x);
          nick.el.style.width = `${nick.node.w}px`;
        }
      }
    }
    // separators + exp track (the gage pieces stay: they are the fill)
    for (const sep of ["mbSeparate1", "mbSeparate2"]) {
      const b = gui.get(sep);
      if (!b) continue;
      for (const s of b.shapes) s.style.display = "none";
      const d = document.createElement("div");
      d.dataset.skinPlate = "";
      d.style.cssText = "position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(76,195,255,.1),#4cc3ff 45%,rgba(76,195,255,.1));box-shadow:0 0 6px rgba(76,195,255,.4);";
      b.el.insertBefore(d, b.el.firstChild);
    }
    const expBar = gui.get("mbExpBar");
    if (expBar && !expBar.el.dataset.skin) {
      expBar.el.dataset.skin = "1";
      for (const s of expBar.shapes) s.style.display = "none";
      const track = document.createElement("div");
      track.dataset.skinPlate = "";
      track.style.cssText = "position:absolute;inset:0;pointer-events:none;border:1px solid #3a4a60;"
        + "background:repeating-linear-gradient(90deg,#0c1117 0 6px,#172334 6px 8px);box-shadow:inset 0 1px 3px rgba(0,0,0,.8);";
      expBar.el.insertBefore(track, expBar.el.firstChild);
      // fill: a width-% div over the track, sized in paintExp from the player's current exp
      const fillEl = document.createElement("div");
      fillEl.dataset.mbExpFill = "";
      fillEl.style.cssText = "position:absolute;left:0;top:0;bottom:0;width:0%;pointer-events:none;"
        + "background:linear-gradient(180deg,#8fd8ff,#4cc3ff 45%,#1e7fc4);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 0 8px rgba(76,195,255,.55);transition:width .25s ease;";
      expBar.el.appendChild(fillEl);
    }
    // icon buttons: same FPS button language as the server/channel panels (gunmetal plate, blue on
    // hover/press, clipped corners) with an SVG glyph; the pack button art is hidden. Hover/press still
    // run through I3Gui.button()/setState() — the states only toggle sprite visibility, so the plate
    // carries the hover styling via CSS :hover on the control element itself.
    const svg = (inner: string): string => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const MENU_ICONS: Record<string, string> = {
      mbClan: svg(`<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>`),
      mbProfile: svg(`<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`),
      mbInventory: svg(`<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>`),
      mbShop: svg(`<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>`),
      mbCommunity: svg(`<path d="M16 21a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2h-1a2 2 0 0 0-2 2v1a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H3"/><path d="M16 3a2 2 0 0 1 2 2v1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v1a2 2 0 0 0 2 2"/><path d="M9 16a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H3"/><path d="M15 8a2 2 0 0 1-2-2V5"/><path d="M9 8a2 2 0 0 1 2-2V5"/><path d="M3 8a2 2 0 0 1 2-2h1"/><circle cx="12" cy="12" r="10"/>`),
      mbOption: svg(`<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>`),
      mbExit: svg(`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>`),
    };
    const btnCss = ".mb-skin{display:flex;align-items:center;justify-content:center;color:#cfe2f2;background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e);"
      + "border:1px solid #3a4a60;border-radius:2px;clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);"
      + "box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 4px 10px rgba(0,0,0,.45);transition:background .1s,color .1s,border-color .1s,box-shadow .1s;}"
      + ".mb-skin:hover{background:linear-gradient(180deg,#31465f,#182635 52%,#101926);border-color:#4cc3ff;color:#fff;box-shadow:inset 0 1px 0 rgba(138,180,220,.22),inset 0 -4px 10px rgba(0,0,0,.5),0 0 0 1px rgba(76,195,255,.12),0 0 16px rgba(76,195,255,.3),0 6px 14px rgba(0,0,0,.45);}"
      + ".mb-skin:active{background:linear-gradient(180deg,#182635,#0d141e 55%,#0a0f16);box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.5);}"
      + ".mb-skin svg{filter:drop-shadow(0 1px 1px rgba(0,0,0,.6));}"
      // disabled (I3Gui state 3): the button repaint sets opacity .38 / saturate .4 inline
      + ".mb-skin-off{opacity:.38 !important;filter:saturate(.4) !important;pointer-events:none !important;}"
      // mbCommunity friend-request alarm (was sprite state 3 blink): red glow blink while commFrame
      + ".mb-skin-alarm{animation:mbAlarm 0.5s steps(2,start) infinite;}"
      + "@keyframes mbAlarm{0%{box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 0 18px rgba(255,107,107,.8),0 4px 10px rgba(0,0,0,.45);color:#ffb3b3;}50%{box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 4px 10px rgba(0,0,0,.45);color:#cfe2f2;}}";
    const btnStyle = document.createElement("style");
    btnStyle.dataset.menuBarSkin = "";
    btnStyle.textContent = btnCss;
    this.stage.design.appendChild(btnStyle);
    for (const [name, icon] of Object.entries(MENU_ICONS)) {
      const b = gui.get(name);
      if (!b || b.el.dataset.skin) continue;
      b.el.dataset.skin = "1";
      b.el.classList.add("mb-skin");
      b.el.innerHTML = `<span style="display:inline-flex;flex:none;align-items:center;justify-content:center;pointer-events:none">${icon}</span>`;
      b.shapes = []; b.states = [];
      // disabled look (I3Gui state 3 has no sprite left to show): class-driven, toggled by the repaint below
      if (typeof b.el.classList.toggle === "function") b.el.classList.toggle("mb-skin-off", false);
    }
  }

  /** Lobby panels (lbRoomWin / lbInfoWin / lbUserListWin) in the server/channel language, drawn INSIDE each
   *  pack window's own geometry: the windows keep their internal layout, control names and wiring — only the
   *  chrome is repainted (tint plate + 38 px header bar on the caption, the list frame given the .sc-frame
   *  look, the action buttons the .sc-btn-ghost look). No absolute plates over the windows (the old inline
   *  block did that and double-offset every panel) and no invented control names: the info rows are the pack's
   *  own lbMapKey/lbMapValue pairs (CROSS_TEXT labels, paintLobby values), so they stay wired. Text (.op-text)
   *  is never filtered or recoloured here. Idempotent: data-skin marker. */
  private skinLobbyPanels(): void {
    const gui = this.gui;
    if (!gui) return;
    const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";
    const style = document.createElement("style");
    style.dataset.lobbySkin = "";
    style.textContent = `
.lb-skin-root{background:linear-gradient(180deg,rgba(18,25,34,.97),rgba(12,17,23,.98) 58%,rgba(15,21,29,.97)) !important;
  border:1px solid #3a4a60 !important;border-top:2px solid #2b3a4e !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.12),inset 0 -18px 34px rgba(0,0,0,.42),0 18px 44px rgba(0,0,0,.72) !important}
.lb-skin-head{background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e) !important;border-bottom:2px solid #4cc3ff !important;
  box-shadow:inset 0 1px 0 rgba(180,220,255,.22),inset 0 -6px 14px rgba(0,0,0,.5),inset 4px 0 0 #4cc3ff !important}
.lb-skin-head .op-text{color:#eaf4ff !important;font-family:${FONT} !important;font-weight:900 !important;letter-spacing:2.2px !important;text-transform:uppercase !important}
.lb-skin-frame{background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.62)) !important;border:1px solid #243040 !important;padding:0 !important}
/* no padding anywhere on the table's card chain (lbRoomFrame -> lbListFrame/lbListBg/lbList -> rows):
   the pack's frame padding was pushing the row cards inward so they missed the topbar's edges */
[data-name="lbRoomFrame"],[data-name="lbListFrame"],[data-name="lbList"]{padding:0 !important;margin:0 !important}
[data-name="lbListBg"]{padding:0 !important;margin:0 !important}
[data-name="lbSelect"],[data-name="lbFocus"],[data-name^="lbColumn"],[data-name^="lbSlot"]{padding:0 !important;margin:0 !important}
/* buttons: twin of .sc-btn / .sc-btn-ghost (serverChannelPanels.ts), drawn in CSS + SVG, no atlas sprite */
.lb-btn{display:flex !important;align-items:center;justify-content:center;gap:8px;box-sizing:border-box !important;border:1px solid #7ad3ff;border-radius:2px;
  clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);
  background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8) !important;color:#06121c;cursor:pointer;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -4px 10px rgba(6,18,28,.32),0 0 16px rgba(76,195,255,.3),0 6px 14px rgba(0,0,0,.5);
  transition:transform .1s,background .1s,border-color .1s,box-shadow .1s,filter .1s}
.lb-btn:hover{background:linear-gradient(180deg,#b3e6ff,#62caff 48%,#2593d4 52%,#45b6f0) !important;border-color:#b3e6ff;transform:translateY(-1px);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -4px 10px rgba(6,18,28,.3),0 0 22px rgba(76,195,255,.45),0 8px 16px rgba(0,0,0,.5)}
.lb-btn:active{transform:translateY(1px);background:linear-gradient(180deg,#4cc3ff,#2f9bd8 55%,#1c6ea8) !important;box-shadow:inset 0 2px 10px rgba(6,18,28,.5),0 2px 6px rgba(0,0,0,.55)}
.lb-btn.lb-btn-ghost{background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e) !important;color:#cfe2f2;border-color:#3a4a60;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 5px 12px rgba(0,0,0,.45)}
.lb-btn.lb-btn-ghost:hover{background:linear-gradient(180deg,#31465f,#182635 52%,#101926) !important;border-color:#4cc3ff;color:#fff;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.22),inset 0 -4px 10px rgba(0,0,0,.5),0 0 16px rgba(76,195,255,.22),0 6px 14px rgba(0,0,0,.45)}
.lb-btn.lb-btn-ghost:active{background:linear-gradient(180deg,#182635,#0d141e 55%,#0a0f16) !important;box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.5)}
/* .lb-btn forces display:flex !important, which would beat the inline display:none of gui.hide / gui.show (Dino, Start / Cancel start, Ready / Cancel ready) */
.lb-btn[style*="display: none"],[data-name="lbDino"]{display:none !important}
.lb-btn.lb-btn-off{opacity:.38 !important;cursor:default;filter:saturate(.35) brightness(.8) !important}
.lb-btn .op-text{position:static !important;inset:auto !important;width:auto !important;height:auto !important;display:block !important;flex:none;line-height:1 !important;
  color:inherit !important;font-family:${FONT} !important;font-weight:900 !important;font-size:11px !important;letter-spacing:1.4px !important;text-transform:uppercase !important;white-space:nowrap}
.lb-btn .lb-btn-ic{display:inline-flex;flex:none;pointer-events:none}
.lb-btn.lb-btn-sm{clip-path:none;gap:0}
.lb-btn.lb-btn-sm .lb-btn-ic svg{width:12px;height:12px}
/* the named lobby action row (Server / Refresh / Create / Enter / Special War / Quick Start): the pack boxes
   are 42-81 px wide — too narrow for icon + label side by side — so the SVG stacks above the label and only
   the label's width is budgeted by the fit in skinButton (their icon is never dropped) */
.lb-btn.lb-btn-v{flex-direction:column;gap:3px}
.lb-btn.lb-btn-v .lb-btn-ic svg{width:15px;height:15px}
.lb-btn .lb-btn-ic svg{display:block;width:16px;height:16px;filter:drop-shadow(0 1px 1px rgba(255,255,255,.25))}
[data-name="lbSelect"],[data-name="lbFocus"]{background:linear-gradient(90deg,#1c3550,#121e2e) !important;border:1px solid #4cc3ff !important;border-left:3px solid #7ad3ff !important}
[data-name="lbUserListSlotSelect"],[data-name="lbUserListSlotFocus"]{background:linear-gradient(90deg,#1c3550,#121e2e) !important;border:1px solid #4cc3ff !important}
/* room list + waiting list as plain rows: no card chrome — no border, no padding — so the table sits flush
   inside its frame (the look is the flat rows of the server/channel lists, not the boxed .sc-crow cards).
   The frame keeps its own 1px edge (lb-skin-frame) and the selected row keeps its accent (lbSelect above). */
.lb-skin-row{background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88)) !important;border:none !important;box-sizing:border-box !important;padding:0 !important;transition:background .1s}
.lb-skin-row:hover{background:linear-gradient(90deg,rgba(34,52,74,.95),rgba(18,30,44,.92)) !important}
/* column heads of the room table: plain, borderless — the head row is flush with the table below it (no gap,
   no plate border), the .op-text keeps its blue steel label so the columns still read as a header */
.lb-skin-th{background:transparent !important;border:none !important;box-shadow:none !important;box-sizing:border-box !important;padding:0 !important}
.lb-skin-th .op-text{color:#7ad3ff !important;font-family:${FONT} !important;font-weight:800 !important;letter-spacing:1px !important;text-transform:uppercase !important}
/* the head plate (lbColumnHead) and the per-row column separators are pack sprites: off — the head captions
   themselves stay (lbHeadFrame is their parent, never hidden): the topbar of the room list is plain text rows */
[data-name="lbColumnHead"],[data-name^="lbHeadSeparate"],[data-name^="lbColumnSeparate"]{display:none !important}
/* head captions dempet: the columns touch each other — no gap between neighbouring head columns */
[data-name="lbHeadFrame"]{padding:0 !important}
[data-name^="lbIdxCaption"],[data-name^="lbModeCaption"],[data-name^="lbMapCaption"],[data-name^="lbTitleCaption"],[data-name^="lbStateCaption"],[data-name^="lbPersonCaption"],[data-name^="lbPingCaption"]{margin:0 !important;padding:0 !important}
.lb-skin-row .op-text,[data-name^="lbSlot"] .op-text{font-family:${FONT} !important;font-weight:800 !important;color:#e8edf3}
[data-name^="lbSlotIdx"] .op-text{color:#7ad3ff !important}
[data-name^="lbSlotPerson"] .op-text{color:#8a99ad !important}
/* chat tabs (lbChatTab1..3: All / Clan / PM): code-drawn tabs in the server-panel language (.sc-tab of
   serverChannelPanels.ts) — dark plate, clipped corner, cyan when active. The pack's 2 state sprites are
   dropped by the skin below; paintChat toggles their .on class instead of setState (states are gone). */
.lb-chat-tab{display:flex !important;align-items:center;justify-content:center;box-sizing:border-box;
  border:1px solid #2b3a4e;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);
  background:linear-gradient(180deg,#1a2432,#0d131b 55%,#0a0f16);color:#8a99ad;cursor:pointer;overflow:hidden;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.14),inset 0 -3px 8px rgba(0,0,0,.55),0 3px 8px rgba(0,0,0,.5);
  transition:background .12s,color .12s,border-color .12s,transform .12s}
.lb-chat-tab:hover{background:linear-gradient(180deg,#24344a,#111a26 55%,#0c1219);color:#e8edf3;border-color:#4cc3ff}
.lb-chat-tab:active{transform:translateY(1px)}
.lb-chat-tab.on{background:linear-gradient(180deg,#2f9bd8,#1c6ea8 55%,#144a73);border-color:#7ad3ff;color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -3px 8px rgba(6,18,28,.35),0 0 12px rgba(76,195,255,.35)}
.lb-chat-tab .op-text{color:inherit !important;font:800 10px ${FONT} !important;letter-spacing:1.2px !important;
  text-transform:uppercase !important;text-shadow:0 1px 2px rgba(0,0,0,.6) !important}
/* header rows — lobby [Room List] + [server - channel], room [room name] + [server - channel]: one
   space-between flex line built by syncHeaderRow; the !important rules beat the inline layoutText sets */
.lb-head-row{display:flex !important;flex-direction:row !important;justify-content:space-between !important;
  align-items:center !important;text-align:left !important;left:0 !important;padding-left:18px !important}
.lb-head-row>[data-cap-item]{flex:0 1 auto !important;min-width:0;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap;text-align:left !important}
.lb-head-row>[data-srv-item]{flex:none !important;white-space:nowrap;text-align:right !important;padding-right:10px !important}
/* ready room in the lobby's language: team panels as the room's table frames — neutral plate with a team
   accent down the left edge; slot row plates (the pack ships no row element: rrRedSlotN is a 24x2 anchor
   whose content kids hang at negative offsets); the selection/focus bars in the lobby's selection style,
   team-hued; the separators off so the rows read as one continuous list (like the lobby's plain table) */
.lb-team-red{border-left:3px solid #e05a63 !important}
.lb-team-blue{border-left:3px solid #5aa9e0 !important}
.lb-slot-plate{position:absolute;box-sizing:border-box;pointer-events:none;
  background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88))}
[data-name="rrRedSelect"],[data-name="rrRedFocus"]{background:linear-gradient(90deg,#3f1a20,#2a1015) !important;
  border:1px solid #ff6b6b !important;border-left:3px solid #ff9b9b !important;box-sizing:border-box !important}
[data-name="rrBlueSelect"],[data-name="rrBlueFocus"]{background:linear-gradient(90deg,#1c3550,#121e2e) !important;
  border:1px solid #4cc3ff !important;border-left:3px solid #7ad3ff !important;box-sizing:border-box !important}
[data-name="rrRedHeadSeparate"],[data-name="rrBlueHeadSeparate"],[data-name^="rrRedSeparate"],[data-name^="rrBlueSeparate"],
[data-name="rrRedClose"],[data-name="rrBlueClose"]{display:none !important}
/* create-room modal content: same language as the lobby tables. Value/edit fields get the dark field plate
   (the lbCreate*Value / rrCreate*Value boxes, map box); section headers (…Key at 15-17 px) get the blue steel
   label; checkbox rows (…Key beside a 13x13 box) get the readable row label; the pack's thin Separates turn
   into 1 px hairlines; the weapon/observer frame (opFrame) gets the .lb-skin-frame plate. Checkboxes
   themselves are CSS boxes (box sprite hidden; paintCheck toggles .lb-check-on for the tick). */
.lb-create-field{background:linear-gradient(180deg,#0d131b,#131c28 55%,#182635) !important;border:1px solid #243040 !important;box-sizing:border-box !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.10),inset 0 -2px 6px rgba(0,0,0,.45) !important;padding:0 !important}
.lb-create-field:focus-within{border-color:#4cc3ff !important;box-shadow:inset 0 1px 0 rgba(138,180,220,.10),0 0 0 1px rgba(76,195,255,.45),0 0 10px rgba(76,195,255,.35) !important}
.lb-create-field .op-text{color:#e8edf3 !important;font-family:${FONT} !important;font-weight:700 !important;padding-left:6px !important}
.lb-create-label .op-text{color:#7ad3ff !important;font-family:${FONT} !important;font-weight:800 !important;letter-spacing:.8px !important;text-transform:uppercase !important}
.lb-create-check-label .op-text{color:#cfe2f2 !important;font-family:${FONT} !important;font-weight:700 !important}
[data-name="lbCreateWinTopSeparate"],[data-name="lbCreateWinBottomSeparate"],[data-name="lbCreateSeparate2"]{background:linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent) !important;
  border:none !important;height:1px !important;box-sizing:border-box !important}
[data-name="opFrame"]{background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.62)) !important;border:1px solid #243040 !important;box-sizing:border-box !important;padding:0 !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.08) !important}
.lb-check-box{position:absolute;left:0;top:0;width:13px;height:13px;box-sizing:border-box;pointer-events:none;
  border-radius:2px;background:linear-gradient(180deg,#232f42,#101825 55%,#0a0f16);border:1px solid #46586e;box-shadow:inset 0 1px 3px rgba(0,0,0,.65),0 1px 0 rgba(138,180,220,.12);transition:border-color .12s,background .12s,box-shadow .12s}
.lb-check-on .lb-check-box{background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);border-color:#7ad3ff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 0 8px rgba(76,195,255,.55)}
.lb-check-box::after{content:"";position:absolute;left:3px;top:0px;width:5px;height:9px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(42deg) scale(0);transition:transform .1s}
.lb-check-on .lb-check-box::after{transform:rotate(42deg) scale(1)}
.lb-check-root{cursor:pointer}
.lb-check-root:hover .lb-check-box{border-color:#4cc3ff;box-shadow:inset 0 1px 3px rgba(0,0,0,.55),0 0 6px rgba(76,195,255,.4)}
.lb-check-off{cursor:default !important;opacity:.55}
.lb-check-off .lb-check-box{border-color:#2c3848 !important;box-shadow:inset 0 1px 3px rgba(0,0,0,.65) !important}
.lb-check-off:hover .lb-check-box{border-color:#2c3848 !important;box-shadow:inset 0 1px 3px rgba(0,0,0,.65) !important}
/* dimmed stage behind the open create-room modal: full-design dark veil, pointer-transparent */
.lb-msg-text .op-text{color:#e8edf3 !important;font-family:${FONT} !important;font-weight:700 !important}
.lb-create-backdrop{position:absolute;inset:0;background:rgba(4,8,13,.68);backdrop-filter:blur(1.5px);-webkit-backdrop-filter:blur(1.5px);pointer-events:none;z-index:0}
/* special-war modal (lbSpecialWarWin): the same window chrome + full-width header as the other modals; the mode
   rows are cards in the lobby's language — pack row art off (plate, arrow, text frames), title + description on a
   dark plate with a cyan chevron, hover/press like .lb-btn-ghost. An unavailable mode is a dimmed, pointer-dead
   card (.sw-off: no click listener anyway), the Empty stamps are gone and the right column's empty slots become
   dashed placeholders on the row grid. The row's texts and arrow are pointer-transparent so the plate takes the
   hover + click everywhere. */
.sw-row{position:relative;box-sizing:border-box;cursor:pointer;
  background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88));
  border:1px solid #243040;border-left:3px solid #2b3a4e;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.12),0 3px 8px rgba(0,0,0,.4);
  transition:background .12s,border-color .12s,box-shadow .12s,transform .12s}
.sw-row:hover{background:linear-gradient(90deg,#1c3550,#121e2e);border-color:#4cc3ff;border-left-color:#7ad3ff;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.2),0 0 14px rgba(76,195,255,.28)}
.sw-row:active{transform:translateY(1px)}
.sw-row.sw-off,.sw-row.sw-off:hover{background:linear-gradient(90deg,rgba(20,27,37,.72),rgba(12,17,23,.68));
  border-color:#1b2430;border-left-color:#232d3b;cursor:default;box-shadow:none;transform:none}
.sw-off{opacity:.45 !important;pointer-events:none !important}
.sw-empty{background:repeating-linear-gradient(135deg,rgba(36,48,64,.25) 0 8px,rgba(20,28,38,.25) 8px 16px) !important;
  border:1px dashed #2b3a4e !important;box-shadow:none !important;cursor:default !important;pointer-events:none !important}
[data-name^="lbSpecialWarButton"][data-name$="Description"],[data-name^="lbBtn"][data-name$="TitleDesc"],[data-name^="lbArrow"]{pointer-events:none !important}
[data-name^="lbBtn"][data-name$="TitleDesc"] .op-text{color:#eaf4ff !important;font-family:${FONT} !important;font-weight:800 !important;
  letter-spacing:.6px !important;text-transform:uppercase !important;text-shadow:0 1px 2px rgba(0,0,0,.65) !important}
[data-name^="lbSpecialWarButton"][data-name$="Description"] .op-text{color:#8a99ad !important;font-family:${FONT} !important;
  font-weight:600 !important;font-size:11px !important;line-height:1.3 !important;text-shadow:none !important}
.sw-arrow{display:flex !important;align-items:center;justify-content:center}
.sw-arrow .lb-btn-ic{display:inline-flex;color:#4cc3ff}
.sw-arrow .lb-btn-ic svg{width:12px;height:12px;display:block}
/* right-click context menu (ContextMenu / ctList): the lobby's dark plate, clipped corner, cyan accent, icon + label rows */
.lb-ctx{background:linear-gradient(180deg,#1a2432,#0d131b 55%,#0a0f16) !important;border:1px solid #3a4a60 !important;border-top:2px solid #4cc3ff !important;box-sizing:border-box !important;
  clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);padding:0 !important;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.14),0 8px 18px rgba(0,0,0,.6)}
.lb-ctx-row{display:flex !important;align-items:center;gap:8px;box-sizing:border-box;width:auto !important;right:4px;padding:0 8px;border-left:2px solid transparent;border-radius:1px;
  font-family:${FONT} !important;font-weight:700 !important;letter-spacing:.3px;color:#cfe2f2 !important;text-shadow:none !important;transition:background .1s,border-color .1s,color .1s}
.lb-ctx-row:hover{background:linear-gradient(90deg,#1c3550,#121e2e);border-left-color:#7ad3ff;color:#fff !important}
.lb-ctx-row:active{background:linear-gradient(90deg,#2f9bd8,#1c6ea8)}
.lb-ctx-row .lb-btn-ic{display:inline-flex;flex:none;pointer-events:none;color:#7ad3ff}
.lb-ctx-row .lb-btn-ic svg{display:block;width:12px;height:12px}
.lb-ctx-row:hover .lb-btn-ic{color:#fff}
.lb-ctx-row>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none}`;
    this.stage.design.appendChild(style);
    const panel = (root: string, caption: string, frame?: string, buttons?: string[]): void => {
      const r = gui.get(root);
      if (!r || r.el.dataset.skin) return;
      r.el.dataset.skin = "1";
      r.el.classList.add("lb-skin-root");
      const cap = gui.get(caption);
      if (cap) {
        cap.el.classList.add("lb-skin-head");
        const txt = cap.el.querySelector<HTMLElement>(":scope > .op-text");
        if (txt) txt.style.cssText += ";display:flex;align-items:center;gap:10px;padding-left:18px";
      }
      if (frame) gui.get(frame)?.el.classList.add("lb-skin-frame");
      for (const b of buttons ?? []) {
        const btn = gui.get(b);
        if (!btn) continue;
        btn.el.classList.add("lb-skin-btn");
        for (const s of btn.shapes) s.style.display = "none";
      }
    };
    panel("lbRoomWin", "lbRoomWinCaption", "lbRoomFrame");
    // header as one flex row, justify-content: space-between: [title] far left, [server - channel] far
    // right — the same treatment for the lobby's [Room List] and the room's [room number + name]. Geometry
    // only here (headerRow); the two items are built and filled on every paint by syncRoomHeader, which
    // paintLobby / paintRoom both call after their setText.
    this.headerRow("lbRoomWinCaption");
    panel("lbInfoWin", "lbInfoWinCaption");
    panel("lbUserListWin", "lbUserListWinCaption");
    // create-room modal in the lobby's language too: same window chrome + header bar as the room list, and
    // its content skinned like the lobby tables (dark .lb-create-field value boxes, blue steel section labels,
    // readable checkbox-row labels, CSS checkboxes, hairline separators, opFrame as the shared frame plate).
    // Walked once (dataset.createSkin guard): pack sprites of the fields / frame / checkboxes are hidden and
    // detached-sprite checks keep paintCheck on the tick null (below), so no UI asset is drawn any more;
    // paintCheck's class toggle (.lb-check-on) drives the CSS box, so checked state follows c.create.
    // The RandomMapWin popup (its own pack window, not under lbCreateWin) gets the same treatment.
    panel("lbCreateWin", "lbCreateWinCaption");
    const makeCssCheck = (n: GNode): void => {
      const b = gui.get(n.name);
      if (!b) return;
      for (const s of b.shapes) s.style.display = "none";
      if (b.box) { b.box.style.display = "none"; b.box.remove(); b.box = undefined; }
      if (b.tick) { b.tick.style.display = "none"; b.tick.remove(); b.tick = undefined; }
      b.el.classList.add("lb-check-root");
      if (!b.el.querySelector(":scope > .lb-check-box")) {
        const box = document.createElement("div");
        box.className = "lb-check-box";
        box.dataset.cssCheck = "";
        // fill the control's own rect (13x13 in lbCreateWin, 15x15 MapCheckN): the box hugs the pack slot
        box.style.width = `${n.w}px`; box.style.height = `${n.h}px`;
        b.el.insertBefore(box, b.el.firstChild);
      }
    };
    this.makeCssCheck = makeCssCheck;
    {
      const win = gui.get("lbCreateWin");
      if (win && !win.el.dataset.createSkin) {
        win.el.dataset.createSkin = "1";
        const walkCreate = (n: GNode): void => {
          if (n.cls === "CheckBox") makeCssCheck(n);
          else if (n.cls === "EditBox" && n.name !== "lbCreateWinCaption") {
            const b = gui.get(n.name);
            if (b) {
              for (const s of b.shapes) s.style.display = "none";
              const isValue = /Value$/.test(n.name) || n.name === "rrCreateMap";
              b.el.classList.add(isValue ? "lb-create-field" : /PrimaryKey|SecondaryKey|MeleeKey|ThrowKey|RPG7Key|Observer.*Key|JoinYesKey|JoinNoKey|TeamBalanceYesKey|TeamBalanceNoKey|TeamBalanceYesKey2|RandomMap$/.test(n.name) ? "lb-create-check-label" : "lb-create-label");
            }
          } else if (n.name === "opFrame") {
            const b = gui.get(n.name);
            if (b) for (const s of b.shapes) s.style.display = "none";
          }
          for (const c of n.children ?? []) walkCreate(c);
        };
        walkCreate(win.node);
      }
    }
    // RandomMapWin (its own popup window, not under lbCreateWin): its MapCheck0..39 get the same CSS boxes
    {
      const rmWin = gui.get("RandomMapWin");
      if (rmWin && !rmWin.el.dataset.createSkin) {
        rmWin.el.dataset.createSkin = "1";
        const walkRm = (n: GNode): void => {
          if (n.cls === "CheckBox") makeCssCheck(n);
          for (const c of n.children ?? []) walkRm(c);
        };
        walkRm(rmWin.node);
      }
    }
    // ready room modals (Opções avançadas rrAdvencedWin, Convidar rrInviteWin) in the create-room modal's language:
    // same window chrome + header bar, dark value fields, blue steel section labels, readable checkbox rows, CSS
    // checkboxes, hairline separators and the shared frame plate. Walked once per window (dataset.createSkin guard).
    for (const wn of ["rrAdvencedWin", "rrInviteWin"]) {
      const win = gui.get(wn);
      if (!win || win.el.dataset.createSkin) continue;
      win.el.dataset.createSkin = "1";
      let capName = "";
      const findCap = (n: GNode): void => { if (!capName && /Caption$/.test(n.name)) capName = n.name; for (const c of n.children ?? []) findCap(c); };
      findCap(win.node);
      panel(wn, capName);
      const walkRoomModal = (n: GNode): void => {
        const b = gui.get(n.name);
        const isBox = n.cls === "CheckBox" || (n.cls === "Button" && n.w <= 20 && n.h <= 20 && /Limit|Balance|Observer|InviteCheck/i.test(n.name));
        if (isBox) makeCssCheck(n);
        else if (n.cls === "EditBox" && n.name !== capName && b) {
          for (const s of b.shapes) s.style.display = "none";
          const isValue = /Value$/.test(n.name);
          b.el.classList.add(isValue ? "lb-create-field" : /Nickname|Limit|Observer|TeamBalance|Join|Check/i.test(n.name) ? "lb-create-check-label" : "lb-create-label");
        } else if (/Separate/.test(n.name) && b) {
          for (const s of b.shapes) s.style.display = "none";
          b.el.style.background = "linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent)";
          b.el.style.height = "1px";
        } else if (n.name === "opFrame" && b) for (const s of b.shapes) s.style.display = "none";
        for (const c of n.children ?? []) walkRoomModal(c);
      };
      walkRoomModal(win.node);
    }
    // special-war modal (lbSpecialWarWin) in the same language: window chrome + a full-width header bar (the pack
    // caption is a 430 px centred box), the mode rows as cards (pack row art off: plate / arrow / text frames
    // dropped, title + description + chevron on the dark plate), unavailable modes as dimmed pointer-dead cards
    // instead of the Empty stamp, and the right column's empty slots as dashed placeholders on the row grid.
    // wireSpecialWar keeps the clicks: its texts and arrow are pointer-transparent, so hover + click land on the plate.
    panel("lbSpecialWarWin", "lbSpecialWarCaption");
    {
      const win = gui.get("lbSpecialWarWin");
      if (win && !win.el.dataset.swSkin) {
        win.el.dataset.swSkin = "1";
        const cap = gui.get("lbSpecialWarCaption");
        if (cap) {
          cap.node.x = 0; cap.node.y = 0; cap.node.w = win.node.w; cap.node.h = 50;
          cap.el.style.left = "0"; cap.el.style.top = "0";
          cap.el.style.width = `${win.node.w}px`; cap.el.style.height = "50px";
          const txt = cap.el.querySelector<HTMLElement>(":scope > .op-text");
          if (txt) { txt.style.top = "0"; txt.style.height = "50px"; }
        }
        for (const row of SPECIAL_WAR) {
          const plate = gui.get(row.ctl[0]);
          if (plate) {
            for (const s of plate.shapes) s.remove();
            plate.shapes = []; plate.states = [];
            plate.el.classList.add("sw-row");
            if (!row.mode) plate.el.classList.add("sw-off");
          }
          const arrow = gui.get(row.ctl[3]);
          if (arrow) {
            for (const s of arrow.shapes) s.remove();
            arrow.shapes = []; arrow.states = [];
            arrow.el.classList.add("sw-arrow");
            if (!arrow.el.querySelector(".lb-btn-ic")) {
              const i = document.createElement("span");
              i.className = "lb-btn-ic";
              i.innerHTML = LB_ICON.right;
              arrow.el.appendChild(i);
            }
            if (!row.mode) arrow.el.classList.add("sw-off");
          }
          for (const t of [row.ctl[1], row.ctl[2]]) {
            const b = gui.get(t);
            if (!b) continue;
            for (const s of b.shapes) s.style.display = "none";
            if (!row.mode) b.el.classList.add("sw-off");
          }
          gui.hide(row.empty); // the Empty stamp is pack art: the card carries the state now (wireSpecialWar keeps it hidden)
        }
        // the right column's three empty slots: dashed placeholders on the row grid (their EmptyMark stamps are off)
        for (const [name, y] of [["SpecialEmpty_Dummy1", 299], ["SpecialEmpty_Dummy2", 375], ["SpecialEmpty_Dummy3", 451]] as [string, number][]) {
          const b = gui.get(name);
          if (!b) continue;
          for (const s of b.shapes) s.style.display = "none";
          b.node.x = 484; b.node.y = y; b.node.w = 375; b.node.h = 60;
          b.el.style.left = "484px"; b.el.style.top = `${y}px`;
          b.el.style.width = "375px"; b.el.style.height = "60px";
          b.el.classList.add("sw-row", "sw-empty");
        }
      }
    }
    // ---- ready room (rrRoomWin) in the lobby's language: window chrome + header bar + chat frame ----
    panel("rrRoomWin", "rrRoomCaption", "rrInfoFrame");
    panel("rrRecordWin", "rrRecordCaption");
    this.headerRow("rrRoomCaption");
    // team panels as the room's table frames: pack art off (card-style), neutral .lb-skin-frame plate with
    // a team accent down the left edge, then one row plate per slot (the pack ships no row element:
    // rrRedSlotN is a 24x2 anchor whose content kids hang at negative offsets) — the plates go under the
    // select bars and the content (inserted after the hidden bg sprites, before every built child).
    for (const team of ["rrRed", "rrBlue"]) {
      const b = gui.get(team);
      if (!b || b.el.dataset.skinTeam) continue;
      b.el.dataset.skinTeam = "1";
      for (const s of b.shapes) s.style.display = "none";
      b.el.classList.add("lb-skin-frame", team === "rrRed" ? "lb-team-red" : "lb-team-blue");
      const ref = b.el.children[b.shapes.length] ?? null;
      for (let k = 0; k < 8; k++) {
        const plate = document.createElement("div");
        plate.className = "lb-slot-plate";
        plate.style.cssText = `left:5px;top:${10 + k * 24}px;width:278px;height:22px`;
        b.el.insertBefore(plate, ref);
      }
      // slot anchors keep their content kids; only their separator art goes (no row class: the anchor is 24x2)
      for (let k = 1; k <= 8; k++) {
        const a = gui.get(`${team}Slot${k}`);
        if (a) for (const s of a.shapes) s.style.display = "none";
      }
      // select / focus bars: pack art off so the team-hued selection style paints instead
      for (const n of [`${team}Select`, `${team}Focus`]) {
        const bar = gui.get(n);
        if (bar) for (const s of bar.shapes) s.style.display = "none";
      }
    }
    // room chat tabs (All / Team / Clan / PM): same plates as the lobby's
    for (let k = 1; k <= 4; k++) {
      const b = gui.get(`rrChatTab${k}`);
      if (!b || b.el.dataset.skinTab) continue;
      b.el.dataset.skinTab = "1";
      for (const s of b.states) s.remove();
      b.states = []; b.shapes = [];
      b.el.classList.add("lb-chat-tab");
    }
    // table rows -> cards (lbColumnN: the 10 room rows every 33 px; lbUserListSlotN: the 8 waiting-list rows every 25 px).
    // The pack art of a row is hidden; texts, icons and click wiring stay untouched.
    const card = (name: string, cls: string): void => {
      const b = gui.get(name);
      if (!b || b.el.dataset.skinRow) return;
      b.el.dataset.skinRow = "1";
      b.el.classList.add(cls);
      for (const s of b.shapes) s.style.display = "none";
    };
    for (let i = 1; i <= ROOM_ROWS; i++) card(`lbColumn${i}`, "lb-skin-row");
    for (let i = 1; i <= USER_ROWS; i++) card(`lbUserListSlot${i}`, "lb-skin-row");
    for (const name of Object.keys(SORT_COLUMN)) card(name, "lb-skin-th");
    // chat tabs (lbChatTab1..3: All / Clan / PM): the pack's 2 state sprites are dropped — the CSS plates
    // above (.lb-chat-tab) are the tab now, and paintChat toggles their .on class (setState would find no
    // states left on them). lbChatTab4 stays in CROSS_HIDDEN and is never skinned.
    for (let k = 1; k <= 3; k++) {
      const b = gui.get(`lbChatTab${k}`);
      if (!b || b.el.dataset.skinTab) continue;
      b.el.dataset.skinTab = "1";
      for (const s of b.states) s.remove();
      b.states = []; b.shapes = [];
      b.el.classList.add("lb-chat-tab");
    }
    // plain head topbar: the pack head plate is off (CSS above), the head captions STAY visible — only their
    // side-by-side spacing is removed: each head column is pulled left flush against the previous one, so the
    // topbar reads as one tight row with no gaps (and no border/padding on the captions, .lb-skin-th above).
    // Positions are the pack layout's own: captions laid out left to right in SORT_COLUMN order, each x re-based
    // on the previous column's right edge. Idempotent: the plainHead marker guards a second skin pass.
    // The table below is then stretched to the topbar's exact extent — lbListBg is the room list's body plate
    // (the other lbListBg, in lbInfoWin, is the waiting list and stays): its left edge moves to the first head
    // column's x and its width to the last column's right edge, and every row plate (lbSelect/lbFocus,
    // lbColumnN, lbSlotN) follows, so the table's edges line up with the topbar (… | Room list name) above it.
    if (!this.stage.design.querySelector('[data-plain-head]')) {
      const plainHead = document.createElement("span");
      plainHead.dataset.plainHead = "";
      plainHead.hidden = true;
      this.stage.design.appendChild(plainHead);
      const cols = Object.keys(SORT_COLUMN).map((n) => gui.get(n)).filter((b): b is NonNullable<typeof b> => !!b && b.node.w > 0);
      if (cols.length) {
        let edge = cols[0].node.x;
        let started = false;
        for (const b of cols) {
          if (started) { b.node.x = edge; b.el.style.left = `${edge}px`; b.el.style.margin = "0"; b.el.style.padding = "0"; }
          else started = true;
          edge = b.node.x + b.node.w;
        }
        const headL = cols[0].node.x, headW = edge - headL;
        // body plate of the room list only: the lbListBg whose parent frame is lbListFrame (lbInfoWin's has none)
        const roomFrame = gui.get("lbRoomFrame");
        const listFrame = roomFrame?.node.children?.find((c) => c.name === "lbListFrame");
        const listBgName = listFrame?.children?.find((c) => c.name === "lbListBg")?.name;
        const setW = (name: string, x: number, w: number): void => {
          const b = gui.get(name);
          if (!b) return;
          b.node.x = x; b.node.w = w;
          b.el.style.left = `${x}px`; b.el.style.width = `${w}px`;
          b.el.style.margin = "0"; b.el.style.padding = "0";
          // ancestors between the frame and this plate: no padding/margin there either, or the row
          // cards sit inset from the frame edge and miss the topbar (the pack pads lbListFrame/lbList)
          if (name === listBgName) for (const anc of ["lbListFrame", "lbList"]) { const a = gui.get(anc); if (a) { a.el.style.padding = "0"; a.el.style.margin = "0"; } }
        };
        if (listBgName) setW(listBgName, headL, headW);
        for (const name of ["lbSelect", "lbFocus"]) setW(name, 0, headW);
        for (let i = 1; i <= ROOM_ROWS; i++) {
          setW(`lbColumn${i}`, 0, headW);
          setW(`lbSlot${i}`, 0, headW);
        }
      }
    }
    // every text button of the lobby windows (room list actions, create room, special war, join password) -> code-drawn button.
    // Small controls (scroll arrows, combo arrows, check boxes), list rows and the special-war cards keep their own art.
    for (const n of Object.keys(LB_BTN)) this.skinButton(n); // Server / Enter / Refresh / Create (...): always, whatever the control class or size
    this.arrangeLobbyButtons(); // Server / Refresh / Create / Enter at the left, Quick Start / Special War / Dino at the right
    this.sizeRoomButtons(); // widen the room action row so SVG + text fit side by side (before skinButton budgets the label)
    const skip = new Set<string>([...Object.keys(SORT_COLUMN), ...SPECIAL_WAR.flatMap((r) => [...r.ctl, r.empty]), ...LB_ROW_LEFT, ...LB_ROW_RIGHT]);
    const walk = (n: GNode): void => {
      const group: GNode[] = [];
      for (const c of n.children ?? []) {
        if (c.cls === "Button" && !skip.has(c.name) && !/Check|Radio|Scroll|^lbColumn|^lbUserList|^lbList|^lbSlot|^lbSelect|^lbFocus/i.test(c.name)) {
          if (c.w >= 56 && c.h >= 22) { this.skinButton(c.name); group.push(c); }
          else if (/Arrow|Prev|Next|Up|Down|Left|Right|Combo|Inc|Dec|Plus|Minus/i.test(c.name)) this.skinArrow(c.name);
        }
      }
      // the named lobby buttons (LB_BTN) are skinned above whatever their size: they belong to their group too
      for (const c of n.children ?? []) if (LB_BTN[c.name] && !skip.has(c.name) && !group.includes(c)) group.push(c);
      this.spaceButtons(group, BTN_GAP);
      for (const c of n.children ?? []) walk(c);
    };
    for (const w of ["lbRoomWin", "lbInfoWin", "lbUserListWin", "lbCreateWin", "lbSpecialWarWin", "lbJoinWin", "rrRoomWin", "rrAdvencedWin", "rrInviteWin"]) { const r = gui.get(w); if (r) walk(r.node); }
    this.arrangeRoomButtons(); // Invite / Change Team / Exit packed from the left of the row, Ready (Start) at the far right
  }

  /** the ready room's action row: the Buttons that share the y of Ready / Start (direct siblings under the same parent) */
  private roomRow(): { all: GNode[]; primary: GNode[]; rest: GNode[] } | null {
    const root = this.gui?.get("rrRoomWin")?.node;
    if (!root) return null;
    let parent: GNode | null = null;
    const find = (n: GNode): void => {
      if (parent) return;
      if ((n.children ?? []).some((c) => RR_PRIMARY.includes(c.name))) { parent = n; return; }
      for (const c of n.children ?? []) find(c);
    };
    find(root);
    const par = parent as GNode | null;
    if (!par) return null;
    const kids = par.children ?? [];
    const ref = kids.find((c) => RR_PRIMARY.includes(c.name))!;
    const all = kids.filter((c) => c.cls === "Button" && Math.abs(c.y - ref.y) <= 2 && c.w >= 40 && !/Arrow|Check|Scroll|Combo/i.test(c.name));
    const primary = all.filter((c) => RR_PRIMARY.includes(c.name));
    return { all, primary, rest: all.filter((c) => !RR_PRIMARY.includes(c.name)) };
  }

  /** width each room action button needs for icon + label side by side (type 10 px, same budget as skinButton) */
  private sizeRoomButtons(): void {
    const gui = this.gui, row = this.roomRow();
    if (!gui) return;
    // Invite / Change Team may sit outside the Ready row (rrInfo children, small pack boxes the walk would leave unskinned): size + skin them here
    const extra = ["rrInvite", "rrChange"].flatMap((n) => { const b = gui.get(n); return b ? [b.node] : []; });
    const nodes = [...new Set([...(row?.all ?? []), ...extra])];
    for (const n of nodes) {
      const label = roomLabel(n.name);
      if (!label) continue;
      const need = Math.ceil([...label].length * (10 * 0.64 + 1.2) + 22 + 24);
      const b = gui.get(n.name);
      if (n.w < need) { n.w = need; if (b) b.el.style.width = `${need}px`; }
      if (n.h < 22) { n.h = 22; if (b) b.el.style.height = "22px"; }
    }
    for (const n of extra) this.skinButton(n.name); // SVG + label even when the pack box was too small for the walk
  }

  /** Invite / Change Team / Exit keep their order from the row's left edge; Ready / Start (+ cancels, one slot) sit at the far right */
  private arrangeRoomButtons(): void {
    const gui = this.gui, row = this.roomRow();
    if (!gui || !row || !row.primary.length) return;
    const minX = Math.min(...row.all.map((b) => b.x));
    const pw = Math.max(...row.primary.map((b) => b.w));
    const restW = row.rest.reduce((t, b) => t + b.w + BTN_GAP, 0);
    // the row's original right edge, grown if the widened buttons no longer fit
    const maxX = Math.max(...row.all.map((b) => b.x + b.w), minX + restW + pw);
    const put = (b: GNode, x: number): void => { b.x = x; const el = gui.get(b.name)?.el; if (el) el.style.left = `${x}px`; };
    // Ready / Start and their cancels share one slot: same x and same width
    for (const b of row.primary) {
      b.w = pw;
      const el = gui.get(b.name)?.el;
      if (el) el.style.width = `${pw}px`;
      put(b, maxX - pw - RR_START_SHIFT);
    }
    let x = minX;
    for (const b of [...row.rest].sort((a, c) => a.x - c.x)) { put(b, x - (/^rr(Exit|Leave|Out|Quit|Close)/i.test(b.name) ? RR_START_SHIFT : 0)); x += b.w + BTN_GAP; }
  }

  /**
   * The room list's action row: Server, Refresh, Create, Enter packed from the left edge of the row, Quick Start, Special War, Dino
   * packed against its right edge (in that order, so Dino ends the row), BTN_GAP between neighbours. The edges are the row's original
   * extent (leftmost x / rightmost x + w of these buttons in the pack layout) and every button keeps its size; they share the row's
   * top. A button hidden by CROSS_HIDDEN (Dino) takes no slot: the visible ones end flush at the right edge. Direct sets, idempotent.
   */
  private arrangeLobbyButtons(): void {
    const gui = this.gui;
    if (!gui) return;
    const get = (names: string[]) => names.flatMap((n) => { const b = gui.get(n); return b ? [b] : []; });
    const left = get(LB_ROW_LEFT), right = get(LB_ROW_RIGHT).filter((b) => b.el.style.display !== "none");
    const all = get([...LB_ROW_LEFT, ...LB_ROW_RIGHT]);
    if (!all.length) return;
    const minX = Math.min(...all.map((b) => b.node.x)), maxX = Math.max(...all.map((b) => b.node.x + b.node.w)), top = Math.min(...all.map((b) => b.node.y));
    const put = (b: (typeof all)[number], x: number): void => {
      b.node.x = x; b.node.y = top;
      b.el.style.left = `${x}px`; b.el.style.top = `${top}px`;
    };
    let x = minX;
    for (const b of left) { put(b, x); x += b.node.w + BTN_GAP; }
    x = maxX;
    for (const b of [...right].reverse()) { x -= b.node.w; put(b, x); x -= BTN_GAP; }
  }

  /**
   * Button groups at a fixed gap: the sibling buttons that share a row (same y) are chained left to right, the ones that share a
   * column (same x) top to bottom, each starting where the previous one ends + `gap`. The first button of the chain keeps its place
   * and every button keeps its own size. Alternates drawn on the same spot (rrStart / rrCancelStart, rrReady / rrCancelReady: only
   * one is shown at a time) share one slot of the chain. Positions are direct sets on node + element, so it is idempotent.
   */
  private spaceButtons(nodes: GNode[], gap: number): void {
    const gui = this.gui;
    if (!gui || nodes.length < 2) return;
    const chain = (axis: "x" | "y"): void => {
      const size = axis === "x" ? "w" : "h", cross = axis === "x" ? "y" : "x", css = axis === "x" ? "left" : "top";
      const used = new Set<GNode>();
      for (const a of nodes) {
        if (used.has(a)) continue;
        const row = nodes.filter((b) => !used.has(b) && Math.abs(b[cross] - a[cross]) <= 2).sort((p, q) => p[axis] - q[axis]);
        if (row.length < 2) continue;
        // slots: buttons on the same spot (within 2 px) are one slot
        const slots: GNode[][] = [];
        for (const b of row) {
          const last = slots[slots.length - 1];
          if (last && Math.abs(last[0][axis] - b[axis]) <= 2) last.push(b); else slots.push([b]);
        }
        if (slots.length < 2) continue;
        let pos = slots[0][0][axis];
        for (const s of slots) {
          for (const b of s) {
            b[axis] = pos;
            const el = gui.get(b.name)?.el;
            if (el) el.style[css] = `${pos}px`;
            used.add(b);
          }
          pos += Math.max(...s.map((b) => b[size])) + gap;
        }
      }
    };
    chain("x");
    chain("y");
  }

  /**
   * A button drawn in code, the twin of the server/channel panels' .sc-btn: the pack sprites of the control are removed (not just
   * hidden: I3Gui's hover / press states would show them again), the label stays the control's own text (.op-text, so the
   * localized string and setText keep working), an SVG icon goes in front of it, and the click wiring (gui.button over
   * CROSS_CLICK / enabled()) is untouched: only the look changes. Idempotent.
   */
  private skinButton(name: string, track = true): void {
    const b = this.gui?.get(name);
    if (!b || b.el.dataset.skinBtn) return;
    b.el.dataset.skinBtn = "1";
    for (const s of b.shapes) s.remove();
    b.shapes = []; b.states = [];
    const [icon, primary] = iconFor(name);
    // the named lobby action row (LB_BTN): its SVG stacks above the label (.lb-btn-v) instead of sitting
    // beside it — the pack boxes are 42-81 px wide, too narrow for both side by side — so the fit below
    // budgets only the label's width and never drops their icon
    const stack = LB_BTN[name] !== undefined;
    b.el.classList.add("lb-btn");
    if (stack) b.el.classList.add("lb-btn-v");
    if (!primary) b.el.classList.add("lb-btn-ghost");
    if (icon) {
      const i = document.createElement("span");
      i.className = "lb-btn-ic";
      i.innerHTML = LB_ICON[icon] ?? "";
      b.el.insertBefore(i, b.el.firstChild);
    }
    // label: the control's own text when the layout has one, otherwise ours (the room list's Enter / Refresh / Server / Create ship none)
    const op = b.el.querySelector<HTMLElement>(":scope > .op-text");
    let label = (op?.textContent ?? "").trim();
    if (!label) {
      label = LB_LABEL[name] ?? roomLabel(name);
      if (label) {
        const t = document.createElement("span");
        t.className = "op-text";
        t.textContent = label;
        b.el.appendChild(t);
      }
    }
    // fit: the pack boxes are narrow, so step the type size down (11 -> 8 px) and, last, drop the icon until the label fits the box
    const ic = b.el.querySelector<HTMLElement>(":scope > .lb-btn-ic");
    const text = b.el.querySelector<HTMLElement>(":scope > .op-text");
    if (label && text && b.node.w > 0) {
      if (stack) {
        // stacked icon above the label: only the label's width is budgeted, the icon is never dropped,
        // and the type may step down to 6 px so "Refresh" fits a 42 px box
        const fitsV = (fs: number) => [...label].length * (fs * 0.64 + 1.2) <= b.node.w - 6;
        let fs = 11;
        while (!fitsV(fs) && fs > 6) fs--;
        text.style.setProperty("font-size", `${fs}px`, "important");
        if (fs < 11) text.style.setProperty("letter-spacing", "0.6px", "important");
      } else {
        const fits = (fs: number, withIcon: boolean) => [...label].length * (fs * 0.64 + 1.2) <= b.node.w - 22 - (withIcon && ic ? 24 : 0);
        let fs = 11, withIcon = true;
        while (!fits(fs, withIcon) && fs > 8) fs--;
        if (!fits(fs, withIcon) && ic) { withIcon = false; fs = 11; while (!fits(fs, false) && fs > 8) fs--; }
        text.style.setProperty("font-size", `${fs}px`, "important");
        if (fs < 11) text.style.setProperty("letter-spacing", "0.6px", "important");
        if (!withIcon && ic) ic.style.display = "none";
      }
    }
    if (track) this.repaints.push(() => b.el.classList.toggle("lb-btn-off", !this.enabled(name)));
  }

  /** a small arrow / stepper control (map combo, kills / time steppers, ...): same code-drawn plate, a chevron SVG instead of its atlas art */
  private skinArrow(name: string): void {
    const b = this.gui?.get(name);
    if (!b || b.el.dataset.skinBtn) return;
    b.el.dataset.skinBtn = "1";
    for (const s of b.shapes) s.remove();
    b.shapes = []; b.states = [];
    const dir = /Up/i.test(name) ? "up" : /Down|Combo/i.test(name) ? "down" : /Left|Prev|Dec|Minus/i.test(name) ? "left" : "right";
    b.el.classList.add("lb-btn", "lb-btn-ghost", "lb-btn-sm");
    const i = document.createElement("span");
    i.className = "lb-btn-ic";
    i.innerHTML = LB_ICON[dir];
    b.el.insertBefore(i, b.el.firstChild);
    this.repaints.push(() => b.el.classList.toggle("lb-btn-off", !this.enabled(name)));
  }

  private build(packs: Record<string, Pack>): void {
    const caption = (n: GNode) => /(WinCaption|^ssServerCaption|^rrRoomCaption|^lbJoinCaption|^cxMsgCaption)$/.test(n.name);
    const gui = (this.gui = new I3Gui({
      base: BASE,
      skinFilter: SKIN_FILTER,
      stageTint: STAGE_TINT,
      text: (n) => this.textOf(n.name),
      caption,
      centred: (n) => n.cls === "Button" || caption(n) || /Caption$/.test(n.name) || /^lbSlot(Idx|Mode|Map|State|Person)\d+$|^ssSlotNumber\d+$|^ssServerSlotText\d+$|^cxMsgMessage$|^lbJoinMessage$/.test(n.name),
    }));
    for (const w of CROSS_WINDOWS) {
      const f = locate(packs[w.pack].root, w.name);
      if (!f) { console.warn(`[cross] ${w.pack}: no ${w.name}`); continue; }
      let node = f.node;
      if (w.as) { node = cloneNode(node); renameTree(node, w.name.replace(/Win$/, ""), w.as.replace(/Win$/, "")); }
      gui.build(node, this.stage.design, f.ox, f.oy, { tintWindow: true });
    }
    buildCodChrome(this.stage.design); // thin top/bottom COD chrome under every window (novaSkin.ts)
    // dimmed veil BEHIND the create-room modal: inserted immediately before lbCreateWin (built earlier in
    // CROSS_WINDOWS), so it paints over the stage and the lobby but under the modal itself; paint() shows
    // it while c.create. (Appended last it would sit on top of the modal — the dark-cover bug.)
    const bd = document.createElement("div");
    bd.className = "lb-create-backdrop";
    bd.style.display = "none";
    const createEl = gui.get("lbCreateWin")?.el;
    if (createEl?.parentElement) createEl.parentElement.insertBefore(bd, createEl);
    else this.stage.design.appendChild(bd);
    this.createBackdrop = bd;
    // the same veil for the ready room modals: inserted before whichever of the two is built first
    const rbd = document.createElement("div");
    rbd.className = "lb-create-backdrop";
    rbd.style.display = "none";
    const advEl = gui.get("rrAdvencedWin")?.el, invEl = gui.get("rrInviteWin")?.el;
    const firstEl = advEl && invEl ? (advEl.compareDocumentPosition(invEl) & Node.DOCUMENT_POSITION_FOLLOWING ? advEl : invEl) : advEl ?? invEl;
    if (firstEl?.parentElement) firstEl.parentElement.insertBefore(rbd, firstEl);
    else this.stage.design.appendChild(rbd);
    this.roomBackdrop = rbd;
    relayoutWindows(gui);
    // custom DOM panels for the two pre-lobby phases (serverChannelPanels.ts): same data-name roots and slide
    // groups as the pack windows, plain CSS instead of stretched atlas sprites. Created after the pack windows
    // so they sit on top; paint() drives their visibility and contents.
    this.scPanels = new ServerChannelPanels(this.stage.design, {
      selectServer: (k) => { const i = this.tabServers()[this.serverTop + k]; if (i !== undefined && this.ctl.servers[i]?.online) this.ctl.listSelect("channels", i); },
      enterServer: (k) => { const i = this.tabServers()[this.serverTop + k]; if (i !== undefined) this.enterServer(i); },
      hoverServerCard: (k) => { this.cardHover = k; this.paint(); },
      leaveServerCard: () => { this.cardHover = -1; this.paint(); },
      serverTab: (n) => {
        const tab = this.serverTabs()[n];
        if (!tab || tab.key === this.serverTab) return;
        this.serverTab = tab.key;
        this.serverTop = 0;
        this.ctl.chSelected = -1;
        this.paint();
      },
      serverScroll: (d) => { const rows = Math.ceil(this.tabServers().length / 11); this.serverTop = Math.max(0, Math.min(Math.max(0, rows - 11), this.serverTop + d)); this.paint(); },
      serverRefresh: () => this.ctl.click("list", "i3UIButtonComposed3"),
      selectChannel: (i) => this.ctl.listSelect("channels", i),
      activateChannel: (i) => this.ctl.listActivate("channels", i),
      hoverChannel: (i) => { this.serverHover = i; this.paint(); },
      leaveChannel: () => { this.serverHover = -1; this.paint(); },
      channelEnter: () => this.ctl.click("list", "i3UIButtonComposed30"),
      channelPrev: () => this.ctl.click("main", MAIN_BUTTONS.back),
      channelRefresh: () => this.ctl.click("list", "i3UIButtonComposed3"),
    });
    this.passThroughAnnounceCover(); // mbAnnounceBarCover must not swallow clicks at the top of the windows
    this.skinMenuBar(); // whole MenuBar (ticker + bottom HUD): FPS gunmetal/blue skin, pack chrome off
    for (const n of CROSS_HIDDEN) gui.hide(n);
    gui.hide("lbDino"); // Dino button hidden (before skinLobbyPanels, so arrangeLobbyButtons gives it no slot)
    // "Live Now" strip (liveNowPanel.ts): live matches from /api/live at the free left edge of the lobby;
    // Watch goes through the controller (same server+channel direct, otherwise it reconnects there first).
    this.liveNow = new LiveNowPanel(this.stage.design, (t) => this.ctl.watchRoom(t));
this.layoutWaitingList();
    this.layoutTeamRows();
    this.skinLobbyPanels();
    gui.hide("rrCreateMapPopup");
    gui.hide("rrTrainingDifficultyPopup");
    gui.hide("RandomMapWin");
    gui.hide("ContextMenu");
    gui.hide("UserInfoPopup");
    gui.hide("UserInfoPopupButton1"); // no str / text in the exe's map (the lobby info has no second button) [INFERIDO]
    gui.button("UserInfoPopupButton2", () => { if (this.userInfo) void this.addFriend(this.userInfo); });
    gui.button("UserInfoPopupClose", () => this.closeUserInfo());
    this.ctxRows = this.popupRows("ctList", CTX_ROW_H, CTX_W, (i) => this.pickContext(i));
    this.skinContextMenu();
this.startAnnounce();
    for (const [name, [p, c]] of Object.entries(CROSS_CLICK)) {
      const snd = CROSS_SOUND[name];
      this.repaints.push(gui.button(name, () => { if (snd) playUiSound(snd); this.ctl.click(p, c); }, () => this.enabled(name)));
    }
    this.wireLobby();
    this.wireCreate();
    this.wireSpecialWar();
    this.wireRoom();
    this.wireChat("lb");
    this.wireChat("rr");
    this.pages = new CrossPages(this.stage.design, gui.get("MenuBar")?.el, this.ctl, (k, f) => this.str(k, f), (nick) => void this.addFriend(nick), (nick) => this.inviteFriend(nick), (e, f, items) => this.openContext(e, f.nick, -1, items));
    const commBtn = gui.button("mbCommunity", () => { playUiSound(UI_CLICK_SELECT); this.stopCommunityAlarm(); this.pages?.openCommunity(); });
    this.repaints.push(() => { commBtn(); gui.get("mbCommunity")?.el.classList.toggle("mb-skin-alarm", this.commFrame); });
    // recado ou pedido de amizade que chega ao vivo (a lista inicial do login não conta) liga o alarme
    let noteIds: Set<number> | null = null, reqNicks: Set<string> | null = null;
    noteList.subscribe(() => {
      const ids = new Set(noteList.list.map((n) => n.id));
      if (noteIds && [...ids].some((id) => !noteIds!.has(id))) this.startCommunityAlarm();
      noteIds = ids;
    });
    friendList.subscribe(() => {
      const nicks = new Set(friendList.list.flatMap((f) => (f && crossState(f.status) === CrossState.RECEIVED ? [f.nick] : [])));
      if (reqNicks && [...nicks].some((nick) => !reqNicks!.has(nick))) this.startCommunityAlarm();
      reqNicks = nicks;
    });
    this.inputs.join =gui.edit("lbJoinInput", { maxLength: 4, password: true, onInput: (v) => this.ctl.input("joinPassword", v), onEnter: () => this.ctl.click("pwd", "i3UIButtonOK") });
  }

  /** Alarme da Comunidade (exe CMenuBar: 0x81cc10 liga, 0x81cc30 desliga, 0x81d8c0 pisca a cada 0.25 s, `> 0.25` no
   * acumulado). Liga só com a janela fechada (0x513560); o clique em mbCommunity para (0x81c930). [INFERIDO]: a troca é
   * entre o sprite normal (state 0) e o state 3 do botão. */
  private startCommunityAlarm(): void {
    if (this.commBlink || this.pages?.communityOpen()) return;
    this.commBlink = setInterval(() => { this.commFrame = !this.commFrame; this.gui?.get("mbCommunity")?.el.classList.toggle("mb-skin-alarm", this.commFrame); }, 250);
  }

  private stopCommunityAlarm(): void {
    clearInterval(this.commBlink);
    this.commBlink = undefined;
    this.commFrame = false;
    this.gui?.get("mbCommunity")?.el.classList.remove("mb-skin-alarm");
  }

  /** buttons greyed out (state 3) by the controller state */
  private enabled(name: string): boolean {
    const c = this.ctl, cr = c.create, r = c.roomScreen?.room;
    switch (name) {
      case "ssEnter": return !c.busy && (c.channels ? c.channels.channelPlayers.length > 0 : c.servers.length > 0);
      case "ssPrev": return !c.busy && !!c.channels && c.servers.length > 1;
      case "lbCreateConfirm": return !!cr?.map && !cr.busy && !c.busy;
      case "rrOption": case "rrInvite": return !!r?.isLeader && !r.ai && (r.room?.state ?? 1) <= 1 && !c.busy;
      case "rrCreateTeamBalanceNo": case "rrCreateTeamBalanceYes": case "rrCreateTeamBalanceYes2": return !!cr && !ROOM_MODES[cr.mode].ai;
      default: return !c.busy || !/^(lb(Enter|Create|QuickStart|Refresh)|ss)/.test(name);
    }
  }

  /** a row index under the pointer inside `el` (design pixels: the stage is scaled) */
  private rowAt(el: HTMLElement, designH: number, e: MouseEvent, y0: number, rowH: number): number {
    const r = el.getBoundingClientRect(), k = r.height / designH;
    return Math.floor(((e.clientY - r.top) / k - y0) / rowH);
  }


  /** servers of the open tab (index into ctl.servers) */
  private tabServers(): number[] {
    const key = this.serverTab;
    return this.ctl.servers.flatMap((sv, i) => (key === "all" || tabKeyOf(sv) === key ? [i] : []));
  }

  /** tabs shown: "all", then the categories the central config asks for, then the kinds that still have a server, in
   *  the ServerListTab order; at most 6, the panel only has 6 tab slots. A row with a category is listed under it
   *  instead of under its kind's tab, which is how the servers on another VPS are kept apart from the entry ones. */
  private serverTabs(): { key: ServerTabKey; text: [string, string] }[] {
    const cats: string[] = [], kinds: string[] = [];
    for (const sv of this.ctl.servers) {
      const cat = (sv.category ?? "").trim();
      if (cat) { if (!cats.includes(cat)) cats.push(cat); continue; }
      const kind = SERVER_KIND[sv.type]?.tab ?? "normal";
      if (!kinds.includes(kind)) kinds.push(kind);
    }
    const tabs: { key: ServerTabKey; text: [string, string] }[] = [
      { key: "all", text: SERVER_TAB_TEXT.all },
      ...cats.map((c) => ({ key: `cat:${c}` as ServerTabKey, text: ["", c] as [string, string] })),
      ...SERVER_TABS.filter((t) => t !== "all" && kinds.includes(t)).map((t) => ({ key: t, text: SERVER_TAB_TEXT[t] })),
    ];
    return tabs.slice(0, 6);
  }

  /** TryEnterServer 0x820690: a closed server does nothing, a full one says USER_FULL, else the server's channels */
  private enterServer(i: number): void {
    const sv = this.ctl.servers[i];
    if (!sv?.online || this.ctl.busy) return;
    if (sv.maxPlayers > 0 && sv.players >= sv.maxPlayers) { this.ctl.say(this.str("STBL_IDX_EP_SERVER_USER_FULL_C", "Due to an excessive number of users on the server, it was not possible to connect."), true); return; }
    this.ctl.listActivate("channels", i);
  }

  /** servers of the open tab into the custom panel (serverChannelPanels.ts): 11 roster rows, scrolled by row */
  private paintServerPanel(): void {
    const p = this.scPanels, c = this.ctl;
    if (!p) return;
    const tabs = this.serverTabs();
    if (!tabs.some((t) => t.key === this.serverTab)) this.serverTab = "all";
    const list = this.tabServers();
    const maxTop = Math.max(0, list.length - 11);
    this.serverTop = Math.max(0, Math.min(this.serverTop, maxTop));
    p.setServer({
      caption: this.textOf("ssServerCaption") ?? "",
      tabs: tabs.map((t) => ({ text: this.str(...t.text), active: t.key === this.serverTab })),
      rows: Array.from({ length: 11 }, (_, k) => {
        const i = list[this.serverTop + k], sv = i === undefined ? undefined : c.servers[i];
        if (!sv) return undefined as unknown as { label: string; color: string; players: number; max: number; online: boolean; selected: boolean };
        const full = sv.maxPlayers > 0 && sv.players >= sv.maxPlayers, kind = SERVER_KIND[sv.type] ?? SERVER_KIND[0];
        // system_servers.name overrides the classic "<kind> <index>" label; the roster row is wide, so no cut needed
        const label = (sv.name ?? "").trim() || `${this.str(...kind.name)} ${pad3(sv.index)}`;
        return {
          label,
          color: !sv.online ? SERVER_CARD_COLOR.closed : full ? SERVER_CARD_COLOR.full : SERVER_CARD_COLOR.normal,
          players: sv.players, max: sv.maxPlayers, online: sv.online, selected: i === c.chSelected,
        };
      }).filter(Boolean),
      top: this.serverTop,
      total: list.length,
      enterEnabled: !c.busy && !!c.servers[c.chSelected]?.online,
      refreshEnabled: !c.busy,
    });
  }

  /** channel list into the custom panel (serverChannelPanels.ts): the first 11 channels, as before */
  private paintChannelPanel(): void {
    const p = this.scPanels, c = this.ctl;
    if (!p) return;
    const rows = (c.channels?.channelPlayers ?? []).slice(0, VISIBLE_CHANNELS);
    p.setChannel({
      caption: c.chrome().serverLabel || (this.textOf("ssServerCaption") ?? ""),
      rows: rows.map((n, i) => ({
        num: pad3(i + 1),
        name: this.str("STR_TBL_GUI_READYROOM_NORMAL_SERVER1", "%03d-Standard server").replace("%03d", pad3(i + 1)),
        players: n, max: c.channels!.maxPerChannel,
      })),
      selected: c.chSelected,
      hover: this.serverHover,
      enterEnabled: !c.busy && rows.length > 0,
      prevEnabled: !c.busy && c.servers.length > 1,
      refreshEnabled: !c.busy,
    });
  }

  private rooms() { return sortRooms(this.ctl.session?.lobby.roomList() ?? [], this.ctl.roomSort); }

  private wireLobby(): void {
    const gui = this.gui!, list = gui.get("lbList");
    for (let i = 0; i < USER_ROWS; i++) {
      const row = gui.get(`lbUserListSlot${i + 1}`) ?? gui.get(`lbUserListSlotNick${i + 1}`);
      row?.el.addEventListener("contextmenu", (e) => { e.preventDefault(); this.openLobbyMenu(e, this.userTop + i); });
    }
    if (list) {
      const row = (e: MouseEvent) => this.rowAt(list.el, list.node.h, e, 0, ROOM_ROW_H);
      list.el.style.cursor = "pointer";
      list.el.addEventListener("click", (e) => {
        const i = row(e);
        if (i < 0 || i >= ROOM_ROWS) return;
        if (this.rooms()[this.roomTop + i]) playUiSound(ROOM_SELECT_SOUND);
        this.ctl.listSelect("rooms", this.roomTop + i);
      });
      list.el.addEventListener("dblclick", (e) => { const i = row(e); if (i >= 0 && i < ROOM_ROWS) this.ctl.listActivate("rooms", this.roomTop + i); });
      list.el.addEventListener("pointermove", (e) => { const i = row(e); if (i !== this.roomHover) { this.roomHover = i; this.paint(); } });
      list.el.addEventListener("pointerleave", () => { this.roomHover = -1; this.paint(); });
    }
    const scroll = gui.scrollList("lbList", (d) => { this.roomTop = Math.max(0, Math.min(this.rooms().length - ROOM_ROWS, this.roomTop + d)); this.paint(); });
    this.repaints.push(() => scroll(this.roomTop, this.rooms().length, ROOM_ROWS));
    const users = gui.scrollList("lbUserListScroll", (d) => { this.userTop = Math.max(0, Math.min((this.ctl.session?.lobby.playerList().length ?? 0) - USER_ROWS, this.userTop + d)); this.paint(); });
    this.repaints.push(() => users(this.userTop, this.ctl.session?.lobby.playerList().length ?? 0, USER_ROWS));
    for (const [name, key] of Object.entries(SORT_COLUMN)) {
      const b = gui.get(name);
      if (!b) continue;
      b.el.style.cursor = "pointer";
      b.el.addEventListener("click", () => { playUiSound(CROSS_SOUND[name]); this.ctl.click("hit", `sort:${key}`); });
    }
  }

  /**
   * Waiting List rows (once, at build): the export ships `lbUserListSlotNation%d` on top of the rank icon and a nick box
   * that runs to the row's edge, so the flag control moves to the right edge (x 168..188 of the 192 px row, y -22 = the
   * same line as the clan / rank icons) and the nick shrinks to 164 and clips: a long name ellipsizes instead of running
   * under the flag. The exe never placed this control (it sits in CROSS_HIDDEN); setNationFlag reveals it per row.
   */
  private layoutWaitingList(): void {
    const gui = this.gui!;
    for (let i = 1; i <= USER_ROWS; i++) {
      const nat = gui.get(`lbUserListSlotNation${i}`);
      if (nat) { nat.node.x = 168; nat.node.y = -22; nat.el.style.left = "168px"; nat.el.style.top = "-22px"; }
      const nick = gui.get(`lbUserListSlotNick${i}`);
      if (!nick) continue;
      nick.node.w = 112; // 52 + 112 = 164: 4 px of gap before the flag at 168
      if (nick.node.txt) nick.node.txt.wrap = 0; // one line: the engine wrap would drop a long name onto the row below
      nick.el.style.width = "112px";
      // the engine text is a flex column that never clips (i3Gui.text): block + nowrap + ellipsis keeps its middle
      // alignment (txt align v = 1) and cuts the overflow at the box
      const t = nick.el.querySelector<HTMLElement>(":scope > .op-text");
      if (t) Object.assign(t.style, { width: "112px", display: "block", lineHeight: `${nick.node.h}px`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });
    }
  }

  /**
   * Ready-room rows (once, at build): the export ships `rr{Red,Blue}Nation%d` on the rank cell (x 49, hidden with the
   * other unported marks), so the flag control moves to the row's far left — x 6..26 of the 290 px team box, left of the
   * clan mark (30..50), clear of the state badge (222..265) and the kick button (266..284); y -21 = the same line as the
   * clan / rank / state icons. setNationFlag reveals it per row.
   */
  private layoutTeamRows(): void {
    const gui = this.gui!;
    for (const team of ["Red", "Blue"] as const) {
      for (let i = 1; i <= TEAM_ROWS; i++) {
        const nat = gui.get(`rr${team}Nation${i}`);
        // the parent rr{team}Open%d sits at abs x 5, so rel 1 = abs 6..26 inside the row
        if (nat) { nat.node.x = 1; nat.node.y = -21; nat.el.style.left = "1px"; nat.el.style.top = "-21px"; }
      }
    }
  }

  /** lbSpecialWar / lbSpecialWarWin: every row shows its button / description / title / arrow — the card design is the
   * .sw-row CSS of the skin pass in build; a click on any of the four of a SERVED row closes the window, plays
   * PlaySound(4) (0x827a0e) and runs the row (the card takes the pointer: its texts / arrow are pointer-transparent).
   * An unavailable mode is a dimmed .sw-off card with no listener, and the pack's Empty stamp stays hidden. The hover
   * highlight of SetStateSpecialWarButton 0x827550 is the CSS :hover of .sw-row now. */
  private wireSpecialWar(): void {
    const gui = this.gui!, c = this.ctl;
    const open = (on: boolean, snd: string) => () => { playUiSound(snd); this.specialWar = on; this.paint(); };
    this.repaints.push(gui.button("lbSpecialWar", open(true, CROSS_SOUND.lbSpecialWar), () => !c.busy && !c.create));
    this.repaints.push(gui.button("lbSpecialWarCancel", open(false, CROSS_SOUND.lbSpecialWarCancel)));
    for (const row of SPECIAL_WAR) {
      gui.setText(row.ctl[1], this.str(...row.desc));
      gui.setText(row.ctl[2], this.str(...row.title));
      gui.show(row.empty, false); // the Empty stamp is pack art: the card carries the state (skin pass in build)
      for (const n of row.ctl) {
        gui.show(n, true); // every row renders; an unavailable mode is dimmed by .sw-off and has no listener below
        const b = gui.get(n);
        if (!b || !row.mode) continue;
        b.el.style.cursor = "pointer";
        b.el.addEventListener("click", () => {
          if (c.busy) return;
          playUiSound(UI_CLICK_SELECT);
          this.specialWar = false;
          c.specialWar(row.mode!, row.name && this.str(...row.name));
          this.paint();
        });
      }
    }
  }

  private wireCreate(): void {
    const gui = this.gui!, c = this.ctl;
    // Nova layout (novaSkin.ts): lbCreateWin is placed by relayoutWindows at build time (184,129), centred
    // over the lobby panel field (8..847 x 38..721) instead of its Cross-pack place. No centring override here:
    // wireCreate runs after relayoutWindows and would otherwise pull it back to the old exact-centre spot.
    this.inputs.title = gui.edit("lbCreateTitleValue", { maxLength: 30, onInput: (v) => c.input("roomName", v) });
    this.inputs.pwd = gui.edit("lbCreatePasswordValue", { maxLength: 4, onInput: (v) => c.input("roomPassword", v) });
    const mode = (d: number) => {
      const cr = c.create;
      if (!cr || cr.busy) return;
      const normal = modeGroups(cr).normal, i = normal.indexOf(cr.mode);
      c.listSelect("modes", (i + d + normal.length) % normal.length);
    };
    const step = (which: "kills" | "time", d: number) => {
      const cr = c.create;
      if (!cr || cr.busy) return;
      const rounds = !!ROOM_MODES[cr.mode].rounds, n = which === "kills" ? 6 : rounds ? 3 : 6;
      for (let k = 0; k < (d > 0 ? 1 : n - 1); k++) cr.killTime = stepKillTime(cr.killTime, which, rounds);
      c.draw();
    };
    // rrCreateMapCombo (0x838620) drops rrCreateMapPopup, the map list; a pick sets the map and closes it
    const map = () => {
      const cr = c.create;
      if (!cr || cr.busy || !cr.maps.length) return;
      this.mapPopup = !this.mapPopup;
      if (this.mapPopup) this.mapTop = Math.max(0, Math.min(cr.maps.findIndex((m) => m.mapId === cr.map?.mapId), cr.maps.length - this.mapRows.length));
      this.paint();
    };
    this.mapRows = this.popupRows("rrCreateMapPopup", MAP_POPUP_ROW_H, 140, (i) => {
      const cr = c.create, m = cr?.maps[this.mapTop + i];
      if (!cr || cr.busy || !m) return;
      cr.map = m;
      this.mapPopup = false;
      c.draw();
    });
    const pop = gui.get("rrCreateMapPopup");
    if (pop) {
      const pieces = Array.from(pop.el.children) as HTMLElement[];
      const scroll = (d: number) => { const n = c.create?.maps.length ?? 0; this.mapTop = Math.max(0, Math.min(n - this.mapRows.length, this.mapTop + d)); this.paint(); };
      pop.el.addEventListener("wheel", (e) => { e.preventDefault(); scroll(Math.sign(e.deltaY)); }, { passive: false });
      for (const [k, d] of [[11, -1], [10, 1]] as const) {
        const el = pieces[k];
        if (!el) continue;
        el.style.pointerEvents = "auto";
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => { e.stopPropagation(); scroll(d); });
      }
    }
    const join = (on: boolean) => { if (c.create && c.create.limitEnter !== on) c.click("hit", "chk:inter"); };
    // create-room checkboxes are CSS boxes now (makeCssCheck in skinLobbyPanels; the pack sprites are gone).
    // wireCssCheck(name, hit) queues the tick handler: the box root AND its label child (the …Key EditBox
    // inside the CheckBox node, which sits on top of the box in the DOM) both fire it, once per click.
    // The handler checks the live state itself, so a repaint changing cr between paints needs no rewiring.
    const wireCssCheck = (name: string, hit: () => void): void => {
      const b = gui.get(name);
      if (!b || b.el.dataset.cssWired) return;
      b.el.dataset.cssWired = "1";
      this.cssCheckHits.set(name, hit);
      const fire = (e: Event) => { e.stopPropagation(); b.el.classList.contains("lb-check-off") ? undefined : hit(); };
      b.el.addEventListener("click", fire);
      // the label child (…Key / MapNameN / rrCreateRandomMap) rides inside the box root: a click on it
      // bubbles to the root listener above, so it ticks too — no extra wiring needed for the label.
      b.el.style.cursor = "pointer";
    };
    const hit = (p: string, c2: string) => () => { const cr = c.create; if (!cr || cr.busy) return; c.click(p, c2); };
    wireCssCheck("lbPasswordCheck", hit("hit", "chk:pwd"));
    wireCssCheck("rrCreateLimitPrimary", hit("hit", "chk:wMain"));
    wireCssCheck("rrCreateLimitSecondary", hit("hit", "chk:wSub"));
    wireCssCheck("rrCreateLimitThrow", hit("hit", "chk:wThrow"));
    wireCssCheck("rrCreateLimitRPG7", hit("hit", "chk:wRpg"));
    wireCssCheck("rrObserver1PV_Only", hit("hit", "chk:obsFirst"));
    wireCssCheck("rrObserver3PV_Free", hit("hit", "chk:obsThird"));
    wireCssCheck("rrObserver1PV_Free", hit("hit", "chk:obsOn"));
    wireCssCheck("rrObserverEnemy_Free", hit("hit", "chk:obsEnemy"));
    wireCssCheck("rrObserverEnemyHP_Free", hit("hit", "chk:obsHp"));
    wireCssCheck("rrCreateTeamBalanceNo", hit("hit", "bal:0"));
    wireCssCheck("rrCreateTeamBalanceYes", hit("hit", "bal:2"));
    wireCssCheck("rrCreateTeamBalanceYes2", hit("hit", "bal:1"));
    // random map (0x838410): rrCheckRandomMap flips room-option bit 2 and checks every map of the mode, without opening the
    // popup; rrLobbyRandomMapButton (enabled while checked, 0x8387c6) opens RandomMapWin (0x8384b0 -> CPopupRandomMap). The
    // controller opens its popup on the toggle: the toggle here confirms it at once, the button reopens it with the picks.
    wireCssCheck("rrCheckRandomMap", () => {
      const cr = c.create;
      if (!cr || cr.busy || ROOM_MODES[cr.mode].ai) return;
      c.click("hit", "chk:rand");
      if (c.create?.rm) c.click("hit", "rm:ok");
    });
    // [RECRIADO] the random-map row (checkbox + its "Mapa aleatório" button child) sits 3 px lower than the pack's y 207,
    // which leaves the labelled button touching the map combo above
    const rmRow = gui.get("rrCheckRandomMap")?.el;
    if (rmRow) rmRow.style.marginTop = "3px";
    const rmOpen = () => { const cr = c.create; if (cr?.randomMap && !cr.busy) { c.click("hit", "chk:rand"); c.click("hit", "chk:rand"); } };
    for (let i = 0; i < RANDOM_MAP_ROWS; i++) {
      if (gui.get(`MapCheck${i}`)) wireCssCheck(`MapCheck${i}`, () => { if (c.create?.rm) c.click("hit", `rm:${i}`); });
    }
    // join-limit / team-balance are exclusive pairs in the exe, but as CSS boxes they read as plain
    // checkboxes: Yes/No and No/Rank/Count are wired like the others below (wireCssCheck) and the
    // controller resolves the pair (chk:inter flips, bal:N sets), so clicking the label ticks too.
    wireCssCheck("rrCreateLimitJoinYes", () => join(true));
    wireCssCheck("rrCreateLimitJoinNo", () => join(false));
    this.repaints.push(
      gui.button("rrCreateModePrev", () => mode(-1)), gui.button("rrCreateModeNext", () => mode(1)),
      gui.button("rrCreateTypePrev", () => step("kills", -1)), gui.button("rrCreateTypeNext", () => step("kills", 1)),
      gui.button("rrCreateTimePrev", () => step("time", -1)), gui.button("rrCreateTimeNext", () => step("time", 1)),
      gui.button("rrCreateMapCombo", map),
      // exe 0x8387e0 / 0x838830: setInputDisable only (never setControlState), so the sprite stays state 0 when unchecked
      gui.button("rrLobbyRandomMapButton", rmOpen, () => !!c.create?.randomMap && !c.create.busy, 0),
      gui.button("RandomMapConfirm", () => c.click("hit", "rm:ok")), gui.button("RandomMapCancel", () => c.click("hit", "rm:cancel")),
      // CheckCountConfirm 0x8b13a0: hides the warning
      gui.button("CheckCountConfirm", () => { const rm = c.create?.rm; if (rm) { rm.warn = false; c.draw(); } }),
    );
  }

  private wireRoom(): void {
    const gui = this.gui!;
    // a row click picks the slot (ev0 0x7ca810 / 0x7caa30): another player's slot asks ROOM_GET_PLAYERINFO (3596 -> 3597,
    // the controller's inspect) and rrRecordWin shows them; a folded record window unfolds on the pick [INFERIDO]
    for (const [t, team, list] of [[0, "rrRed", "red"], [1, "rrBlue", "blue"]] as const) {
      const b = gui.get(team);
      if (!b) continue;
      const row = (e: MouseEvent) => this.rowAt(b.el, b.node.h, e, TEAM_ROW_Y, TEAM_ROW_H);
      b.el.style.cursor = "pointer";
      b.el.addEventListener("click", (e) => {
        const i = row(e);
        if (i < 0 || i >= TEAM_ROWS) return;
        this.recordShown = true;
        this.ctl.listSelect(list, i);
      });
      b.el.addEventListener("contextmenu", (e) => { e.preventDefault(); const i = row(e); if (i >= 0 && i < TEAM_ROWS) this.openRoomMenu(e, t + i * 2); });
      b.el.addEventListener("pointermove", (e) => {
        const i = row(e), h = i >= 0 && i < TEAM_ROWS ? i : -1;
        if (this.teamHover.team !== t || this.teamHover.row !== h) { this.teamHover = { team: t, row: h }; this.paint(); }
      });
      b.el.addEventListener("pointerleave", () => { this.teamHover = { team: -1, row: -1 }; this.paint(); });
    }
    // rrRecordCaption ev6 (0x7c9a40): fold / unfold the record window, which slides between y 436 and 686 (0x7d5db0)
    const rec = gui.get("rrRecordWin"), cap = gui.get("rrRecordCaption");
    if (rec) rec.el.style.transition = `top ${RECORD_WIN.slideS}s linear`;
    if (cap) {
      cap.el.style.cursor = "pointer";
      cap.el.addEventListener("click", () => { this.recordShown = !this.recordShown; this.paint(); });
    }
    // the change-team button: to the other team (the 2017 scene had one button per team)
    this.repaints.push(gui.button("rrChange", () => {
      const r = this.ctl.roomScreen?.room;
      if (r) this.ctl.click("team", r.mySlot % 2 === 0 ? "i3UIButton_BlueTeam" : "i3UIButton");
    }));
    // Opções avançadas (rrOption 0x7cabf0 -> rrAdvencedWin, owner only): a copy of the rules until Confirmar (0x7cb810: SetEvent(506)
    // + SetEvent(516) apply them) or Cancelar (0x7cbef0). Melee is always on; the weapon boxes lock in the special-weapon modes
    const openAdv = () => {
      const r = room(), info = r?.room;
      if (!r || !info || r.ai) return;
      this.adv = { weapons: weaponChecksOf(info.weaponsFlag), limit: info.opts?.limit === 1, balance: info.opts?.balanceType ?? 0, watch: info.opts?.watchRuleFlag ?? DEFAULT_WATCH };
      this.paint();
    };
    const advEdit = (fn: (a: AdvState) => void, weapon = false) => () => {
      const a = this.adv, info = this.ctl.roomScreen?.room?.room;
      if (!a || (weapon && (!info || ROOM_MODES[modeIndex(info.stage, info.roomType, info.rule)]?.special))) return;
      fn(a);
      this.paint();
    };
    const advConfirm = () => {
      const a = this.adv, r = room(), info = r?.room;
      // a special-weapon mode keeps its own weapons flag (the boxes are locked)
      if (a && r && info) {
        const special = !!ROOM_MODES[modeIndex(info.stage, info.roomType, info.rule)]?.special;
        r.changeRoomInfo({ weaponsFlag: special ? info.weaponsFlag : weaponsFlagOf({ ...a.weapons, melee: true }), limit: a.limit ? 1 : 0, balanceType: a.balance, watchRuleFlag: a.watch });
      }
      this.adv = null;
      this.paint();
    };
    const close = () => { this.adv = null; this.inv = null; this.paint(); };
    // Convidar (rrInvite 0x7ca2b0 -> rrInviteWin): the lobby users of the channel; Convidar sends one 877 per checked user
    const openInv = () => {
      const r = room(), me = this.ctl.chrome().nickname;
      if (!r || r.ai) return;
      const rows = (this.ctl.session?.lobby.playerList() ?? []).filter((u) => u.nickname !== me).slice(0, INVITE_ROWS);
      this.inv = { rows, picks: rows.map(() => false) };
      this.paint();
    };
    const invConfirm = () => {
      const inv = this.inv, c = this.ctl;
      const picked = inv ? inv.rows.filter((_, i) => inv.picks[i]) : [];
      for (const u of picked) c.clanNet?.roomInvite(u.sessionId);
      if (picked.length) c.say(this.str("STR_TBL_GUI_READY_NOTICE_SEND_INVITE", "You sent an invitation message to %d people.").replace("%d", String(picked.length)));
      this.inv = null;
      this.paint();
    };
    this.repaints.push(
      gui.button("rrOption", openAdv, () => this.enabled("rrOption")), gui.button("rrInvite", openInv, () => this.enabled("rrInvite"), 0),
      gui.button("rrAdvencedConfirm", advConfirm), gui.button("rrAdvencedCancel", close),
      gui.button("rrLimitPrimary", advEdit((a) => { a.weapons.primary = !a.weapons.primary; if (!a.weapons.primary) a.weapons.rpg7 = false; }, true)),
      gui.button("rrLimitRPG7", advEdit((a) => { a.weapons.rpg7 = !a.weapons.rpg7; if (a.weapons.rpg7) a.weapons.primary = true; }, true)),
      gui.button("rrLimitSecondary", advEdit((a) => { a.weapons.secondary = !a.weapons.secondary; }, true)),
      gui.button("rrLimitThrow", advEdit((a) => { a.weapons.throw = !a.weapons.throw; }, true)),
      gui.button("rrLimitJoinYes", advEdit((a) => { a.limit = true; })), gui.button("rrLimitJoinNo", advEdit((a) => { a.limit = false; })),
      gui.button("rrTeamBalanceNo", advEdit((a) => { a.balance = 0; })), gui.button("rrTeamBalanceYes2", advEdit((a) => { a.balance = 1; })),
      gui.button("rrTeamBalanceYes", advEdit((a) => { a.balance = 2; })),
      // 1st-person only clears and locks 3rd person (the create window's obsFirst / obsThird rule)
      gui.button("rrReadyObserver1PV_Only", advEdit((a) => { a.watch ^= WATCH.FIRST_ONLY; a.watch &= ~WATCH.THIRD; })),
      gui.button("rrReadyObserver3PV_Free", advEdit((a) => { if (!(a.watch & WATCH.FIRST_ONLY)) a.watch ^= WATCH.THIRD; })),
      gui.button("rrReadyObserver1PV_Free", advEdit((a) => { a.watch ^= WATCH.ON; })),
      gui.button("rrReadyObserverEnemy_Free", advEdit((a) => { a.watch ^= WATCH.ENEMY; })),
      gui.button("rrReadyObserverEnemyHP_Free", advEdit((a) => { a.watch ^= WATCH.ENEMY_HP; })),
      gui.button("rrInviteConfirm", invConfirm), gui.button("rrInviteCancel", close),
      ...Array.from({ length: INVITE_ROWS }, (_, i) => gui.button(`rrInviteCheck${i + 1}`, () => {
        const inv = this.inv;
        if (inv && inv.rows[i]) { inv.picks[i] = !inv.picks[i]; this.paint(); }
      })),
      // end of mission: Confirmar of the card opens the set window when the set is whole (_OpenFinalPrizeWindow 0x7e1050) [INFERIDO: item -> Final, medals only -> Ex]
      gui.button("rrCardComplateConfirm", () => {
        const s = this.roomDone;
        if (!s) return;
        this.roomDone = s.done.whole ? { step: s.done.items.length ? "final" : "ex", done: s.done } : null;
        this.paint();
      }),
      gui.button("rrFinalComplateConfirm", () => { this.roomDone = null; this.paint(); }),
      gui.button("rrFinalComplateExConfirm", () => { this.roomDone = null; this.paint(); }),
      gui.button("rrFinalComplatePrizeConfirm", () => { this.roomDone = null; this.paint(); }),
    );
    // AI room rows (rrInfoTraining): time 0x7cb5d0 / 0x7cb5f0, enemy count 0x7cb610 / 0x7cb630, difficulty combo 0x7cb650 ->
    // rrTrainingDifficultyPopup pick 0x7cb670 (setCurrentDifficultyLevel + SetEvent(506)); here each sends ROOM_CHANGE_ROOMINFO_REQ
    const room = () => { const r = this.ctl.roomScreen?.room; return r?.isLeader && (r.room?.state ?? 1) <= 1 && !this.ctl.busy ? r : null; };
    const ai = (count: number, level: number) => {
      const r = room();
      if (r?.ai) r.changeRoomInfo({ ai: { count: Math.max(1, Math.min(AI_COUNT_MAX, count)), level: Math.max(1, Math.min(AI_LEVEL_MAX, level)) } });
    };
    const time = (d: number) => {
      const r = room();
      if (!r?.room) return;
      let kt = r.room.killTime || 0;
      for (let k = 0; k < (d > 0 ? 1 : 5); k++) kt = stepKillTime(kt, "time", false);
      r.changeRoomInfo({ killTime: kt });
    };
    const leader = () => !!room();
    // owner edits in the room (enabled for the leader only, 0x7cdefb): Objetivo / Limite de tempo arrows 0x7ca230..0x7ca290
    // (low / high nibble of killTime, SetEvent 505), title 0x7c9fa0 (empty -> PLEASE_ENTER_ROOM_NAME, cut to 22 bytes, sent
    // when changed: SetEvent 506); here each sends ROOM_CHANGE_ROOMINFO_REQ
    const step = (which: "kills" | "time", d: number) => {
      const r = room();
      if (!r?.room || r.ai) return;
      const rounds = r.room.roomType === 8 || r.room.roomType === 12, n = which === "kills" ? 6 : rounds ? 3 : 6;
      let kt = r.room.killTime || 0;
      for (let k = 0; k < (d > 0 ? 1 : n - 1); k++) kt = stepKillTime(kt, which, rounds);
      r.changeRoomInfo({ killTime: kt });
    };
    const title = () => {
      const r = room(), v = this.inputs.roomTitle?.value ?? "";
      if (!r?.room || r.ai) return;
      if (!v.trim()) { this.ctl.say(this.str("STR_TBL_GUI_READY_PLEASE_ENTER_ROOM_NAME", "Enter the room name."), true); return; }
      if (v !== r.room.name) r.changeRoomInfo({ name: v });
    };
    this.inputs.roomTitle = gui.edit("rrTitleValue", { maxLength: 22, onEnter: () => title() });
    const normal = () => !!room() && !room()!.ai;
    this.repaints.push(
      gui.button("rrTypePrev", () => step("kills", -1), normal), gui.button("rrTypeNext", () => step("kills", 1), normal),
      gui.button("rrTimePrev", () => step("time", -1), normal), gui.button("rrTimeNext", () => step("time", 1), normal),
      gui.button("rrTitleChange", title, normal),
    );
    // mode arrows 0x7ca1b0 / 0x7ca1f0 -> 0x7d30b0 -> 0x7f4e10 (0x6e25f0) -> 0x7d2f10 (win condition reset, SetEvent 505).
    // Decoded: the stage table 0xd878f0 (init 0x6dfa70, 89 stages, type = stage >> 24 = Conditions / 4). With the room
    // flag bit 4 (0x599300 / 0x5a8900, normal room) the arrows jump to the other type of the pair Deathmatch (1) <-> Bomb (2)
    // (0x6e25f0 `mask & 4` branch), so ' normal list = the exe list. Special-weapon modes stay out of the arrows.
    // [INFERIDO] the exe then takes the first stage of the new type; here the map stays when the new mode allows it, else
    // the mode's first map. Leaving / entering a special-weapon mode takes that mode's weapon preset.
    const mode = (d: number) => {
      const r = room(), info = r?.room;
      if (!r || !info || r.ai) return;
      const cur = modeIndex(info.stage, info.roomType, info.rule), was = ROOM_MODES[cur];
      const list = ROOM_MODES.map((m, i) => (!m.ai && !m.special ? i : -1)).filter((i) => i >= 0);
      const md = ROOM_MODES[list[(list.indexOf(cur) + d + list.length) % list.length]];
      if (md === was) return;
      const maps = modeStageChoices(md);
      r.changeRoomInfo({
        rule: md.rule, stage: md.stage, roomType: md.roomType,
        mapId: maps.some((m) => m.mapId === info.mapId) ? info.mapId : maps[0]?.mapId,
        weaponsFlag: md.special || was.special ? md.weaponsFlag : info.weaponsFlag,
        killTime: defaultKillTimeOf(md),
      });
    };
    // password 0x7c9ed0: rrPasswordValue (4 chars) sent when it differs from the room's (SetEvent 507); "" clears it. The web
    // room never holds the password (the server only flags it), so the box shows "****" while one is set [INFERIDO]
    const PWD_MASK = "****";
    const pwd = () => {
      const r = room(), info = r?.room, v = this.inputs.roomPwd?.value ?? PWD_MASK;
      const had = ((info?.opts?.flag ?? 0) & STAGE_PASSWORD) !== 0;
      if (!r || !info || v === PWD_MASK || (!v && !had)) return;
      r.changeRoomInfo({ password: v });
    };
    this.inputs.roomPwd = gui.edit("rrPasswordValue", { maxLength: 4, onEnter: () => pwd() });
    this.inputs.roomPwd?.addEventListener("focus", () => this.inputs.roomPwd?.select());
    // map: rrMapCombo 0x7ca650 toggles rrMapPopup (filled by 0x7bfce0 with the mode's stages); a pick (ev0 0x7ca6b0) sets the
    // stage and sends (0x7d2f10). List = the create window's maps of the room's mode (stageChoices).
    const roomMaps = () => { const i = this.ctl.roomScreen?.room?.room; return i ? modeStageChoices(ROOM_MODES[modeIndex(i.stage, i.roomType, i.rule)]) : []; };
    const roomScroll = (d: number) => { this.roomMapTop = Math.max(0, Math.min(roomMaps().length - this.roomMapRows.length, this.roomMapTop + d)); this.paint(); };
    gui.hide("rrMapPopup");
    this.roomMapRows = this.popupRows("rrMapPopup", MAP_POPUP_ROW_H, 127, (i) => {
      const r = room(), m = roomMaps()[this.roomMapTop + i];
      this.roomMapPopup = false;
      if (r?.room && m && m.mapId !== r.room.mapId) r.changeRoomInfo({ mapId: m.mapId });
      this.paint();
    });
    const mpop = gui.get("rrMapPopup");
    if (mpop) {
      const pieces = Array.from(mpop.el.children) as HTMLElement[];
      mpop.el.addEventListener("wheel", (e) => { e.preventDefault(); roomScroll(Math.sign(e.deltaY)); }, { passive: false });
      for (const [k, d] of [[11, -1], [10, 1]] as const) {
        const el = pieces[k];
        if (!el) continue;
        el.style.pointerEvents = "auto";
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => { e.stopPropagation(); roomScroll(d); });
      }
    }
    const mapCombo = () => {
      const r = room(), maps = roomMaps();
      if (!r?.room || !maps.length) return;
      this.roomMapPopup = !this.roomMapPopup;
      if (this.roomMapPopup) this.roomMapTop = Math.max(0, Math.min(maps.findIndex((m) => m.mapId === r.room!.mapId), maps.length - this.roomMapRows.length));
      this.paint();
    };
    // CheckRandomMap 0x7cb750 (leader only, 0x7d2ee0): stage flag bit 2 = the box; with no random list yet (0x7d9580 < 1) the
    // mode's default list (0x7c0910 -> 0xa57cf0: the mode's stages minus those with sub byte 1, see randomDefaultMaps), then
    // SetEvent 506. Off in AI rooms, as the 2017 controller (randomFields).
    const random = () => {
      const r = room(), info = r?.room;
      if (!r || !info || r.ai) return;
      const flag = info.opts?.flag ?? 0, on = (flag & STAGE_RANDOM_MAP) === 0;
      r.changeRoomInfo({
        flag: (flag & ~STAGE_RANDOM_MAP) | (on ? STAGE_RANDOM_MAP : 0),
        randomMaps: on && !randomMapIds(info.opts?.randomMaps).length ? randomMapMask(randomDefaultMaps(roomMaps()).map((m) => m.mapId)) : undefined,
      });
    };
    // CheckRandomMap carries 13 images: 8..11 the box, 12 the tick (rrCheckRandomMap's 5 cells at the same atlas rects); the
    // generic Check build draws 0 / 4, so the art is redone here
    const rm = gui.get("CheckRandomMap"), rmi = rm?.node.images ?? [];
    if (rm && rmi.length >= 13) {
      rm.tick?.remove();
      rm.el.firstElementChild?.remove();
      rm.tick = gui.sprite(rm.el, rmi[12]);
      rm.tick.style.display = "none";
      rm.el.prepend(gui.sprite(rm.el, rmi[8]), rm.tick);
    }
    this.repaints.push(
      gui.button("rrModePrev", () => mode(-1), normal), gui.button("rrModeNext", () => mode(1), normal),
      gui.button("rrPasswordChange", pwd, leader), gui.button("rrMapCombo", mapCombo, leader),
      gui.button("CheckRandomMap", random, normal),
    );
    // slot kick / close / open (rr%sKick%d, id 0x30f + slot -> 0x7ca430 -> SetEvent 508): the slot, | 0x10000000 when the slot is
    // closed (opens it). Drawn on every slot (child of rr%sSlot%d); per frame (0x7cee10) enabled for the leader (0x7d2ee0), shape 3
    // otherwise, and the leader's slot (CGameContext+0x2cc00 main slot, 0x57e560) shape 4 = the host mark, for every viewer
    // (0x7cee7d..0x7ceeb9). A training room ignores slots >= 8.
    for (let slot = 0; slot < 16; slot++) {
      const name = `rr${slot % 2 ? "Blue" : "Red"}Kick${Math.floor(slot / 2) + 1}`, b = gui.get(name);
      if (!b) continue;
      const can = () => { const r = room(); return !!r && r.isLeader && slot !== r.mySlot && !(r.ai && slot >= 8); };
      b.el.addEventListener("pointerenter", () => { if (can()) gui.setState(name, 1); });
      b.el.addEventListener("pointerleave", () => this.paint());
      b.el.addEventListener("click", (e) => { e.stopPropagation(); const r = room(); if (r && can()) r.changeSlot(slot); });
      this.repaints.push(() => {
        const r = this.ctl.roomScreen?.room;
        gui.setState(name, r && slot === r.leaderSlot ? 4 : can() ? 0 : 3);
        b.el.style.cursor = can() ? "pointer" : "default";
      });
    }
    this.repaints.push(
      gui.button("rrTrainingTimePrev", () => time(-1), leader), gui.button("rrTrainingTimeNext", () => time(1), leader),
      gui.button("rrTrainingEnemyPrev", () => { const a = room()?.ai; if (a) ai(a.count - 1, a.level); }, leader),
      gui.button("rrTrainingEnemyNext", () => { const a = room()?.ai; if (a) ai(a.count + 1, a.level); }, leader),
      gui.button("rrTrainingDifficultyCombo", () => { this.diffPopup = !this.diffPopup; this.paint(); }, leader),
    );
    const diff = gui.get("rrTrainingDifficultyPopup");
    this.diffRows = this.popupRows("rrTrainingDifficultyPopup", diff ? Math.floor(diff.node.h / AI_LEVEL_MAX) : MAP_POPUP_ROW_H, 120, (i) => {
      this.diffPopup = false;
      const a = room()?.ai;
      if (a && i < AI_LEVEL_MAX) ai(a.count, i + 1);
      this.paint();
    });
  }

  /**
   * Rows of a PopupList drawn inside its frame: one text line each, `onPick(row)` on click. Row height [INFERIDO] (see
   * MAP_POPUP_ROW_H). Returns the row elements; the paint fills their text.
   */
  // ---- right-click menu of a player (contextMenu.ts) and the lobby's user info popup -----------------------------------
  private openLobbyMenu(e: MouseEvent, idx: number): void {
    const u = this.ctl.session?.lobby.playerList()[idx];
    if (u) this.openContext(e, u.nickname, idx, lobbyMenuItems(u.nickname === chat.myNick, this.canInviteClan(u.clanLogo)));
  }

  private openRoomMenu(e: MouseEvent, slot: number): void {
    const r = this.ctl.roomScreen?.room, s = r?.slots[slot];
    if (r && s?.nick) this.openContext(e, s.nick, slot, roomMenuItems(slot === r.mySlot, r.isLeader, this.canInviteClan(s.clanLogo)));
  }

  /** right-click on a chat line (lb / rr): the exe's handler 0x8747e0 does not read the line. It checks the owner is
   * CStageReady (0x6fbdc0), then shows the shared menu at the pointer (0x6fb980 -> 0x515580 -> popup vt+0xd8). Nothing
   * builds the items here, so the menu is the last one a list left: its items and its target nick, not the line's sender.
   * Before any list was opened the exe shows nothing. */
  private openChatMenu(e: MouseEvent): void {
    e.preventDefault();
    const m = this.menu;
    if (m) this.openContext(e, m.nick, m.slot, m.items);
  }

  /** Convite do Clã visível: minha autoridade no clã (profile.clanAccess) + alvo sem clã (contextMenu.ts canClanInvite) */
  private canInviteClan(targetClanLogo: number | undefined): boolean {
    return canClanInvite(this.ctl.session?.player.state.profile?.clanAccess ?? 0, targetClanLogo);
  }

  /** the menu at the pointer (design px, kept inside the 1024x768 view); a press outside it closes it */
  private openContext(e: MouseEvent, nick: string, slot: number, items: number[]): void {
    const gui = this.gui, win = gui?.get("ContextMenu");
    if (!gui || !win || !items.length) return;
    const r = this.stage.design.getBoundingClientRect();
    this.ctx = this.menu = { nick, items, slot };
    this.fillRows(this.ctxRows, items.map((c) => this.str(CMC_TEXT[c][0], CMC_TEXT[c][1])), 0, -1);
    // SVG icon in front of each label (fillRows wrote plain text)
    this.ctxRows.forEach((d, i) => {
      const c = items[i];
      if (c === undefined) return;
      const label = d.textContent ?? "", ic = document.createElement("span"), t = document.createElement("span");
      ic.className = "lb-btn-ic"; ic.innerHTML = LB_ICON[CTX_ICON[c]] ?? "";
      t.textContent = label;
      d.replaceChildren(ic, t);
    });
    win.el.style.left = `${Math.max(0, Math.min((e.clientX - r.left) * DESIGN_W / r.width, DESIGN_W - win.node.w))}px`;
    win.el.style.top = `${Math.max(0, Math.min((e.clientY - r.top) * DESIGN_H / r.height, DESIGN_H - win.node.h))}px`;
    gui.show("ContextMenu");
    document.addEventListener("pointerdown", this.ctxOutside, true);
  }

  /** the right-click menu in the lobby's language: pack art off, dark plate, wider box, rows as icon + label with a hover plate */
  private skinContextMenu(): void {
    const b = this.gui?.get("ContextMenu");
    if (!b || b.el.dataset.skin) return;
    b.el.dataset.skin = "1";
    for (const s of b.shapes) s.style.display = "none";
    const list = this.gui?.get("ctList");
    if (list) for (const s of list.shapes) s.style.display = "none";
    b.el.classList.add("lb-ctx");
    b.node.w = CTX_W; b.el.style.width = `${CTX_W}px`;
    if (list) { list.node.w = CTX_W; list.el.style.width = `${CTX_W}px`; }
    for (const d of this.ctxRows) d.classList.add("lb-ctx-row");
  }

  private closeContext(): void {
    if (!this.ctx) return;
    this.ctx = null;
    this.gui?.show("ContextMenu", false);
    document.removeEventListener("pointerdown", this.ctxOutside, true);
  }

  private pickContext(i: number): void {
    const c = this.ctx, cmd = c?.items[i];
    if (!c || cmd === undefined) return;
    this.closeContext();
    playUiSound(UI_CLICK_SELECT);
    if (cmd === CMC.DETAIL_INFO) this.openUserInfo(c.nick);
    else if (cmd === CMC.WHISPER) this.whisper(c.nick);
    else if (cmd === CMC.ADD_FRIEND) void this.addFriend(c.nick);
    else if (cmd === CMC.CLAN_INVITE) void this.clanInviteMenu(c.nick);
    else if (cmd === CMC.INVITE) this.inviteFriend(c.nick);
    else if (cmd === CMC.FIND_OUT) { this.pages?.findFriend(c.nick); this.ctl.draw(); }
    else if (cmd === CMC.GIVE_MASTER) this.ctl.roomScreen?.room?.changeLeader(c.slot);
    else if (cmd === CMC.FORCE_GET_AWAY) this.ctl.roomScreen?.room?.changeSlot(c.slot);
  }

  /** Convite do Clã (menu): STR_TBL_GUI_LOBBY_Q_CLAN_INVITE_USER pede confirmação; OK -> 2426 acha o nick (o servidor guarda
   * findPlayer) e depois 888 -> 889. [RECRIADO] o fluxo de confirmação é o do clã (confirm); o exe não foi decodificado aqui. */
  private clanInviteMenu(nick: string): void {
    this.ctl.msg = {
      text: this.str("STR_TBL_GUI_LOBBY_Q_CLAN_INVITE_USER", "Deseja convidar [ %s ] para o clã?").replace("%s", nick),
      onOk: () => void this.sendClanInvite(nick), onCancel: () => {},
    };
    this.ctl.draw();
  }

  private async sendClanInvite(nick: string): Promise<void> {
    const conn = chat.connection;
    const found = conn ? await findUser(conn, nick) : false;
    const reply = found ? await this.ctl.clanNet?.invite() : undefined;
    this.ctl.msg = reply?.ok
      ? { text: this.str("STR_POPUP_MESSAGE_SEND_INVITE_MESSAGE", "You have sent a request to the user [%s].").replace("%s", nick) }
      : { text: this.str(found ? "STR_TBL_NETWORK_FAIL_INVITED_USER" : "STR_TBL_NETWORK_NOT_FIND_USER", found ? "It is not possible to invite this user." : "User not found.") };
    this.ctl.draw();
  }

  /** PM: the lobby chat goes to its whisper tab aimed at `nick` (the same state the 2017 user menu sets) */
  private whisper(nick: string): void {
    chat.lastWhisper = nick;
    this.ctl.chatTab = "whisper";
    this.ctl.draw();
  }

  /** Convidar (friend list cmInvite, exe 0x884ae0): 877 to the lobby user with that nick, the same request as the room's
   * invite list (openInv / invConfirm). The server takes the session id of a lobby user, so the friend must be in the lobby list. */
  private inviteFriend(nick: string): void {
    const c = this.ctl, r = c.roomScreen?.room;
    // [RECRIADO] text: the exe's own refusal for a non-leader is not decoded (only the room leader's invite list exists here)
    if (!r?.isLeader || (r.room?.state ?? 1) > 1 || c.busy) return c.say("Only the room owner can send invitations.");
    const u = (c.session?.lobby.playerList() ?? []).find((x) => x.nickname === nick);
    if (!u) return c.say(this.str("STR_POPUP_MESSAGE_INVITE_ONLINE_FRIEND", "Invite only online friends in the channel."));
    c.clanNet?.roomInvite(u.sessionId);
    c.say(this.str("STR_TBL_GUI_READY_NOTICE_SEND_INVITE", "You sent an invitation message to %d people.").replace("%d", "1"));
  }

  /** Adicionar amigo (1811 by nick). Result text = the exe's STR for each outcome, shown in the message box. */
  private async addFriend(nick: string): Promise<void> {
    const conn = chat.connection;
    const err = conn ? await requestFriend(conn, nick) : 0x80000000;
    const [key, fallback] = err === 0 ? ["STR_TBL_GUI_BASE_NOTICE_ADD_FRIEND_COMPLETE", "[%s] has been added to your friends list."]
      : err === FriendErr.SELF && nick === chat.myNick ? ["STBL_IDX_CLAN_MESSAGE_MYSELF_FRIEND", "You cannot add yourself to your own list."]
      : err === FriendErr.FULL ? ["STR_POPUP_MESSAGE_NO_MORE_FRIEND", "It is not possible to add more friends."]
      : err === FriendErr.ALREADY ? ["STR_POPUP_MESSAGE_ALREADY_FRIEND", "User [%s] is already on your friends list."]
      : err === FriendErr.NOT_FOUND ? ["STR_TBL_NETWORK_NOT_FIND_USER", "User not found."]
      : ["STR_TBL_GUI_BASE_FAIL_REQUEST_FRIEND", "Could not add the friend to the list."];
    this.ctl.msg = { text: this.str(key, fallback).replace("%s", nick) };
    this.ctl.draw();
  }

  /** Informações: UserInfoPopup with the nick. The records come from 2350 (RecordInfoDB), which takes the player's pid; the
   * lobby list only carries the session id, so the record rows stay empty [NEXT]. */
  private openUserInfo(nick: string): void {
    this.userInfo = nick;
    this.gui?.setText("UserInfoPopupNicknameValue", nick);
    this.gui?.show("UserInfoPopup");
    this.popupSounds();
  }

  private closeUserInfo(): void {
    this.userInfo = null;
    this.gui?.show("UserInfoPopup", false);
    this.popupSounds();
  }

  private popupRows(name: string, rowH: number, width: number, onPick: (i: number) => void): HTMLElement[] {
    const b = this.gui?.get(name);
    if (!b) return [];
    const rows: HTMLElement[] = [];
    for (let i = 0; i < Math.floor((b.node.h - 4) / rowH); i++) {
      const d = document.createElement("div");
      d.style.cssText = `position:absolute;left:4px;top:${2 + i * rowH}px;width:${width - 8}px;height:${rowH}px;line-height:${rowH}px;overflow:hidden;white-space:nowrap;cursor:pointer;`
        + `font:bold 11px ${TEXT_FONT};color:#c9ced6;text-shadow:1px 1px 0 rgba(0,0,0,.8);`;
      d.addEventListener("click", (e) => { e.stopPropagation(); onPick(i); });
      d.addEventListener("pointerenter", () => { d.style.color = "#fff"; });
      d.addEventListener("pointerleave", () => { d.style.color = d.dataset.sel ? "#ffd24a" : "#c9ced6"; });
      b.el.appendChild(d);
      rows.push(d);
    }
    return rows;
  }

  /** fills popup rows: texts from `first`, the selected one in yellow */
  private fillRows(rows: HTMLElement[], texts: string[], first: number, sel: number): void {
    rows.forEach((d, i) => {
      const t = texts[first + i] ?? "";
      if (d.textContent !== t) d.textContent = t;
      d.dataset.sel = first + i === sel ? "1" : "";
      d.style.color = first + i === sel ? "#ffd24a" : "#c9ced6";
      d.style.display = t ? "" : "none";
    });
  }

  /** chat box of the lobby (lb) / ready room (rr): tabs, the input line, the log with its scroll bar */
  private wireChat(p: "lb" | "rr"): void {
    const gui = this.gui!;
    for (const [n, tab] of Object.entries(CHAT_TAB[p])) {
      const b = gui.get(`${p}ChatTab${n}`);
      if (!b) continue;
      b.el.style.cursor = "pointer";
      b.el.addEventListener("click", () => this.ctl.click("chat", CHAT_TABS[tab]));
    }
    const input = gui.edit(`${p}ChatBox`, { maxLength: 100, onEnter: (v) => { if (this.ctl.submit("chat", v)) input!.value = ""; } });
    gui.get(`${p}TextBox`)?.el.addEventListener("contextmenu", (e) => this.openChatMenu(e));
    const list = p === "lb" ? "lbChatList" : "rrList";
    const scroll = gui.scrollList(list, (d) => { this.chatBack = Math.max(0, Math.min(this.ctl.chatRows().length - this.chatLines(p), this.chatBack - d)); this.paint(); });
    this.repaints.push(() => { const n = this.ctl.chatRows().length, v = this.chatLines(p); scroll(Math.max(0, n - v - this.chatBack), n, v); });
  }

  private chatLines(p: "lb" | "rr"): number {
    const b = this.gui?.get(`${p}TextBox`);
    return b ? Math.floor(b.node.h / CHAT_LINE_H) : 7;
  }

  // ---- painting ---------------------------------------------------------------------------------------------------
  /** multi-line text (message box, chat log): own div, pre-line */
  private lines(name: string, rows: { text: string; color?: string }[], centred = false, hit = false): void {
    const b = this.gui?.get(name);
    if (!b) return;
    let box = b.el.querySelector<HTMLElement>(":scope > .cx-lines");
    if (!box) {
      box = document.createElement("div");
      box.className = "cx-lines";
      box.style.cssText = `position:absolute;left:4px;top:2px;right:4px;bottom:2px;overflow:hidden;white-space:pre-line;font:bold 11px ${TEXT_FONT};line-height:${CHAT_LINE_H}px;text-shadow:1px 1px 0 rgba(0,0,0,.8);`
        + (centred ? "display:flex;flex-direction:column;justify-content:center;text-align:center;" : "");
      b.el.appendChild(box);
    }
    box.style.pointerEvents = hit ? "auto" : "none"; // chat log: each line is a hit target (right-click on a nick)
    box.replaceChildren(...rows.map((r) => { const d = document.createElement("div"); d.textContent = r.text; d.style.color = r.color ?? "#c9ced6"; return d; }));
  }

  private paint(): void {
    const gui = this.gui, c = this.ctl;
    if (!gui) return;
    this.stage.design.style.visibility = "";
    this.slideHidden.clear(); // the shows / hides below are the page logic; applySlides re-hides what is still slid out
    const page: Page = c.page;
    const loading = c.loading ?? (c.loadingRooms && page === "lobby" && !c.roomScreen ? T.loadingRooms : null);
    const chrome = c.chrome();
    // custom panels (serverChannelPanels.ts) until a server is picked, then the channel panel.
    // [guest] a Watch-only session auto-enters its server + channel (controller autoEnterPendingWatch) and never
    // picks by hand: keep both panels hidden so the server list does not flash before the auto-enter lands.
    this.scPanels?.setVisible(page === "channels" && !c.channels && !c.guestWatch, page === "channels" && !!c.channels && !c.guestWatch);
    for (const w of ["lbUserListWin", "lbRoomWin"]) gui.show(w, page === "lobby");
    this.liveNow?.setVisible(page === "lobby");
    // 0x836850: no room picked (this+0x698 == -1) -> 0x834450 clears the values and hides lbInfoWin (vf +0x110, 0 at 0x834594)
    gui.show("lbInfoWin", page === "lobby" && !!this.rooms()[c.roomSel]);
    gui.show("rrRoomWin", page === "room");
    gui.show("rrRecordWin", page === "room");
    // the owner's windows close when the page leaves the room; the end-of-mission windows take the 2361 the controller holds, in the
    // room only (the profile's prCardComplateWin keeps the other pages)
    if (page !== "room") { this.adv = null; this.inv = null; }
    else { const d = c.missionDone; if (d && !this.roomDone) { this.roomDone = { step: "card", done: d }; c.missionDone = null; } }
    gui.show("rrAdvencedWin", !!this.adv);
    gui.show("rrInviteWin", !!this.inv);
    if (this.adv) this.paintAdv();
    if (this.inv) this.paintInv();
    this.paintRoomDone(page);
    if (page === "room" && !this.wasRoom) this.recordShown = true;
    this.wasRoom = page === "room";
    gui.show("lbCreateWin", !!c.create);
    if (this.createBackdrop) this.createBackdrop.style.display = c.create ? "" : "none"; // dark veil behind the modal
    if (this.roomBackdrop) this.roomBackdrop.style.display = this.adv || this.inv ? "" : "none"; // same veil behind Options / Invite
    if (page !== "lobby" || c.create) this.specialWar = false;
    gui.show("lbSpecialWarWin", this.specialWar);
    gui.show("lbJoinWin", !!c.pwdPrompt);
    // menu bar
    gui.setText("mbNickname", chrome.nickname);
    // 0x81cde9: nick colour 0 -> colour 3 (the text attr's #000000), else 0x4ad850 SetTextColor(table 0xb210a4[nick colour])
    const myColor = c.player?.state.invItem?.nickColor ?? 0;
    gui.setColor("mbNickname", myColor ? `rgb(${(NICK_COLORS[myColor] ?? NICK_COLORS[0]).join(",")})` : "#e8edf3");
    this.paintExp(chrome.nickname ? Number(chrome.expText) || 0 : null, chrome.rank);
    gui.setText("mbPinoValue", chrome.gold.toLocaleString("pt-BR"));
    gui.setText("mbNcCoinValue", chrome.cash.toLocaleString("pt-BR"));
    gui.setText("mbAnnounce", c.log.at(-1) ?? "");
    // MenuBar text colours on the custom dark plates (pack texts were black on light art)
    gui.setColor("mbExp", "#8a99ad");
    gui.setColor("mbExpText", "#cfe2f2");
    gui.setColor("mbPinoKey", "#93a5bc");
    gui.setColor("mbPinoValue", "#ffe873");
    gui.setColor("mbNcCoinKey", "#93a5bc");
    gui.setColor("mbNcCoinValue", "#8fdcff");
    gui.setColor("mbAnnounce", "#ffe9a8");
    this.rankIcon("mbRankMark", chrome.nickname ? chrome.rank : null);
    if (page === "channels") { if (c.channels) this.paintChannelPanel(); else this.paintServerPanel(); }
    if (page === "lobby") this.paintLobby();
    if (page === "room") this.paintRoom();
    if (page === "lobby" || page === "room") this.paintChat(page === "lobby" ? "lb" : "rr");
    this.paintCreate();
    this.paintPopups(loading);
    this.pages?.paint();
    for (const f of this.repaints) f();
    this.applySlides();
    this.popupSounds();
  }

  /** the page as CStageReady sees it: inventory / shop / profile are steps over the phase they were opened from */
  private slideTarget(): CrossTarget {
    const c = this.ctl, p = c.page;
    if (p === "inventory" || p === "shop" || p === "profile") return { phase: c.menuFrom, step: p };
    // Clã (2017 page): the Cross clan menu is its own popup (pages/clan.ts), this page is reached only from the 2017 lobby
    if (p === "clan") return { phase: c.menuFrom, step: null };
    return { phase: p === "channels" ? (c.channels ? "channels" : "servers") : p, step: null };
  }

  private slideWindows(k: CrossPhase | CrossStep): HTMLElement[] {
    const names = CROSS_SLIDE_WINDOWS[k].names;
    let els = this.slideEls.get(k);
    if (els?.length === names.length) return els;
    // the step pages build later (pages/): look again until every window is there
    els = names.flatMap((n) => { const el = this.stage.design.querySelector<HTMLElement>(`[data-name="${n}"]`); return el ? [el] : []; });
    this.slideEls.set(k, els);
    return els;
  }

  /**
   * Windows follow their slide (slide.ts): hidden = not drawn (the OnSliding overrides SetEnable the root with state != 1;
   * ssServerListWin is only pushed off the view). The group of the page on screen keeps the page logic's display; a group
   * the page left but still on screen (waiting for its exit, sliding out) keeps showing what it showed last. The offset is
   * added to the .gui place, in design px = the exe's view px given to setPositionX / Y [INFERIDO: i3Gui positions taken
   * as design units, same at 1024x768].
   */
  private applySlides(): void {
    const fx = this.slideFx, target = this.slideTarget(), here = target.step ?? target.phase;
    fx.want(target);
    for (const [k, g] of Object.entries(CROSS_SLIDE_WINDOWS) as [CrossPhase | CrossStep, (typeof CROSS_SLIDE_WINDOWS)["lobby"]][]) {
      const s = fx.slides[k], els = this.slideWindows(k);
      if (s.state === 1) { for (const el of els) if (el.style.display !== "none") { el.style.display = "none"; this.slideHidden.add(el); } continue; }
      // the slide left state 1 between two paints (the next phase starts its entrance): give back what only the slide hid
      for (const el of els) if (this.slideHidden.delete(el)) el.style.display = "";
      if (k !== here) { for (const el of this.slideShown.get(k) ?? []) el.style.display = ""; }
      else this.slideShown.set(k, els.filter((el) => el.style.display !== "none"));
      // the channel panel is restaged hard-left with the server table: it slides in from the left
      // and back out to the left, so its x offset runs negative (every other phase keeps +offset).
      // the lobby and room panels, like the channel panel, enter sliding left -> right and leave right -> left (offset negative, x axis)
      const fromLeft = k === "lobby" || k === "room";
      const d = k === "channels" ? -s.x : fromLeft ? -(g.axis === "x" ? s.x : s.y) : g.axis === "x" ? s.x : s.y;
      const axis = fromLeft ? "x" : g.axis;
      // the COD layout scale (novaSkin.ts codTransform) rides along with the slide offset: a scaled
      // rail window keeps its scale while it slides in/out instead of jumping to full size mid-animation
      for (const el of els) { const tr = codTransform(el.dataset.name ?? "", axis, d); if (el.style.transform !== tr) el.style.transform = tr; }
    }
    if (this.slideLoop) return;
    this.slideLoop = true;
    // a phase takes no notify while disabled (from its exit start to its entrance end), a hidden root none either
    const block = (e: Event) => {
      for (const k of Object.keys(CROSS_SLIDE_WINDOWS) as (CrossPhase | CrossStep)[]) {
        if (!fx.input(k) && this.slideWindows(k).some((el) => el.contains(e.target as Node))) { e.stopPropagation(); e.preventDefault(); return; }
      }
    };
    for (const ev of ["pointerdown", "pointerup", "click", "dblclick", "wheel"]) this.stage.el.addEventListener(ev, block, { capture: true });
    let last = performance.now();
    const step = (now: number) => {
      fx.frame((now - last) / 1000, this.stage.el.clientWidth || 1024, this.stage.el.clientHeight || 768);
      last = now;
      this.applySlides();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** CPopupBase::OnOpenPopup 0x870ae0: PlaySound(2) UI_PopUp_Open when it was disabled; OnClosePopup 0x870b30: PlaySound(3)
   * UI_PopUp_Close when it was enabled. No slide or fade: SetEnable(1 / 0) at once. CMessageBox (0x753000..) plays nothing. */
  private popupSounds(): void {
    for (const n of ["lbJoinWin", "RandomMapWin", "shopBuyPopup", "UserInfoPopup"]) {
      const el = this.stage.design.querySelector<HTMLElement>(`[data-name="${n}"]`), on = !!el && el.style.display !== "none";
      if (on === this.popupsOpen.has(n)) continue;
      if (on) this.popupsOpen.add(n); else this.popupsOpen.delete(n);
      playUiSound(on ? UI_POPUP_OPEN : UI_POPUP_CLOSE);
    }
  }

  /** mbExp / mbExpText / mbExpGage (expBar, 0x81cdc0); null = no player yet (all blank) */
  private paintExp(exp: number | null, rank: number): void {
    const gui = this.gui!, e = exp === null ? null : expBar(exp, rank);
    gui.setText("mbExp", !e ? "" : rank >= 51 ? `${this.str("STR_TBL_GUI_ETC_CUMULATIVE_EXP", "Total EXP:")}${exp}` : e.text);
    gui.setText("mbExpText", e?.note ? this.str(...e.note) : "");
    gui.show("mbExpBar", !!e && !e.note);
    const pieces = Array.from(gui.get("mbExpGage")?.el.children ?? []).filter((c) => !c.classList.contains("op-text")) as HTMLElement[];
    pieces.forEach((p, i) => (p.style.display = e && i < e.shapes ? "" : "none"));
    // custom DOM fill (the pack gage pieces are atlas crops): width = the exp percentage, same
    // 0..100 the mbExp text shows, so the bar fills exactly as much as the player's current exp
    const fill = gui.get("mbExpBar")?.el.querySelector<HTMLElement>("[data-mb-exp-fill]");
    if (fill) {
      const pct = !e || e.note ? 0 : Math.max(0, Math.min(100, e.shapes * 5));
      fill.style.width = `${pct}%`;
    }
    // exp text centred over the bar (mbExpText/mbExp share the bar's column in the pack)
    for (const n of ["mbExpText", "mbExp"]) {
      const t = gui.get(n)?.el.querySelector<HTMLElement>(":scope > .op-text");
      if (t) t.style.textAlign = "center";
    }
  }

  /** mbAnnounce flow (ANNOUNCE_SPEED): the EditBox slides left from the view's right edge until its text is out, then again */
  private startAnnounce(): void {
    const b = this.gui?.get("mbAnnounce");
    if (!b) return;
    let x = this.stage.design.offsetWidth || 1024, text = "", last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000), t = b.el.querySelector<HTMLElement>(":scope > .op-text");
      last = now;
      const view = this.stage.design.offsetWidth || 1024;
      if ((t?.textContent ?? "") !== text) { text = t?.textContent ?? ""; x = view; }
      // text width in design px: the range of the text node over the box's on-screen scale
      const r = document.createRange();
      if (t) r.selectNodeContents(t);
      const k = b.el.getBoundingClientRect().width / b.node.w || 1, w = t ? r.getBoundingClientRect().width / k : 0;
      x -= dt * ANNOUNCE_SPEED;
      if (x < -w) x = view;
      b.el.style.left = `${x}px`;
      // marquee clip at the NOTICE chip's vertical border: the sliding text is cut exactly when
      // its right (leading) edge reaches that border — nothing is drawn left of it, not even a
      // glyph tail. The text paints from the element's left edge (x) to x + w (width in the same
      // design px the range measured), so the left inset is chipEdge - x while the text still
      // crosses the border, and once x + w <= chipEdge the text has fully passed: hide it whole
      // and wrap back to the right edge. Chip width: text "NOTICE" at 9px/800 with 2px tracking is
      // ~48px + padding 18/14 + the 1px right border = ~81 design px; measured live from the chip
      // element so the cut always lands on its border, whatever the stage scale.
      const bar = this.gui?.get("mbAnnounceBar")?.el;
      const chipEl = bar?.querySelector<HTMLElement>("[data-skin-plate]:not(:first-child)");
      let chipEdge = 81;
      if (bar && chipEl) {
        const barRect = bar.getBoundingClientRect(), chipRect = chipEl.getBoundingClientRect();
        const scale = barRect.width / 1024 || 1;
        chipEdge = (chipRect.right - barRect.left) / scale;
      }
      const passed = x + w <= chipEdge;
      b.el.style.clipPath = passed ? "inset(0 100% 0 0)" : `inset(0 0 0 ${Math.max(0, chipEdge - x)}px)`;
      if (passed) x = view;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }


  /** moves a highlight bar to `top` (design px inside its parent), hidden on null */
  private place(name: string, top: number | null): void {
    const b = this.gui?.get(name);
    if (!b) return;
    b.el.style.display = top === null ? "none" : "";
    if (top !== null) b.el.style.top = `${top}px`;
  }

  /** One header caption as a space-between flex row: title far left, [server - channel] far right. Geometry
   *  only (box + the hidden source box); the two items are built and filled by syncHeaderRow on every paint.
   *  Idempotent per caption: the headRow marker guards a second skin pass. */
  private headerRow(capName: string): void {
    const gui = this.gui;
    if (!gui) return;
    const cap = gui.get(capName), srv = gui.get("lbRoomServerInfo");
    const win = gui.get(capName === "rrRoomCaption" ? "rrRoomWin" : "lbRoomWin");
    if (!cap || !win || cap.el.dataset.headRow) return;
    cap.el.dataset.headRow = "1";
    cap.node.x = 9; cap.node.w = Math.max(60, win.node.w - 18);
    cap.el.style.left = "9px"; cap.el.style.width = `${cap.node.w}px`;
    cap.el.style.margin = "0"; cap.el.style.padding = "0";
    // the source box itself must not render: hidden whole (its text is only the paint's source, mirrored
    // into the header row) — left visible it draws [server - channel] at x=25, on top of the title
    if (srv) srv.el.style.display = "none";
  }

  /** Rebuilds one header caption's two flex items from scratch — layoutText overwrites the caption .op-text's
   *  textContent whenever the caption is laid out again (it detects "not ours any more" via textContent !==
   *  dataset.laid, which wrapped child spans always trip), so a one-time wrap in the skin pass — or only
   *  mirroring into existing items — loses the spans on the very next caption layout. Sources: the caption's
   *  own paint string (dataset.raw) and lbRoomServerInfo's text; that source box stays display:none.
   *  No-op until the caption has its .op-text (the first setText creates it for captions without pack text). */
  private syncHeaderRow(capName: string): void {
    const gui = this.gui;
    if (!gui) return;
    const capTxt = gui.get(capName)?.el.querySelector<HTMLElement>(":scope > .op-text");
    const srvTxt = gui.get("lbRoomServerInfo")?.el.querySelector<HTMLElement>(":scope > .op-text");
    if (!capTxt || !srvTxt) return;
    capTxt.classList.add("lb-head-row");
    const leftText = capTxt.dataset.raw ?? capTxt.textContent ?? "";
    const srvText = srvTxt.textContent ?? "";
    capTxt.textContent = "";
    const left = document.createElement("span");
    left.dataset.capItem = "";
    left.textContent = leftText;
    const right = document.createElement("span");
    right.dataset.srvItem = "";
    right.textContent = srvText;
    capTxt.appendChild(left);
    capTxt.appendChild(right);
  }

  /** both space-between headers: the lobby's [Room List] and the room's [room number + name] — paintLobby /
   *  paintRoom call this right after their setText */
  private syncRoomHeader(): void {
    this.syncHeaderRow("lbRoomWinCaption");
    this.syncHeaderRow("rrRoomCaption");
  }

  private paintLobby(): void {
    const gui = this.gui!, c = this.ctl, rooms = this.rooms();
    this.roomTop = Math.max(0, Math.min(this.roomTop, rooms.length - ROOM_ROWS));
    gui.setText("lbRoomServerInfo", c.chrome().serverLabel);
    this.syncRoomHeader();
    for (let i = 0; i < ROOM_ROWS; i++) {
      const r = rooms[this.roomTop + i], k = i + 1, waiting = r?.state === 1;
      gui.setText(`lbSlotIdx${k}`, r ? pad3(r.roomId + 1) : "");
      gui.setText(`lbSlotMode${k}`, r ? this.listMode(r.rule, r.stage, r.roomType) : "");
      gui.setText(`lbSlotMap${k}`, r ? stageName(r.mapId) : "");
      gui.setText(`lbSlotTitle${k}`, r?.name ?? ""); // exe: SetTextEllipsis (row member +0x118, 0x835d5f), see i3Gui owner
      gui.setText(`lbSlotState${k}`, r ? this.str(waiting ? "STBL_IDX_ROOM_STATE_WAIT" : "STBL_IDX_ROOM_STATE_PLAY", waiting ? "On hold" : "Playing").replace(/\s*\n\s*/g, " ") : "");
      gui.setColor(`lbSlotState${k}`, waiting ? "#c9ced6" : "#ffd24a");
      gui.setText(`lbSlotPerson${k}`, r ? `${r.players}/${r.slots}` : "");
      gui.show(`lbKey${k}`, !!r && (r.flag & STAGE_PASSWORD) !== 0);
      gui.show(`lbPing${k}`, !!r);
      if (r) gui.setState(`lbPing${k}`, Math.max(0, Math.min(4, r.ping - 1)));
    }
    const sel = c.roomSel - this.roomTop;
    this.place("lbSelect", c.roomSel >= 0 && sel >= 0 && sel < ROOM_ROWS && rooms[c.roomSel] ? sel * ROOM_ROW_H : null);
    this.place("lbFocus", this.roomHover >= 0 && this.roomHover < ROOM_ROWS && rooms[this.roomTop + this.roomHover] ? this.roomHover * ROOM_ROW_H : null);
    // info of the picked room: CPhaseLobby 0x836850 (0x834450 clears every value and hides the window with none picked).
    // Map / mode / state / weapons come from the room list (2588), the rest from GET_ROOMINFOADD (REQ 0xc0f `D room` sent at
    // 0x5927bd, ACK 0xc10 read whole into context+0x47550 at 0x999078 -> event 0x206); here 2567 / 2568 of the 2017 server.
    const r = rooms[c.roomSel];
    // 0x8369c6 SetMapShape(lbImageDummy, stage) + mode tag (special byte 6 = AI training)
    this.mapImage("lbImageDummy", r ? r.mapId : null, modeTag(!!r && [2, 4, 6].includes(r.stage), r?.roomType ?? 4));
    // mode of the room for the clock / round / win lines: roomType / 4 (crossMap.ts infoMode, 0x6e0730)
    this.requestRoomAdd(r?.roomId ?? -1);
    const a = r && this.roomAdd?.roomId === r.roomId ? this.roomAdd : null;
    const yesNo = (on: boolean) => on ? this.str("STR_TBL_GUI_LOBBY_LIMIT_TEXT", "Activated") : this.str("STR_TBL_GUI_LOBBY_NONE_TEXT", "No");
    // 0x836f9b: row state byte +0x1f == 0 (READY, wire state 1) -> WAIT_STATE. Else 0x836fd3: clock "%02d:%02d" (add block +0x23,
    // 0x836ff9) in, else CURRENT_ROUND_COUNT (round byte +0x22, 0x83703f)
    const mode = infoMode(r?.roomType ?? 0), rounds = ROUND_WIN_MODES.includes(mode);
    const state = !r ? "" : r.state === 1 ? this.str("STR_TBL_GUI_LOBBY_WAIT_STATE_TEXT", "Wait...")
      : !a ? "" : CLOCK_MODES.includes(mode) ? `${String(Math.floor(a.battleTime / 60)).padStart(2, "0")}:${String(a.battleTime % 60).padStart(2, "0")}`
      : this.str("STR_TBL_GUI_LOBBY_CURRENT_ROUND_COUNT", "%d Round").replace("%d", String(a.round));
    // 0x8371b5: watch bits 1|2|4|8 all on -> OBSERVER1 (all), any of 1..0x10 -> OBSERVER2, none -> OBSERVER3
    const w = a?.watchRuleFlag ?? 0;
    const observer = (w & 0xf) === 0xf ? this.str("STR_TBL_GUI_LOBBY_ROOMINFO_OBSERVER1", "Use all")
      : w & 0x1f ? this.str("STR_TBL_GUI_LOBBY_ROOMINFO_OBSERVER2", "Use") : this.str("STR_TBL_GUI_LOBBY_ROOMINFO_OBSERVER3", "Do not use");
    // 0x8372f1: balance 1 -> PERSON, 2 -> SKILLED, else NONE
    const balance = a?.balanceType === 1 ? this.str("STR_TBL_GUI_READY_TEAM_BALANCE_PERSON", "Qty")
      : a?.balanceType === 2 ? this.str("STR_TBL_GUI_READY_TEAM_BALANCE_SKILLED", "Rank") : this.str("STR_TBL_GUI_LOBBY_NONE_TEXT", "No");
    const info: [string, string][] = [
      ["lbMapValue", r ? stageName(r.mapId) : ""],
      ["lbModeValue", r ? modeLabel(r.rule, r.stage, r.roomType) : ""],
      ["lbStateValue", state],
      // 0x8370fe: byte +0x23 of the room's LIST row (0x599f50 entry, not the add block) == 0x0f -> NONE, else LIMIT. 0x0f = the four
      // slot bits of weaponsFlag (grenade 1 / melee 2 / secondary 4 / primary 8), so the test is its low nibble. The row byte is
      // fed by weaponsFlag (H, wire offset 58 of the 246-byte RoomInfo block) [INFERIDO: the exe's row builder not decoded]
      ["lbWeaponLimitValue", r ? yesNo((r.weaponsFlag & 0xf) !== 0xf) : ""],
      // 0x836df2: win condition (kills / rounds of the low killTime nibble) + " /" + time of the high nibble
      ["lbTypeValue", a ? conditionText(a.killTime, rounds) : ""],
      ["lbJoinLimitValue", a ? yesNo(a.limit !== 0) : ""], // 0x837090: +0x25 limit
      ["lbObserverLimitValue", a ? observer : ""],
      ["lbTeamBalanceValue", a ? balance : ""],
    ];
    for (const [n, v] of info) gui.setText(n, v);
    gui.setText("lbHostValue", a?.leaderName ?? ""); // exe: SetTextEllipsis(host nick) at 0x836f92
    // lobby players: nick + rank icon (_SetUserInfoListSlot 0x834c00: SetRankImage(lbUserListSlotRank, rank byte +0x19))
    // and the nick in its colour (0x834eb1: 0x4ad850(lbUserListSlotNick, nick +0x1b, nick colour +0x3c) = SetText + SetTextColor(table 0xb210a4))
    const users = c.session?.lobby.playerList() ?? [];
    this.userTop = Math.max(0, Math.min(this.userTop, users.length - USER_ROWS));
    for (let i = 0; i < USER_ROWS; i++) {
      const u = users[this.userTop + i];
      gui.setText(`lbUserListSlotNick${i + 1}`, u?.nickname ?? "");
      gui.setColor(`lbUserListSlotNick${i + 1}`, `rgb(${(NICK_COLORS[u?.nickColor ?? 0] ?? NICK_COLORS[0]).join(",")})`);
      this.rankIcon(`lbUserListSlotRank${i + 1}`, u ? u.rank : null);
      paintMark(gui, `lbUserListClanMark${i + 1}`, u ? u.clanLogo : null);
      setNationFlag(gui, `lbUserListSlotNation${i + 1}`, u ? u.country ?? "" : null);
    }
    // Buscar hit (community.ts findFriend, exe 0x885b70): the picked row's band (lbUserListSlotSelect) over its slot, if on screen
    const pick = users.findIndex((u) => u.nickname === c.lobbyPick), row = pick - this.userTop;
    const band = gui.get("lbUserListSlotSelect");
    if (band) band.el.style.top = `${band.node.y + row * USER_ROW_H}px`;
    gui.show("lbUserListSlotSelect", row >= 0 && row < USER_ROWS);
  }

  /** Modo column text of the room list (LIST_MODE); a mode the table lacks keeps the web label */
  private listMode(rule: number, stage: number, roomType: number): string {
    const m = ROOM_MODES.find((x) => x.rule === rule && x.stage === stage && x.roomType === roomType) ?? ROOM_MODES.find((x) => x.rule === rule && x.stage === stage);
    const k = m && LIST_MODE[m.text];
    return k ? this.str(...k) : modeLabel(rule, stage, roomType);
  }

  /** One GET_ROOMINFOADD at a time: the ACK carries no room id, so a newer pick waits for the answer in flight. */
  private requestRoomAdd(roomId: number): void {
    const g = this.ctl.game;
    if (roomId < 0) this.roomAddFor = -1;
    if (roomId < 0 || !g || this.roomAddPending || this.roomAddFor === roomId) return;
    this.roomAddFor = roomId;
    this.roomAddPending = true;
    void g.getRoomInfoAdd(roomId).then((a) => {
      this.roomAddPending = false;
      this.roomAdd = a;
      this.paint();
    });
  }

  /**
   * Map box `box` (lbImageDummy / rrImageDummy / rrCreateImageDummy): the map picture of SetMapShape 0x7a73a0 (see MAP_SHAPE;
   * no Stage.pef entry hides the box, 0x7a74b6) under the mode tag `${box}2` (shape `tag`, see modeTag).
   */
  private mapImage(box: string, mapId: number | "random" | null, tag: number): void {
    const gui = this.gui!, b = gui.get(box);
    if (!b) return;
    const e = typeof mapId === "number" ? mapIndexEntry(mapFromRoomMapId(mapId)) : undefined;
    const idx = mapId === "random" ? MAP_SHAPE.random : e && e.mapId === mapId ? STAGE_SHAPE[e.pack.toLowerCase()] ?? -1 : -1;
    gui.show(box, idx >= 0);
    if (idx < 0) return;
    const q = Math.floor(idx / MAP_SHAPE.perTex), rest = idx % MAP_SHAPE.perTex;
    const [tex, cell] = q > 0 && rest !== 0 ? [q + 1, rest - 1] : [1, idx];
    const u = (cell % MAP_SHAPE.cols) * (MAP_SHAPE.w + 1) + 1, v = Math.floor(cell / MAP_SHAPE.cols) * (MAP_SHAPE.h + 1) + 1;
    const key = `${tex}:${u}:${v}`, old = this.mapSprites.get(box);
    if (old?.key !== key) {
      old?.el.remove();
      const el = gui.sprite(b.el, [MAP_SHAPE.atlas(tex), 0, 0, u, v, MAP_SHAPE.w, MAP_SHAPE.h, MAP_SHAPE.w, MAP_SHAPE.h]);
      b.el.prepend(el); // under the tags (children of the box)
      this.mapSprites.set(box, { key, el });
    }
    gui.setState(`${box}2`, tag);
  }

  /** a Rank static (SetRankImage 0x801aa0): cell `rank` of interface_level_icon, hidden on null */
  private rankIcon(name: string, rank: number | null): void {
    const gui = this.gui!;
    gui.show(name, rank !== null);
    if (rank !== null) paintShapeIndex(gui, name, rank, LEVEL_ICON.cell, LEVEL_ICON.tex);
  }

  private paintChat(p: "lb" | "rr"): void {
    const gui = this.gui!, c = this.ctl, rows = c.chatRows(), n = this.chatLines(p);
    this.chatBack = Math.max(0, Math.min(this.chatBack, rows.length - n));
    const end = rows.length - this.chatBack;
    const shown = rows.slice(Math.max(0, end - n), end);
    this.lines(`${p}TextBox`, shown.map((r) => ({ text: r.text, color: `rgb(${r.color[0]},${r.color[1]},${r.color[2]})` })), false, true);
    const tabs: Record<string, string> = CHAT_TAB[p];
    for (let k = 1; k <= 4; k++) {
      const on = !!tabs[k] && c.chatTab === tabs[k];
      const b = gui.get(`${p}ChatTab${k}`);
      if (!b) continue;
      // skinned lobby tabs carry no state sprites any more: their selected look is the .on class;
      // the ready-room tabs keep the pack art and its states
      if (b.el.dataset.skinTab) b.el.classList.toggle("on", on);
      else gui.setState(`${p}ChatTab${k}`, on ? 1 : 0);
    }
  }

  private paintCreate(): void {
    const gui = this.gui!, cr = this.ctl.create;
    if (!cr) this.mapPopup = false;
    gui.show("rrCreateMapPopup", this.mapPopup);
    if (!cr) { this.wasCreate = false; gui.hide("RandomMapWin"); return; }
    if (this.mapPopup) {
      const n = cr.maps.length, v = this.mapRows.length, max = Math.max(0, n - v);
      this.mapTop = Math.max(0, Math.min(this.mapTop, max));
      this.fillRows(this.mapRows, cr.maps.map((m) => m.name), this.mapTop, cr.maps.findIndex((m) => m.mapId === cr.map?.mapId));
      const pieces = Array.from(gui.get("rrCreateMapPopup")!.el.children) as HTMLElement[], thumb = pieces[12];
      if (thumb) {
        thumb.style.display = max > 0 ? "" : "none";
        thumb.style.top = `${MAP_POPUP_THUMB.y0 + (MAP_POPUP_THUMB.y1 - MAP_POPUP_THUMB.y0) * (max ? this.mapTop / max : 0)}px`;
      }
    }
    if (!this.wasCreate) {
      this.wasCreate = true;
      if (this.inputs.title) this.inputs.title.value = cr.name;
      if (this.inputs.pwd) this.inputs.pwd.value = cr.password;
      this.inputs.title?.focus();
    }
    const md = ROOM_MODES[cr.mode], kt = cr.killTime, w = cr.weapons;
    if (this.inputs.pwd) this.inputs.pwd.disabled = !cr.passwordOn;
    gui.paintCheck("lbPasswordCheck", cr.passwordOn);
    gui.setText("rrCreateModeValue", modeText(md));
    gui.setText("rrCreateTypeValue", md.rounds ? roundsText(kt) : killsText(kt));
    gui.setText("rrCreateTimeValue", timeText(kt));
    gui.setText("rrCreateMap", cr.map?.name ?? "");
    // while the random map is on the map combo is hidden (0x8387c6)
    gui.paintCheck("rrCheckRandomMap", cr.randomMap);
    gui.show("rrCreateMapCombo", !cr.randomMap);
    // CSS checkboxes are locked (".lb-check-off": no pointer, dimmed) where the exe locks them:
    // special-weapon modes lock every weapon box (the lock icons show it), AI rooms lock the balance
    // trio and the random-map box — the controller ignores those hits, the look now matches.
    const cssOff = (name: string, off: boolean) => gui.get(name)?.el.classList.toggle("lb-check-off", off);
    for (const n of ["rrCreateLimitPrimary", "rrCreateLimitSecondary", "rrCreateLimitThrow", "rrCreateLimitRPG7"]) cssOff(n, !!md.special || cr.busy);
    cssOff("rrCreateLimitMelee", true);
    cssOff("rrCheckRandomMap", !!md.ai || cr.busy);
    for (const n of ["rrCreateTeamBalanceNo", "rrCreateTeamBalanceYes", "rrCreateTeamBalanceYes2"]) cssOff(n, !!md.ai || cr.busy);
    for (const n of ["rrCreateLimitJoinYes", "rrCreateLimitJoinNo", "rrObserver1PV_Only", "rrObserver3PV_Free", "rrObserver1PV_Free", "rrObserverEnemy_Free", "rrObserverEnemyHP_Free", "lbPasswordCheck"]) cssOff(n, cr.busy);
    // RandomMapWin (OnOpenPopup 0x8b11d0): MapCheck i + MapName i (stage name) for the mode's maps, the rest hidden
    const rm = cr.rm;
    gui.show("RandomMapWin", !!rm);
    gui.show("CheckCountWin", !!rm?.warn);
    for (let i = 0; i < RANDOM_MAP_ROWS; i++) {
      const m = rm ? cr.maps[i] : undefined;
      gui.show(`MapCheck${i}`, !!m);
      if (!m) continue;
      gui.setText(`MapName${i}`, m.name);
      gui.paintCheck(`MapCheck${i}`, rm!.picked.includes(m.mapId));
    }
    // 0x838740: rrCheckRandomMap on -> random cell (0x5230e0), else SetMapShape(rrCreateImageDummy, stage) at 0x838826
    this.mapImage("rrCreateImageDummy", cr.randomMap ? "random" : cr.map?.mapId ?? null, modeTag(!!md.ai, md.roomType));
    const checks: [string, boolean][] = [
      ["rrCreateLimitPrimary", w.primary], ["rrCreateLimitSecondary", w.secondary], ["rrCreateLimitMelee", true], ["rrCreateLimitThrow", w.throw], ["rrCreateLimitRPG7", w.rpg7],
      ["rrObserver1PV_Only", (cr.watch & WATCH.FIRST_ONLY) !== 0], ["rrObserver3PV_Free", (cr.watch & WATCH.THIRD) !== 0], ["rrObserver1PV_Free", (cr.watch & WATCH.ON) !== 0],
      ["rrObserverEnemy_Free", (cr.watch & WATCH.ENEMY) !== 0], ["rrObserverEnemyHP_Free", (cr.watch & WATCH.ENEMY_HP) !== 0],
      ["rrCreateLimitJoinYes", cr.limitEnter], ["rrCreateLimitJoinNo", !cr.limitEnter],
      ["rrCreateTeamBalanceNo", cr.balance === 0], ["rrCreateTeamBalanceYes", cr.balance === 2], ["rrCreateTeamBalanceYes2", cr.balance === 1],
    ];
    for (const [n, on] of checks) gui.paintCheck(n, on);
    for (const n of ["Primary", "Secondary", "Melee", "Throw", "RPG7"]) gui.show(`rrCreateLimit${n}_Lock`, !!md.special || n === "Melee");
    // 3PV free cannot be ticked while 1PV-only is on (controller guard): show it locked, like the exe:
    // ObsTPS_2 clears and locks "3ª pessoa livre" (SetLockObserver3PV).
    cssOff("rrObserver3PV_Free", cr.busy || (cr.watch & WATCH.FIRST_ONLY) !== 0);
  }

  /** rrAdvencedWin checkboxes from the owner's copy; the weapon boxes and their locks (rrLimit*Lock) follow the mode */
  private paintAdv(): void {
    const gui = this.gui!, a = this.adv!, info = this.ctl.roomScreen?.room?.room, w = a.weapons;
    const locked = !info || !!ROOM_MODES[modeIndex(info.stage, info.roomType, info.rule)]?.special;
    const checks: [string, boolean][] = [
      ["rrLimitPrimary", w.primary], ["rrLimitSecondary", w.secondary], ["rrLimitMelee", true], ["rrLimitThrow", w.throw], ["rrLimitRPG7", w.rpg7],
      ["rrLimitJoinYes", a.limit], ["rrLimitJoinNo", !a.limit],
      ["rrTeamBalanceNo", a.balance === 0], ["rrTeamBalanceYes2", a.balance === 1], ["rrTeamBalanceYes", a.balance === 2],
      ["rrReadyObserver1PV_Only", (a.watch & WATCH.FIRST_ONLY) !== 0], ["rrReadyObserver3PV_Free", (a.watch & WATCH.THIRD) !== 0],
      ["rrReadyObserver1PV_Free", (a.watch & WATCH.ON) !== 0], ["rrReadyObserverEnemy_Free", (a.watch & WATCH.ENEMY) !== 0],
      ["rrReadyObserverEnemyHP_Free", (a.watch & WATCH.ENEMY_HP) !== 0],
    ];
    for (const [n, on] of checks) gui.paintCheck(n, on);
    for (const n of ["Primary", "Secondary", "Melee", "Throw", "RPG7"]) gui.show(`rrLimit${n}Lock`, locked || n === "Melee");
  }

  /** rrInviteWin rows: the lobby users [RECRIADO: first 8 of the lobby list; the exe takes 8 of the channel's waiting players at random, C# PROTOCOL_ROOM_INVITE_LOBBY_USER_LIST_ACK] */
  private paintInv(): void {
    const gui = this.gui!, inv = this.inv!;
    for (let i = 0; i < INVITE_ROWS; i++) {
      const u = inv.rows[i], n = i + 1;
      gui.show(`rrInviteCheck${n}`, !!u);
      gui.paintCheck(`rrInviteCheck${n}`, !!inv.picks[i]);
      gui.show(`rrInviteNickname${n}`, !!u);
      gui.setText(`rrInviteNickname${n}`, u?.nickname ?? "");
      this.rankIcon(`rrInviteRank${n}`, u ? u.rank : null);
      gui.show(`rrInviteRank_Beginner${n}`, false);
    }
  }

  /** rrCardComplateWin / rrFinalComplateWin / rrFinalComplateExWin of the room; the reward icons and badges are not drawn yet */
  private paintRoomDone(page: Page): void {
    const gui = this.gui!, s = page === "room" ? this.roomDone : null;
    gui.show("rrCardComplateWin", !!s && s.step === "card");
    gui.show("rrFinalComplateWin", !!s && s.step === "final");
    gui.show("rrFinalComplateExWin", !!s && s.step === "ex");
    // rrFinalComplatePrizeWin has no path here yet (its Confirmar opens the reward popup, not decoded): kept hidden, it was on top of every page
    gui.show("rrFinalComplatePrizeWin", false);
    if (!s) return;
    gui.setText("rrCardComplateExp", s.done.exp);
    gui.setText("rrCardComplatePoint", s.done.point);
    // the reward item of the set (the first of the set's items, as prCardComplateDummy does): the Final / Ex prize frames
    const item = s.done.items[0] ?? 0;
    setIcon(gui, "rrFinalComplateDummy", item);
    setIcon(gui, "rrFinalComplateExWeaponDummy", item);
  }

  private paintRoom(): void {
    const gui = this.gui!, c = this.ctl, rs = c.roomScreen, r = rs?.room, info = r?.room;
    if (!r) return;
    gui.setText("rrRoomCaption", info ? `${pad3(info.roomId + 1)}  ${info.name}` : "");
    this.syncRoomHeader();
    gui.show("rrKey", ((info?.opts?.flag ?? 0) & STAGE_PASSWORD) !== 0);
    // GM observer: chkObserver (id 1247, notify 0x7c43dc) + editObserver STR_TBL_GUI_OBSERVER (0x7d2d15); the web shows it to a GM who
    // is not the leader, as the 2017 CkGMObserver, and READY then goes out with mode 2 (controller) [INFERIDO: the exe's show rule]
    const gmBox = c.gmObserverBox, obs = gui.get("chkObserver");
    if (obs && !obs.el.dataset.wired) { obs.el.dataset.wired = "1"; obs.el.style.cursor = "pointer"; obs.el.addEventListener("click", (e) => { e.stopPropagation(); this.ctl.click("hit", "gmobs"); }); }
    gui.show("chkObserver", gmBox.can);
    gui.show("editObserver", gmBox.can);
    if (gmBox.can) gui.paintCheck("chkObserver", gmBox.on);
    // 0x7cd74a SetMapShape(rrImageDummy, stage) + mode tag (0x4c29b0 AI training room -> 4)
    // (0x7cd757: CheckRandomMap on -> the random cell, as the create window)
    const randomOn = ((info?.opts?.flag ?? 0) & STAGE_RANDOM_MAP) !== 0 && !r.isBotRoom;
    this.mapImage("rrImageDummy", randomOn ? "random" : info?.mapId ?? null, modeTag(r.isBotRoom, info?.roomType ?? 4));
    const slotCount = info?.slotCount ?? 16, myRank = c.chrome().rank;
    // your own seat record never crosses the wire on ROOM_CREATE (roomClient create() builds it locally), so your flag
    // comes from the lobby list (2588), which carries your country like everyone else's
    const myCountry = c.session?.lobby.playerList().find((u) => u.nickname === c.chrome().nickname)?.country ?? "";
    // the picked slot (ev0 0x7ca810 moves rrRedSelect / rrBlueSelect and hides the other team's): the inspected player, else mine
    const picked = c.inspect?.slot ?? r.mySlot;
    for (const [t, team] of [[0, "Red"], [1, "Blue"]] as const) {
      for (let i = 0; i < TEAM_ROWS; i++) {
        const slot = t + i * 2, x = r.slots[slot], k = i + 1, open = slot < slotCount && x?.state !== 1; // 1 = closed by the leader (3604)
        const used = !!x && (x.state >= WIRE_SLOT.SHOP || !!x.nick);
        gui.show(`rr${team}Open${k}`, open);
        gui.show(`rr${team}Close${k}`, !open);
        gui.setText(`rr${team}Nickname${k}`, used ? x!.nick || `slot ${slot + 1}` : "");
        // 0x7cf1d7: SetTextColor(nick colour table 0xb210a4[nick colour]) = the 2017 table (battleChatModel NICK_COLORS)
        gui.setColor(`rr${team}Nickname${k}`, `rgb(${(NICK_COLORS[x?.nickColor ?? 0] ?? NICK_COLORS[0]).join(",")})`);
        // 1600205 name-card outline [INFERIDO: drawn on the room list nick; the exe's outline draw (sub_9BFA00) is not traced]
        const border = x?.nickBorderColor ?? 0;
        gui.setOutline(`rr${team}Nickname${k}`, border > 0 && NICK_COLORS[border] ? `rgb(${NICK_COLORS[border].join(",")})` : null);
        const badge = used ? slotState(x!.state) : -1;
        gui.show(`rr${team}State${k}`, badge >= 0);
        if (badge >= 0) gui.setState(`rr${team}State${k}`, badge);
        // SetRankImage of %sRank%d (the controller's own slot reads the profile rank, as the 2017 room list)
        this.rankIcon(`rr${team}Rank${k}`, used ? (slot === r.mySlot && myRank ? myRank : x!.rank) : null);
        // emblem of the slot's clan (_SetClanInfoInSlot); 0xFFFFFFFF / no clan hides it
        paintMark(gui, `rr${team}ClanMark${k}`, used ? this.slotClan(slot).logo : null);
        // flag of the country the server resolved from the player's IP (roomPackets playerSlotFields -> SlotInfo.country):
        // the row's far left (layoutTeamRows); null = an empty / closed seat, "" = an unknown country (gray "?" flag)
        setNationFlag(gui, `rr${team}Nation${k}`, used ? (slot === r.mySlot && myCountry ? myCountry : x!.country ?? "") : null);
        // PC-cafe icon by the record's cafe byte (switch 0x7d05a0)
        const pc = used ? PC_CAFE_SHAPE[x!.cafe ?? 0] : undefined;
        gui.show(`rr${team}Pc${k}`, pc !== undefined);
        if (pc !== undefined) gui.setState(`rr${team}Pc${k}`, pc);
      }
      const sel = picked % 2 === t ? Math.floor(picked / 2) : -1;
      this.place(`rr${team}Select`, sel >= 0 && sel < TEAM_ROWS ? TEAM_ROW_Y + sel * TEAM_ROW_H : null);
      const h = this.teamHover.team === t ? this.teamHover.row : -1;
      this.place(`rr${team}Focus`, h >= 0 ? TEAM_ROW_Y + h * TEAM_ROW_H : null);
    }
    this.paintRecord();
    const ready = r.slots[r.mySlot]?.state === WIRE_READY, counting = !!rs?.countdown.running;
    gui.show("rrStart", r.isLeader && !counting);
    gui.show("rrCancelStart", r.isLeader && counting);
    gui.show("rrReady", !r.isLeader && !ready);
    gui.show("rrCancelReady", !r.isLeader && ready);
    const rounds = info?.roomType === 8, kt = info?.killTime ?? 0x63;
    if (this.inputs.roomTitle) {
      const inp = this.inputs.roomTitle;
      inp.disabled = !r.isLeader || r.isBotRoom; // 0x7cdefb: input off for a non-leader; training room: title disabled
      if (document.activeElement !== inp && inp.dataset.room !== (info?.name ?? "")) { inp.value = info?.name ?? ""; inp.dataset.room = info?.name ?? ""; }
    }
    if (this.inputs.roomPwd) {
      const inp = this.inputs.roomPwd, shown = ((info?.opts?.flag ?? 0) & STAGE_PASSWORD) !== 0 ? "****" : "";
      inp.disabled = !r.isLeader; // 0x7cdf24 / 0x7ce55e setInputDisable(rrPasswordValue)
      if (document.activeElement !== inp && inp.dataset.room !== shown) { inp.value = shown; inp.dataset.room = shown; }
    }
    gui.setText("rrModeValue", info ? modeLabel(info.rule, info.stage, info.roomType) : "");
    gui.setText("rrTypeValue", rounds ? roundsText(kt) : killsText(kt));
    gui.setText("rrTimeValue", timeText(kt));
    gui.setText("rrMap", info ? stageName(info.mapId) : "");
    gui.paintCheck("CheckRandomMap", randomOn);
    if (!r.isLeader || (info?.state ?? 1) > 1) this.roomMapPopup = false;
    gui.show("rrMapPopup", this.roomMapPopup);
    if (this.roomMapPopup && info) {
      const maps = modeStageChoices(ROOM_MODES[modeIndex(info.stage, info.roomType, info.rule)]), max = Math.max(0, maps.length - this.roomMapRows.length);
      this.roomMapTop = Math.max(0, Math.min(this.roomMapTop, max));
      this.fillRows(this.roomMapRows, maps.map((m) => m.name), this.roomMapTop, maps.findIndex((m) => m.mapId === info.mapId));
      const thumb = (Array.from(gui.get("rrMapPopup")!.el.children) as HTMLElement[])[12];
      if (thumb) {
        thumb.style.display = max > 0 ? "" : "none";
        thumb.style.top = `${ROOM_MAP_POPUP_THUMB.y0 + (ROOM_MAP_POPUP_THUMB.y1 - ROOM_MAP_POPUP_THUMB.y0) * (max ? this.roomMapTop / max : 0)}px`;
      }
    }
    // CPhaseReadyRoom::OnEntranceStart 0x7c7dc0 (training room = byte +0x25 6/8/9, 0x7c7fd2): a training room hides the Mode /
    // Objetivo / Limite de tempo / Opções rows (key + value, their arrows and rrOption are children) and rrInvite / rrSearchHost
    // (0x7c8022, 0x7c8590..0x7c86e2) and moves rrChange to rrSearchHost's x (0x7c88b4); the training rows shown depend on the
    // last option byte +0x28 (0: enemies + difficulty + time, 1: time, 2: none and rrChange hidden) [INFERIDO: 0 for the 2017
    // server's AI room]; a normal room hides every rrTraining* control
    const ai = r.isBotRoom ? r.ai : null;
    gui.show("rrInfoTraining", !!ai);
    // clan match (6930 pairing, clanPairing): the clan band rrClanBattleInfo (CPhaseReadyRoom 0x7d5360, this+0x790) takes the place of
    // the Modo / Objetivo / Tempo / Opções rows: siblings under rrInfo at the same spots in UI_Project_ReadyRoom.json
    const clan = this.clanPairing && !ai;
    gui.show("rrClanBattleInfo", clan);
    for (const n of ["rrModeKey", "rrModeValue", "rrTypeKey", "rrTypeValue", "rrTimeKey", "rrTimeValue", "rrOptionKey"]) gui.show(n, !ai && !clan);
    if (clan) {
      // the two clans: first seat of each team (even slots red, odd blue) with a clan; its emblem and name
      for (const [t, team] of [[0, "Red"], [1, "Blue"]] as const) {
        let c: { clan: string; logo: number | undefined } = { clan: "", logo: undefined };
        for (let s = t; s < slotCount && !c.clan; s += 2) c = this.slotClan(s);
        gui.setText(`rr${team}ClanNameValue`, c.clan);
        paintMark(gui, `rr${team}ClanMarkImage`, c.clan ? c.logo : null);
        gui.setText(`rr${team}TeamNameValue`, ""); // the team's FriendId name is not in the room [INFERIDO]
      }
      gui.setText("rrClanBattleModeValue", info ? modeLabel(info.rule, info.stage, info.roomType) : "");
      gui.setText("rrClanBattleTypeValue", rounds ? roundsText(kt) : killsText(kt));
      gui.setText("rrClanBattleTimeValue", timeText(kt));
    }
    const change = gui.get("rrChange"), host = gui.get("rrSearchHost");
    if (change && host) change.el.style.left = `${ai ? host.node.x : change.node.x}px`;
    if (!ai) this.diffPopup = false;
    gui.show("rrTrainingDifficultyPopup", this.diffPopup);
    if (ai) {
      gui.setText("rrTrainingTimeValue", timeText(kt));
      gui.setText("rrTrainingEnemyValue", String(ai.count));
      const grades = AI_GRADE_KEYS.map((k, i) => this.str(k, `${i + 1}`));
      gui.setText("rrTrainingDifficultyValue", grades[ai.level - 1] ?? "");
      if (this.diffPopup) this.fillRows(this.diffRows, grades, 0, ai.level - 1);
    }
  }

  /**
   * rrRecordWin "< Informações detalhadas >" (CPhaseReadyRoom 0x7ccdb0, every frame): the picked player (ROOM_GET_PLAYERINFO
   * 3597, the controller's inspect), else me (2369 record + my slot). Nick in the nick-colour table, rank icon, then per
   * record (season = the server's season block, total = its basic block):
   *   Record "%d%s %d%s %d%s" (0xbe6e00, sprintf 0x7cd185: no space between a number and its word, String_Brazil has
   *   none either, so "20Rodadas 6Vitórias 11Derrotas" is the exe's) = matches BATTLE_COUNT, wins WIN_COUNT, loses LOSE_COUNT; KillDeath = KILL_DEATH_RATE_MODE1 with
   *   kills / (kills + deaths) * 100 + 0.5 (0x7d9900); KillDeath2 "%d / %d" kills / deaths; Headshot = HEADSHOT_RATE_MODE1 with
   *   headshots * 100 / totalKills + 0.5 (Season/TotalHeadShotPercent 0xa3ec40 / 0xa3ebb0); Disconnect = BATTLE_LEAVE_RATE
   *   with the escapes. Clan: name or NO_JOINING. The rank icon stays at its layout place (the exe recentres rank + nick by
   *   the text width at 0x7ccea6, not ported) and the clan grade text of a clan member is not decoded [INFERIDO: empty].
   */
  /** clan name + emblem of a room slot. The creator's own slot has none until a slot list (3595) arrives: CREATE_ACK carries no
   * slot records and the server sends 3595 after a create only in AI rooms. The own slot then takes the profile's clan, as the
   * client fills its own slot from its own info [INFERIDO]. */
  private slotClan(slot: number): { clan: string; logo: number | undefined } {
    const r = this.ctl.roomScreen?.room, x = r?.slots[slot];
    if (x?.clan || !r || slot !== r.mySlot) return { clan: x?.clan ?? "", logo: x?.clanLogo };
    const p = this.ctl.session?.player.state.profile;
    return p && p.clanId ? { clan: p.clanName, logo: p.clanLogo } : { clan: "", logo: x?.clanLogo };
  }

  private paintRecord(): void {
    const gui = this.gui!, c = this.ctl, r = c.roomScreen?.room;
    if (!r) return;
    const win = gui.get("rrRecordWin");
    if (win) win.el.style.top = `${this.recordShown ? RECORD_COD.shownY : RECORD_COD.foldedY}px`; // COD fold places (novaSkin.ts); RECORD_WIN keeps the exe fold on the 2017 shell
    gui.setText("rrRecordCaption", this.recordShown ? this.str("STR_TBL_GUI_READY_DETAIL_INFO1", "< Detailed information >") : this.str("STR_TBL_GUI_READY_DETAIL_INFO2", "< Detailed information >"));
    const ins = c.inspect, mine = r.slots[r.mySlot], chrome = c.chrome(), my = c.player?.state.record ?? null, myClan = this.slotClan(r.mySlot);
    const who = ins
      ? { nick: ins.nick, rank: ins.rank, color: r.slots[ins.slot]?.nickColor ?? 0, season: ins.season, total: ins.total, clan: ins.clan, logo: this.slotClan(ins.slot).logo }
      : { nick: chrome.nickname, rank: chrome.rank, color: mine?.nickColor ?? 0, season: my?.season, total: my?.total, clan: myClan.clan, logo: myClan.logo };
    gui.setText("rrRecordNickname", who.nick);
    gui.setColor("rrRecordNickname", `rgb(${(NICK_COLORS[who.color] ?? NICK_COLORS[0]).join(",")})`);
    this.rankIcon("rrRecordRank", who.nick ? who.rank : null);
    this.recentreRank();
    const pct = (a: number, b: number) => (b > 0 ? Math.trunc((a * 100) / b + 0.5) : 0);
    for (const [p, rec] of [["rrSeason", who.season], ["rrTotal", who.total]] as const) {
      gui.setText(`${p}Record`, rec ? `${rec.matches}${this.str("STBL_IDX_BATTLE_COUNT", "Rodadas")} ${rec.wins}${this.str("STBL_IDX_BATTLE_WIN_COUNT", "Vitórias")} ${rec.loses}${this.str("STBL_IDX_BATTLE_LOSE_COUNT", "Derrotas")}` : "");
      gui.setText(`${p}KillDeath`, rec ? this.str("STR_TBL_PROFILE_KILL_DEATH_RATE_MODE1", "KILL/DEATH: %d%%").replace("%d", String(pct(rec.kills, rec.kills + rec.deaths))).replace("%%", "%") : "");
      gui.setText(`${p}KillDeath2`, rec ? `${rec.kills} / ${rec.deaths}` : "");
      gui.setText(`${p}Headshot`, rec ? this.str("STR_TBL_PROFILE_HEADSHOT_RATE_MODE1", "HEADSHOT: %d%%").replace("%d", String(pct(rec.headshots, rec.totalKills))).replace("%%", "%") : "");
      gui.setText(`${p}Disconnect`, rec ? this.str("STR_TBL_GUI_READY_BATTLE_LEAVE_RATE", "Withdrawals: %d").replace("%d", String(rec.escapes)) : "");
    }
    const none = this.str("STR_TBL_GUI_READY_NO_JOINING", "Not registered.");
    paintMark(gui, "rrClanMark", who.nick && who.clan ? who.logo : null);
    gui.setText("rrClanNameValue", who.clan || none);
    // 0x7cd4f2: a clan member's name goes through 0x4ad850(rrClanNameValue, clan name +0x48, clan name colour +0x5f); no clan:
    // NO_JOINING in rgb(80, 80, 80) (0x7cd598). Only my own clan colour is known: 3595 slots and 3597 carry none [INFERIDO: white]
    gui.setColor("rrClanNameValue", who.clan ? nickCss(ins ? 0 : c.player?.state.profile?.clanNameColor) : "rgb(80,80,80)");
    gui.setText("rrClanRankValue", who.clan ? "" : none);
    // 0x7cd511: a member's grade in GetColor(14) (0x7913c0 table 0xd894d8: white), no clan NO_JOINING in rgb(80, 80, 80) (0x7cd634)
    gui.setColor("rrClanRankValue", who.clan ? "rgb(255,255,255)" : "rgb(80,80,80)");
  }

  /**
   * 0x7cd068: the rank icon sits left of the centred nickname: x = nick.x + (nick.w - textW) / 2 - icon.w - 8 (8.0 at 0xb29260,
   * GUI scale 1); the nickname itself stays centred in its box.
   */
  private recentreRank(): void {
    const nick = this.gui!.get("rrRecordNickname"), icon = this.gui!.get("rrRecordRank"), t = nick?.el.querySelector<HTMLElement>(":scope > .op-text");
    if (!nick || !icon || !t) return;
    const k = nick.el.getBoundingClientRect().width / nick.node.w;
    if (!k) return;
    const r = document.createRange();
    r.selectNodeContents(t);
    const tw = r.getBoundingClientRect().width / k;
    icon.el.style.left = `${Math.round(nick.node.x + (nick.node.w - tw) / 2 - icon.node.w - 8)}px`;
  }

  private paintPopups(loading: string | null): void {
    const c = this.ctl;
    if (c.pwdPrompt && !this.wasPwd && this.inputs.join) { this.inputs.join.value = c.pwdPrompt.text; this.inputs.join.focus(); }
    this.wasPwd = !!c.pwdPrompt;
    const m = c.msg, text = m?.text ?? loading;
    this.messageBox(text ?? null, !m ? "none" : m.onCancel ? "okCancel" : "ok");
  }

  /**
   * CMessageBox (Create 0x753c90, layout 0x754d80): built in code from Gui/Main/UI_Source01 (main_ui_source01), not a .gui.
   * Inner size W = max(textW + 20, 200), H = max(textH + 10, 35) (0x755501..0x7555c3; textW = widest line, textH = line height x
   * lines, split at); window (W + 52) x (H + 138) centred in the view (0x5224b0). 9-slice: columns u 1 / 28 / 55 (26 px),
   * rows v 84 (58 px) / 143 (26) / 170 (80); centre W x H, top / bottom edges W wide (0x755676..0x7558a1). Separator (158,159)
   * 26 x 2 at (9, yb + 22) W + 34 wide, yb = 58 + H. Caption (0, 0, W + 52, 48) and message (18, 39, W + 16, H + 38): default
   * font 10 pt weight 400, colour table 0 #adadad, no wrap, align (1, 1) (0x75421e) [INFERIDO: the message's align comes from
   * the caller, centre here]. Buttons 60 x 23 from (245,172) / (245,197) / (245,222) / disabled (157,297) 63 x 26, y = yb + 33,
   * cx = 26 + W / 2: OK alone at cx - 30; OK + Cancel at cx - 65 / cx + 5; no buttons (flag 4) while loading. Labels
   * STBL_IDX_BUTTON_OK / CANCEL, caption STBL_IDX_COMMON_MSGBOX_CAPTION.
   */
  private messageBox(text: string | null, buttons: "none" | "ok" | "okCancel"): void {
    const gui = this.gui!, key = text === null ? "" : `${buttons}|${text}`;
    if (key === this.msgKey) return;
    this.msgKey = key;
    gui.get("cxMsgWin")?.el.remove();
    this.msgBackdrop?.remove(); this.msgBackdrop = null;
    if (text === null) return;
    const f = guiFont(10, 400), lines = text.split("\n");
    const tw = Math.max(...lines.map((l) => [...l].reduce((a, ch) => a + f.w(ch), 0))), th = f.lineH * lines.length;
    const W = Math.max(tw + 20, 200), H = Math.max(th + 10, 35), yb = 58 + H, cx = 26 + Math.trunc(W / 2);
    const T = "main_ui_source01", im = (dx: number, dy: number, u: number, v: number, sw: number, sh: number, dw = sw, dh = sh): Img => [T, dx, dy, u, v, sw, sh, dw, dh];
    const txt = { align: [1, 1] as [number, number], color: "#adadad", wrap: 0 };
    const button = (name: string, x: number): GNode => ({
      name, cls: "Button", x, y: yb + 33, w: 60, h: 23,
      images: [im(0, 0, 245, 172, 63, 26, 60, 23), im(0, 0, 245, 197, 63, 26, 60, 23), im(0, 0, 245, 222, 63, 26, 60, 23), im(0, 0, 157, 297, 63, 26, 60, 23)],
    });
    const win: GNode = {
      name: "cxMsgWin", cls: "Static", x: 0, y: 0, w: W + 52, h: H + 138,
      images: [
        im(0, 0, 1, 84, 26, 58), im(26, 0, 28, 84, 26, 58, W, 58), im(26 + W, 0, 55, 84, 26, 58),
        im(0, 58, 1, 143, 26, 26, 26, H), im(26, 58, 28, 143, 26, 26, W, H), im(26 + W, 58, 55, 143, 26, 26, 26, H),
        im(0, yb, 1, 170, 26, 80), im(26, yb, 28, 170, 26, 80, W, 80), im(26 + W, yb, 55, 170, 26, 80),
      ],
      children: [
        { name: "cxMsgSeparate", cls: "Static", x: 9, y: yb + 22, w: W + 34, h: 2, images: [im(0, 0, 158, 159, 26, 2, W + 34, 2)] },
        { name: "cxMsgCaption", cls: "EditBox", tpl: "Null", x: 0, y: 0, w: W + 52, h: 48, txt },
        { name: "cxMsgMessage", cls: "EditBox", tpl: "Null", x: 18, y: 39, w: W + 16, h: H + 38, txt },
        ...(buttons === "none" ? [] : buttons === "ok" ? [button("cxMsgConfirm", cx - 30)] : [button("cxMsgConfirm", cx - 65), button("cxMsgCancel", cx + 5)]),
      ],
    };
    gui.build(win, this.stage.design, Math.trunc((1024 - win.w) / 2), Math.trunc((BAR_TOP + BAR_BOTTOM - win.h) / 2)); // centred between the top and bottom bar
    gui.setText("cxMsgCaption", this.textOf("cxMsgCaption") ?? "");
    gui.setText("cxMsgMessage", text);
    this.skinMessageBox();
    for (const name of ["cxMsgConfirm", "cxMsgCancel"]) {
      if (!gui.get(name)) continue;
      gui.setText(name, this.textOf(name) ?? "");
      const [pl, ctl] = CROSS_CLICK[name], snd = CROSS_SOUND[name];
      gui.button(name, () => { if (snd) playUiSound(snd); this.ctl.click(pl, ctl); });
      this.skinButton(name, false); // same code-drawn button as the lobby's (the pack art of the box buttons is dropped)
      gui.get(name)?.el.querySelector(":scope > .lb-btn-ic")?.remove(); // closing buttons: text only
    }
  }

  /** the notice modal in the lobby's language: dark plate + header bar + hairline separator + readable text, veil behind it */
  private skinMessageBox(): void {
    const gui = this.gui!, win = gui.get("cxMsgWin");
    if (!win) return;
    for (const s of win.shapes) s.style.display = "none";
    win.el.classList.add("lb-skin-root");
    const cap = gui.get("cxMsgCaption");
    if (cap) {
      for (const sh of cap.shapes) sh.style.display = "none";
      cap.node.h = 40; cap.el.style.height = "40px";
      cap.el.classList.add("lb-skin-head");
    }
    const sep = gui.get("cxMsgSeparate");
    if (sep) {
      for (const sh of sep.shapes) sh.style.display = "none";
      sep.el.style.cssText += ";height:1px;background:linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent)";
    }
    gui.get("cxMsgMessage")?.el.classList.add("lb-msg-text");
    const bd = document.createElement("div");
    bd.className = "lb-create-backdrop";
    win.el.parentElement?.insertBefore(bd, win.el);
    this.msgBackdrop = bd;
  }

  /** PlayerStore of the Game session (inventory + equipped loadout), null outside a channel. */
  get player(): PlayerStore | null { return this.ctl.player; }

  /** ChannelType of the channel the session is in (controller.ts channelType), for the clan HUD of the match */
  get channelType(): number | null { return this.ctl.channelType; }
  /** the room came from the clan-war pairing (controller clanPairing), for the clan HUD of the match */
  get clanPairing(): boolean { return this.ctl.clanPairing; }

  /** mission cards of the Game session, handed to the match for its HUD; null outside a channel */
  get missions(): MissionClient | null { return this.ctl.missions; }

  /** a live match picked on the landing page: queue it into the controller (fires once the lobby page is up) */
  watch(target: LandingWatchTarget): void { this.ctl.queueWatch(target); }

  /** [guest] an ephemeral Watch-only session (POST /api/guest): the controller refuses every action but Watch. */
  setGuestWatch(expiresAt?: string): void { this.ctl.setGuestWatch(expiresAt); }

  /** [guest] true while this screen is an ephemeral Watch-only guest session (boot.ts ENDBATTLE -> back to the landing) */
  get guestWatch(): boolean { return this.ctl.guestWatch; }

  hide(): void { this.liveNow?.setVisible(false); this.host.hidden = true; }

  show(): void {
    this.host.hidden = false;
    this.stage.fit();
    this.liveNow?.setVisible(this.ctl.page === "lobby");
    this.ctl.draw();
  }
}