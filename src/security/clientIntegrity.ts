/**
 * Client-side anti-tamper guard: menolak manipulasi dari script extension / script asing
 * yang disuntikkan ke halaman game — termasuk kit yang jalan di MAIN world `document_start`
 * dan sudah mengganti fungsi native SEBELUM modul game dimuat (kasus pb-cheat-chrome).
 *
 * Lapisan pertahanan (melengkapi CSP server + validasi host movement/damage):
 *  1. REALM HEAL — referensi murni (WebSocket, fetch, XMLHttpRequest, performance.now,
 *     requestAnimationFrame) diambil dari iframe realm bersih yang tidak dijangkau content
 *     script. Bila global halaman sudah berbeda saat install, fungsi di-restore ke versi
 *     asli DAN tamper ditandai (handler boot.ts memutus battle). Inilah yang mematahkan kit
 *     `document_start`: walau ia menang race, replika-nya kalah dari realm bersih.
 *  2. DEVTOOLS KILL — `window.__THREE_DEVTOOLS__` (pintu hook renderer yang dipakai kit
 *     untuk menerima referensi WebGLRenderer) dikunci ke EventTarget palsu non-configurable.
 *     Game sendiri tidak pernah memakainya (0 referensi di src/), jadi tidak ada yang rusak.
 *  3. FREEZE — setelah heal, fungsi kritikal + prototype dibuat non-configurable/dibekukan
 *     supaya tidak bisa ditimpa lagi dari script asing.
 *  4. WATCHDOG — referensi bersih dibandingkan berkala (termasuk performance.now, untuk
 *     speedhack); perubahan = trip.
 *  5. MUTATION GUARD — MutationObserver menolak node <script> asing yang disuntik ke DOM.
 *
 * Batasan jujur: ini bukan kriptografi. Visual ESP yang murni membaca state yang memang
 * sudah dikirim ke client (posisi lawan) tidak bisa dihapus dari sisi client — yang ditutup
 * di sini adalah vektor manipulasi aktifnya (hook/patch/input sintetis/tamper jaringan),
 * dan validasi host tetap penegak terakhir untuk apa yang sampai ke pemain lain.
 */

export type TamperReason =
  | "websocket-patched"
  | "fetch-patched"
  | "xhr-patched"
  | "raf-patched"
  | "clock-patched"
  | "dom-setter-patched"
  | "foreign-script"
  | "devtools-hook";

export interface TamperEvent {
  reason: TamperReason;
  detail: string;
}

type TamperHandler = (e: TamperEvent) => void;

const WATCHDOG_MS = 3000;

let installed = false;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let tamperHandler: TamperHandler | null = null;
let tripped = false;

/** Referensi dari realm bersih (iframe) — kebenaran untuk heal + watchdog. */
const clean: {
  websocket: unknown;
  fetchFn: unknown;
  xhrCtor: unknown;
  perfNow: unknown;
  raf: unknown;
  caf: unknown;
} = {
  websocket: undefined,
  fetchFn: undefined,
  xhrCtor: undefined,
  perfNow: undefined,
  raf: undefined,
  caf: undefined,
};

function trip(reason: TamperReason, detail: string): void {
  if (tripped) return;
  tripped = true;
  try {
    tamperHandler?.({ reason, detail });
  } catch {
    /* handler tidak boleh meledak ke watchdog */
  }
}

/**
 * Ambil referensi native dari realm lain (iframe about:blank): content script halaman
 * tidak menjangkau realm iframe itu, jadi fungsinya murni walau halaman sudah ditampar.
 * Gagal total (CSP frame-src, browser lama) → null, heal dilewati, watchdog mundur ke
 * snapshot halaman apa adanya.
 */
function harvestCleanRealm(): void {
  try {
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("tabindex", "-1");
    // sandbox tanpa allow-scripts: realm bersih tidak menjalankan script apa pun,
    // tapi contentWindow tetap bisa diakses untuk membaca referensi konstruktor.
    iframe.setAttribute("sandbox", "");
    (document.documentElement || document.body).appendChild(iframe);
    const w = iframe.contentWindow as unknown as Record<string, unknown> | null;
    if (w) {
      clean.websocket = w.WebSocket;
      clean.fetchFn = w.fetch;
      clean.xhrCtor = w.XMLHttpRequest;
      const perf = w.performance as { now?: unknown } | undefined;
      clean.perfNow = perf?.now;
      clean.raf = w.requestAnimationFrame;
      clean.caf = w.cancelAnimationFrame;
    }
    iframe.remove();
  } catch {
    /* heal dilewati; watchdog tetap memakai snapshot halaman */
  }
}

