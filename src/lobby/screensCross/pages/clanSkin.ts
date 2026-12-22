// Custom self-drawn skin for the clan windows: custom plates, headers, tabs, and buttons via CSS.
// Positions are untouched. No pack art or UI assets: every button, tab, and control is drawn by CSS.
import type { GNode, I3Gui } from "../../ui/i3Gui.ts";
import { locate } from "./common.ts";

const F = "font-family:'Barlow','Segoe UI',Arial,sans-serif !important;";
const CSS = ""
  + `.cl-sep{background:linear-gradient(90deg,transparent,#4cc3ff66 18%,#4cc3ff66 82%,transparent) !important;height:1px !important;border:none !important}`
  + `.cl-card{background:rgba(16,26,40,.88) !important;border:1px solid #28384d !important;border-radius:4px !important;box-sizing:border-box !important}`
  + `.cl-card .cl-card{background:rgba(76,195,255,.05) !important}`
  + `.cl-head{background:linear-gradient(180deg,rgba(54,80,110,.88),rgba(22,36,52,.92)) !important;border-bottom:1px solid #4cc3ff !important;box-sizing:border-box !important}`
  + `.cl-head .op-text,.cl-key .op-text{color:#9ab0c8 !important;${F}font-weight:700 !important;letter-spacing:.5px !important}`
  + `.cl-scroll{background:#182638 !important;border:1px solid #394d66 !important;border-radius:3px !important;box-sizing:border-box !important}`
  + `.cl-glyph{display:flex !important;align-items:center;justify-content:center;cursor:pointer;color:#d8ecff;font-size:10px;user-select:none}`
  + `.cl-glyph::after{content:attr(data-glyph)}`
  + `.cl-btn{display:flex !important;align-items:center;justify-content:center;background:linear-gradient(180deg,#25384f,#172434) !important;border:1px solid #436182 !important;border-radius:3px !important;color:#e6f2ff !important;${F}font-size:12px !important;font-weight:600 !important;cursor:pointer !important;user-select:none !important;box-sizing:border-box !important;transition:background .15s ease,border-color .15s ease,color .15s ease}`
  + `.cl-btn:hover:not(:disabled){background:linear-gradient(180deg,#314b69,#1d2e42) !important;border-color:#66b8ff !important;color:#ffffff !important}`
  + `.cl-btn:active:not(:disabled){background:linear-gradient(180deg,#162333,#23364c) !important}`
  + `.cl-btn:disabled,.cl-btn.is-disabled{opacity:.45 !important;cursor:not-allowed !important;border-color:#2d3b4d !important;color:#8999ad !important}`
  + `.cl-btn .op-text{position:static !important;width:auto !important;height:auto !important;display:inline-flex !important;align-items:center;justify-content:center;color:inherit !important;${F}font-size:inherit !important;font-weight:inherit !important;pointer-events:none}`
  + `.cl-tab{display:flex !important;align-items:center;justify-content:center;background:linear-gradient(180deg,#1b293b,#121c29) !important;border:1px solid #2d4159 !important;border-bottom:2px solid #2d4159 !important;border-radius:3px 3px 0 0 !important;color:#9eb3c9 !important;${F}font-size:12px !important;font-weight:600 !important;cursor:pointer !important;user-select:none !important;box-sizing:border-box !important;transition:background .15s ease,border-color .15s ease,color .15s ease}`
  + `.cl-tab:hover:not(:disabled){background:linear-gradient(180deg,#253850,#182536) !important;color:#dceeff !important;border-color:#4b6e94 !important}`
  + `.cl-tab.is-active,.cl-tab.on{background:linear-gradient(180deg,#2e4c6e,#1b2e45) !important;border-color:#4cc3ff !important;border-bottom:2px solid #4cc3ff !important;color:#ffffff !important}`
  + `.cl-tab .op-text{position:static !important;width:auto !important;height:auto !important;display:inline-flex !important;align-items:center;justify-content:center;color:inherit !important;${F}font-size:inherit !important;font-weight:inherit !important;pointer-events:none}`
  + `.cl-field{background:rgba(12,20,30,.9) !important;border:1px solid #354b63 !important;border-radius:3px !important;color:#eef6ff !important;box-sizing:border-box !important}`
  // search box: a magnifier icon drawn as SVG, no pack sprite and no caption
  + `.cl-search{display:flex !important;align-items:center;justify-content:center;background:linear-gradient(180deg,#25384f,#172434) !important;border:1px solid #436182 !important;border-radius:3px !important;color:#cfe8ff !important;cursor:pointer !important;box-sizing:border-box !important;transition:background .15s ease,border-color .15s ease,color .15s ease}`
  + `.cl-search:hover{background:linear-gradient(180deg,#314b69,#1d2e42) !important;border-color:#66b8ff !important;color:#ffffff !important}`
  + `.cl-search svg{width:13px;height:13px;display:block;pointer-events:none}`
  // dropdown rows (instruction / organization lists)
  + `.cl-drop-item:hover{background:#2e4c6e !important}`;

