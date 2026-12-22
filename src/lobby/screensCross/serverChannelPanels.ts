// Custom DOM panels for the two pre-lobby phases (server list + channel list), replacing the pack windows
// ssServerListWin / ssServerWin. Same roots (data-name) and slide groups as the pack windows, same controller
// calls (listSelect / listActivate / click), but plain CSS geometry: no atlas sprites to stretch, so every
// row, scrollbar and button sits exactly where it is written. Geometry (design px, 1024x768):
//  - servers: root 540x656 at (8,38). Account-screen blue steel styling, header 38 px, tab rail x8 w88 from y44,
//    frame x104 y38 428x552 below the header ends at y590, 11 roster rows 392x46 pitch 50 inside it, scrollbar
//    at the frame's right edge, Refresh/Connect labelled buttons 132x50 at (262,598) / (400,598) in the
//    strip under the frame, right edge aligned with the frame (like the channel panel's labelled bar).
//  - channels: root 540x656 at (8,38), the same left-field frame as servers. Header 38 px, 11 rows pitch 40
//    from y42, separator, then Back / Refresh / Connect as one grouped bar at y510.
// Pointer conversion needs none: rows are real DOM elements, the stage scale is handled by the browser.

export interface ServerPanelRow { label: string; color: string; players: number; max: number; online: boolean; selected: boolean; }
export interface ServerPanelState {
  caption: string;
  tabs: { text: string; active: boolean }[];
  rows: ServerPanelRow[];
  top: number;
  total: number;
  enterEnabled: boolean;
  refreshEnabled: boolean;
}
export interface ChannelPanelRow { num: string; name: string; players: number; max: number; }
export interface ChannelPanelState {
  caption: string;
  rows: ChannelPanelRow[];
  selected: number;
  hover: number;
  enterEnabled: boolean;
  prevEnabled: boolean;
  refreshEnabled: boolean;
}
export interface ServerChannelCallbacks {
  selectServer(i: number): void;
  enterServer(i: number): void;
  hoverServerCard(k: number): void;
  leaveServerCard(): void;
  serverTab(n: number): void;
  serverScroll(d: number): void;
  serverRefresh(): void;
  selectChannel(i: number): void;
  activateChannel(i: number): void;
  hoverChannel(i: number): void;
  leaveChannel(): void;
  channelEnter(): void;
  channelPrev(): void;
  channelRefresh(): void;
}

