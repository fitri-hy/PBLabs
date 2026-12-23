// Cross inventory page (UI_Project_Inven, CStepInventory 0x840a70): ivEquipmentWin (equipped weapons), ivCharacterWin
// (team characters / head / beret), ivInvenWin (Weapon / Character / Item tabs, filter buttons, item grid, info frame,
// Equipar). Data and actions are the Lobby2017 controller's inventory (menu state, "tabs" / "hit slot<i>" / "mount<i>" /
// "list i3UIButtonComposed31" clicks: the 2017 control names), so the equip path is the same 6149 request.
import type { GNode, I3Gui } from "../../ui/i3Gui.ts";
import { INV_SUBS, INV_TABS, MAIN_BUTTONS } from "../../core/model.ts";
import { inventoryData, inventoryItems, termText } from "../../screens/model.ts";
import { equipSlotOf, itemTerm, type ItemFilter, type ItemTab } from "../../state/itemInfo.ts";
import { prefetchModels } from "../preview.ts";
import { itemName } from "../../state/itemNames.ts";
import { EquipSlot, type InventoryItem } from "../../types.ts";
import { CLAN_MARK_DEFAULT, decodeClanMark } from "../../clanMark.ts";
import { GameMetaOp, parseDeleteItem } from "../../../net/metaGame.ts";
import { PacketWriter } from "../../../net/packet.ts";
import { applyClanMark, checkClanMark, clanMarkPicker, isClanMarkItem } from "../clanMarkPicker.ts";
import { nameItemKind, useNameItem } from "../itemNamePopups.ts";
import { effectItemKind, useEffectItem } from "../itemEffectPopups.ts";
import { charaDescription } from "../charaDescription.ts";
import { setCharaDescription } from "./charaBadges.ts";
import {
  ItemCard, SlotGrid, WeaponDetail, askRepair, buildWindows, paintDurability, repairCost, rightAlign, loadPack, onClick, pageGui, paintStats, setItemIcon, setIcon, statTexts, weaponStats,
  type PageCtx, type Texts,
} from "./common.ts";

/** control -> STR of cross-ui-map.json (ivInvenWin / ivEquipmentWin / ivCharacterWin, confidence str:exe); the
 * equipment row keys are set by 0x8431d0 (STR_INVEN_PRIMARY..SPECIAL_WEAPON on this+0xac..0xdc) */
const TEXTS: Texts = {
  // the skinned tabs / leave / delete buttons are drawn without pack art, so they need their own label
  ivInvenWeaponTab: ["STBL_IDX_SHOP_TAB_WEAPON", "Weapon"], ivInvenCharaTab: ["STBL_IDX_SHOP_TAB_CHARA", "Character"], ivInvenItemTab: ["STBL_IDX_SHOP_TAB_ITEM", "Item"],
  ivInvenLeave: ["STR_POPUP_LEAVE", "Leave"], ivItemDelete: ["STR_POPUP_DELETE_ITEM", "Delete Item"],
  ivEquipmentCaption: ["STR_INVEN_USED_EQUIP", "Used Equipment"], ivCharacterCaption: ["STR_INVEN_USED_CHARA", "Character in Use"],
  ivRedTypeKey: ["STR_INVEN_RED_CHARA", "Rebel Character"], ivBlueTypeKey: ["STR_INVEN_BLUE_CHARA", "CT-Force Character"],
  ivHeadKey: ["STR_INVEN_HEAD", "Head"], ivBeretKey: ["STR_INVEN_BERET", "Beret"],
  ivInvenCaption: ["STR_INVEN_INVENTORY", "Inventory"],
  ivAllWeapon: ["STR_INVEN_VIEW_ALL", "View All"], ivPrimaryWeapon: ["STR_INVEN_PRIMARY_WEAPON", "Primary Weapon"], ivSecondaryWeapon: ["STR_INVEN_SECONDARY_WEAPON", "Secondary Weapon"],
  ivMeleeWeapon: ["STR_INVEN_MELEE_WEAPON", "Melee Weapon"], ivThrowingWeapon: ["STR_INVEN_THROWING_WEAPON", "Throwing"], ivItemWeapon: ["STR_INVEN_SPECIAL_WEAPON", "Special Weapon"],
  ivPrimaryKey: ["STR_INVEN_PRIMARY_WEAPON", "Primary Weapon"], ivSecondaryKey: ["STR_INVEN_SECONDARY_WEAPON", "Secondary Weapon"], ivMeleeKey: ["STR_INVEN_MELEE_WEAPON", "Melee Weapon"],
  ivThrowingKey: ["STR_INVEN_THROWING_WEAPON", "Throwing"], ivItemKey: ["STR_INVEN_SPECIAL_WEAPON", "Special Weapon"],
  ivAllCharacter: ["STR_INVEN_VIEW_ALL", "View All"], ivTypeCharacter: ["STR_INVEN_CHRACTER", "Character"], ivHeadCharacter: ["STR_INVEN_HEAD", "Head"], ivBeretCharacter: ["STR_INVEN_BERET", "Beret"],
  ivItemGroupAll: ["STR_INVEN_VIEW_ALL", "View All"],
  ivItemGroupMaintenance: ["STR_INVEN_MAINTENANCE_ITEM", "Durab."], ivItemGroupExpendable: ["STR_INVEN_EXPENDABLES", "Consumable"],
  ivCharacterTermKey: ["STR_INVEN_REMAIN_TERM", "Remaining Time"], ivItemDetailTermKey: ["STR_INVEN_REMAIN_TERM", "Remaining Time"],
  ...statTexts("iv", "STR_INVEN_BULLETS", "STR_INVEN_WEAPON_RANGE"),
  ivInvenWeaponInfoDetail: ["STR_INVEN_DETAIL_INFO", "Details"],
  // ivInvenWeaponRepair's map entry carries several STR (the exe relabels it): Reparar is the one the chara button uses
  ivInvenWeaponRepair: ["STR_INVEN_DO_REPAIR", "Repair"], ivInvenCharaRepair: ["STR_INVEN_DO_REPAIR", "Repair"],
};