/** Restore satu global bila sudah diganti (heal), dan catat sebagai tamper. */
function healGlobal(key: string, cleanRef: unknown, patchedReason: TamperReason, label: string): void {
  if (cleanRef === undefined) return;
  const cur = (window as unknown as Record<string, unknown>)[key];
  if (cur === cleanRef) return;
  try {
    Object.defineProperty(window, key, {
      value: cleanRef,
      writable: false,
      configurable: false,
      enumerable: true,
    });
  } catch {
    try {
      (window as unknown as Record<string, unknown>)[key] = cleanRef;
    } catch {
      /* halaman di halaman yang dikunci browser — watchdog akan trip */
    }
  }
  trip(patchedReason, `${label} already replaced by foreign script at install; restored clean reference`);
}

/** performance.now hidup di Performance.prototype — heal lewat prototype, bukan window. */
function healPerfNow(): void {
  if (typeof clean.perfNow !== "function") return;
  const perf = performance as unknown as { now: unknown };
  if (perf.now === clean.perfNow) return;
  try {
    Object.defineProperty(Performance.prototype, "now", {
      value: clean.perfNow,
      writable: false,
      configurable: false,
      enumerable: true,
    });
  } catch {
    /* watchdog tetap berjaga */
  }
  trip("clock-patched", "performance.now already replaced by foreign script at install (speedhack)");
}

/** Bekukan satu fungsi/prototype terhadap penimpaan dari script lain. Kegagalan di sini
 *  tidak boleh mematikan boot (watchdog tetap berjaga sebagai lapis kedua). */
function lockFunction(owner: object, key: string): void {
  try {
    const desc = Object.getOwnPropertyDescriptor(owner, key);
    if (!desc || !desc.value) return;
    Object.defineProperty(owner, key, {
      value: desc.value,
      writable: false,
      configurable: false,
      enumerable: desc.enumerable,
    });
  } catch {
    /* browser tertentu menolak mendefinisikan ulang properti built-in di window */
  }
}

function freezePrototype(proto: object): void {
  try {
    Object.freeze(proto);
  } catch {
    /* beberapa prototype native menolak freeze di sebagian browser */
  }
}

/** Pintu hook three.js devtools: game tidak memakainya, jadi bunuh total. */
function killThreeDevtools(): void {
  try {
    const fake = new EventTarget();
    Object.defineProperty(window, "__THREE_DEVTOOLS__", {
      value: fake,
      writable: false,
      configurable: false,
      enumerable: true,
    });
    if ((window as unknown as { __THREE_DEVTOOLS__?: unknown }).__THREE_DEVTOOLS__ !== fake) {
      trip("devtools-hook", "__THREE_DEVTOOLS__ already hooked by foreign script at install");
    }
  } catch {
    /* kunci gagal — watchdog memeriksa keberadaan listener asing secara pasif tidak bisa;
       biarkan, jalur render game tidak bergantung padanya */
  }
}

function installDomGuard(): void {
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        const el = node as Element;
        const scripts: Element[] = [];
        if (el.tagName === "SCRIPT") scripts.push(el);
        el.querySelectorAll?.("script").forEach((s) => scripts.push(s));
        for (const s of scripts) {
          const src = s.getAttribute("src") ?? "";
          // Script game sendiri: same-origin, blob: (worker shim), atau inline buatan bundle.
          const own =
            !src ||
            src.startsWith("blob:") ||
            src.startsWith("/") ||
            src.startsWith("./") ||
            src.startsWith(location.origin);
          if (!own) {
            try {
              s.remove();
            } catch {
              /* abaikan */
            }
            trip("foreign-script", src.slice(0, 120));
          }
        }
      });
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

/**
 * Pasang semua pengunci. Panggil dari boot.ts SETELAH assetBoot selesai (jadi fetch/XHR
 * terbungkus milik game yang dikunci) tapi sebelum battle apa pun dimulai.
 * Aman dipanggil berkali-kali (idempotent). `onTamper` dipanggil sekali per sesi.
 */