const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";
const CSS = `
.sc-root{position:absolute;box-sizing:border-box;color:#e8edf3;font:11px ${FONT};user-select:none;overflow:hidden;
  background:linear-gradient(180deg,rgba(18,25,34,.97),rgba(12,17,23,.98) 58%,rgba(15,21,29,.97));
  border:1px solid #3a4a60;border-top:2px solid #2b3a4e;box-shadow:inset 0 1px 0 rgba(138,180,220,.12),inset 0 -18px 34px rgba(0,0,0,.42),0 18px 44px rgba(0,0,0,.72)}
.sc-root:before{content:"";position:absolute;left:0;right:72px;top:0;height:2px;background:#4cc3ff;pointer-events:none}
.sc-head{position:absolute;left:0;right:0;top:0;height:38px;display:flex;align-items:center;gap:10px;padding:0 14px 0 18px;
  clip-path:polygon(0 0,100% 0,100% calc(100% - 1px),0 calc(100% - 1px));
  background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e);
  border-bottom:2px solid #4cc3ff;
  box-shadow:inset 0 1px 0 rgba(180,220,255,.22),inset 0 -6px 14px rgba(0,0,0,.5),inset 4px 0 0 #4cc3ff,0 4px 14px rgba(0,0,0,.5);
  font-size:12px;font-weight:900;letter-spacing:2.2px;text-transform:uppercase;color:#eaf4ff;text-shadow:0 1px 3px rgba(0,0,0,.75),0 0 12px rgba(76,195,255,.25)}
.sc-head .sc-dot{width:9px;height:9px;flex:none;background:linear-gradient(180deg,#b3e6ff,#4cc3ff 55%,#1c6ea8);
  clip-path:polygon(3px 0,100% 0,100% calc(100% - 3px),calc(100% - 3px) 100%,0 100%,0 3px);
  box-shadow:0 0 10px rgba(76,195,255,.85)}
.sc-head span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-head:after{content:"PBLabs";margin-left:auto;padding:4px 10px 4px 14px;
  background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);color:#06121c;
  font-size:8px;font-weight:900;letter-spacing:1.8px;text-shadow:0 1px 0 rgba(255,255,255,.35);
  clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -3px 7px rgba(6,18,28,.3),0 0 12px rgba(76,195,255,.35)}
.sc-tab{position:absolute;left:8px;width:88px;height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;
  padding:2px 6px;box-sizing:border-box;border:1px solid #2b3a4e;border-radius:2px;clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);
  background:linear-gradient(180deg,#1a2432,#0d131b 55%,#0a0f16);color:#8a99ad;font:800 10px ${FONT};letter-spacing:1.2px;text-transform:uppercase;cursor:pointer;overflow:hidden;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.14),inset 0 -3px 8px rgba(0,0,0,.55),0 3px 8px rgba(0,0,0,.5);
  transition:transform .12s,background .12s,color .12s,border-color .12s,box-shadow .12s}
.sc-tab:hover{background:linear-gradient(180deg,#24344a,#111a26 55%,#0c1219);color:#e8edf3;border-color:#4cc3ff;transform:translateX(2px)}
.sc-tab:active{transform:translateX(2px) translateY(1px);box-shadow:inset 0 2px 8px rgba(0,0,0,.7),0 2px 5px rgba(0,0,0,.5)}
.sc-tab.on{background:linear-gradient(180deg,#2f9bd8,#1c6ea8 55%,#144a73);border-color:#7ad3ff;color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -3px 8px rgba(6,18,28,.35),0 0 14px rgba(76,195,255,.35),0 4px 10px rgba(0,0,0,.45)}
.sc-tab-label{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:1;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.sc-tab.on .sc-tab-label{text-shadow:0 1px 3px rgba(6,18,28,.55)}
.sc-ic{display:inline-flex;flex:none;align-items:center;justify-content:center}
.sc-ic svg{display:block;width:18px;height:18px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}
.sc-tab .sc-ic svg{width:17px;height:17px}
.sc-tab.on .sc-ic{color:#fff;filter:drop-shadow(0 0 6px rgba(155,220,255,.65))}
.sc-frame{position:absolute;box-sizing:border-box;border:1px solid #243040;border-top-color:#2b3a4e;
  background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.62));box-shadow:inset 0 0 0 1px rgba(0,0,0,.46);overflow:hidden}
.sc-frame:before{content:"";position:absolute;left:0;right:0;top:0;height:20px;background:rgba(76,195,255,.045);border-bottom:1px solid rgba(58,74,96,.35);pointer-events:none}
.sc-row{position:absolute;left:5px;width:392px;height:46px;box-sizing:border-box;display:flex;align-items:center;gap:10px;
  padding:0 12px;border:1px solid #243040;border-left:3px solid #243040;
  background:linear-gradient(90deg,#121922,#0c1117);cursor:pointer;overflow:hidden;transition:background .12s,border-color .12s,transform .12s}
.sc-row:hover{background:linear-gradient(90deg,#172334,#0e151d);border-color:#3a4a60}
.sc-row.sel{background:linear-gradient(90deg,#1c3550,#121e2e);border-color:#4cc3ff;border-left-color:#7ad3ff;box-shadow:inset 0 1px 0 rgba(122,211,255,.16),0 0 16px rgba(76,195,255,.16)}
.sc-row.off{opacity:.52;cursor:default;filter:saturate(.45)}
.sc-row .sc-led{width:7px;height:7px;flex:none;background:#4cc3ff;box-shadow:0 0 8px rgba(76,195,255,.8)}
.sc-row.off .sc-led{background:#ff6b6b;box-shadow:none}
.sc-row .sc-label{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:800;letter-spacing:.3px}
.sc-row .sc-count{flex:none;min-width:52px;text-align:right;color:#8a99ad;font-size:10px;font-weight:800;font-variant-numeric:tabular-nums}
.sc-bar{flex:none;width:72px;height:9px;border:1px solid #3a4a60;background:repeating-linear-gradient(90deg,#0c1117 0 6px,#172334 6px 8px);position:relative;box-shadow:inset 0 1px 3px rgba(0,0,0,.8)}
.sc-fill{position:absolute;left:1px;top:1px;bottom:1px;background:#4cc3ff;box-shadow:0 0 7px rgba(76,195,255,.5)}
.sc-track{position:absolute;width:8px;background:linear-gradient(180deg,rgba(36,48,64,.55),rgba(12,17,23,.82));border:1px solid rgba(58,74,96,.72);border-radius:99px;box-sizing:border-box}
.sc-thumb{position:absolute;left:1px;right:1px;border-radius:99px;background:linear-gradient(180deg,#7ad3ff,#4cc3ff 55%,#2f9bd8);border:1px solid rgba(190,230,255,.7);box-sizing:border-box;box-shadow:0 0 8px rgba(76,195,255,.45)}
.sc-btn{position:absolute;display:flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;border:1px solid #7ad3ff;border-radius:2px;
  clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px);
  background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);color:#06121c;font:900 11px ${FONT};letter-spacing:1.6px;text-transform:uppercase;cursor:pointer;
  text-shadow:0 1px 0 rgba(255,255,255,.35);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -4px 10px rgba(6,18,28,.32),inset 0 0 0 1px rgba(255,255,255,.08),0 0 16px rgba(76,195,255,.3),0 6px 14px rgba(0,0,0,.5);
  transition:transform .1s,background .1s,border-color .1s,box-shadow .1s,filter .1s}
.sc-btn:hover{background:linear-gradient(180deg,#b3e6ff,#62caff 48%,#2593d4 52%,#45b6f0);border-color:#b3e6ff;transform:translateY(-1px);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -4px 10px rgba(6,18,28,.3),0 0 0 1px rgba(122,211,255,.2),0 0 22px rgba(76,195,255,.45),0 8px 16px rgba(0,0,0,.5)}
.sc-btn:focus-visible{outline:2px solid #7ad3ff;outline-offset:2px}
.sc-btn:active{transform:translateY(1px);background:linear-gradient(180deg,#4cc3ff,#2f9bd8 55%,#1c6ea8);
  box-shadow:inset 0 2px 10px rgba(6,18,28,.5),inset 0 -1px 4px rgba(255,255,255,.15),0 2px 6px rgba(0,0,0,.55)}
.sc-btn.off{opacity:.38;cursor:default;pointer-events:none;filter:saturate(.35) brightness(.8)}
.sc-btn .sc-ic svg{width:19px;height:19px;filter:drop-shadow(0 1px 1px rgba(255,255,255,.25))}
.sc-btn.sc-icon .sc-ic svg{width:22px;height:22px}
.sc-btn.sc-btn-ghost{background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e);color:#cfe2f2;border-color:#3a4a60;
  text-shadow:0 1px 2px rgba(0,0,0,.7);
  box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 5px 12px rgba(0,0,0,.45)}
.sc-btn.sc-btn-ghost:hover{background:linear-gradient(180deg,#31465f,#182635 52%,#101926);border-color:#4cc3ff;color:#fff;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.22),inset 0 -4px 10px rgba(0,0,0,.5),0 0 0 1px rgba(76,195,255,.12),0 0 16px rgba(76,195,255,.22),0 6px 14px rgba(0,0,0,.45)}
.sc-btn.sc-btn-ghost:active{background:linear-gradient(180deg,#182635,#0d141e 55%,#0a0f16);box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.5)}
.sc-foot-label{position:absolute;left:8px;top:610px;width:246px;color:#66768b;font-size:8px;font-weight:800;letter-spacing:1.8px;text-transform:uppercase;white-space:nowrap;overflow:hidden}
.sc-sep{position:absolute;height:1px;background:linear-gradient(90deg,transparent,#3a4a60,transparent)}
.sc-crow{position:absolute;left:9px;width:521px;height:36px;box-sizing:border-box;display:flex;align-items:center;gap:10px;
  padding:0 12px;border:1px solid #243040;border-left:3px solid #243040;
  background:linear-gradient(90deg,#121922,#0c1117);cursor:pointer;overflow:hidden;transition:background .12s,border-color .12s,transform .12s}
.sc-crow:hover{background:linear-gradient(90deg,#172334,#0e151d);border-color:#3a4a60}
.sc-crow.sel{background:linear-gradient(90deg,#1c3550,#121e2e);border-color:#4cc3ff;border-left-color:#7ad3ff;box-shadow:inset 0 1px 0 rgba(122,211,255,.16),0 0 16px rgba(76,195,255,.16)}
.sc-crow.hov{background:#172334;border-color:rgba(76,195,255,.65)}
.sc-crow .sc-led{width:7px;height:7px;flex:none;background:#4cc3ff;box-shadow:0 0 8px rgba(76,195,255,.8)}
.sc-crow .sc-num{flex:none;width:34px;text-align:left;color:#7ad3ff;font-size:11px;font-weight:900;letter-spacing:.6px;font-variant-numeric:tabular-nums}
.sc-crow .sc-name{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11px;font-weight:800;letter-spacing:.2px}
.sc-crow .sc-count{flex:none;width:66px;text-align:right;color:#8a99ad;font-size:10px;font-weight:800;font-variant-numeric:tabular-nums}
.sc-crow .sc-bar{width:88px}
`;