/** controls with no web equivalent: sale marks, extensions, auth (key items), the character remove button (0x849521 enables
 * it: deletes the character, no server path), dino slot, red / blue combo */
const HIDDEN = [
  "ivDinoTypeSlot", "ivCharacterSeparate6", "ivInvenWeaponInfoAuth", "ivWeaponInfoExtension",
  "ivCharacterAuth", "ivCharacterRemove", "ivCharacterTypeCombo",
  "ivCharacterDetail", // no Details on the character card (the exe leaves it greyed with an empty handler)
];

/** GUI colour table index 2 (0x791000, read by 0x7913c0) */
const GUI_COLOR_2 = "#999999";
const WEAPON_SLOTS = Array.from({ length: 8 }, (_, i) => `ivWeaponSlot${i + 1}`);
const CHARA_SLOTS = Array.from({ length: 9 }, (_, i) => `ivCharacterSlot${i + 1}`);
const ITEM_SLOTS = Array.from({ length: 9 }, (_, i) => `ivItemSlot${i + 1}`);
/** per-slot children: [name, icon dummy, term, used badge, hidden extras] */
const SLOT_PARTS: Record<ItemTab, (k: number) => { value: string; dummy: string; term: string; used: string; hide: string[] }> = {
  weapon: (k) => ({ value: `ivWeaponSlotValue${k}`, dummy: `ivWeaponSlotDummy${k}`, term: `ivWeaponSlotTerm${k}`, used: `ivWeaponSlotUsed${k}`,
    hide: [`ivWeaponSlotKey${k}`, `ivWeaponSlotSaleMark${k}`, `ivWeaponSlotExtension${k}`, `ivWeaponSlotFilter${k}`] }),
  chara: (k) => ({ value: `ivCharacterValue${k}`, dummy: `ivCharacterDummy${k}`, term: `ivCharacterTerm${k}`, used: `ivCharacterUsed${k}`,
    hide: [`ivCharacterSaleMark${k}`, `ivCharacterFilter${k}`] }),
  item: (k) => ({ value: `ivItemSlotValue${k}`, dummy: `ivItemSlotDummy${k}`, term: `ivItemSlotTerm${k}`, used: `ivItemSlotUsed${k}`,
    hide: [`ivItemSlotSaleMark${k}`, `ivItemSlotFilter${k}`] }),
};
const TAB_BUTTON: Record<ItemTab, string> = { weapon: "ivInvenWeaponTab", chara: "ivInvenCharaTab", item: "ivInvenItemTab" };
const SECTION: Record<ItemTab, string> = { weapon: "ivWeapon", chara: "ivCharacter", item: "ivItemSect" };
/** Cross filter button -> 2017 filter (INV_SUBS) */
const FILTERS: Record<ItemTab, [string, ItemFilter][]> = {
  weapon: [["ivAllWeapon", "all"], ["ivPrimaryWeapon", "primary"], ["ivSecondaryWeapon", "secondary"], ["ivMeleeWeapon", "melee"], ["ivThrowingWeapon", "throw"], ["ivItemWeapon", "special"]],
  chara: [["ivAllCharacter", "all"], ["ivTypeCharacter", "chara"], ["ivHeadCharacter", "head"], ["ivBeretCharacter", "beret"]],
  item: [["ivItemGroupAll", "all"], ["ivItemGroupMaintenance", "maintenance"], ["ivItemGroupExpendable", "expendable"]],
};
const FILTER_NAMES = new Set<string>(Object.values(FILTERS).flatMap((l) => l.map(([n]) => n)));
/** same window place / width as the shop (shop.ts SHOP_X, TARGET_W) */
const WIN_X = 8;
const WIN_W = 650;
/** the equipment window's rows: [row prefix, slot]; 0x8431d0 aligns the key left / middle and the value right / middle,
 * both in GUI colour 2 */
const EQUIP_ROWS: [string, number][] = [["ivPrimary", EquipSlot.Primary], ["ivSecondary", EquipSlot.Secondary], ["ivMelee", EquipSlot.Melee], ["ivThrowing", EquipSlot.Throw], ["ivItem", EquipSlot.Special]];
/** durability bar of a slot (repairable items only) */
const DURABILITY: Partial<Record<ItemTab, (k: number) => [bar: string, gauge: string]>> = {
  weapon: (k) => [`ivWeaponSlotDurabilityBar${k}`, `ivWeaponSlotDurabilityGauge${k}`],
  chara: (k) => [`ivCharaSlotDurabilityBar${k}`, `ivCharaSlotDurabilityGauge${k}`],
};
/** Reparar of the weapon / character info frames (ivInvenCharaRepair 0x84be00): shown for repairable items */
const REPAIR: Partial<Record<ItemTab, string>> = { weapon: "ivInvenWeaponRepair", chara: "ivInvenCharaRepair" };
/** the equip button of each tab's info frame */
const ACTION: Record<ItemTab, string> = { weapon: "ivInvenWeaponInfoUse", chara: "ivCharacterEquip", item: "ivItemDetailUse" };