export function installClientIntegrity(onTamper?: TamperHandler): void {
  if (installed) {
    if (onTamper) tamperHandler = onTamper;
    return;
  }
  installed = true;
  if (onTamper) tamperHandler = onTamper;

  if (typeof window === "undefined" || typeof document === "undefined") return;

  // 0) Referensi bersih dari realm lain — harus sebelum freeze, karena prototype halaman
  //    sesudah dibekukan tidak bisa lagi dibandingkan secara bermakna... justru sebaliknya:
  //    heal harus mendahului freeze agar definisi ulang masih mungkin.
  harvestCleanRealm();

  // Fallback bila harvest gagal: snapshot halaman apa adanya (watchdog tetap berguna
  // terhadap tamper yang datang SETELAH install, hanya tidak untuk yang sudah terlanjur).
  if (clean.websocket === undefined) {
    clean.websocket = window.WebSocket;
    clean.fetchFn = window.fetch;
    clean.perfNow = performance.now;
    clean.raf = window.requestAnimationFrame;
    clean.caf = window.cancelAnimationFrame;
    clean.xhrCtor = typeof XMLHttpRequest !== "undefined" ? XMLHttpRequest : undefined;
  }

  // 1) Heal apa pun yang sudah diganti script `document_start`.
  healGlobal("WebSocket", clean.websocket, "websocket-patched", "WebSocket");
  healGlobal("fetch", clean.fetchFn, "fetch-patched", "fetch");
  healGlobal("requestAnimationFrame", clean.raf, "raf-patched", "requestAnimationFrame");
  healGlobal("cancelAnimationFrame", clean.caf, "raf-patched", "cancelAnimationFrame");
  healPerfNow();

  // 2) Pintu devtools three.js dimatikan total.
  killThreeDevtools();

  // 3) Kunci fungsi global kritikal + bekukan prototype.
  lockFunction(window, "WebSocket");
  lockFunction(window, "fetch");
  lockFunction(window, "requestAnimationFrame");
  lockFunction(window, "cancelAnimationFrame");
  lockFunction(Performance.prototype, "now");
  if (typeof WebSocket !== "undefined") freezePrototype(WebSocket.prototype);
  if (typeof XMLHttpRequest !== "undefined") freezePrototype(XMLHttpRequest.prototype);
  freezePrototype(Node.prototype);
  freezePrototype(Element.prototype);
  freezePrototype(Performance.prototype);

  // 4) Penjaga DOM: tolak <script> asing.
  installDomGuard();

  // 5) Watchdog: referensi bersih vs sekarang (termasuk jam — speedhack).
  const xhrProto = typeof XMLHttpRequest !== "undefined" ? XMLHttpRequest.prototype : null;
  const cleanXhrOpen = xhrProto?.open;
  const cleanXhrSend = xhrProto?.send;
  const cleanAppendChild = Node.prototype.appendChild;
  const cleanInnerHTMLSet = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML")?.set;

  watchdogTimer = setInterval(() => {
    if (tripped) return;
    if (clean.websocket !== undefined && window.WebSocket !== clean.websocket) {
      return trip("websocket-patched", "WebSocket constructor changed after install");
    }
    if (clean.fetchFn !== undefined && window.fetch !== clean.fetchFn) {
      return trip("fetch-patched", "fetch changed after install");
    }
    if (clean.raf !== undefined && window.requestAnimationFrame !== clean.raf) {
      return trip("raf-patched", "requestAnimationFrame changed after install");
    }
    if (clean.perfNow !== undefined && performance.now !== clean.perfNow) {
      return trip("clock-patched", "performance.now changed after install (speedhack)");
    }
    if (typeof XMLHttpRequest !== "undefined") {
      if (XMLHttpRequest.prototype.open !== cleanXhrOpen || XMLHttpRequest.prototype.send !== cleanXhrSend) {
        return trip("xhr-patched", "XMLHttpRequest changed after install");
      }
    }
    if (Node.prototype.appendChild !== cleanAppendChild) {
      return trip("dom-setter-patched", "Node.appendChild changed after install");
    }
    const descNow = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
    if (cleanInnerHTMLSet && (!descNow || descNow.set !== cleanInnerHTMLSet)) {
      return trip("dom-setter-patched", "innerHTML setter changed after install");
    }
  }, WATCHDOG_MS);
}

/** Hentikan watchdog (dipakai saat sesi berakhir bersih). Penguncian prototype tidak dibuka. */
export function stopClientIntegrity(): void {
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

/** True bila tamper sudah pernah terdeteksi sesi ini (boot.ts memblokir reconnect). */
export function isTampered(): boolean {
  return tripped;
}

export function onTamper(handler: TamperHandler): void {
  tamperHandler = handler;
  if (tripped) {
    try {
      handler({ reason: "websocket-patched", detail: "tamper detected before handler registration" });
    } catch {
      /* abaikan */
    }
  }
}
