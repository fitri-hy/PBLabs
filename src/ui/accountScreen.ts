import { registerAccount, loginAccount, guestAccount, tokenToBytes, AccountApiError } from "../net/accountApi.js";
import { Stage } from "../lobby/ui/LayoutRenderer.ts";
import { canOfferInstall, installHint, onInstallChange, promptInstall } from "../pwa/install.ts";

/** A live match picked on the landing page (GET /api/live): carried through login into the lobby, where
 *  Lobby2017.watchRoom joins it as a delayed spectator (observer seat 16/17). serverId is the row id of the
 *  live entry (the same id serverRowId uses on the 2400 list); channel is the channel index in that row. */
export interface LandingWatchTarget {
  serverId: number;
  channel: number;
  roomId: number;
  hasPassword: boolean;
}

export interface AccountSession {
  token: Uint8Array;
  username: string;
  watch?: LandingWatchTarget;
  /** Ephemeral Watch-only guest (POST /api/guest): the lobby opens with every action except Watch refused,
   *  and the pending `watch` is drained as soon as the channel is entered. Not a saved session. */
  guestWatch?: boolean;
  /** ISO expiry of the guest token: past it the lobby refuses to start a Watch. */
  guestExpiresAt?: string;
}

const STYLE_ID = "pb-modern-account-screen-style";
const LOGIN_ART = "/assets/ui/cross/brand/login-bg.jpg";

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Barlow:wght@400;500;600;800;900&display=swap');

    .pb-acc {
      --pb-bg: #0c1117;
      --pb-panel: #121922;
      --pb-field: #0c1117;
      --pb-line: #243040;
      --pb-line-strong: #3a4a60;
      --pb-text: #e8edf3;
      --pb-muted: #8a99ad;
      --pb-accent: #4cc3ff;
      --pb-accent-hover: #7ad3ff;
      --pb-on-accent: #06121c;
      --pb-danger: #ff6b6b;

      position: fixed;
      inset: 0;
      z-index: 10000;
      display: flex;
      background: var(--pb-bg);
      color: var(--pb-text);
      font-family: 'Barlow', system-ui, sans-serif;
      height: 100vh;
      height: 100dvh;
      overflow: hidden;
      box-sizing: border-box;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
    }
    .pb-acc *, .pb-acc *::before, .pb-acc *::after { box-sizing: border-box; }
    .pb-acc [hidden] { display: none !important; }

    /* Background art: desaturated and darkened, no glow */
    .pb-acc__bg {
      position: absolute;
      inset: 0;
      background: #0c1117 url(${LOGIN_ART}) no-repeat 30% center;
      background-size: cover;
      filter: grayscale(0.7) brightness(0.5) contrast(1.1);
      transform: scale(1.02);
    }
    .pb-acc__shade {
      position: absolute;
      inset: 0;
      background:
        linear-gradient(90deg, rgba(12,17,23,0.35) 0%, rgba(12,17,23,0.75) 55%, rgba(12,17,23,0.96) 100%),
        linear-gradient(0deg, rgba(12,17,23,0.85) 0%, rgba(12,17,23,0) 40%);
    }

    /* Hero (left) */
    .pb-acc__hero {
      position: relative;
      flex: 1 1 auto;
      display: none;
      flex-direction: column;
      justify-content: flex-start;
      padding: 40px 56px 56px;
      min-width: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: var(--pb-line-strong) transparent;
    }

    /* Wordmark: solid accent tile + heavy condensed type, slightly italicised */
    .pb-acc__wordmark {
      display: flex;
      justify-content: flex-start;
      align-items: stretch;
      width: fit-content;
      margin: 0;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: clamp(64px, 9vw, 176px);
      line-height: 0.9;
      letter-spacing: -0.015em;
      text-transform: uppercase;
      color: var(--pb-text);
      transform: skewX(-7deg);
      transform-origin: left bottom;
      white-space: nowrap;
    }
    .pb-acc__wm-pb {
      flex: 0 0 auto;
      padding: 0.05em 0.2em 0.02em 0.1em;
      background: var(--pb-accent);
      color: var(--pb-on-accent);
      clip-path: polygon(0 0, 100% 0, calc(100% - 0.14em) 100%, 0 100%);
    }
    .pb-acc__wm-labs {
      flex: 0 0 auto;
      padding: 0.05em 0 0.02em 0.14em;
    }

    .pb-acc__rule {
      position: relative;
      width: min(100%, 420px);
      height: 1px;
      margin: 26px 0 0;
      background: var(--pb-line-strong);
    }

    .pb-acc__rule::before {
      content: '';
      position: absolute;
      left: 0;
      top: -1px;
      width: 72px;
      height: 3px;
      background: var(--pb-accent);
    }

    .pb-acc__tagline {
      margin: 20px 0 24px;
      max-width: 420px;
      font-size: 18px;
      line-height: 1.5;
      text-align: left;
      color: var(--pb-muted);
    }

    .pb-acc__stage {
      position: relative;
      width: 100%;
      height: min(95vh, 960px);
      min-height: 560px;
      margin-top: 8px;
      display: flex;
      justify-content: center;
      align-items: stretch;
      gap: -48px; /* ubah ke -24px atau -72px jika ingin makin dempet */
    }

    /* Landing stage: two hero fighters side by side (REBEL left, SWAT right), each drag to rotate */
    .pb-acc__stage {
      position: relative;
      width: 100%;
      height: min(75vh, 720px);
      min-height: 420px;
      margin-top: 8px;
      display: flex;
      gap: 12px;
    }
    .pb-land-fighter {
      position: relative;
      flex: 0 1 auto;
      width: clamp(220px, 28vw, 360px);
      min-width: 0;
    }
    .pb-land-stage-host { position: absolute; inset: 0; }
    .pb-land-stage-host canvas { left: 0 !important; top: 0 !important; }
    .pb-land-fighter-name {
      position: absolute;
      left: 50%;
      bottom: 8px;
      transform: translateX(-50%);
      text-align: center;
      white-space: nowrap;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 22px;
      letter-spacing: 0.03em;
      pointer-events: none;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.85);
    }
    .pb-land-fighter[data-team="rebel"] .pb-land-fighter-name { color: #ff7a59; }
    .pb-land-fighter[data-team="swat"] .pb-land-fighter-name { color: var(--pb-accent); }
    .pb-land-hint { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--pb-muted); margin-top: 8px; text-align: center; }
    .pb-land-loading {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: var(--pb-muted);
      font-size: 13px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      pointer-events: none;
    }
    .pb-land-cta { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 14px; }
    .pb-land-cta button {
      appearance: none;
      height: 48px;
      padding: 0 26px;
      border: 1px solid var(--pb-line-strong);
      background: transparent;
      color: var(--pb-text);
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 20px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .pb-land-cta button:hover { border-color: var(--pb-accent); background: rgba(76, 195, 255, 0.1); }
    .pb-land-cta button:first-child {
      background: var(--pb-accent);
      border-color: var(--pb-accent);
      color: var(--pb-on-accent);
    }
    .pb-land-cta button:first-child:hover { background: var(--pb-accent-hover); }

    /* Landing sections (weapons / maps / stats) */
    .pb-land-sec { margin-top: 44px; width: 100%; }
    .pb-land-sec-head { display: flex; align-items: baseline; gap: 14px; margin-bottom: 16px; }
    .pb-land-sec-title {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 34px;
      line-height: 1;
      margin: 0;
      text-transform: uppercase;
    }
    .pb-land-sec-note { font-size: 13px; color: var(--pb-muted); }
    .pb-land-weapons { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 10px; scrollbar-width: thin; }
    .pb-land-wcard {
      flex: 0 0 210px;
      text-align: left;
      appearance: none;
      background: var(--pb-panel);
      border: 1px solid var(--pb-line);
      color: var(--pb-text);
      padding: 16px;
      cursor: pointer;
      font-family: 'Barlow', sans-serif;
    }
    .pb-land-wcard:hover { border-color: var(--pb-line-strong); }
    .pb-land-wcard[aria-pressed="true"] { border-color: var(--pb-accent); }
    .pb-land-wname {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 24px;
      line-height: 1;
      margin-bottom: 12px;
    }
    .pb-land-bar-row { display: grid; grid-template-columns: 58px 1fr 34px; align-items: center; gap: 8px; margin-top: 7px; font-size: 12px; color: var(--pb-muted); }
    .pb-land-bar { height: 5px; background: var(--pb-line); }
    .pb-land-bar i { display: block; height: 100%; background: var(--pb-accent); }
    .pb-land-bar-row b { color: var(--pb-text); font-weight: 600; text-align: right; }
    .pb-land-maps { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .pb-land-mcard {
      appearance: none;
      text-align: left;
      background: var(--pb-panel);
      border: 1px solid var(--pb-line);
      color: var(--pb-text);
      padding: 0;
      cursor: pointer;
      font-family: 'Barlow', sans-serif;
      overflow: hidden;
    }
    .pb-land-mcard:hover { border-color: var(--pb-line-strong); }
    .pb-land-mthumb {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      background: #0e151d;
    }
    .pb-land-mthumb-wrap { position: relative; }
    .pb-land-mthumb-wrap .pb-land-loading { font-size: 11px; }
    .pb-land-mbody { padding: 10px 12px 12px; }
    .pb-land-mname {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 22px;
      line-height: 1.05;
      margin-bottom: 8px;
    }
    .pb-land-badges { display: flex; flex-wrap: wrap; gap: 5px; }
    .pb-land-badge {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: var(--pb-accent);
      border: 1px solid rgba(76, 195, 255, 0.4);
      padding: 2px 7px;
    }
    /* Preview modal (weapon + map 3D) */
    .pb-land-modal {
      position: fixed;
      inset: 0;
      z-index: 10001;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(6, 10, 15, 0.88);
      padding: 20px;
    }
    .pb-land-modal-card {
      position: relative;
      width: min(920px, 100%);
      max-height: calc(100dvh - 40px);
      overflow-y: auto;
      background: var(--pb-panel);
      border: 1px solid var(--pb-line);
      padding: 18px 18px 16px;
    }
    .pb-land-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .pb-land-modal-title {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 32px;
      line-height: 1;
      margin: 0;
    }
    .pb-land-modal-sub { color: var(--pb-muted); font-size: 13px; margin-top: 4px; }
    .pb-land-modal-close {
      appearance: none;
      flex: 0 0 auto;
      width: 40px;
      height: 40px;
      border: 1px solid var(--pb-line-strong);
      background: transparent;
      color: var(--pb-text);
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
    }
    .pb-land-modal-close:hover { border-color: var(--pb-accent); }
    .pb-land-modal-stage {
      position: relative;
      width: 100%;
      height: min(56vh, 480px);
      min-height: 280px;
      margin-top: 14px;
      background: rgba(12, 17, 23, 0.6);
      border: 1px solid var(--pb-line);
      overflow: hidden;
    }
    .pb-land-modal-stage canvas { display: block; }
    .pb-land-modal-host { position: absolute; inset: 0; }
    .pb-land-modal-host canvas { left: 0 !important; top: 0 !important; }
    .pb-land-modal-stats { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
    .pb-land-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
    .pb-land-stat-card { background: var(--pb-panel); border: 1px solid var(--pb-line); padding: 16px; }
    .pb-land-stat-card:first-child {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
    }
    .pb-land-stat-title {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 20px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    .pb-land-online-n {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 56px;
      line-height: 1;
      color: var(--pb-accent);
    }
    .pb-land-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .pb-land-table th, .pb-land-table td { padding: 6px 4px; text-align: left; border-bottom: 1px solid var(--pb-line); }
    .pb-land-table th { color: var(--pb-muted); font-weight: 600; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; }
    .pb-land-table td:last-child, .pb-land-table th:last-child { text-align: right; }
    .pb-land-empty { color: var(--pb-muted); font-size: 13px; } .pb-acc__tagline { margin-bottom: 24px; }

    /* Live now: compact two-line cards, icon-only Watch button */
    .pb-land-live { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
    .pb-land-live-card { background: var(--pb-panel); border: 1px solid var(--pb-line); padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; }
    .pb-land-live-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .pb-land-live-name {
      flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px;
      font-family: 'Barlow Condensed', sans-serif; font-weight: 700; font-size: 18px; line-height: 1.1;
    }
    .pb-land-live-name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pb-land-live-dot { flex: 0 0 auto; width: 8px; height: 8px; }
    .pb-land-live-name svg:not(.pb-land-live-dot) { flex: 0 0 auto; width: 12px; height: 12px; color: var(--pb-muted); }
    .pb-land-live-sub { font-size: 12px; color: var(--pb-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pb-land-live-sub b { color: var(--pb-text); }
    .pb-land-live-watch {
      appearance: none; flex: 0 0 auto; width: 34px; height: 28px; padding: 0; display: grid; place-items: center;
      border: 1px solid var(--pb-accent); background: rgba(76,195,255,0.08); color: var(--pb-accent);
      cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease;
    }
    .pb-land-live-watch svg { width: 14px; height: 14px; }
    .pb-land-live-watch:hover:not(:disabled) { background: var(--pb-accent); color: var(--pb-on-accent); }
    .pb-land-live-watch:disabled { opacity: 0.45; cursor: not-allowed; }

    .pb-land-rank {
      flex: 0 0 24px;
      display: inline-block;
      width: 24px;
      height: 24px;
      background-repeat: no-repeat;
    }

    .pb-land-cm {
      flex: 0 0 24px;
      display: block;
      width: 24px;
      height: 24px;
    }

    /* Panel (right) */
    .pb-acc__panel {
      position: relative;
      width: 100%;
      flex: 0 0 auto;
      min-height: 100%;
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding:
        max(32px, env(safe-area-inset-top))
        max(24px, env(safe-area-inset-right))
        max(32px, env(safe-area-inset-bottom))
        max(24px, env(safe-area-inset-left));
      background: var(--pb-panel);
      border-left: 1px solid var(--pb-line);
      animation: pb-acc-in 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes pb-acc-in {
      from { opacity: 0; transform: translateX(24px); }
      to   { opacity: 1; transform: translateX(0); }
    }

    .pb-acc__panel > * { width: 100%; max-width: 420px; flex: 0 0 auto; }
    .pb-acc__brand {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: auto;
      margin-bottom: 32px;
    }
    .pb-acc__brand-mark {
      padding: 1px 9px 1px 6px;
      background: var(--pb-accent);
      color: var(--pb-on-accent);
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 24px;
      line-height: 1.15;
      text-transform: uppercase;
      clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
    }
    .pb-acc__brand-name {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 800;
      font-size: 26px;
      letter-spacing: 0.01em;
      text-transform: uppercase;
    }
    .pb-acc__brand-tag {
      font-size: 13px;
      color: var(--pb-muted);
    }

    /* Mode switch */
    .pb-acc__tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 1px solid var(--pb-line);
      margin-bottom: 28px;
    }
    .pb-acc__tab {
      position: relative;
      appearance: none;
      background: none;
      border: 0;
      padding: 0 0 14px;
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 600;
      font-size: 22px;
      letter-spacing: 0.02em;
      color: var(--pb-muted);
      cursor: pointer;
      text-align: left;
      transition: color 0.15s ease;
    }
    .pb-acc__tab:hover { color: var(--pb-text); }
    .pb-acc__tab[aria-selected="true"] { color: var(--pb-text); }
    .pb-acc__tab[aria-selected="true"]::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -1px;
      height: 3px;
      background: var(--pb-accent);
    }

    .pb-acc__heading {
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 40px;
      line-height: 1;
      margin: 0 0 6px;
    }
    .pb-acc__sub {
      margin: 0 0 26px;
      font-size: 15px;
      color: var(--pb-muted);
    }

    /* Fields */
    .pb-acc__group { margin-bottom: 16px; }
    .pb-acc__label {
      display: block;
      margin-bottom: 7px;
      font-size: 13px;
      font-weight: 600;
      color: var(--pb-muted);
    }
    .pb-acc__field {
      display: flex;
      align-items: center;
      height: 48px;
      background: var(--pb-field);
      border: 1px solid var(--pb-line);
      border-radius: 2px;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .pb-acc__field:hover { border-color: var(--pb-line-strong); }
    .pb-acc__field:focus-within {
      border-color: var(--pb-accent);
      background: #0e151d;
    }
    .pb-acc__icon {
      flex: 0 0 auto;
      width: 44px;
      display: grid;
      place-items: center;
      color: var(--pb-muted);
    }
    .pb-acc__field:focus-within .pb-acc__icon { color: var(--pb-accent); }
    .pb-acc__icon svg { width: 18px; height: 18px; }

    .pb-account-input {
      flex: 1 1 auto;
      min-width: 0;
      height: 100%;
      padding: 0 14px 0 0;
      background: transparent;
      border: 0;
      outline: none;
      color: var(--pb-text);
      font-family: 'Barlow', sans-serif;
      font-size: 16px; /* 16px agar tidak auto-zoom di HP */
      font-weight: 500;
      caret-color: var(--pb-accent);
    }
    .pb-account-input::placeholder { color: #55657a; }
    .pb-account-input:-webkit-autofill,
    .pb-account-input:-webkit-autofill:hover,
    .pb-account-input:-webkit-autofill:focus {
      -webkit-text-fill-color: #e8edf3 !important;
      -webkit-box-shadow: 0 0 0 1000px #0c1117 inset !important;
      transition: background-color 5000s ease-in-out 0s;
    }
    .pb-land-cell-inline {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      vertical-align: middle;
      line-height: 1.2;
    }

    .pb-land-cell-title {
      display: inline-block;
    }
    .pb-acc__peek {
      flex: 0 0 auto;
      width: 44px;
      height: 100%;
      display: grid;
      place-items: center;
      background: none;
      border: 0;
      color: var(--pb-muted);
      cursor: pointer;
    }
    .pb-acc__peek:hover { color: var(--pb-text); }
    .pb-acc__peek svg { width: 18px; height: 18px; }

    .pb-acc__hint {
      margin-top: 6px;
      font-size: 12px;
      color: #66768b;
    }

    /* Submit */
    .pb-account-btn {
      width: 100%;
      height: 52px;
      margin-top: 10px;
      border: 0;
      border-radius: 2px;
      background: var(--pb-accent);
      color: var(--pb-on-accent);
      font-family: 'Barlow Condensed', sans-serif;
      font-weight: 700;
      font-size: 22px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      cursor: pointer;
      transition: background-color 0.15s ease, transform 0.1s ease;
    }
    .pb-account-btn:hover:not(:disabled) { background: var(--pb-accent-hover); }
    .pb-account-btn:active:not(:disabled) { transform: translateY(1px); }
    .pb-account-btn:disabled { opacity: 0.55; cursor: not-allowed; }

    /* Install Application (iOS / Android only, under the submit button) */
    .pb-account-btn--install {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      background: transparent;
      color: var(--pb-text);
      border: 1px solid var(--pb-line-strong);
    }
    .pb-account-btn--install:hover:not(:disabled) { background: rgba(76, 195, 255, 0.1); border-color: var(--pb-accent); }
    .pb-account-btn--install svg { width: 20px; height: 20px; flex: 0 0 auto; }
    .pb-acc__install-hint {
      margin-top: 10px;
      padding: 10px 12px;
      background: #0e151d;
      border: 1px solid var(--pb-line);
      border-left: 3px solid var(--pb-accent);
      border-radius: 2px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--pb-muted);
    }
    .pb-account-error {
      display: none;
      margin-top: 16px;
      padding: 11px 14px;
      background: rgba(255, 107, 107, 0.1);
      border: 1px solid rgba(255, 107, 107, 0.35);
      border-left: 3px solid var(--pb-danger);
      border-radius: 2px;
      color: #ffb3b3;
      font-size: 14px;
      font-weight: 500;
      line-height: 1.4;
    }
    .pb-account-error.visible { display: block; }

    .pb-acc__foot {
      margin-top: 32px;
      margin-bottom: auto;
      padding-top: 18px;
      border-top: 1px solid var(--pb-line);
      font-size: 12px;
      color: #98a6b8;
      text-align: center;
    }

    .pb-acc :focus-visible {
      outline: 2px solid var(--pb-accent);
      outline-offset: 2px;
    }
    .pb-acc__field :focus-visible { outline: none; }

    /* Mobile / tablet portrait: the landing is the first screen, the account panel follows below it
       (one scrollable page; the desktop keeps the two-column split further down) */
    @media (max-width: 899px) {
      .pb-acc { flex-direction: column; overflow-y: auto; }
      .pb-acc__hero {
        display: flex;
        flex: 0 0 auto;
        overflow: visible;
        padding:
          max(24px, env(safe-area-inset-top))
          max(18px, env(safe-area-inset-right))
          8px
          max(18px, env(safe-area-inset-left));
      }
      .pb-acc__panel {
        flex: 0 0 auto;
        min-height: 0;
        overflow: visible;
        border-left: 0;
        border-top: 1px solid var(--pb-line);
      }
      .pb-acc__wordmark {
        display: flex;
        justify-content: flex-start;
        align-items: stretch;
        width: fit-content;
        margin: 0;
        font-family: 'Barlow Condensed', sans-serif;
        font-weight: 800;
        font-size: clamp(64px, 9vw, 176px);
        line-height: 0.9;
        letter-spacing: -0.015em;
        text-transform: uppercase;
        color: var(--pb-text);
        transform: skewX(-7deg);
        transform-origin: left bottom;
        white-space: nowrap;
      }
      .pb-acc__tagline { font-size: 16px; }
    }

    /* Touch devices: bigger tap targets */
    @media (pointer: coarse) {
      .pb-acc__tab { min-height: 44px; padding-bottom: 14px; }
      .pb-acc__peek { width: 48px; }
      .pb-acc__field { height: 50px; }
    }

    /* Small phones, portrait */
    @media (max-width: 480px) {
      .pb-acc__panel {
        justify-content: flex-start;
        padding:
          max(24px, env(safe-area-inset-top))
          max(18px, env(safe-area-inset-right))
          max(24px, env(safe-area-inset-bottom))
          max(18px, env(safe-area-inset-left));
      }
      .pb-acc__brand { margin-bottom: 24px; }
      .pb-acc__heading { font-size: 34px; }
      .pb-account-btn { height: 50px; }
    }
    @media (max-width: 360px) {
      .pb-acc__heading { font-size: 30px; }
      .pb-acc__tab { font-size: 19px; }
      .pb-acc__sub { font-size: 14px; }
    }

    /* Tablet landscape and desktop: hero plus angled panel */
    @media (min-width: 900px) and (min-height: 561px) {
      .pb-acc__hero { display: flex; }
      .pb-acc__panel {
        width: 480px;
        padding:
          max(48px, env(safe-area-inset-top))
          max(56px, env(safe-area-inset-right))
          max(48px, env(safe-area-inset-bottom))
          88px;
        border-left: 0;
        clip-path: polygon(56px 0, 100% 0, 100% 100%, 0 100%);
      }
    }
    @media (min-width: 1400px) and (min-height: 561px) {
      .pb-acc__panel { width: 540px; }
    }

    /* Phones in landscape and any short window: compact two-column layout */
    @media (orientation: landscape) and (max-height: 560px) {
      .pb-acc__hero {
        display: flex;
        padding: 20px 28px 20px max(28px, env(safe-area-inset-left));
      }
      .pb-acc__wordmark { font-size: min(26vh, 104px, 11vw); }
      .pb-acc__tagline { display: none; }
      .pb-acc__rule { margin-top: 14px; }

      .pb-acc__panel {
        width: clamp(340px, 48vw, 460px);
        justify-content: flex-start;
        padding:
          max(14px, env(safe-area-inset-top))
          max(20px, env(safe-area-inset-right))
          max(14px, env(safe-area-inset-bottom))
          24px;
        border-left: 1px solid var(--pb-line);
        clip-path: none;
      }
      .pb-acc__brand, .pb-acc__sub, .pb-acc__foot { display: none; }
      .pb-acc__tabs { margin-top: auto; margin-bottom: 12px; }
      .pb-acc__tab { font-size: 20px; min-height: 0; padding-bottom: 8px; }
      .pb-acc__heading { font-size: 28px; margin-bottom: 12px; }
      .pb-acc__group { margin-bottom: 10px; }
      .pb-acc__label { margin-bottom: 4px; font-size: 12px; }
      .pb-acc__field { height: 42px; }
      .pb-acc__peek { width: 44px; }
      .pb-account-btn { height: 44px; margin-top: 4px; font-size: 20px; }
      .pb-account-error { margin-top: 10px; padding: 8px 12px; font-size: 13px; }
      .pb-acc__panel > :last-child { margin-bottom: auto; }
    }
    /* Very narrow landscape: form only */
    @media (orientation: landscape) and (max-height: 560px) and (max-width: 639px) {
      .pb-acc { flex-direction: row; overflow: hidden; }
      .pb-acc__hero { display: none; }
      .pb-acc__panel { width: 100%; }
    }

    @media (prefers-reduced-motion: reduce) {
      .pb-acc__panel { animation: none; }
      .pb-account-btn, .pb-acc__field { transition: none; }
    }
    /* ===== Lobby skin: login / register form only (app.ts .lb-skin-* / .lb-btn) ===== */
    .pb-acc .pb-acc__panel { font-family: 'Barlow', 'Segoe UI', Arial, sans-serif; background: linear-gradient(180deg, rgba(18,25,34,.94), rgba(12,17,23,.96)); border-left: 1px solid var(--pb-line); }
    .pb-acc .pb-acc__brand-name, .pb-acc .pb-acc__brand-mark { font-family: 'Barlow', sans-serif; font-weight: 900; }

    /* header bar (.lb-skin-head) */
    .pb-acc .pb-acc__heading {
      display: flex; align-items: center; min-height: 38px; padding: 0 16px; margin-bottom: 10px;
      font: 900 14px 'Barlow', sans-serif; letter-spacing: 2.2px; text-transform: uppercase; color: #eaf4ff;
      background: linear-gradient(180deg, #31465f, #182635 52%, #0d141e);
      border-bottom: 2px solid var(--pb-accent);
      box-shadow: inset 0 1px 0 rgba(180,220,255,.22), inset 0 -6px 14px rgba(0,0,0,.5), inset 4px 0 0 var(--pb-accent);
    }

    /* mode tabs (.lb-chat-tab) */
    .pb-acc .pb-acc__tabs { gap: 4px; border-bottom: 0; margin-bottom: 12px; }
    .pb-acc .pb-acc__tab {
      height: 42px; min-height: 42px; padding: 0; text-align: center; color: var(--pb-muted);
      font: 800 15px 'Barlow', sans-serif; letter-spacing: 1.4px; text-transform: uppercase;
      border: 1px solid #2b3a4e; background: linear-gradient(180deg, #1a2432, #0d131b 55%, #0a0f16);
      clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
    }
    .pb-acc .pb-acc__tab:hover { color: var(--pb-text); border-color: var(--pb-accent); }
    .pb-acc .pb-acc__tab[aria-selected="true"] { color: #fff; border-color: #7ad3ff; background: linear-gradient(180deg, #2f9bd8, #1c6ea8 55%, #144a73); }
    .pb-acc .pb-acc__tab[aria-selected="true"]::after { display: none; }

    /* fields (.lb-create-field) */
    .pb-acc .pb-acc__label { font-size: 11px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #7ad3ff; }
    .pb-acc .pb-acc__field { background: linear-gradient(180deg, #0d131b, #131c28 55%, #182635); box-shadow: inset 0 1px 0 rgba(138,180,220,.1), inset 0 -2px 6px rgba(0,0,0,.45); }
    .pb-acc .pb-acc__field:focus-within { border-color: var(--pb-accent); }

    /* buttons (.lb-btn) */
    .pb-acc .pb-account-btn {
      border: 1px solid #7ad3ff; border-radius: 2px; color: #06121c;
      background: linear-gradient(180deg, #8fd8ff, #4cc3ff 48%, #1c6ea8 52%, #2f9bd8);
      clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.5), inset 0 -4px 10px rgba(6,18,28,.32);
    }
    .pb-acc .pb-account-btn { font: 900 17px 'Barlow', sans-serif; letter-spacing: 1.4px; }
    .pb-acc .pb-account-btn:hover:not(:disabled) {
      background: linear-gradient(180deg, #b3e6ff, #62caff 48%, #2593d4 52%, #45b6f0); color: #06121c;
    }
    .pb-acc .pb-account-btn--install {
      color: #cfe2f2; border-color: #3a4a60; background: linear-gradient(180deg, #26364a, #131c28 52%, #0d141e);
    }
    .pb-acc .pb-account-btn--install:hover:not(:disabled) {
      color: #fff; border-color: var(--pb-accent); background: linear-gradient(180deg, #31465f, #182635 52%, #101926);
    }
    /* clip-path would cut an outside focus ring */
    .pb-acc .pb-account-btn:focus-visible, .pb-acc .pb-acc__tab:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }

    /* desktop: straight panel edge like the lobby panels, no slanted cut */
    @media (min-width: 900px) and (min-height: 561px) {
      .pb-acc .pb-acc__panel { clip-path: none; padding-left: 40px; padding-right: 40px; }
    }
  `;
  document.head.appendChild(style);
}

const ICON_USER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>`;
const ICON_MAIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3.5 6.5 8.5 7 8.5-7"/></svg>`;
const ICON_LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>`;
const ICON_EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const ICON_EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A16.6 16.6 0 0 0 2 12s3.5 7 10 7c1.5 0 2.9-.4 4.1-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;

const ICON_INSTALL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/></svg>`;

// Live now icons
const ICON_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`;
const ICON_BAN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>`;
const ICON_LIVE_DOT = `<svg class="pb-land-live-dot" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="4" fill="#ff4040"/></svg>`;

export function showAccountScreen(onDirectBattle?: (net: import("../net/battle.ts").PbBattleNet, room: import("../net/roomClient.ts").RoomClient) => void): Promise<AccountSession & { watch?: LandingWatchTarget }> {
  ensureStyles();

  return new Promise((resolve) => {
    let pendingWatch: LandingWatchTarget | null = null;
    let guestBusy = false;
    // Direct Watch (no login, no lobby): click -> ephemeral guest -> Auth/Game/channel -> join as watcher ->
    // the live battle, fullscreen. The landing overlay is dropped only once the battle is up; on any failure
    // it stays (the clicked card just re-enables) and the account form remains usable throughout.
    async function watchDirectFromLanding(target: LandingWatchTarget): Promise<void> {
      if (guestBusy) return;
      guestBusy = true;
      try {
        const { watchDirect } = await import("../net/directWatch.ts");
        await watchDirect(target, {
          onBattle: (net, room) => {
            protectionController.abort();
            offInstall();
            overlay.remove();
            onDirectBattle?.(net, room);
          },
          status: (m) => { const el = overlay.querySelector(".pb-land-live-note"); if (el) el.textContent = m; },
        });
      } catch (err) {
        guestBusy = false;
        showError(err instanceof AccountApiError ? err.message : err instanceof Error && err.message ? err.message : "Could not start a guest session.");
      }
    }
    const overlay = document.createElement("div");
    overlay.className = "pb-acc";

    overlay.innerHTML = `
      <div class="pb-acc__bg"></div>
      <div class="pb-acc__shade"></div>

      <section class="pb-acc__hero" aria-label="PBLabs landing">
        <h1 class="pb-acc__wordmark" aria-label="PB Labs"><span class="pb-acc__wm-pb">PB</span><span class="pb-acc__wm-labs">Labs</span></h1>
        <div class="pb-acc__rule"></div>
        <p class="pb-acc__tagline">Experience the legendary PBLabs FPS action directly in your browser—no downloads required!</p>
        <div class="pb-acc__stage" id="pb-land-stage">
          <div class="pb-land-fighter" data-team="rebel">
            <div class="pb-land-stage-host" id="pb-land-stage-rebel"></div>
            <div class="pb-land-loading" id="pb-land-stage-rebel-loading">Loading REBEL…</div>
            <div class="pb-land-fighter-name" id="pb-land-rebel-name"></div>
          </div>
          <div class="pb-land-fighter" data-team="swat">
            <div class="pb-land-stage-host" id="pb-land-stage-swat"></div>
            <div class="pb-land-loading" id="pb-land-stage-swat-loading">Loading SWAT…</div>
            <div class="pb-land-fighter-name" id="pb-land-swat-name"></div>
          </div>
        </div>

        <!--
        <div class="pb-land-cta" id="pb-land-cta">
          <button type="button" id="pb-land-play">Main sekarang</button>
          <button type="button" id="pb-land-shop">Lihat shop</button>
        </div>
        -->

        <section class="pb-land-sec" id="pb-land-live-sec">
          <div class="pb-land-sec-head">
            <h2 class="pb-land-sec-title">Live now</h2>
          </div>
          <div class="pb-land-live" id="pb-land-live"><p class="pb-land-empty">Loading…</p></div>
        </section>

        <section class="pb-land-sec" id="pb-land-weapons-sec">
          <div class="pb-land-sec-head">
            <h2 class="pb-land-sec-title">Best weapons</h2>
          </div>
          <div class="pb-land-weapons" id="pb-land-weapons"></div>
        </section>

        <section class="pb-land-sec" id="pb-land-maps-sec">
          <div class="pb-land-sec-head">
            <h2 class="pb-land-sec-title">Best Maps</h2>
          </div>
          <div class="pb-land-maps" id="pb-land-maps"></div>
        </section>

        <section class="pb-land-sec" id="pb-land-stats-sec">
          <div class="pb-land-sec-head">
            <h2 class="pb-land-sec-title">Live stats</h2>
            <span class="pb-land-sec-note" id="pb-land-stats-note"></span>
          </div>
          <div class="pb-land-stats">
            <div class="pb-land-stat-card">
              <div class="pb-land-stat-title">Online now</div>
              <div class="pb-land-online-n" id="pb-land-online">–</div>
            </div>
            <div class="pb-land-stat-card">
              <div class="pb-land-stat-title">Top clans</div>
              <div id="pb-land-clans"><p class="pb-land-empty">Loading…</p></div>
            </div>
            <div class="pb-land-stat-card">
              <div class="pb-land-stat-title">Top players</div>
              <div id="pb-land-players"><p class="pb-land-empty">Loading…</p></div>
            </div>
          </div>
        </section>
      </section>

      <div class="pb-land-modal" id="pb-land-modal" hidden role="dialog" aria-modal="true" aria-labelledby="pb-land-modal-title">
        <div class="pb-land-modal-card">
          <div class="pb-land-modal-head">
            <div>
              <h3 class="pb-land-modal-title" id="pb-land-modal-title"></h3>
              <div class="pb-land-modal-sub" id="pb-land-modal-sub"></div>
            </div>
            <button type="button" class="pb-land-modal-close" id="pb-land-modal-close" aria-label="Tutup">×</button>
          </div>
          <div class="pb-land-modal-stage" id="pb-land-modal-stage">
            <div class="pb-land-modal-host" id="pb-land-modal-host"></div>
            <div class="pb-land-loading" id="pb-land-modal-loading">Loading preview…</div>
          </div>
          <div class="pb-land-modal-stats" id="pb-land-modal-stats"></div>
        </div>
      </div>

      <main class="pb-acc__panel">
        <div class="pb-acc__brand">
          <span class="pb-acc__brand-mark">PB</span>
          <span class="pb-acc__brand-name">Labs</span>
          <span class="pb-acc__brand-tag">0.0.4</span>
        </div>

        <div class="pb-acc__tabs" role="tablist" aria-label="Account mode">
          <button class="pb-acc__tab" id="pb-acc-tab-login" role="tab" type="button" aria-selected="true">Sign in</button>
          <button class="pb-acc__tab" id="pb-acc-tab-register" role="tab" type="button" aria-selected="false">Create account</button>
        </div>

        <h2 class="pb-acc__heading" id="pb-auth-main-title">Welcome back</h2>
        <p class="pb-acc__sub" id="pb-auth-sub-title">Sign in with your username and password.</p>

        <div class="pb-acc__group">
          <label class="pb-acc__label" for="pb-acc-username">Username</label>
          <div class="pb-acc__field">
            <span class="pb-acc__icon">${ICON_USER}</span>
            <input class="pb-account-input" id="pb-acc-username" type="text" autocomplete="username" maxlength="16" placeholder="Your username" spellcheck="false" autocapitalize="off" />
          </div>
        </div>

        <div class="pb-acc__group" id="pb-acc-email-group" hidden>
          <label class="pb-acc__label" for="pb-acc-email">Email</label>
          <div class="pb-acc__field">
            <span class="pb-acc__icon">${ICON_MAIL}</span>
            <input class="pb-account-input" id="pb-acc-email" type="email" autocomplete="email" maxlength="255" placeholder="you@example.com" spellcheck="false" autocapitalize="off" />
          </div>
        </div>

        <div class="pb-acc__group">
          <label class="pb-acc__label" for="pb-acc-password">Password</label>
          <div class="pb-acc__field">
            <span class="pb-acc__icon">${ICON_LOCK}</span>
            <input class="pb-account-input" id="pb-acc-password" type="password" autocomplete="current-password" maxlength="64" placeholder="At least 6 characters" />
            <button class="pb-acc__peek" id="pb-acc-peek" type="button" aria-label="Show password">${ICON_EYE}</button>
          </div>
        </div>

        <button class="pb-account-btn" id="pb-acc-submit" type="button">Sign in</button>
        <button class="pb-account-btn pb-account-btn--install" id="pb-acc-install" type="button" hidden>${ICON_INSTALL}<span>Install Application</span></button>
        <div class="pb-acc__install-hint" id="pb-acc-install-hint" role="status" hidden></div>

        <div class="pb-account-error" id="pb-acc-error" role="alert"></div>

        <div class="pb-acc__foot">Pull the Trigger, Push Beyond the Limits.</div>
      </main>
    `;

    document.body.appendChild(overlay);

    // Suppress the browser context menu only while the account screen is open.
    // This does not block mouse button events used by game controls elsewhere.
    const protectionController = new AbortController();

    overlay.addEventListener(
      "contextmenu",
      (event) => {
        event.preventDefault();
      },
      { capture: true, signal: protectionController.signal }
    );

    // Discourage common DevTools / view-source shortcuts while this screen is active.
    // Browser-level menus and external DevTools access cannot be disabled by page code.
    window.addEventListener(
      "keydown",
      (event) => {
        const key = event.key.toLowerCase();
        const devtoolsShortcut =
          event.key === "F12" ||
          (event.ctrlKey && event.shiftKey && ["i", "j", "c"].includes(key)) ||
          (event.ctrlKey && key === "u");

        if (devtoolsShortcut) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      { capture: true, signal: protectionController.signal }
    );

    let mode: "login" | "register" = "login";
    const tabLogin = overlay.querySelector<HTMLButtonElement>("#pb-acc-tab-login")!;
    const tabRegister = overlay.querySelector<HTMLButtonElement>("#pb-acc-tab-register")!;
    const submitBtn = overlay.querySelector<HTMLButtonElement>("#pb-acc-submit")!;
    const peekBtn = overlay.querySelector<HTMLButtonElement>("#pb-acc-peek")!;
    const usernameInput = overlay.querySelector<HTMLInputElement>("#pb-acc-username")!;
    const emailGroup = overlay.querySelector<HTMLElement>("#pb-acc-email-group")!;
    const emailInput = overlay.querySelector<HTMLInputElement>("#pb-acc-email")!;
    const passwordInput = overlay.querySelector<HTMLInputElement>("#pb-acc-password")!;
    const errorBox = overlay.querySelector<HTMLElement>("#pb-acc-error")!;
    const mainTitle = overlay.querySelector<HTMLElement>("#pb-auth-main-title")!;
    const subTitle = overlay.querySelector<HTMLElement>("#pb-auth-sub-title")!;
    const installBtn = overlay.querySelector<HTMLButtonElement>("#pb-acc-install")!;
    const installHintBox = overlay.querySelector<HTMLElement>("#pb-acc-install-hint")!;

    function setMode(next: "login" | "register"): void {
      mode = next;
      const isLogin = next === "login";
      tabLogin.setAttribute("aria-selected", String(isLogin));
      tabRegister.setAttribute("aria-selected", String(!isLogin));
      mainTitle.textContent = isLogin ? "Welcome back" : "Create your account";
      subTitle.textContent = isLogin
        ? "Sign in with your username and password."
        : "Pick a username and register to start playing.";
      submitBtn.textContent = isLogin ? "Sign in" : "Create account";
      passwordInput.autocomplete = isLogin ? "current-password" : "new-password";
      emailGroup.hidden = isLogin;
      if (isLogin) emailInput.value = "";
      hideError();
    }

    function showError(message: string): void {
      errorBox.textContent = message;
      errorBox.classList.add("visible");
    }

    function hideError(): void {
      errorBox.classList.remove("visible");
    }

    tabLogin.addEventListener("click", () => setMode("login"));
    tabRegister.addEventListener("click", () => setMode("register"));

    peekBtn.addEventListener("click", () => {
      const showing = passwordInput.type === "text";
      passwordInput.type = showing ? "password" : "text";
      peekBtn.innerHTML = showing ? ICON_EYE : ICON_EYE_OFF;
      peekBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });

    async function submit(): Promise<void> {
      hideError();
      const username = usernameInput.value.trim();
      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!/^[a-zA-Z0-9_]{4,16}$/.test(username)) {
        showError("Username must be 4-16 characters (letters, numbers, _)");
        return;
      }
      if (password.length < 6) {
        showError("Password must be at least 6 characters long");
        return;
      }
      if (mode === "register" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError("Please enter a valid email address");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Authenticating...";

      try {
        const result = mode === "login"
          ? await loginAccount(username, password)
          : await registerAccount(username, password, email);

        protectionController.abort();
        offInstall();
        overlay.remove();
        resolve({ token: tokenToBytes(result.token), username: result.nickname, watch: pendingWatch ?? undefined });
      } catch (err) {
        const message = err instanceof AccountApiError ? err.message : "Connection failed with the authentication server.";
        showError(message);
        submitBtn.disabled = false;
        submitBtn.textContent = mode === "login" ? "Sign in" : "Create account";
      }
    }

    submitBtn.addEventListener("click", () => void submit());
    // PWA: the button exists on iOS / Android only and goes away once the app is installed
    const syncInstall = (): void => {
      installBtn.hidden = !canOfferInstall();
      if (installBtn.hidden) installHintBox.hidden = true;
    };
    syncInstall();
    const offInstall = onInstallChange(syncInstall);
    installBtn.addEventListener("click", () => {
      void promptInstall().then((r) => {
        if (r === "manual") {
          installHintBox.textContent = installHint();
          installHintBox.hidden = false;
        } else syncInstall();
      });
    });
    for (const input of [usernameInput, emailInput, passwordInput]) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") void submit();
      });
    }

    // Keep the focused field visible when the on-screen keyboard opens.
    for (const input of [usernameInput, emailInput, passwordInput]) {
      input.addEventListener("focus", () => {
        setTimeout(() => input.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
      });
    }

    // Only auto-focus with a mouse/keyboard; on touch it would pop the keyboard open immediately.
    if (window.matchMedia("(pointer: fine)").matches) {
      setTimeout(() => usernameInput.focus(), 100);
    }

    // ---- Landing (hero column): live data from GET /api/landing — never blocks the account form;
    // every section here degrades on its own if the endpoint or a 3D load fails.
    interface LandingWeapon { item_id: number; name: string; damage: number; fire_delay: number; range: number; bullet_loaded: number; bullet_total: number }
    interface LandingMap { id: string; name: string; pack?: string; mapId: number | null; bounds?: { min: number[]; max: number[] } }
    interface LiveRoomEntry {
      serverId: number; channelId: number; roomId: number; name: string; mapId: number; rule: number; stage: number;
      roomType: number; state: number; players: number; watchers: number; watchFree: boolean; hasPassword: boolean;
      frKills: number; ctKills: number; frRounds: number; ctRounds: number;
      frDino?: number; ctDino?: number;
      scoreKind?: "dino" | "kills" | "rounds"; frScore?: number; ctScore?: number;
    }
    interface LandingData {
      online: number;
      clans: { name: string; rank: number; point: number; matches: number; match_wins: number; logo: string | number }[];
      players: { nickname: string; rank: number; total_matches: number; total_kills: number; kills_count: number; deaths_count: number; headshots_count: number; mvp_count: number }[];
      weapons: LandingWeapon[];
      mapModes: Record<string, string[]>;
    }
    const $ = <T extends HTMLElement = HTMLElement>(sel: string) => overlay.querySelector<T>(sel);
    const heroCol = $<HTMLElement>(".pb-acc__hero")!;
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
    const fmt = (n: number) => new Intl.NumberFormat("id-ID").format(n);

    // CTA: both land on the account form — the game itself starts only after a session exists.
    $("#pb-land-play")?.addEventListener("click", () => usernameInput.focus());
    $("#pb-land-shop")?.addEventListener("click", () => $("#pb-land-weapons-sec")?.scrollIntoView({ behavior: "smooth", block: "start" }));

    const bar = (label: string, value: number, max: number, tip: string) =>
      `<div class="pb-land-bar-row" title="${esc(tip)}"><span>${esc(label)}</span><span class="pb-land-bar"><i style="width:${Math.min(100, Math.round((value / Math.max(1, max)) * 100))}%"></i></span><b>${Math.round(value)}</b></div>`;

    // --- shared preview modal (weapon + map 3D; three.js is lazily imported only from the click path) ---
    const modalEl = $("#pb-land-modal")!;
    const modalSub = $("#pb-land-modal-sub")!;
    const modalStats = $("#pb-land-modal-stats")!;
    function openModal(title: string, sub: string): void {
      $("#pb-land-modal-title")!.textContent = title;
      modalSub.textContent = sub;
      modalStats.innerHTML = "";
      modalEl.hidden = false;
      $("#pb-land-modal-close")?.focus();
    }
    function closeModal(): void {
      modalEl.hidden = true;
      weaponPreviewToken++;
      mapToken++;
      mapDispose?.();
      mapDispose = null;
    }
    $("#pb-land-modal-close")?.addEventListener("click", closeModal);
    modalEl.addEventListener("click", (e) => { if (e.target === modalEl) closeModal(); });
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modalEl.hidden) closeModal(); });

    // --- showcase weapons (preview3d, lazily imported: three.js stays out of the login path) ---
    let weaponPreview: { el: HTMLCanvasElement; resize(w: number, h: number): void; show(id: number, chara: boolean): Promise<void>; dispose(): void } | null = null;
    let weaponPreviewToken = 0;
    async function showWeaponPreview(w: LandingWeapon): Promise<void> {
      const host = $("#pb-land-modal-host")!;
      const stage = $("#pb-land-modal-stage")!;
      const loading = $("#pb-land-modal-loading")!;
      const nameEl = $("#pb-land-modal-title")!;
      openModal(w.name, "Weapon preview");
      stage.hidden = false;
      loading.hidden = false;
      nameEl.textContent = w.name;
      host.style.opacity = "0";
      const tk = ++weaponPreviewToken;
      try {
        if (!weaponPreview) {
          const { ItemPreview } = await import("../lobby/screens/preview3d.ts");
          if (tk !== weaponPreviewToken) return;
          weaponPreview = new ItemPreview(host.clientWidth || 640, host.clientHeight || 300);
          host.appendChild(weaponPreview.el);
          weaponPreview.resize(host.clientWidth || 640, host.clientHeight || 300);
        }
        if (tk !== weaponPreviewToken) return;
        weaponPreview.resize(host.clientWidth || 640, host.clientHeight || 300);
        await weaponPreview.show(w.item_id, false);
        if (tk !== weaponPreviewToken) return;
        loading.hidden = true;
        host.style.opacity = "1";
      } catch {
        if (tk !== weaponPreviewToken) return;
        loading.textContent = "3D preview is not available";
      }
    }

    function renderWeapons(weapons: LandingWeapon[]): void {
      const box = $("#pb-land-weapons")!;
      if (!weapons.length) { box.innerHTML = `<p class="pb-land-empty">Weapon data is not yet available.</p>`; return; }
      const maxDmg = Math.max(...weapons.map((w) => w.damage), 1);
      const maxRps = Math.max(...weapons.map((w) => 1 / Math.max(0.01, w.fire_delay)), 1);
      const maxRange = Math.max(...weapons.map((w) => w.range), 1);
      box.innerHTML = weapons.map((w) =>
        `<button type="button" class="pb-land-wcard" data-item="${w.item_id}" aria-pressed="false">
           <div class="pb-land-wname">${esc(w.name)}</div>
           ${bar("Damage", w.damage, maxDmg, `Damage ${w.damage}`)}
           ${bar("Fire rate", 1 / Math.max(0.01, w.fire_delay), maxRps, `Jeda tembak ${w.fire_delay} dtk — ${(1 / Math.max(0.01, w.fire_delay)).toFixed(1)}/dtk`)}
           ${bar("Range", w.range, maxRange, `Range ${w.range} m`)}
           <div class="pb-land-bar-row"><span>Mag</span><span></span><b>${w.bullet_loaded}/${w.bullet_total}</b></div>
         </button>`).join("");
      box.querySelectorAll<HTMLButtonElement>(".pb-land-wcard").forEach((btn) => {
        btn.addEventListener("click", () => {
          box.querySelectorAll(".pb-land-wcard").forEach((b) => b.setAttribute("aria-pressed", "false"));
          btn.setAttribute("aria-pressed", "true");
          const w = weapons.find((x) => x.item_id === Number(btn.dataset.item));
          if (w) { openModal(w.name, "Weapon preview"); void showWeaponPreview(w); }
        });
      });
    }

    // --- maps: index.json (id/name/mapId/bounds) joined with the modes from /api/landing ---
    let mapDispose: (() => void) | null = null;
    let mapToken = 0;
    async function showMapPreview(m: LandingMap, modes: string[] = []): Promise<void> {
      const stage = $("#pb-land-modal-stage")!;
      const loading = $("#pb-land-modal-loading")!;
      const nameEl = $("#pb-land-modal-title")!;
      openModal(m.name, "Map preview");
      modalStats.innerHTML = modes.map((md) => `<span class="pb-land-badge">${esc(md)}</span>`).join("");
      stage.hidden = false;
      loading.hidden = false;
      nameEl.textContent = m.name;
      $("#pb-land-modal-host")!.innerHTML = "";
      const tk = ++mapToken;
      mapDispose?.();
      mapDispose = null;
      stage.querySelectorAll("canvas").forEach((c) => c.remove());
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        if (tk !== mapToken) return;
        const { registerModelCompressedTextures } = await import("../render/compressedTex.ts");
        if (tk !== mapToken) return;
        const gltf = await registerModelCompressedTextures(new GLTFLoader()).loadAsync(`/assets/maps/${m.id}/visual.glb`);
        if (tk !== mapToken) return;
        const canvas = document.createElement("canvas");
        stage.insertBefore(canvas, loading);
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0c1117);
        const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 5000);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 2.2);
        sun.position.set(1, 2, 0.6);
        scene.add(sun);
        const model = gltf.scene;
        scene.add(model);
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const radius = Math.max(size.x, size.y, size.z) * 0.5 || 50;
        const dist = radius * 1.9;
        const fit = () => {
          const w = stage.clientWidth || 640, h = stage.clientHeight || 360;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        };
        fit();
        let az = 0.7, pol = 1.0, dragging = false, lx = 0, ly = 0;
        const place = () => {
          camera.position.set(
            center.x + dist * Math.sin(pol) * Math.sin(az),
            center.y + dist * Math.cos(pol),
            center.z + dist * Math.sin(pol) * Math.cos(az),
          );
          camera.lookAt(center.x, center.y, center.z);
        };
        place();
        renderer.render(scene, camera);
        loading.hidden = true;
        const onDown = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); };
        const onMove = (e: PointerEvent) => {
          if (!dragging) return;
          az -= (e.clientX - lx) * 0.008;
          pol = Math.max(0.15, Math.min(1.45, pol - (e.clientY - ly) * 0.006));
          lx = e.clientX; ly = e.clientY;
          place();
          renderer.render(scene, camera);
        };
        const onUp = () => { dragging = false; };
        canvas.addEventListener("pointerdown", onDown);
        canvas.addEventListener("pointermove", onMove);
        canvas.addEventListener("pointerup", onUp);
        canvas.addEventListener("pointercancel", onUp);
        const ro = new ResizeObserver(() => { fit(); place(); renderer.render(scene, camera); });
        ro.observe(stage);
        mapDispose = () => {
          mapToken++;
          ro.disconnect();
          canvas.removeEventListener("pointerdown", onDown);
          canvas.removeEventListener("pointermove", onMove);
          canvas.removeEventListener("pointerup", onUp);
          canvas.removeEventListener("pointercancel", onUp);
          scene.traverse((o) => {
            const mesh = o as { isMesh?: boolean; geometry?: { dispose(): void }; material?: unknown };
            if (mesh.isMesh) {
              mesh.geometry?.dispose();
              const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as { dispose?: () => void }[];
              mats.forEach((mt) => mt?.dispose?.());
            }
          });
          renderer.dispose();
          renderer.forceContextLoss();
          canvas.remove();
        };
      } catch {
        if (tk !== mapToken) return;
        loading.textContent = "3D preview is not available";
      }
    }

    function renderMaps(maps: LandingMap[], mapModes: Record<string, string[]>): void {
      const box = $("#pb-land-maps")!;
      if (!maps.length) { box.innerHTML = `<p class="pb-land-empty">The list of folders is not yet available.</p>`; return; }
      box.innerHTML = maps.map((m) => {
        const modes = (m.mapId != null ? mapModes[String(m.mapId)] : undefined) ?? [];
        const badges = modes.length
          ? modes.map((md) => `<span class="pb-land-badge">${esc(md)}</span>`).join("")
          : `<span class="pb-land-badge">Unknown</span>`;
        const img = (m.pack ?? m.name) ? `/assets/ui/cross-hud/radar/${encodeURIComponent(m.pack ?? m.name)}.png` : "";
        return `<button type="button" class="pb-land-mcard" data-map="${esc(m.id)}" aria-pressed="false">${img ? `<span class="pb-land-mthumb-wrap"><img class="pb-land-mthumb" src="${esc(img)}" alt="${esc(m.name)}" loading="lazy" /></span>` : ""}<span class="pb-land-mbody"><span class="pb-land-mname">${esc(m.name)}</span><span class="pb-land-badges">${badges}</span></span></button>`;
      }).join("");
      // [csp] dulu onerror="this.remove()" inline — script-src-attr memblokirnya; listener terdaftar setara.
      box.querySelectorAll(".pb-land-mthumb-wrap").forEach((w) => w.addEventListener("error", () => w.remove(), true));
      box.querySelectorAll<HTMLButtonElement>(".pb-land-mcard").forEach((btn) => {
        btn.addEventListener("click", () => {
          box.querySelectorAll(".pb-land-mcard").forEach((b) => b.setAttribute("aria-pressed", "false"));
          btn.setAttribute("aria-pressed", "true");
          const m = maps.find((x) => x.id === btn.dataset.map);
          if (m) { const modes = (m.mapId != null ? mapModes[String(m.mapId)] : undefined) ?? []; void showMapPreview(m, modes); }
        });
      });
    }

    /** Live matches (GET /api/live, same-origin): a Watch click mints an ephemeral guest and goes straight to the
     *  lobby (no login); if the guest mint fails, the room is remembered and the pending target rides a normal
     *  sign-in into the lobby instead (AccountSession.watch). */
    let liveWatchers = 0;
    let liveWatchMax: number | null = null; // null = uncapped (server no longer limits Watch guests)
    /** Landing shows at most five live rooms, picked at random from the full list (fresh pick per changed poll batch). */
    const MAX_LIVE_SHOWN = 5;
    function pickLiveRooms(rooms: LiveRoomEntry[]): LiveRoomEntry[] {
      const pool = [...rooms];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, MAX_LIVE_SHOWN);
    }
    /** Team score: the explicit score when the feed carries one, else rounds, else kills. */
    const liveScore = (r: LiveRoomEntry, fr: boolean): number => {
      const d = fr ? r.frScore : r.ctScore;
      if (typeof d === "number") return d;
      return (fr ? r.frRounds || r.frKills : r.ctRounds || r.ctKills) || 0;
    };
    function renderLiveRooms(rooms: LiveRoomEntry[], totalRooms = rooms.length): void {
      const box = $("#pb-land-live")!;
      if (!rooms.length) {
        box.innerHTML = `<p class="pb-land-empty">No live match right now.</p>`;
        return;
      }
      box.innerHTML = rooms
        .map((r, i) => {
          const picked = pendingWatch?.roomId === r.roomId && pendingWatch.serverId === r.serverId && pendingWatch.channel === r.channelId;
          const can = r.watchFree && !guestBusy;
          const label = guestBusy ? "Starting watch…" : picked ? "Watching…" : r.watchFree ? "Watch" : "Watch full";
          const kind = r.scoreKind === "kills" ? " · kills" : r.scoreKind === "dino" ? " · dino" : "";
          const tip = esc(`${r.name || "Room"} · server ${r.serverId} ch ${r.channelId + 1} · ${r.players} playing · ${r.watchers} watching`);
          return `<div class="pb-land-live-card" title="${tip}">
            <div class="pb-land-live-row">
              <span class="pb-land-live-name">${ICON_LIVE_DOT}<span>${esc(r.name || "Room")}</span>${r.hasPassword ? ICON_LOCK : ""}</span>
              <button type="button" class="pb-land-live-watch" data-i="${i}" aria-label="${label}" title="${label}" ${can ? "" : "disabled"}>${r.watchFree ? ICON_PLAY : ICON_BAN}</button>
            </div>
            <div class="pb-land-live-sub"><b>FR ${liveScore(r, true)}</b> – <b>${liveScore(r, false)} CT</b>${kind} · ${r.players}p · ${r.watchers}w</div>
          </div>`;
        })
        .join("");
      box.querySelectorAll<HTMLButtonElement>(".pb-land-live-watch").forEach((btn) => {
        btn.addEventListener("click", () => {
          const r = rooms[Number(btn.dataset.i)];
          if (!r || !r.watchFree || guestBusy) return;
          const target: LandingWatchTarget = { serverId: r.serverId, channel: r.channelId, roomId: r.roomId, hasPassword: r.hasPassword };
          pendingWatch = target;
          void watchDirectFromLanding(target);
          renderLiveRooms(rooms, totalRooms);
        });
      });
    }

    function renderStats(meta: LandingData): void {
      $("#pb-land-online")!.textContent = String(meta.online);

      const clansEl = $("#pb-land-clans")!;
      clansEl.innerHTML = meta.clans.length
        ? `<table class="pb-land-table"><tr><th>Clan</th><th>Point</th><th>Win</th></tr>${meta.clans
            .map(
              (c) =>
                `<tr><td><span class="pb-land-cell-inline"><canvas class="pb-land-cm" data-logo="${Number(c.logo) >>> 0}" width="24" height="24"></canvas><span class="pb-land-cell-title">${esc(c.name)}</span></span></td><td>${fmt(Number(c.point))}</td><td>${fmt(Number(c.match_wins))}/${fmt(Number(c.matches))}</td></tr>`
            )
            .join("")}</table>`
        : `<p class="pb-land-empty">No clan yet.</p>`;

      const playersEl = $("#pb-land-players")!;
      playersEl.innerHTML = meta.players.length
        ? `<table class="pb-land-table"><tr><th>Player</th><th>Match</th><th>K/D</th></tr>${meta.players
            .map(
              (p) =>
                `<tr><td><span class="pb-land-cell-inline"><span class="pb-land-rank" style="background-image:url(/assets/ui/cross/atlas/interface_level_icon.png);background-position:-${(Number(p.rank) % 10) * 24}px -${Math.floor(Number(p.rank) / 10) * 24}px" title="Rank ${Number(p.rank)}"></span><span class="pb-land-cell-title">${esc(p.nickname)}</span></span></td><td>${fmt(Number(p.total_matches))}</td><td>${fmt(Number(p.kills_count))}/${fmt(Number(p.deaths_count))}</td></tr>`
            )
            .join("")}</table>`
        : `<p class="pb-land-empty">No player data available.</p>`;

      void import("../lobby/clanMark.ts")
        .then(async (m) => {
          const cv = clansEl.querySelectorAll<HTMLCanvasElement>("canvas.pb-land-cm");
          if (!cv.length) return;
          const atlas = await m.loadClanMarkAtlas("/assets/ui/clanmark/");
          cv.forEach((c) => {
            const g = c.getContext("2d");
            if (!g || !m.drawClanMark(g, Number(c.dataset.logo) >>> 0, 0, 0, 24, atlas)) c.remove();
          });
        })
        .catch(() => clansEl.querySelectorAll("canvas.pb-land-cm").forEach((c) => c.remove()));
    }

    // --- hero character 3D: two fighters simultaneously (REBEL left, SWAT right), each drag-to-rotate via ItemPreview, random from all chars ---
    interface CharaIndexEntry { itemId: number; itemName?: string; name?: string; team?: string }
    const CHARA_INDEX_URL = "/assets/chars/index.json";
    let heroPreviews: { el: HTMLCanvasElement; resize(w: number, h: number): void; show(id: number, chara: boolean, weaponId?: number): Promise<void>; dispose(): void }[] = [];
    let heroToken = 0; const HERO_WEAPON_ID = 103004; // K-2 primary (verified weapons model index + DB), held like the lobby showroom
    const pickRandom = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
    /** Fetch the character index once and pick one random REBEL (red) and one random SWAT (blue). */
    async function loadHeroChars(): Promise<{ red?: CharaIndexEntry; blue?: CharaIndexEntry }> {
      const r = await fetch(CHARA_INDEX_URL);
      if (!r.ok) throw new Error(String(r.status));
      const raw = await r.json() as { chars?: CharaIndexEntry[] } | CharaIndexEntry[];
      const chars = (Array.isArray(raw) ? raw : raw.chars ?? []).filter((c) => c && Number.isFinite(c.itemId));
      const redList = chars.filter((c) => c.team === "red" || (!c.team && /^601/.test(String(c.itemId))));
      const blueList = chars.filter((c) => c.team === "blue" || (!c.team && /^602/.test(String(c.itemId))));
      return { red: pickRandom(redList), blue: pickRandom(blueList) };
    }
    async function initHeroes(): Promise<void> {
      const tk = ++heroToken;
      const rebelHost = $("#pb-land-stage-rebel")!;
      const swatHost = $("#pb-land-stage-swat")!;
      const rebelLoading = $("#pb-land-stage-rebel-loading")!;
      const swatLoading = $("#pb-land-stage-swat-loading")!;
      rebelLoading.hidden = false;
      swatLoading.hidden = false;
      rebelHost.style.opacity = "0";
      swatHost.style.opacity = "0";
      try {
        const [{ red, blue }, { ItemPreview }] = await Promise.all([
          loadHeroChars(),
          import("../lobby/screens/preview3d.ts"),
        ]);
        if (tk !== heroToken) return;
        const rebelName = red?.itemName || red?.name || "REBEL";
        const swatName = blue?.itemName || blue?.name || "SWAT";
        $("#pb-land-rebel-name")!.textContent = rebelName;
        $("#pb-land-swat-name")!.textContent = swatName;
        // REBEL (red) on the left and SWAT (blue) on the right now occupy separate hosts.
        const rebelPreview = new ItemPreview(rebelHost.clientWidth || 320, rebelHost.clientHeight || 420);
        rebelHost.appendChild(rebelPreview.el);
        rebelPreview.resize(rebelHost.clientWidth || 320, rebelHost.clientHeight || 420);
        const swatPreview = new ItemPreview(swatHost.clientWidth || 320, swatHost.clientHeight || 420);
        swatHost.appendChild(swatPreview.el);
        swatPreview.resize(swatHost.clientWidth || 320, swatHost.clientHeight || 420);
        heroPreviews = [rebelPreview, swatPreview];
        await Promise.all([
          red ? rebelPreview.show(red.itemId, true, HERO_WEAPON_ID) : Promise.resolve(),
          blue ? swatPreview.show(blue.itemId, true, HERO_WEAPON_ID) : Promise.resolve(),
        ]);
        if (tk !== heroToken) return;
        rebelLoading.hidden = true;
        swatLoading.hidden = true;
        rebelHost.style.opacity = "1";
        swatHost.style.opacity = "1";
      } catch {
        if (tk !== heroToken) return;
        rebelLoading.textContent = "3D preview is not available";
        swatLoading.textContent = "3D preview is not available";
      }
    }
    void initHeroes();
    let livePollTimer: ReturnType<typeof setTimeout> | null = null;
    let livePollStopped = false;
    let lastLiveJson = "";
    let lastLandingJson = "";
    const fetchJson = async (url: string): Promise<unknown> => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const refreshLive = async (): Promise<void> => {
      if (livePollStopped || document.hidden) return;
      try {
        const live = (await fetchJson(`${location.origin}/api/live`)) as { rooms?: LiveRoomEntry[]; watchers?: number; watchMax?: number };
        if (livePollStopped) return;
        if (typeof live.watchers === "number") liveWatchers = live.watchers;
        liveWatchMax = typeof live.watchMax === "number" ? live.watchMax : null;
        const rooms = Array.isArray(live.rooms) ? live.rooms : [];
        const j = JSON.stringify({ liveWatchers, liveWatchMax, rooms });
        if (j !== lastLiveJson) { lastLiveJson = j; renderLiveRooms(pickLiveRooms(rooms), rooms.length); }
      } catch { /* keep the last render; the next poll retries */ }
      if (livePollStopped) return;
      try {
        const data = (await fetchJson(`${location.origin}/api/landing`)) as LandingData;
        if (livePollStopped) return;
        const j = JSON.stringify({ online: data.online, clans: data.clans, players: data.players });
        if (j !== lastLandingJson) { lastLandingJson = j; renderStats(data); }
      } catch { /* keep the last render; the next poll retries */ }
    };
    const scheduleLivePoll = (): void => {
      if (livePollTimer) clearTimeout(livePollTimer);
      livePollTimer = setTimeout(() => { void refreshLive().finally(scheduleLivePoll); }, 5000);
    };
    // --- live data + map index (both same-origin; failures leave the sections with their empty states) ---
    void (async () => {
      const [landingRes, mapsRes, liveRes] = await Promise.allSettled([
        fetch(`${location.origin}/api/landing`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))),
        fetch("/assets/maps/index.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))),
        fetch(`${location.origin}/api/live`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))),
      ]);
      if (liveRes.status === "fulfilled") {
        if (typeof liveRes.value?.watchers === "number") liveWatchers = liveRes.value.watchers;
        liveWatchMax = typeof liveRes.value?.watchMax === "number" ? liveRes.value.watchMax : null;
        lastLiveJson = JSON.stringify({ liveWatchers, liveWatchMax, rooms: liveRes.value?.rooms ?? [] });
      }
      const allLive = liveRes.status === "fulfilled" && Array.isArray(liveRes.value?.rooms) ? (liveRes.value.rooms as LiveRoomEntry[]) : [];
      renderLiveRooms(pickLiveRooms(allLive), allLive.length);
      scheduleLivePoll();
      const data = landingRes.status === "fulfilled" ? (landingRes.value as LandingData) : null;
      const rawMaps = mapsRes.status === "fulfilled" ? (Array.isArray(mapsRes.value) ? mapsRes.value : mapsRes.value?.maps ?? []) : [];
      const maps: LandingMap[] = (rawMaps as LandingMap[]).filter((m) => m && m.id);
      if (data) {
        renderWeapons(data.weapons ?? []);
        renderStats(data);
      } else {
        renderWeapons([]);
        $("#pb-land-online")!.textContent = "0";
        $("#pb-land-clans")!.innerHTML = `<p class="pb-land-empty">Clan data is not yet available.</p>`;
        $("#pb-land-players")!.innerHTML = `<p class="pb-land-empty">Player data is not yet available.</p>`;
      }
      const filteredMaps = maps.length > 4 ? maps.sort(() => Math.random() - 0.5).slice(0, 4) : maps;
      renderMaps(filteredMaps, data?.mapModes ?? {});
    })();

    // on successful login the overlay unmounts: release the 3D previews and their GL contexts
    const landCleanup = () => {
      livePollStopped = true;
      if (livePollTimer) clearTimeout(livePollTimer);
      livePollTimer = null;
      heroToken++; weaponPreviewToken++; mapToken++;
      mapDispose?.();
      mapDispose = null;
      heroPreviews.forEach((p) => p.dispose());
      heroPreviews = [];
      weaponPreview?.dispose();
      weaponPreview = null;
    };
    // [security] dulu overlay.remove di-override per instance untuk menjalankan landCleanup; prototype
    // sekarang dibekukan oleh clientIntegrity (remove jadi read-only). Observer ini menggantikannya:
    // begitu overlay keluar dari dokumen, cleanup yang sama berjalan sekali.
    const overlayObserver = new MutationObserver(() => {
      if (!overlay.isConnected) { overlayObserver.disconnect(); landCleanup(); }
    });
    overlayObserver.observe(document.body, { childList: true });
  });
}