/** Usar of the items with their own popup (emblem, names, nick colour, effects); false = a normal item. The inventory's Usar
 * and the shop's "use now" after a purchase (controller cosmeticUse, set in pages/index.ts) both come here. */
export function useCosmeticItem(ctx: PageCtx, it: InventoryItem): boolean {
  if (isClanMarkItem(it.itemId)) { void openClanMark(ctx, it); return true; }
  const kind = nameItemKind(it.itemId);
  if (kind) { void useNameItem(ctx, it, kind); return true; }
  const effect = effectItemKind(it.itemId);
  if (effect) { void useEffectItem(ctx, it, effect); return true; }
  return false;
}

/** Usar do item de troca de emblema: the emblem picker starts on my clan's emblem; its OK sends 1052 with the logo */
async function openClanMark(ctx: PageCtx, item: InventoryItem): Promise<void> {
  const c = ctx.ctl, s = c.session;
  if (!s) return;
  const p = await clanMarkPicker(ctx);
  p.show("change", decodeClanMark(s.player.state.profile?.clanLogo ?? CLAN_MARK_DEFAULT), {
    ok: (logo) => void useClanMark(ctx, item, logo),
    check: (logo) => void checkClanMark(s, logo).then((m) => c.say(m, true)),
  });
}

/** 1052 with the logo (server handleUseItem: the owner only, emblem must be free); the profile takes the new emblem */
async function useClanMark(ctx: PageCtx, item: InventoryItem, logo: number): Promise<void> {
  const c = ctx.ctl, s = c.session;
  if (!s) return;
  const err = await applyClanMark(s, item, logo);
  if (err) { c.say(err, true); return; }
  const pr = s.player.state.profile;
  if (pr) s.player.dispatch({ type: "profile", basic: { ...pr, clanLogo: logo } });
  (await clanMarkPicker(ctx)).close();
  c.say("Emblem changed.", true); // [RECRIADO] text
}

export class InvenPage {
  private gui: I3Gui;
  private grids: Record<ItemTab, SlotGrid>;
  private view = "";
  /** the 3D preview of an info card (common.ts ItemCard): one per tab that has one (Weapon / Character) */
  private cards: Partial<Record<"weapon" | "chara", ItemCard>> = {};
  private repaints: (() => void)[] = [];
  private detail: WeaponDetail;

  static async create(ctx: PageCtx): Promise<InvenPage> {
    const [pack, detail] = await Promise.all([loadPack("UI_Project_Inven"), WeaponDetail.create(ctx)]);
    return new InvenPage(ctx, pack.root, detail);
  }

  private constructor(private ctx: PageCtx, root: GNode, detail: WeaponDetail) {
    this.detail = detail;
    const gui = (this.gui = pageGui(ctx, TEXTS));
    buildWindows(gui, ctx, root, ["ivEquipmentWin", "ivCharacterWin", "ivInvenWin"]);
    for (const n of HIDDEN) gui.hide(n);
    this.widen(); // before the grids / skin: they read the node places
    this.skin(root);
    const c = ctx.ctl;
    const items = () => (c.session ? inventoryItems(c.session.player, c.menu) : []);
    const sel = (k: number) => items()[k]?.objectId === c.menu.selected;
    this.grids = {
      weapon: new SlotGrid(gui, c, WEAPON_SLOTS, 2, "ivWeaponList", () => items().length, sel),
      chara: new SlotGrid(gui, c, CHARA_SLOTS, 3, "ivCharacterList", () => items().length, sel),
      item: new SlotGrid(gui, c, ITEM_SLOTS, 3, "ivItemSlotList", () => items().length, sel),
    };
    // double click on the emblem change item: the emblem picker (the grid's double click would equip it: 1050 fails)
    ITEM_SLOTS.forEach((n, i) => gui.get(n)?.el.addEventListener("dblclick", (e) => {
      const it = items()[this.grids.item.top + i];
      if (!it || !(isClanMarkItem(it.itemId) || nameItemKind(it.itemId) || effectItemKind(it.itemId))) return;
      e.stopImmediatePropagation();
      useCosmeticItem(this.ctx, it);
    }, { capture: true }));
    for (const t of Object.keys(TAB_BUTTON) as ItemTab[]) {
      onClick(gui, TAB_BUTTON[t], () => c.click("tabs", INV_TABS.find(([, x]) => x === t)![0]));
      for (const [btn, f] of FILTERS[t]) onClick(gui, btn, () => c.click("tabs", INV_SUBS[t].find(([, x]) => x === f)![0]));
      // Usar of the emblem change item (1600052) and of the name / nick colour items: their own popup, not the controller's 1050 activation
      this.repaints.push(gui.button(ACTION[t], () => {
        const it = this.selected();
        if (t === "item" && it && useCosmeticItem(this.ctx, it)) return;
        else if (t === "item" && it && c.session?.player.needsActivation(it)) this.askUse(it);
        else c.click("list", "i3UIButtonComposed31");
      }, () => this.actionEnabled()));
    }
    // Excluir (ivItemDelete, 0x84bc60 TogglePopup -> deleteItemQueryPopup): the selected item of the item tab
    this.repaints.push(gui.button("ivItemDelete", () => { const it = this.selected(); if (it) this.askDelete(it); }, () => !!this.selected() && !c.busy));
    // the red / blue character rows pick the team the next character goes to (controller "mount0" / "mount1")
    onClick(gui, "ivRedTypeSlot", () => c.click("hit", "mount0"));
    onClick(gui, "ivBlueTypeSlot", () => c.click("hit", "mount1"));
    gui.button("ivInvenLeave", () => c.click("main", MAIN_BUTTONS.back));
    // Detalhes (ivInvenWeaponInfoDetail 0x842fb0): the selected weapon in weExtensionWin
    this.repaints.push(gui.button("ivInvenWeaponInfoDetail", () => { const it = this.selected(); if (it) detail.open(it.itemId); }, () => { const it = this.selected(); return !!it && !!weaponStats(it.itemId, () => c.draw()); }));
    for (const b of Object.values(REPAIR)) {
      this.repaints.push(gui.button(b, () => { const it = this.selected(); if (it) askRepair(ctx, it); },
        () => { const it = this.selected(), s = c.session; return !!it && !!s && !c.busy && (repairCost(s, it)?.damage ?? 0) > 0; }));
    }
  }

