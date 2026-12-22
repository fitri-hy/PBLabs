// In-battle moderation popups: report a player, start a vote kick, start a leader vote, send a bug report.
//   report   3852 condition -> 3850 report (net/chatClient.ts), optionally followed by 5190 (vote kick)
//   vote     5190 start a vote kick (net/voteClient.ts)
//   leader   9010 start a leader vote (web-only; no pick = the best ping, target 255)
//   bug      9001 (net/bugReport.ts)
// Styled to match the lobby's gunmetal-blue (#4cc3ff) panel and button design, while preserving all
// moderation logic, protocol hooks, and pointer lock behavior.
import { lockPointer } from "../lockPointer.ts";
import { loadStrings, tOr } from "../lobby/ui/i18n.ts";
import { ERR_REPORT_NO_TICKET, ERR_REPORT_RANK, type ChatClient } from "../net/chatClient.ts";
import { KickReason, type VoteClient } from "../net/voteClient.ts";
import { UI_BASE } from "../lobby/ui/assets.ts";
import type { Input } from "./input.ts";

/** `rank` = patente (the GM panel draws its icon next to the nick) */
export interface PlayerRef { slot: number; nick: string; rank?: number }

const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";

const CSS = `
.pbm-ov{position:fixed;inset:0;z-index:56;display:none;align-items:center;justify-content:center;background:rgba(7,11,16,.65);
  font:12px ${FONT};color:#cfe2f2;user-select:none}
.pbm{width:min(488px,94vw);max-height:92vh;display:flex;flex-direction:column;border-radius:2px;
  background:linear-gradient(180deg,rgba(18,25,34,.98),rgba(12,17,23,.99) 58%,rgba(15,21,29,.98));
  border:1px solid #3a4a60;border-top:2px solid #2b3a4e;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.12),inset 0 -18px 34px rgba(0,0,0,.42),0 18px 44px rgba(0,0,0,.72)}
.pbm-h{display:flex;align-items:center;justify-content:space-between;padding:0 10px 0 14px;height:38px;flex:none;
  background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e);border-bottom:2px solid #4cc3ff;
  box-shadow:inset 0 1px 0 rgba(180,220,255,.22),inset 0 -6px 14px rgba(0,0,0,.5),inset 4px 0 0 #4cc3ff;
  color:#eaf4ff;font-family:${FONT};font-weight:900;font-size:12px;letter-spacing:2px;text-transform:uppercase;
  text-shadow:0 1px 2px rgba(0,0,0,.75)}
.pbm-x{width:26px;height:26px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#cfe2f2;font-size:14px;line-height:1;
  border:1px solid transparent;border-radius:2px;transition:background .1s,border-color .1s,color .1s}
.pbm-x:hover{color:#ffffff;background:rgba(76,195,255,.14);border-color:rgba(76,195,255,.45)}
.pbm-b{padding:14px 16px 8px;overflow:auto;display:flex;flex-direction:column;gap:14px}
.pbm-sec{display:flex;flex-direction:column;gap:7px}
.pbm-l{display:flex;align-items:center;gap:7px;color:#7ad3ff;font-family:${FONT};font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase}
.pbm-l:before{content:"";width:7px;height:7px;background:#4cc3ff;box-shadow:0 0 8px rgba(76,195,255,.55);flex:none}
.pbm-l small{margin-left:auto;color:#8fa6bf;font-weight:700;letter-spacing:.6px}
.pbm-list{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:210px;overflow:auto;padding:8px;
  background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.65));border:1px solid #243040;border-radius:2px}
.pbm-p{display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;cursor:pointer;
  background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e);border:1px solid #3a4a60;border-radius:2px;
  color:#cfe2f2;font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:.6px;
  min-width:0;box-sizing:border-box;transition:transform .1s,background .1s,border-color .1s,box-shadow .1s,color .1s}
.pbm-p:hover{background:linear-gradient(180deg,#31465f,#182635 52%,#101926);border-color:#4cc3ff;color:#ffffff;transform:translateY(-1px)}
.pbm-p.on{background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);border-color:#7ad3ff;color:#06121c;font-weight:900;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 0 14px rgba(76,195,255,.32)}
.pbm-p i{width:4px;height:16px;flex:none;background:var(--tc,#888);border-radius:1px}
.pbm-p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pbm-p.wide{grid-column:1/-1}
.pbm-seg{display:flex;gap:6px}
.pbm-seg .pbm-p{flex:1;justify-content:center;text-transform:uppercase;letter-spacing:1px}
.pbm-in{width:100%;box-sizing:border-box;background:linear-gradient(180deg,rgba(10,15,21,.95),rgba(7,11,16,.98));
  border:1px solid #2b3a4e;border-radius:2px;color:#eaf4ff;padding:8px 10px;outline:0;
  font:12px ${FONT};user-select:text;transition:border-color .1s,box-shadow .1s}
.pbm-in:focus{border-color:#4cc3ff;box-shadow:0 0 0 1px rgba(76,195,255,.25)}
textarea.pbm-in{resize:none;height:170px;line-height:1.45}
.pbm-chk{display:flex;align-items:center;gap:9px;cursor:pointer;padding:4px 2px;color:#cfe2f2;font-size:11px;font-weight:700;letter-spacing:.5px}
.pbm-chk:hover{color:#ffffff}
.pbm-chk b{width:16px;height:16px;border:1px solid #3a4a60;border-radius:2px;background:#0d141e;
  display:flex;align-items:center;justify-content:center;color:transparent;font-size:11px;transition:all .1s}
.pbm-chk.on b{background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);border-color:#7ad3ff;color:#06121c;font-weight:900}
.pbm-n{color:#8fa6bf;font-size:11px;line-height:1.45;font-weight:normal}
.pbm-s{min-height:16px;font-size:11px;font-weight:700;letter-spacing:.4px;color:#ff8f7a}
.pbm-s.ok{color:#7ad3ff}
.pbm-f{display:flex;gap:10px;justify-content:flex-end;padding:10px 16px 16px;flex:none}
.pbm-btn{min-width:128px;height:32px;padding:0 16px;display:flex;align-items:center;justify-content:center;cursor:pointer;
  color:#06121c;font-family:${FONT};font-weight:900;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;
  border:1px solid #7ad3ff;border-radius:2px;
  clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);
  background:linear-gradient(180deg,#8fd8ff,#4cc3ff 48%,#1c6ea8 52%,#2f9bd8);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -4px 10px rgba(6,18,28,.32),0 0 16px rgba(76,195,255,.3),0 6px 14px rgba(0,0,0,.5);
  transition:transform .1s,background .1s,border-color .1s,box-shadow .1s,filter .1s}
.pbm-btn:hover{background:linear-gradient(180deg,#b3e6ff,#62caff 48%,#2593d4 52%,#45b6f0);border-color:#b3e6ff;transform:translateY(-1px);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -4px 10px rgba(6,18,28,.3),0 0 22px rgba(76,195,255,.45),0 8px 16px rgba(0,0,0,.5)}
.pbm-btn:active{transform:translateY(1px);background:linear-gradient(180deg,#4cc3ff,#2f9bd8 55%,#1c6ea8);
  box-shadow:inset 0 2px 10px rgba(6,18,28,.5),0 2px 6px rgba(0,0,0,.55)}
.pbm-btn.sec{background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e);color:#cfe2f2;border-color:#3a4a60;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 5px 12px rgba(0,0,0,.45)}
.pbm-btn.sec:hover{background:linear-gradient(180deg,#31465f,#182635 52%,#101926);border-color:#4cc3ff;color:#ffffff;
  box-shadow:inset 0 1px 0 rgba(138,180,220,.22),inset 0 -4px 10px rgba(0,0,0,.5),0 0 16px rgba(76,195,255,.22),0 6px 14px rgba(0,0,0,.45)}
.pbm-btn.sec:active{background:linear-gradient(180deg,#182635,#0d141e 55%,#0a0f16);
  box-shadow:inset 0 2px 10px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.5)}
.pbm-btn.off{opacity:.38;cursor:not-allowed;filter:saturate(.35) brightness(.8)}
`;

