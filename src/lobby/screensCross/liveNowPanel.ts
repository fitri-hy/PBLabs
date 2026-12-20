// Panel "Live Now" untuk lobi Cross: match live dari GET /api/live, ditampilkan di strip kiri jendela room.
// Tombol Watch masuk sebagai spectator lewat Lobby2017.watchRoom. Polling hanya berjalan saat panel terlihat.
import { stageName } from "../core/model.ts";

/** Satu room dari GET /api/live (hanya field yang dipakai panel ini). */
export interface LiveNowRoom {
  serverId: number;
  channelId: number;
  roomId: number;
  name: string;
  mapId: number;
  players: number;
  watchers: number;
  watchFree: boolean;
  hasPassword: boolean;
  frKills: number;
  ctKills: number;
  frRounds: number;
  ctRounds: number;
  scoreKind?: "dino" | "kills" | "rounds";
  frScore?: number;
  ctScore?: number;
}

export interface LiveNowTarget {
  serverId: number;
  channel: number;
  roomId: number;
  hasPassword: boolean;
}

const POLL_MS = 8_000;
const MAX_SHOWN = 8;

const ICON = {
  lock: `<svg viewBox="0 0 24 24" width="9" height="9" fill="currentColor" style="flex:none"><path d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9h-2zm-8 0V7a3 3 0 0 1 6 0v2H9z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>`,
  full: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>`,
  dot: `<svg viewBox="0 0 8 8" width="8" height="8" style="flex:none"><circle cx="4" cy="4" r="4" fill="#ff4040"/></svg>`,
};

const CSS = `
.ln{position:absolute;left:8px;top:46px;width:160px;max-height:668px;display:none;flex-direction:column;
  background:rgba(8,12,16,.88);border:1px solid #3a4a56;color:#dbe6ee;font:11px Arial,Helvetica,sans-serif;
  box-shadow:0 2px 10px rgba(0,0,0,.6);z-index:20}
.ln-head{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#141d24;border-bottom:1px solid #3a4a56;
  font-size:12px;font-weight:bold;letter-spacing:.5px;text-transform:uppercase}
.ln-list{overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:5px}
.ln-card{border:1px solid #2b3944;background:#10181f;padding:4px 5px;display:flex;flex-direction:column;gap:2px}
.ln-row{display:flex;align-items:center;gap:4px;min-width:0}
.ln-name{flex:1;min-width:0;overflow:hidden;white-space:nowrap;font-weight:bold;font-size:11px;
  display:flex;align-items:center;gap:3px}
.ln-name span{overflow:hidden;text-overflow:ellipsis}
.ln-sub{font-size:10px;color:#8fa5b5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ln-btn{flex:none;width:22px;height:18px;padding:0;display:flex;align-items:center;justify-content:center;
  cursor:pointer;border:1px solid #4a6070;background:#7a1f1f;color:#fff}
.ln-btn:disabled{background:#2b3944;color:#8fa5b5;cursor:default}
.ln-empty{color:#8fa5b5;font-size:10px;padding:4px 2px}
.ln-foot{padding:5px 8px;border-top:1px solid #3a4a56;color:#8fa5b5;font-size:10px;white-space:nowrap}
`;

/** Skor tim: skor eksplisit dari feed, kalau tidak ada pakai rounds, lalu kills. */
function teamScore(r: LiveNowRoom, fr: boolean): number {
  const direct = fr ? r.frScore : r.ctScore;
  if (typeof direct === "number") return direct;
  return (fr ? r.frRounds || r.frKills : r.ctRounds || r.ctKills) || 0;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Strip "Live Now" (koordinat desain 1024x768): kiri lbRoomWin, di bawah menu bar. */
export class LiveNowPanel {
  private root = document.createElement("div");
  private listEl = document.createElement("div");
  private footEl = document.createElement("div");
  private timer: ReturnType<typeof setInterval> | undefined;
  private rooms: LiveNowRoom[] = [];
  private watchers = 0;
  private watchMax = 0;
  private visible = false;
  private seq = 0;

  constructor(
    host: HTMLElement,
    private onWatch: (t: LiveNowTarget) => void,
  ) {
    this.root.className = "ln";
    this.root.dataset.liveNow = "";
    this.root.innerHTML = `<style>${CSS}</style><div class="ln-head">${ICON.dot}<span>Quick Live</span></div>`;
    this.listEl.className = "ln-list";
    this.footEl.className = "ln-foot";
    this.root.append(this.listEl, this.footEl);
    host.appendChild(this.root);

    // satu listener untuk semua tombol Watch
    this.listEl.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-i]");
      const r = btn && this.rooms[Number(btn.dataset.i)];
      if (r?.watchFree) {
        this.onWatch({ serverId: r.serverId, channel: r.channelId, roomId: r.roomId, hasPassword: !!r.hasPassword });
      }
    });
    this.render();
  }

  /** Tampil/sembunyi bersama halaman lobi; polling mulai saat tampil, berhenti saat sembunyi. */
  setVisible(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    this.root.style.display = on ? "flex" : "none";
    clearInterval(this.timer);
    this.timer = undefined;
    if (on) {
      void this.poll();
      this.timer = setInterval(() => void this.poll(), POLL_MS);
    }
  }

  /** Hapus panel dan hentikan polling (layar lobi sudah tidak ada). */
  dispose(): void {
    this.setVisible(false);
    this.root.remove();
  }

  private async poll(): Promise<void> {
    const seq = ++this.seq;
    try {
      const res = await fetch(`${location.origin}/api/live`);
      if (!res.ok) return;
      const j = (await res.json()) as { rooms?: LiveNowRoom[]; watchers?: number; watchMax?: number };
      if (seq !== this.seq || !this.visible) return;
      this.rooms = Array.isArray(j.rooms) ? j.rooms : [];
      this.watchers = Number(j.watchers) || 0;
      this.watchMax = Number(j.watchMax) || 0;
      this.render();
    } catch {
      /* feed best-effort: pertahankan daftar terakhir, poll berikutnya mencoba lagi */
    }
  }

  private render(): void {
    const shown = this.rooms.slice(0, MAX_SHOWN);
    this.listEl.innerHTML = shown.length
      ? shown
          .map((r, i) => {
            const name = esc(r.name || "Room");
            const kind = r.scoreKind && r.scoreKind !== "rounds" ? ` · ${r.scoreKind}` : "";
            const tip = esc(
              `${r.name || "Room"} · ${stageName(r.mapId)} · ${r.players} playing · ${r.watchers} watching${kind}`,
            );
            return `<div class="ln-card" title="${tip}">
              <div class="ln-row">
                <span class="ln-name">${ICON.dot}<span>${name}</span>${r.hasPassword ? ICON.lock : ""}</span>
                <button type="button" class="ln-btn" data-i="${i}" aria-label="${r.watchFree ? "Watch" : "Full"}" ${r.watchFree ? "" : "disabled"}>${r.watchFree ? ICON.play : ICON.full}</button>
              </div>
              <div class="ln-sub"><b style="color:#ffb04d">FR ${teamScore(r, true)}</b> – <b style="color:#7db4ff">${teamScore(r, false)} CT</b> · ${r.players}p · ${r.watchers}w</div>
            </div>`;
          })
          .join("")
      : `<div class="ln-empty">No live match right now.</div>`;
    this.footEl.textContent = this.watchMax === null ? `${this.rooms.length} live · ${this.watchers} watching` : `${this.rooms.length} live · ${this.watchers} watching`;
  }
}