  /** Same window as the shop: 650 wide at the left edge. Wide parts stretch, right-side parts follow the edge, the item
   * cards fill the new width; the equipment / character window goes to the bottom right so the 3D character stays visible. */
  private widen(): void {
    const g = this.gui, win = g.get("ivInvenWin");
    if (!win) return;
    const oldW = win.node.w, DW = WIN_W - oldW;
    const put = (name: string, x: number, w?: number): void => {
      const b = g.get(name);
      if (!b) return;
      b.node.x = x; b.el.style.left = `${x}px`;
      if (w !== undefined) { b.node.w = w; b.el.style.width = `${w}px`; }
    };
    const walk = (n: GNode): void => {
      for (const c of n.children ?? []) {
        if (/Slot\d+$/.test(c.name) || /Tab$/.test(c.name) || FILTER_NAMES.has(c.name)) continue;
        if (c.w >= oldW * 0.7) {
          put(c.name, c.x, c.w + DW);
          // scroll bar pieces of a list (nameless, at its right edge)
          for (const ch of Array.from(g.get(c.name)?.el.children ?? []) as HTMLElement[]) {
            const left = parseFloat(ch.style.left);
            if (!ch.dataset.name && left >= oldW * 0.7) ch.style.left = `${left + DW}px`;
          }
          walk(c);
        } else if (c.x >= oldW * 0.55) put(c.name, c.x + DW);
      }
    };
    walk(win.node);
    put("ivInvenWin", WIN_X, WIN_W);

    // the list / info frames still end short of the header: stretch them (and what hugs their right edge) to the window
    const list = g.get("ivWeaponList");
    let edge = 0;
    for (let el: HTMLElement | null = list?.el ?? null; el && el !== win.el; el = el.parentElement) edge += parseFloat(el.style.left) || 0;
    const grow = list ? WIN_W - 11 - (edge + list.node.w) : 0;
    if (list && grow > 0) {
      const right = edge + list.node.w;
      const stretch = (n: GNode, x0: number): void => {
        for (const c of n.children ?? []) {
          if (/Slot\d+$/.test(c.name) || /Tab$/.test(c.name) || FILTER_NAMES.has(c.name)) continue;
          const x = x0 + c.x, end = x + c.w;
          if (c.w >= 200 && Math.abs(end - right) <= 30) {
            put(c.name, c.x, c.w + grow);
            for (const ch of Array.from(g.get(c.name)?.el.children ?? []) as HTMLElement[]) {
              const left = parseFloat(ch.style.left);
              if (!ch.dataset.name && left >= c.w - 60) ch.style.left = `${left + grow}px`;
            }
          } else if (c.w < 200 && x > right / 2 && Math.abs(end - right) <= 60) { put(c.name, c.x + grow); continue; }
          stretch(c, x);
        }
      };
      stretch(win.node, 0);
    }

    // x of an element inside the window (from the styles: the windows are still display:none, offsetLeft would be 0)
    const xOf = (el: HTMLElement | null): number => {
      let x = 0;
      for (; el && el !== win.el; el = el.parentElement) x += parseFloat(el.style.left) || 0;
      return x;
    };
    const lay = (prefix: string, count: number, cols: number, gap: number, listName: string): void => {
      const first = g.get(`${prefix}1`);
      if (!first) return;
      const listW = parseFloat(first.el.parentElement?.style.width ?? "") || WIN_W;
      const W = Math.floor((Math.min(listW, WIN_W) - 34 - gap * (cols - 1)) / cols), dW = W - first.node.w;
      // the list's scroll bar (its narrow nameless pieces at the right edge) sits right of the cards, on top of them;
      // the cards keep their size
      const lb = g.get(listName);
      const bar = (Array.from(lb?.el.children ?? []) as HTMLElement[]).filter((el) => !el.dataset.name && !el.classList.contains("op-text")
        && (parseFloat(el.style.left) || 0) >= lb!.node.w * 0.7 && (parseFloat(el.style.width) || 0) < 40);
      if (bar.length) {
        const end = xOf(first.el.parentElement) + 5 + cols * W + (cols - 1) * gap - xOf(lb!.el); // cards' right edge, list x
        const push = Math.max(0, end + 4 - Math.min(...bar.map((el) => parseFloat(el.style.left) || 0)));
        for (const el of bar) { el.style.left = `${(parseFloat(el.style.left) || 0) + push}px`; el.style.zIndex = "5"; }
      }
      for (let i = 1; i <= count; i++) {
        const b = g.get(`${prefix}${i}`);
        if (!b) continue;
        put(`${prefix}${i}`, 5 + ((i - 1) % cols) * (W + gap), W);
        for (const c of b.node.children ?? []) {
          const a = c.txt?.align?.[0];
          if (/Dummy\d+$/.test(c.name)) put(c.name, c.x + Math.round(dW / 2));
          else if (a === 2 || /Used/.test(c.name)) put(c.name, c.x + dW);
          else if (a === 1) put(c.name, c.x, c.w + dW);
        }
      }
    };
    lay("ivWeaponSlot", 8, 2, 8, "ivWeaponList");
    lay("ivCharacterSlot", 9, 3, 6, "ivCharacterList");
    lay("ivItemSlot", 9, 3, 6, "ivItemSlotList");

    // the window node can be wider than the card drawn in it: place by the card itself (union of its controls)
    const extent = (n: GNode, x: number, y: number): [number, number] => (n.children ?? []).reduce<[number, number]>((m, c) => {
      const inner = c.w >= 1000 ? extent(c, x + c.x, y + c.y) : [x + c.x + c.w, y + c.y + c.h];
      return [Math.max(m[0], inner[0]!), Math.max(m[1], inner[1]!)];
    }, [0, 0]);
    const bottom = win.node.y + win.node.h;
    for (const name of ["ivEquipmentWin", "ivCharacterWin"]) {
      const b = g.get(name);
      if (!b) continue;
      let [right, low] = b.node.w < 1000 ? [b.node.w, b.node.h] : extent(b.node, 0, 0);
      right ||= b.node.w; low ||= b.node.h;
      // offset of the parents inside the 1024 stage
      let px = 0, py = 0;
      for (let p = b.el.parentElement; p; p = p.parentElement) { px += parseFloat(p.style.left) || 0; py += parseFloat(p.style.top) || 0; }
      put(name, 1024 - WIN_X - right - px);
      b.el.style.top = `${(name === "ivEquipmentWin" ? win.node.y : bottom - low) - py}px`;
    }
  }