let cssDone = false;
function injectCss(): void {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement("style");
  s.textContent = CSS;
  document.head.appendChild(s);
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Patente cell of the Cross client (SetRankImage 0x801aa0, screensCross/crossMap.ts LEVEL_ICON): 24 px cells, 10 per row, rank = cell index */
const RANK_CELL = 24, RANK_PER_ROW = 10;

/** a 20x20 box showing the patente icon (player chips of the moderation / GM popups): cell `rank` of Cross interface_level_icon */
export function rankIcon(rank: number): HTMLElement {
  const box = el("div");
  const x = (rank % RANK_PER_ROW) * RANK_CELL, y = Math.floor(rank / RANK_PER_ROW) * RANK_CELL;
  box.style.cssText = `width:20px;height:20px;flex:none;position:relative;background:url(${UI_BASE}/cross/atlas/interface_level_icon.png) -${x}px -${y}px no-repeat`;
  box.title = `Patente ${rank}`;
  return box;
}

/** FR (slot parity 0) / CT (parity 1) marker colours, as the scoreboard digits */
const teamColor = (slot: number) => (slot % 2 === 0 ? "rgb(255,120,100)" : "rgb(110,180,255)");

/** Shared shell: overlay, panel, header, Escape, pointer handling. Content is built with textContent only. */
export abstract class Modal {
  protected ov: HTMLElement;
  protected body = el("div", "pbm-b");
  protected foot = el("div", "pbm-f");
  protected status = el("div", "pbm-s");
  private head = el("span");
  private openFlag = false;
  protected abort = new AbortController();

  constructor(host: HTMLElement, protected input: Input | null, title: string) {
    injectCss();
    this.ov = el("div", "pbm-ov");
    const panel = el("div", "pbm");
    const h = el("div", "pbm-h");
    this.head.textContent = title;
    const x = el("div", "pbm-x", "✕");
    x.addEventListener("click", () => this.close());
    h.append(this.head, x);
    panel.append(h, this.body, this.foot);
    this.ov.appendChild(panel);
    host.appendChild(this.ov);
    // clicks must not reach main.ts' body click (it would lock the pointer with the popup still open)
    this.ov.addEventListener("click", (e) => e.stopPropagation());
    this.ov.addEventListener("keydown", (e) => e.stopPropagation()); // typing must not reach the game keys
    window.addEventListener("keydown", (e) => {
      if (this.openFlag && e.code === "Escape") { e.preventDefault(); e.stopPropagation(); this.close(); }
    }, { signal: this.abort.signal, capture: true });
  }

  protected title(t: string): void { this.head.textContent = t; }

  protected section(label: string, ...children: (HTMLElement | null)[]): HTMLElement {
    const s = el("div", "pbm-sec");
    const l = el("div", "pbm-l");
    l.appendChild(el("span", "", label));
    s.appendChild(l);
    for (const c of children) if (c) s.appendChild(c);
    this.body.appendChild(s);
    return s;
  }

  protected button(label: string, secondary: boolean, onClick: () => void): HTMLElement {
    const b = el("div", `pbm-btn${secondary ? " sec" : ""}`, label);
    b.addEventListener("click", () => { if (!b.classList.contains("off")) onClick(); });
    this.foot.appendChild(b);
    return b;
  }

  protected say(text: string, ok = false): void {
    this.status.textContent = text;
    this.status.classList.toggle("ok", ok);
  }

  get isOpen(): boolean { return this.openFlag; }

  protected show(): void {
    this.openFlag = true;
    this.ov.style.display = "flex";
    this.input?.setChatOpen(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.ov.style.display = "none";
    this.input?.setChatOpen(false);
    try { void lockPointer(); } catch { /* no user gesture: the blocker click re-locks */ }
  }

  dispose(): void {
    this.abort.abort();
    if (this.openFlag) this.input?.setChatOpen(false);
    this.ov.remove();
  }
}

export interface ModerationDeps {
  host: HTMLElement;
  input: Input;
  roster: () => PlayerRef[];
  mySlot: () => number;
  chat: ChatClient;
  votes: () => VoteClient | null;
  /** a vote is already running (the server refuses a second one) */
  voteRunning: () => boolean;
  /** slot of the room leader (the leader vote cannot target it) */
  leaderSlot?: () => number;
}

export type ModerationMode = "report" | "vote" | "leader";

const DETAIL_MAX = 50;
/** server rules (server voteKick.ts KICK_MIN_HUMANS / voteLeader.ts LEADER_MIN_HUMANS): checked here too so the player is told before asking */
const KICK_MIN_HUMANS = 4, LEADER_MIN_HUMANS = 4;
const BEST_PING = -1;

/** Report a player ("report"), start a vote kick ("vote") or a leader vote ("leader", no pick = the best ping) */
export class ModerationPopup extends Modal {
  private pick = BEST_PING;
  private kind: 0 | 1 = 0; // 0 chat, 1 hack [INFERIDO]
  private alsoVote = false;
  private busy = false;
  private list = el("div", "pbm-list");
  private seg: HTMLElement[] = [];
  private detail: HTMLInputElement | null = null;
  private count = el("small");
  private chk: HTMLElement | null = null;
  private submitBtn!: HTMLElement;

  private constructor(private d: ModerationDeps, readonly mode: ModerationMode) {
    super(d.host, d.input, mode === "report" ? "Report player" : mode === "vote" ? tOr("STR_POPUP_FORCIBLYREMOVE_TITLE", "Expulsion vote") : "Vote for a new leader");
    const who = mode === "leader" ? "New leader" : "Player";
    this.section(who, this.list);
    if (mode === "leader") {
      const n = el("div", "pbm-n", `If no one is chosen, the vote goes to the player with the best ping. At least ${LEADER_MIN_HUMANS} players are required, and a simple majority must be reached within 20 seconds.`);
      this.body.appendChild(n);
    } else {
      const seg = el("div", "pbm-seg");
      const mk = (label: string, k: 0 | 1) => {
        const b = el("div", "pbm-p", label);
        b.addEventListener("click", () => { this.kind = k; this.paintKind(); });
        this.seg.push(b);
        seg.appendChild(b);
      };
      mk("Chat / bad behavior", 0);
      mk(tOr("STR_POPUP_FORCIBLYREMOVE_REASON_ILLEGALPROGRAM", "Use of hacks"), 1);
      this.section(tOr("STR_POPUP_FORCIBLYREMOVE_REASON_NOMANNER", "Reason"), seg);
    }
    if (mode === "report") {
      this.detail = el("input", "pbm-in");
      this.detail.type = "text"; this.detail.maxLength = DETAIL_MAX; this.detail.autocomplete = "off"; this.detail.spellcheck = false;
      this.detail.placeholder = "Optional: what happened";
      this.detail.addEventListener("input", () => { this.count.textContent = `${this.detail!.value.length}/${DETAIL_MAX}`; });
      this.detail.addEventListener("keydown", (e) => { if (e.key === "Enter") void this.submit(); });
      const s = this.section("Detail", this.detail);
      s.querySelector(".pbm-l")!.appendChild(this.count);
      const chk = this.chk = el("div", "pbm-chk");
      chk.append(el("b", "", "✓"), el("span", "", "Also open a vote for expulsion"));
      chk.addEventListener("click", () => { this.alsoVote = !this.alsoVote; chk.classList.toggle("on", this.alsoVote); });
      this.body.appendChild(chk);
      this.body.appendChild(el("div", "pbm-n", "When a chat report is filed, online GMs receive the final messages from the match. False or groundless reports may result in restrictions for the person who filed the report."));
    }
    this.body.appendChild(this.status);
    this.submitBtn = this.button(mode === "report" ? "Report" : "Start voting", false, () => void this.submit());
    this.button(tOr("STR_TBL_BATTLEGUI_CANCEL_TEXT", "Cancel"), true, () => this.close());
  }

  static async create(d: ModerationDeps, mode: ModerationMode): Promise<ModerationPopup> {
    await loadStrings().catch(() => {});
    return new ModerationPopup(d, mode);
  }

  /** opens the popup; `preselect` = slot to pick (a command named a nick) */
  open(preselect = -1): void {
    this.busy = false;
    this.alsoVote = false;
    this.chk?.classList.remove("on");
    this.kind = 0;
    this.paintKind();
    if (this.detail) { this.detail.value = ""; this.count.textContent = `0/${DETAIL_MAX}`; }
    this.say("");
    const me = this.d.mySlot(), lead = this.mode === "leader" ? this.d.leaderSlot?.() ?? -1 : -1;
    const roster = this.d.roster().filter((p) => p.slot !== me && p.slot !== lead && p.slot >= 0 && p.slot < 16).sort((a, b) => a.slot - b.slot);
    this.list.textContent = "";
    this.pick = this.mode === "leader" ? BEST_PING : -2;
    if (this.mode === "leader") this.list.appendChild(this.chip(BEST_PING, "Best ping (automatic)", "#8be08b", true));
    for (const p of roster) this.list.appendChild(this.chip(p.slot, p.nick, teamColor(p.slot), false, p.rank));
    if (!roster.length && this.mode !== "leader") this.list.appendChild(el("div", "pbm-n wide", "No other player in the match."));
    if (preselect >= 0 && roster.some((p) => p.slot === preselect)) this.choose(preselect);
    else if (this.mode !== "leader" && roster.length === 1) this.choose(roster[0].slot);
    else this.paintPick();
    this.show();
    if (this.mode === "report") void this.checkTickets();
  }

  private chip(slot: number, label: string, color: string, wide: boolean, rank?: number): HTMLElement {
    const c = el("div", `pbm-p${wide ? " wide" : ""}`);
    c.dataset.slot = String(slot);
    c.style.setProperty("--tc", color);
    c.append(el("i"));
    if (rank !== undefined && rank >= 0) c.appendChild(rankIcon(rank));
    c.append(el("span", "", label));
    c.title = label;
    c.addEventListener("click", () => this.choose(slot));
    return c;
  }

  private choose(slot: number): void { this.pick = slot; this.paintPick(); }

  private paintPick(): void {
    for (const c of Array.from(this.list.children) as HTMLElement[]) c.classList.toggle("on", c.dataset.slot === String(this.pick));
    this.submitBtn.classList.toggle("off", this.mode !== "leader" && this.pick < 0);
    if (this.mode !== "leader" && this.pick < 0 && !this.status.textContent) this.say("Choose the player.");
    else if (this.pick >= 0 && this.status.textContent === "Choose the player.") this.say("");
  }

  private paintKind(): void {
    this.seg.forEach((b, i) => b.classList.toggle("on", i === this.kind));
  }

  /** 3852: the server says whether this account may report (tickets, rank) */
  private async checkTickets(): Promise<void> {
    try {
      const c = await this.d.chat.reportCondition();
      if (!this.isOpen) return;
      if (!c.canReport) { this.say(errText(c.err)); this.submitBtn.classList.add("off"); }
    } catch { this.say("No response from the server."); }
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    if (this.mode === "leader") return this.submitLeader();
    const target = this.d.roster().find((p) => p.slot === this.pick);
    if (!target) { this.say("Choose the player."); return; }
    if (this.mode === "vote") {
      if (!this.enoughHumans(KICK_MIN_HUMANS)) { this.say(`A kick vote requires at least ${KICK_MIN_HUMANS} human players in the match.`); return; }
      this.startVote(target.slot); this.close(); return;
    }
    this.busy = true;
    this.say("Sending…", true);
    try {
      const err = await this.d.chat.report(target.nick, this.kind, this.detail?.value ?? "");
      if (err !== 0) { this.say(errText(err)); this.busy = false; return; }
      if (this.alsoVote) {
        if (this.enoughHumans(KICK_MIN_HUMANS)) this.startVote(target.slot);
        else this.d.chat.system(`Kick vote not available: requires at least ${KICK_MIN_HUMANS} human players in the match.`);
      }
      this.d.chat.system(`Report sent: ${target.nick}.`);
      this.busy = false;
      this.close();
    } catch { this.say("No response from the server."); this.busy = false; }
  }

  private enoughHumans(n: number): boolean { return this.d.roster().length >= n; }

  private submitLeader(): void {
    if (!this.enoughHumans(LEADER_MIN_HUMANS)) { this.say(`Leader voting requires at least ${LEADER_MIN_HUMANS} human players in the match.`); return; }
    if (this.d.voteRunning()) { this.say(tOr("STR_ACK_FORCIBLYREMOVE_START_FAIL_ALREADY", "Another vote is already underway.")); return; }
    try { this.d.votes()?.startLeader(this.pick >= 0 ? this.pick : 255); } catch (e) { console.warn("[vote] start leader", e); }
    this.close();
  }

  private startVote(slot: number): void {
    if (this.d.voteRunning()) { this.d.chat.system(tOr("STR_ACK_FORCIBLYREMOVE_START_FAIL_ALREADY", "Another vote is already underway.")); return; }
    try { this.d.votes()?.startKick(slot, this.kind === 1 ? KickReason.HACK : KickReason.CHAT); } catch (e) { console.warn("[vote] start", e); }
  }
}

function errText(err: number): string {
  if (err === ERR_REPORT_NO_TICKET) return "You have no reports available.";
  if (err === ERR_REPORT_RANK) return "Rank too low to report.";
  return "Could not submit the report.";
}

// ---- bug report ----------------------------------------------------------------------------------------------------------

const BUG_MAX = 1000;

export interface BugDeps {
  host: HTMLElement;
  /** null in the lobby (no game input to release) */
  input: Input | null;
  /** net/bugReport.ts sendBugReport: resolves a short message for the player */
  send: (text: string) => Promise<string>;
}

export class BugPopup extends Modal {
  private area = el("textarea", "pbm-in");
  private count = el("small");
  private busy = false;
  private sendBtn!: HTMLElement;

  private constructor(private d: BugDeps) {
    super(d.host, d.input, "Report a bug");
    this.area.maxLength = BUG_MAX;
    this.area.spellcheck = false;
    this.area.placeholder = "What happened and how can it be repeated?";
    this.area.addEventListener("input", () => { this.count.textContent = `${this.area.value.length}/${BUG_MAX}`; this.sendBtn.classList.toggle("off", !this.area.value.trim()); });
    const s = this.section("Descrição", this.area);
    s.querySelector(".pbm-l")!.appendChild(this.count);
    this.body.appendChild(el("div", "pbm-n", "The report automatically includes your version, browser, FPS, ping, map, and the latest console errors. It never includes passwords or tokens."));
    this.body.appendChild(this.status);
    this.sendBtn = this.button("Send", false, () => void this.submit());
    this.button(tOr("STR_TBL_BATTLEGUI_CANCEL_TEXT", "Cancel"), true, () => this.close());
  }

  static async create(d: BugDeps): Promise<BugPopup> {
    await loadStrings().catch(() => {});
    return new BugPopup(d);
  }

  /** `prefill`: text typed after "/bug" */
  open(prefill = ""): void {
    this.busy = false;
    this.area.value = prefill.slice(0, BUG_MAX);
    this.count.textContent = `${this.area.value.length}/${BUG_MAX}`;
    this.sendBtn.classList.toggle("off", !this.area.value.trim());
    this.say("");
    this.show();
    this.area.focus({ preventScroll: true });
  }

  private async submit(): Promise<void> {
    const t = this.area.value.trim();
    if (this.busy || !t) return;
    this.busy = true;
    this.say("Sending…", true);
    let msg: string;
    try { msg = await this.d.send(t); } catch { msg = "The report could not be sent."; }
    const ok = /enviado|#\d+/i.test(msg);
    this.say(msg, ok);
    this.busy = false;
    if (ok) setTimeout(() => this.close(), 1200);
  }
}