export const SERVER_PANEL_W = 540, SERVER_PANEL_H = 656;
export const CHANNEL_PANEL_W = 540, CHANNEL_PANEL_H = 656;
const SERVER_ROWS_SHOWN = 11, SERVER_ROW_PITCH = 50;
const CHANNEL_ROWS_SHOWN = 11, CHANNEL_ROW_PITCH = 40;

function el(tag: string, cls: string, parent: HTMLElement, css = ""): HTMLElement {
  const d = document.createElement(tag);
  d.className = cls;
  if (css) d.style.cssText = css;
  parent.appendChild(d);
  return d;
}
// an empty-but-online row still shows one filled unit: the bar is a presence gauge, not a zero.
// offline rows keep 0 (and paintServerPanel hides their bar); max<=0 has no scale, so it also shows the unit.
const pct = (p: number, m: number): number => {
  if (m <= 0) return 1;
  const v = Math.max(0, Math.min(100, (p / m) * 100));
  return v > 0 ? v : 1;
};
const fillColor = (v: number): string => (v >= 90 ? "#ff6b6b" : v >= 70 ? "#ffc857" : "#4cc3ff");

const svgIcon = (inner: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICON = {
  refresh: svgIcon(`<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>`),
  enter: svgIcon(`<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>`),
  back: svgIcon(`<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>`),
  connect: svgIcon(`<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>`),
  server: svgIcon(`<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>`),
  grid: svgIcon(`<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>`),
  target: svgIcon(`<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`),
  shield: svgIcon(`<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>`),
  star: svgIcon(`<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`),
  layers: svgIcon(`<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>`),
  trophy: svgIcon(`<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>`),
  globe: svgIcon(`<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>`),
};

/** tab icon mengikuti label tabnya (All/Normal/Beginner/Clan/Expert/Combination/Championship/Nation; fallback server untuk kategori custom) */
const tabIconFor = (text: string): string => {
  const t = text.toLowerCase();
  if (t.includes("all")) return ICON.grid;
  if (t.includes("begin")) return ICON.target;
  if (t.includes("clan")) return ICON.shield;
  if (t.includes("expert")) return ICON.star;
  if (t.includes("champion")) return ICON.trophy;
  if (t.includes("nation")) return ICON.globe;
  if (t.includes("combin")) return ICON.layers;
  return ICON.server;
};

export class ServerChannelPanels {
  readonly serverRoot: HTMLElement;
  readonly channelRoot: HTMLElement;
  private sCaption: HTMLElement;
  private sTabs: HTMLElement[] = [];
  private sTabIcons: HTMLElement[] = [];
  private sTabLabels: HTMLElement[] = [];
  private sRows: HTMLElement[] = [];
  private sLabels: HTMLElement[] = [];
  private sCounts: HTMLElement[] = [];
  private sFills: HTMLElement[] = [];
  private sBars: HTMLElement[] = [];
  private sThumb: HTMLElement;
  private sTrackH = 546;
  private sEnter: HTMLElement;
  private sRefresh: HTMLElement;
  private cCaption: HTMLElement;
  private cRows: HTMLElement[] = [];
  private cNums: HTMLElement[] = [];
  private cNames: HTMLElement[] = [];
  private cCounts: HTMLElement[] = [];
  private cFills: HTMLElement[] = [];
  private cEnter: HTMLElement;
  private cPrev: HTMLElement;
  private cRefresh: HTMLElement;
  private sState: ServerPanelState | null = null;
  private cState: ChannelPanelState | null = null;

  constructor(host: HTMLElement, private cb: ServerChannelCallbacks) {
    const style = document.createElement("style");
    style.textContent = CSS;
    host.appendChild(style);

    // ---- server panel (ssServerListWin, 540x656 at 8,38) ----
    const sr = (this.serverRoot = el("div", "sc-root", host));
    sr.dataset.name = "ssServerListWin";
    sr.style.cssText += `left:8px;top:38px;width:${SERVER_PANEL_W}px;height:${SERVER_PANEL_H}px;display:none;clip-path:polygon(0 0,calc(100% - 28px) 0,100% 28px,100% 100%,0 100%)`;
    this.sCaption = el("div", "sc-head", sr);
    this.sCaption.innerHTML = `<span></span>`;
    for (let n = 0; n < 6; n++) {
      const t = el("button", "sc-tab", sr, `top:${44 + n * SERVER_ROW_PITCH}px`) as HTMLButtonElement;
      t.type = "button";
      const ic = el("span", "sc-ic", t);
      const lb = el("span", "sc-tab-label", t);
      t.addEventListener("click", () => this.cb.serverTab(n));
      this.sTabs.push(t); this.sTabIcons.push(ic); this.sTabLabels.push(lb);
    }
    const sFrame = el("div", "sc-frame", sr, "left:104px;top:38px;width:428px;height:552px");
    for (let k = 0; k < SERVER_ROWS_SHOWN; k++) {
      const r = el("div", "sc-row", sFrame, `top:${4 + k * SERVER_ROW_PITCH}px`);
      el("span", "sc-led", r);
      const label = el("span", "sc-label", r);
      const count = el("span", "sc-count", r);
      const bar = el("div", "sc-bar", r);
      const fill = el("div", "sc-fill", bar);
      r.addEventListener("click", () => this.cb.selectServer(k));
      r.addEventListener("dblclick", () => this.cb.enterServer(k));
      r.addEventListener("pointerenter", () => this.cb.hoverServerCard(k));
      r.addEventListener("pointerleave", () => this.cb.leaveServerCard());
      this.sRows.push(r); this.sLabels.push(label); this.sCounts.push(count); this.sBars.push(bar); this.sFills.push(fill);
    }
    const footLabel = el("div", "sc-foot-label", sr, "");
    footLabel.textContent = "Select a server and channel";
    const sTrack = el("div", "sc-track", sFrame, `left:413px;top:4px;height:${this.sTrackH}px`);
    this.sThumb = el("div", "sc-thumb", sTrack, "top:0;height:40px");
    sFrame.addEventListener("wheel", (e) => { e.preventDefault(); this.cb.serverScroll(Math.sign(e.deltaY)); }, { passive: false });
    this.sRefresh = el("button", "sc-btn sc-btn-ghost", sr, "left:262px;top:598px;width:132px;height:50px;font-size:12px");
    (this.sRefresh as HTMLButtonElement).type = "button"; this.sRefresh.innerHTML = `<span class="sc-ic">${ICON.refresh}</span><span>REFRESH</span>`; this.sRefresh.title = "Refresh server list"; this.sRefresh.setAttribute("aria-label", "Refresh server list");
    this.sRefresh.addEventListener("click", () => this.cb.serverRefresh());
    this.sEnter = el("button", "sc-btn", sr, "left:400px;top:598px;width:132px;height:50px;font-size:12px");
    (this.sEnter as HTMLButtonElement).type = "button"; this.sEnter.innerHTML = `<span class="sc-ic">${ICON.connect}</span><span>CONNECT</span>`; this.sEnter.title = "Connect to selected server"; this.sEnter.setAttribute("aria-label", "Connect to selected server");
    this.sEnter.addEventListener("click", () => { const s = this.sState; if (s?.enterEnabled) this.cb.channelEnter(); });

    // ---- channel panel (ssServerWin, 540x656 at 8,38) ----
    const cr = (this.channelRoot = el("div", "sc-root", host));
    cr.dataset.name = "ssServerWin";
    cr.style.cssText += `left:8px;top:38px;width:${CHANNEL_PANEL_W}px;height:${CHANNEL_PANEL_H}px;display:none;clip-path:polygon(0 0,calc(100% - 28px) 0,100% 28px,100% 100%,0 100%)`;
    this.cCaption = el("div", "sc-head", cr);
    this.cCaption.innerHTML = `<span></span>`;
    for (let i = 0; i < CHANNEL_ROWS_SHOWN; i++) {
      const r = el("div", "sc-crow", cr, `top:${42 + i * CHANNEL_ROW_PITCH}px`);
      el("span", "sc-led", r);
      const num = el("span", "sc-num", r);
      const name = el("span", "sc-name", r);
      const count = el("span", "sc-count", r);
      const bar = el("div", "sc-bar", r);
      const fill = el("div", "sc-fill", bar);
      r.addEventListener("click", () => this.cb.selectChannel(i));
      r.addEventListener("dblclick", () => this.cb.activateChannel(i));
      r.addEventListener("pointerenter", () => this.cb.hoverChannel(i));
      r.addEventListener("pointerleave", () => this.cb.leaveChannel());
      this.cRows.push(r); this.cNums.push(num); this.cNames.push(name); this.cCounts.push(count); this.cFills.push(fill);
    }
    el("div", "sc-sep", cr, "left:9px;top:498px;width:521px");
    const mkBtn = (x: number, label: string, icon: string, fn: () => void, ghost = false): HTMLElement => {
      const b = el("button", ghost ? "sc-btn sc-btn-ghost" : "sc-btn", cr, `left:${x}px;top:510px;width:168px;height:44px;font-size:12px`) as HTMLButtonElement;
      b.type = "button"; b.innerHTML = `<span class="sc-ic">${icon}</span><span>${label}</span>`; b.title = label; b.setAttribute("aria-label", label);
      b.addEventListener("click", fn);
      return b;
    };
    this.cPrev = mkBtn(9, "BACK", ICON.back, () => this.cb.channelPrev(), true);
    this.cRefresh = mkBtn(186, "REFRESH", ICON.refresh, () => this.cb.channelRefresh(), true);
    this.cEnter = mkBtn(363, "CONNECT", ICON.connect, () => this.cb.channelEnter());
  }

  setVisible(server: boolean, channel: boolean): void {
    this.serverRoot.style.display = server ? "" : "none";
    this.channelRoot.style.display = channel ? "" : "none";
  }

  setServer(s: ServerPanelState): void {
    this.sState = s;
    this.sCaption.lastElementChild!.textContent = s.caption;
    this.sTabs.forEach((t, n) => {
      const tab = s.tabs[n];
      t.style.display = tab ? "" : "none";
      if (!tab) return;
      const lb = this.sTabLabels[n], ic = this.sTabIcons[n];
      if (lb.textContent !== tab.text) lb.textContent = tab.text;
      const icon = tabIconFor(tab.text);
      if (ic.innerHTML !== icon) ic.innerHTML = icon;
      t.title = tab.text;
      t.classList.toggle("on", tab.active);
    });
    this.sRows.forEach((r, k) => {
      const row = s.rows[k];
      r.style.display = row ? "" : "none";
      if (!row) return;
      if (this.sLabels[k].textContent !== row.label) this.sLabels[k].textContent = row.label;
      this.sLabels[k].style.color = row.color;
      const scnt = row.online ? `${row.players}/${row.max}` : "OFFLINE";
      if (this.sCounts[k].textContent !== scnt) this.sCounts[k].textContent = scnt;
      r.classList.toggle("sel", row.selected);
      r.classList.toggle("off", !row.online);
      r.style.cursor = row.online ? "pointer" : "default";
      this.sBars[k].style.display = row.online ? "" : "none";
      const v = pct(row.players, row.max);
      this.sFills[k].style.width = v > 0 ? `max(5px, ${v}%)` : "0";
      this.sFills[k].style.background = fillColor(v);
    });
    // scrollbar thumb: proportional to the shown share, parked at the top when everything fits
    const shown = Math.min(SERVER_ROWS_SHOWN, s.total);
    const h = s.total > 0 ? Math.max(28, Math.round((this.sTrackH * shown) / Math.max(s.total, shown))) : this.sTrackH;
    const maxTop = Math.max(0, this.sTrackH - h);
    const top = s.total > SERVER_ROWS_SHOWN ? Math.round((maxTop * s.top) / Math.max(1, s.total - SERVER_ROWS_SHOWN)) : 0;
    this.sThumb.style.height = `${h}px`;
    this.sThumb.style.top = `${top}px`;
    this.sThumb.style.display = s.total > SERVER_ROWS_SHOWN ? "" : "none";
    this.sEnter.classList.toggle("off", !s.enterEnabled);
    this.sRefresh.classList.toggle("off", !s.refreshEnabled);
  }

  setChannel(s: ChannelPanelState): void {
    this.cState = s;
    this.cCaption.lastElementChild!.textContent = s.caption;
    this.cRows.forEach((r, i) => {
      const row = s.rows[i];
      r.style.display = row ? "" : "none";
      if (!row) return;
      if (this.cNums[i].textContent !== row.num) this.cNums[i].textContent = row.num;
      if (this.cNames[i].textContent !== row.name) this.cNames[i].textContent = row.name;
      const cnt = `${row.players}/${row.max}`;
      if (this.cCounts[i].textContent !== cnt) this.cCounts[i].textContent = cnt;
      r.classList.toggle("sel", i === s.selected);
      r.classList.toggle("hov", i === s.hover);
      const v = pct(row.players, row.max);
      this.cFills[i].style.width = v > 0 ? `max(5px, ${v}%)` : "0";
      this.cFills[i].style.background = fillColor(v);
    });
    this.cEnter.classList.toggle("off", !s.enterEnabled);
    this.cPrev.classList.toggle("off", !s.prevEnabled);
    this.cRefresh.classList.toggle("off", !s.refreshEnabled);
  }
}