  /** Shrinks the card drawn in a side window toward its right edge (bottom, or top with `toTop`). Applied to the window's children with the
   * `scale` property (not `transform` on the window, which had no visible effect) */
  private shrink(name: string, k: number, toTop = false): void {
    const kids = Array.from(this.gui.get(name)?.el.children ?? []) as HTMLElement[];
    const box = kids.filter((el) => !el.classList.contains("iv-side-plate")).map((el) => ({ el, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })).filter((b) => b.w < 1000);
    const right = Math.max(...box.map((b) => b.x + b.w)), low = Math.max(...box.map((b) => b.y + b.h));
    if (!(right > 0 && low > 0)) return; // hidden: nothing to measure
    // dark plate behind the card only, scaled with it
    const host = this.gui.get(name)!.el;
    let plate = kids.find((el) => el.classList.contains("iv-side-plate"));
    if (!plate) { plate = document.createElement("div"); plate.className = "iv-side-plate"; host.insertBefore(plate, host.firstChild); }
    const left = Math.min(...box.map((b) => b.x)), top = Math.min(...box.map((b) => b.y));
    plate.style.cssText = `position:absolute;pointer-events:none;box-sizing:border-box;left:${left}px;top:${top}px;width:${right - left}px;height:${low - top}px;background:rgba(12,17,23,.88);border:1px solid #243040`;
    box.push({ el: plate, x: left, y: top, w: right - left, h: low - top });
    for (const b of box) {
      b.el.style.transformOrigin = `${right - b.x}px ${(toTop ? top : low) - b.y}px`;
      b.el.style.setProperty("scale", `${k}`);
    }
  }