function humanLabelFromName(name: string): string {
  const cleaned = name
    .replace(/^clan(Battle(Lobby)?|Management|Subscription|NonMember|Search|ClanList|Member|Info|Create|InputInfo|SubscriberInfo)?/i, "")
    .replace(/(Button|Btn|Tab)\d*$/i, "");
  const words = cleaned.match(/[A-Z]?[a-z]+|[0-9]+/g);
  if (!words || words.length === 0) {
    const fallbackWords = name.replace(/(Button|Btn|Tab)\d*$/i, "").match(/[A-Z][a-z]+/g);
    return fallbackWords ? fallbackWords[fallbackWords.length - 1]! : name;
  }
  return words.join(" ");
}

export function ensureButtonText(g: I3Gui, name: string, fallbackText?: string): void {
  const ctrl = g.get(name);
  if (!ctrl) return;
  // icon-only controls (spin arrows, search) never take a caption: the glyph / SVG is the whole label
  if (ctrl.el.classList.contains("cl-glyph") || ctrl.el.classList.contains("cl-search")) return;
  const textEl = ctrl.el.querySelector(":scope > .op-text") as HTMLElement | null;
  const current = textEl?.textContent?.trim() ?? "";
  if (current) return;
  const label = (fallbackText && fallbackText.trim()) || humanLabelFromName(name);
  g.setText(name, label);
}