  /** The shop's look (ShopPage.skin): lb-* plate / header / buttons / tabs from app.ts, dark cards for the item slots */
  private skin(root: GNode): void {
    const g = this.gui;
    const tabs = new Set<string>([...Object.values(TAB_BUTTON), ...FILTER_NAMES]);
    const primary = new Set<string>(Object.values(ACTION));
    const flat = (n: GNode): void => { for (const s of g.get(n.name)?.shapes ?? []) s.style.display = "none"; };
    const strip = (n: GNode): void => { const b = g.get(n.name); if (b) { for (const s of b.shapes) s.remove(); b.shapes = []; b.states = []; } };
    const cls = (n: GNode, ...c: string[]): void => { g.get(n.name)?.el.classList.add(...c); };
    const walk = (n: GNode): void => {
      const name = n.name;
      if (n.cls === "EditBox" && /Caption$/.test(name)) { flat(n); cls(n, "lb-skin-head"); }
      else if (tabs.has(name)) { strip(n); cls(n, "lb-chat-tab"); }
      else if (n.cls === "Button" && (n.tpl === "OverTab" || /^ivItemGroup/.test(name))) g.hide(name);
      else if (n.cls === "Button" && n.w >= 40 && n.h >= 18 && !/Slot|Scroll|Arrow|Thumb|Check|Radio|Combo|Tab/i.test(name)) {
        strip(n);
        cls(n, "lb-btn");
        if (!primary.has(name)) cls(n, "lb-btn-ghost");
      }
      else if (/Separate/.test(name)) { flat(n); cls(n, "cm-sep"); }
      else if (n.cls === "Static" && n.tpl === "Frame") { flat(n); cls(n, "lb-skin-frame"); }
      for (const c of n.children ?? []) walk(c);
    };
    const find = (n: GNode, name: string): GNode | undefined => {
      if (n.name === name) return n;
      for (const c of n.children ?? []) { const f = find(c, name); if (f) return f; }
      return undefined;
    };
    for (const w of ["ivEquipmentWin", "ivCharacterWin", "ivInvenWin"]) {
      const n = find(root, w);
      if (!n) continue;
      flat(n);
      if (w === "ivInvenWin") cls(n, "lb-skin-root");
      walk(n);
    }
    // the dead tab beside "View All" of the Item tab (same as the shop)
    const all = g.get("ivItemGroupAll")?.el;
    for (const el of Array.from(all?.parentElement?.children ?? []) as HTMLElement[]) {
      if (el.style.top === all!.style.top && el.style.height === all!.style.height && !FILTER_NAMES.has(el.dataset.name ?? "")) el.style.display = "none";
    }
    if (document.head.querySelector("style[data-inven-skin]")) return;
    const st = document.createElement("style");
    st.dataset.invenSkin = "";
    const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";
    const slots = [...WEAPON_SLOTS, ...CHARA_SLOTS, ...ITEM_SLOTS].map((n) => `[data-name="${n}"]`);
    const each = (f: (s: string) => string) => slots.map(f).join(",");
    st.textContent = `[data-name="ivEquipmentWin"],[data-name="ivCharacterWin"]{background:none !important;border:none !important;box-shadow:none !important;backdrop-filter:none !important}`
      + `[data-name="ivEquipmentWin"]::before,[data-name="ivEquipmentWin"]::after,[data-name="ivCharacterWin"]::before,[data-name="ivCharacterWin"]::after{display:none !important}`
      + ".cm-sep{background:linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent) !important;height:1px !important;border:none !important}"
      + `${each((s) => `${s} > :not([data-name]):not(.op-text)`)}{display:none !important}`
      + `${each((s) => s)}{background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88)) !important;border:1px solid #243040 !important;box-sizing:border-box !important;cursor:pointer;transition:background .1s,border-color .1s,box-shadow .1s}`
      + `${each((s) => `${s}:hover`)}{border-color:#4cc3ff !important}`
      + `${each((s) => `${s}.on`)}{background:linear-gradient(90deg,#1c3550,#121e2e) !important;border:1px solid #4cc3ff !important;border-left:3px solid #7ad3ff !important;box-shadow:0 0 12px rgba(76,195,255,.3)}`
      + `${each((s) => `${s} .op-text`)}{font-family:${FONT} !important;font-weight:800 !important;color:#e8edf3 !important}`
      + `[data-name="ivWeaponDummy"],[data-name="ivCharacterInfoDummy"],[data-name="ivItemDetailInfoDummy"]{filter:drop-shadow(0 8px 10px rgba(0,0,0,.75)) drop-shadow(0 0 14px rgba(76,195,255,.28))}`
      + ["Damage", "Rapid", "HitRate", "VertRecoil", "HorzRecoil", "Speed"].map((p) =>
        `[data-name="iv${p}Bar"] > :not([data-name]),[data-name="iv${p}Gage"] > :not([data-name]){display:none !important}`
        + `[data-name="iv${p}Bar"]{background:#0c1117 !important;border:1px solid #243040;box-sizing:border-box;border-radius:2px}`
        + `[data-name="iv${p}Gage"]{background:linear-gradient(180deg,#8fd8ff,#4cc3ff 45%,#1e7fc4) !important;border-radius:1px;box-shadow:0 0 6px rgba(76,195,255,.45)}`).join("")
      + `[data-name="ivInvenWin"] [data-name$="Key"] .op-text{color:#8a99ad !important;font-family:${FONT} !important;font-weight:800 !important}`
      + `[data-name="ivInvenWin"] [data-name$="InfoValue"] .op-text,[data-name="ivWeaponValue"] .op-text{color:#eaf4ff !important;font-family:${FONT} !important;font-weight:900 !important}`;
    document.head.appendChild(st);
  }

  private selected(): InventoryItem | undefined {
    const c = this.ctx.ctl;
    return c.menu.selected !== null ? c.session?.player.state.inventory.get(c.menu.selected) : undefined;
  }

  private actionEnabled(): boolean {
    const c = this.ctx.ctl;
    if (!c.session || c.busy) return false;
    // the emblem change item has no equip slot (equipState greys it out); its Usar opens the emblem picker
    const it = this.selected();
    if (it && (isClanMarkItem(it.itemId) || nameItemKind(it.itemId) || effectItemKind(it.itemId))) return true;
    return inventoryData(c.session.player, c.menu).actionEnabled;
  }

  /** Usar of a Durable item (CPopupUseItem useItemQueryPopup, 0x89f540): "Item usado:", "Atributo:" and "Deseja usar o
   * item?"; OK runs the controller's equip with its start-auth question already answered (the 1050 activation) */
  private askUse(it: InventoryItem): void {
    const c = this.ctx.ctl, str = this.ctx.str;
    c.msg = {
      text: `${str("STR_POPUP_USE_ITEM", "Item usado:")} ${itemName(it.itemId).name}\n${str("STR_POPUP_ITEM_ATTRIBUTE", "Attribute:")} ${termText(itemTerm(it))}\n\n${str("STR_POPUP_Q_MESSAGE_WANT_USE_ITEM", "Do you wish to use the item?")}`,
      onOk: () => { c.menu.confirming = true; void c.equip(); },
      onCancel: () => {},
    };
    c.draw();
  }

  /** Excluir (CPopupDeleteItem deleteItemQueryPopup, 0x8a5c20): item, "Restante" term, the question and the red warning; OK
   * asks STR_INVEN_MESSAGE_DELETE_ITEM, then deleteItem. The popup's {col} markup is dropped (the message box is plain text) */
  private askDelete(it: InventoryItem): void {
    const c = this.ctx.ctl, str = this.ctx.str;
    const warning = str("STR_POPUP_Q_MESSAGE_WARNING_DELETE_ITEM", "Deleted items cannot be recovered!").replace(/\{[^}]*\}/g, "");
    c.msg = {
      text: `${str("STR_POPUP_DELETE_ITEM", "Delete Item")}: ${itemName(it.itemId).name}\n${str("STR_POPUP_TERM_DELETE_ITEM", "Remainder")}: ${termText(itemTerm(it))}\n\n${str("STR_POPUP_Q_MESSAGE_WANT_DELETE_ITEM", "Are you sure you want to delete??")}\n${warning}`,
      onOk: () => {
        c.msg = { text: str("STR_INVEN_MESSAGE_DELETE_ITEM", "Do you want to delete the item?"), onOk: () => void this.deleteItem(it.objectId), onCancel: () => {} };
        c.draw();
      },
      onCancel: () => {},
    };
    c.draw();
  }

  /** 1055 INVENTORY delete (`D objectId`, server handleDeleteItem) answered by 1059 (`D err, D objId`); the MetaSession
   * listener drops the item from the store on the ack. Result text: STR_INVEN_DELETE_ITEM_SUCCESS / _FAIL */
  private async deleteItem(objectId: number): Promise<void> {
    const c = this.ctx.ctl, str = this.ctx.str, conn = c.session?.connection;
    if (!conn || !conn.isOpen) { c.say(str("STR_INVEN_DELETE_ITEM_FAIL", "Failed to delete the item\ndue to network problems."), true); return; }
    c.busy = true; c.draw();
    try {
      const ack = conn.waitFor(GameMetaOp.SHOP_DELETE_ITEM_ACK, 5000);
      conn.send(1055, new PacketWriter(4).writeD(objectId >>> 0));
      const d = parseDeleteItem(await ack);
      if (d.ok) { c.menu.selected = null; c.say(str("STR_INVEN_DELETE_ITEM_SUCCESS", "The items have been removed.")); }
      else c.say(str("STR_INVEN_DELETE_ITEM_FAIL", "Failed to delete the item\ndue to network problems."), true);
    } catch {
      c.say(str("STR_INVEN_DELETE_ITEM_FAIL", "Failed to delete the item\ndue to network problems."), true);
    } finally {
      c.busy = false; c.draw();
    }
  }

  paint(): void {
    const c = this.ctx.ctl, s = c.session, gui = this.gui, ui = c.menu;
    const on = c.page === "inventory" && !!s;
    for (const w of ["ivEquipmentWin", "ivCharacterWin", "ivInvenWin"]) gui.show(w, on);
    this.detail.paint(on);
    if (!on) { this.view = ""; for (const card of Object.values(this.cards)) card?.dispose(); this.cards = {}; return; }
    const p = s.player, tab = ui.tab;
    // a new tab / filter starts at the top of the list
    const view = `${tab}/${ui.filter}/${ui.search}`;
    if (view !== this.view) { this.view = view; for (const g of Object.values(this.grids)) g.top = 0; }
    // tab handlers 0x8427c0 (weapon: equipment on, character off), 0x8469b0 (character: the reverse), 0x84b590 (item: both off)
    gui.show("ivEquipmentWin", tab === "weapon");
    gui.show("ivCharacterWin", tab === "chara");
    for (const t of ["weapon", "chara"] as const) if (tab !== t) this.cards[t]?.paint(0); // a viewer rests (render loop stops) outside its tab
    for (const t of Object.keys(TAB_BUTTON) as ItemTab[]) {
      gui.show(SECTION[t], t === tab);
      gui.get(TAB_BUTTON[t])?.el.classList.toggle("on", t === tab);
      for (const [btn, f] of FILTERS[t]) gui.get(btn)?.el.classList.toggle("on", t === tab && f === ui.filter);
    }
    this.shrink("ivEquipmentWin", 0.55, true);
    this.shrink("ivCharacterWin", 0.65);
    // equipped weapons / characters
    const eq = p.equipPairs(), team = p.teamCharas();
    for (const [row, slot] of EQUIP_ROWS) {
      const id = eq[slot]?.itemId ?? 0;
      gui.setText(`${row}Value`, id ? itemName(id).name : "");
      for (const n of [`${row}Key`, `${row}Value`]) gui.setColor(n, GUI_COLOR_2);
      rightAlign(gui, `${row}Value`);
      setItemIcon(gui, `${row}Slot`, id);
    }
    for (const [row, id] of [["ivRedType", team.red], ["ivBlueType", team.blue], ["ivHead", eq[EquipSlot.Head]?.itemId ?? 0], ["ivBeret", eq[EquipSlot.Beret]?.itemId ?? 0]] as const) setItemIcon(gui, `${row}Dummy`, id);
    gui.setColor("ivRedTypeKey", ui.team === 0 ? "#ffd24a" : "#c9ced6");
    gui.setColor("ivBlueTypeKey", ui.team === 1 ? "#ffd24a" : "#c9ced6");
    // the grid of the open tab
    const list = inventoryItems(p, ui), grid = this.grids[tab];
    const equipped = (it: InventoryItem) => (equipSlotOf(it.itemId) === EquipSlot.Chara ? it.itemId === team.red || it.itemId === team.blue : p.isEquipped(it));
    grid.paint();
    prefetchModels(tab, grid.names.flatMap((_, i) => { const k = grid.at(i); return k === null || !list[k] ? [] : [list[k].itemId]; }));
    grid.names.forEach((_, i) => {
      const k = grid.at(i), it = k === null ? undefined : list[k], parts = SLOT_PARTS[tab](i + 1);
      for (const h of parts.hide) gui.hide(h);
      gui.get(grid.names[i])?.el.classList.toggle("on", !!it && it.objectId === ui.selected);
      gui.setText(parts.value, it ? itemName(it.itemId).name : "");
      gui.setText(parts.term, it && !equipped(it) ? termText(itemTerm(it)) : "");
      setItemIcon(gui, parts.dummy, it?.itemId ?? 0);
      // Used badge (main_ui_source02 463,0..53): 0 "Equipado", 1 "Sem Uso" (not activated yet), 2 "Usado"
      const badge = !it ? -1 : equipped(it) ? 0 : itemTerm(it).kind === "unused" ? 1 : -1;
      gui.show(parts.used, badge >= 0);
      if (badge >= 0) gui.setState(parts.used, badge);
      const dur = DURABILITY[tab]?.(i + 1);
      if (dur) paintDurability(gui, dur[0], dur[1], s, it);
    });
    // info frame of the selected item + the equip button (label from the controller: Equipar / Equipado / Remover)
    const sel = ui.selected !== null ? p.state.inventory.get(ui.selected) : undefined, d = inventoryData(p, ui);
    const name = sel ? itemName(sel.itemId).name : "", term = sel ? termText(itemTerm(sel)) : "";
    if (tab === "weapon") {
      gui.setText("ivWeaponValue", name);
      gui.hide("ivWeaponKey");
      gui.setText("ivTerm", term);
      // Weapon tab: the info card shows the picked weapon as a live 3D side view (drag to turn), not the flat icon
      (this.cards.weapon ??= new ItemCard(gui, "ivWeaponDummy", false)).paint(sel?.itemId ?? 0);
      paintStats(gui, "iv", sel ? weaponStats(sel.itemId, () => c.draw()) : null);
    } else {
      const pre = tab === "chara" ? "ivCharacter" : "ivItemDetail";
      gui.setText(`${pre}InfoValue`, name);
      gui.setText(`${pre}TermValue`, term);
      gui.show(`${pre}TermKey`, !!sel);
      // Character tab: the info card shows the picked character as a live 3D upper body with the default weapon, not the flat icon
      if (tab === "chara") (this.cards.chara ??= new ItemCard(gui, `${pre}InfoDummy`, true)).paint(sel?.itemId ?? 0);
      else setIcon(gui, `${pre}InfoDummy`, sel?.itemId ?? 0);
      // exe 0x849130: +0x5f4 <- CharaInfoDataBase::GetDescription (empty: no "Description" key in any client's Character.pef), then SetShow 1.
      // The Cross keeps it empty; charaDescription fills it with real pef numbers [RECRIADO]
      if (tab === "chara") {
        setCharaDescription(gui, "ivCharacterDescription", sel?.itemId ?? 0, sel ? charaDescription(sel.itemId, this.ctx.str) : "", () => c.draw());
        gui.show("ivCharacterDescription", !!sel);
      } else {
        setCharaDescription(gui, "ivItemDetailDescription", sel?.itemId ?? 0, "", () => c.draw());
        gui.show("ivItemDetailDescription", !!sel);
      }
    }
    gui.setText(ACTION[tab], d.actionLabel);
    // nothing picked (a filter / tab change sets +0x9c = -1 at 0x8462a0 / 0x8427c0, no auto-pick unlike the shop): the info
    // refreshes 0x845430 (weapon), 0x849130 (character), 0x84aaf0 (item) leave the frame up but hide its dummy, name,
    // term, Detalhes, equip and repair buttons, then return
    gui.show(ACTION[tab], !!sel);
    gui.show("ivInvenWeaponInfoDetail", tab === "weapon" && !!sel);
    gui.show("ivItemDelete", tab === "item" && !!sel);
    for (const [t, b] of Object.entries(REPAIR)) gui.show(b, t === tab && !!sel && !!repairCost(s, sel));
    for (const f of this.repaints) f();
  }
}