export function skinClan(g: I3Gui, root: GNode, windows: readonly string[]): void {
  if (!document.head.querySelector("style[data-clan-skin]")) {
    const st = document.createElement("style");
    st.dataset.clanSkin = "";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const strip = (n: GNode): void => {
    for (const el of g.get(n.name)?.shapes ?? []) {
      if (!el.matches(".op-text") && !el.querySelector(".op-text")) {
        el.style.display = "none";
      }
    }
  };
  const cls = (n: GNode, ...c: string[]): void => {
    g.get(n.name)?.el.classList.add(...c);
  };
  const label = (name: string): void => {
    ensureButtonText(g, name);
  };
  const glyph = (name: string): string =>
    /Up/.test(name) ? "▲" : /Down/.test(name) ? "▼" : /Close|Exit/.test(name) ? "✕" : /Left|Prev/.test(name) ? "◀" : /Right|Next/.test(name) ? "▶" : "";
  const isTabControl = (n: GNode): boolean =>
    n.cls === "Button" && (/Tab\d*$/.test(n.name) || /(clanManagement(WritingBoard|Member|Subscription|Others))$/.test(n.name));
  /** the pack sprites dropped for good: a button's repaint / hover call setState, which shows them again (a stretched,
   * smeared plate on e.g. clanInfoSecession 82x24 drawn at 130x24). The CSS skin is the whole button. */
  const noArt = (name: string): void => {
    const b = g.get(name);
    if (!b) return;
    for (const s of [...b.states, ...b.shapes]) s.style.display = "none";
    b.states.length = 0;
    b.shapes.length = 0;
  };
  /** an icon-only button: its glyph, no caption (the pack / STR text overflows the small box) */
  const iconOnly = (n: GNode, ch: string): void => {
    cls(n, "cl-scroll", "cl-glyph");
    const el = g.get(n.name)?.el;
    el?.setAttribute("data-glyph", ch);
    el?.querySelector(":scope > .op-text")?.remove();
    noArt(n.name);
  };

  const walk = (n: GNode): void => {
    const name = n.name;
    // emblem / rank / icon controls show game data, not window art: left alone
    if (!/(Mark|Icon|Image|Dummy)\d*$/.test(name)) {
      strip(n);
      if (/Scroll.*(Thumb|Up|Down)|Thumb|Arrow/i.test(name)) {
        cls(n, "cl-scroll", ...(glyph(name) ? ["cl-glyph"] : []));
        g.get(name)?.el.setAttribute("data-glyph", glyph(name));
      } else if (n.cls === "EditBox" && /Caption$/.test(name)) {
        cls(n, "cl-head");
      } else if (isTabControl(n)) {
        label(name);
        cls(n, "cl-tab");
        noArt(name);
      } else if (n.cls === "Button" && (n.tpl === "Find" || /SearchButton$/.test(name))) {
        // search: a magnifier SVG instead of pack art / a word crammed into the 24x23 box
        cls(n, "cl-search");
        const sb = g.get(name);
        sb?.el.querySelector(":scope > .op-text")?.remove();
        if (sb && !sb.el.querySelector("svg")) {
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("viewBox", "0 0 24 24");
          svg.innerHTML = "<circle cx='10.5' cy='10.5' r='6.5' fill='none' stroke='currentColor' stroke-width='2.2'/>"
            + "<line x1='15.3' y1='15.3' x2='21' y2='21' stroke='currentColor' stroke-width='2.6' stroke-linecap='round'/>";
          sb.el.appendChild(svg);
        }
        noArt(name);
      } else if (n.cls === "Button" && (n.tpl === "DownSpin" || (glyph(name) && n.w < 40))) {
        iconOnly(n, glyph(name) || "▼");
      } else if (n.cls === "Button") {
        label(name);
        cls(n, "cl-btn");
        noArt(name);
      } else if (/Separate/.test(name)) {
        cls(n, "cl-sep");
      } else if (/Head/.test(name)) {
        cls(n, "cl-head");
      } else if (n.cls === "EditBox" && /(Value|Input|Edit|Combo)\d*$/.test(name)) {
        // value fields and the dropdown boxes (their pack frame is stripped: without the class the box is invisible)
        cls(n, "cl-field");
        if (/Combo$/.test(name)) {
          // the spin arrow sits flush at the field's right edge (the pack places it past the box on the wider combos)
          const spin = (n.children ?? []).find((c) => c.tpl === "DownSpin");
          const sp = spin ? g.get(spin.name)?.el : null;
          if (spin && sp) sp.style.left = `${Math.max(0, n.w - spin.w)}px`;
        }
      } else if (n.cls === "EditBox" && /(Static|Key)\d*$/.test(name)) {
        cls(n, "cl-key");
      } else if (n.cls !== "EditBox" && n.w >= 80 && n.h >= 40 && n.w < 1000) {
        cls(n, "cl-card");
      }
    }
    for (const c of n.children ?? []) walk(c);
  };
  for (const w of windows) {
    const f = locate(root, w);
    if (!f) continue;
    walk(f.node);
  }
}

/** a custom self-drawn tab state: toggles active class without using pack sprite states */
export function markTab(g: I3Gui, name: string, on: boolean): void {
  ensureButtonText(g, name);
  const el = g.get(name)?.el;
  if (!el) return;
  el.classList.add("cl-tab");
  el.classList.toggle("is-active", on);
  el.classList.toggle("on", on);
}
