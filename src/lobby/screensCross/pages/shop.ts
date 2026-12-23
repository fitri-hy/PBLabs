// Cross shop page (UI_Project_Shop, CStepShop 0x84d1d0): shopWin with the Weapon / Character / Item tabs, filter buttons,
// the item grid, the info frame and the goods frame (4 price options + Comprar), and the buy confirmation
// (UI_Project_Popup shopBuyPopup). Data and actions are the Lobby2017 controller's shop: "menu" tab / filter clicks, "hit
// slot<i>", openBuy + "buy" radio / currency / SBN_Buy (the same 1029 / 1045 path as the 2017 lobby).
import type { GNode, I3Gui } from "../../ui/i3Gui.ts";
import { MAIN_BUTTONS, SHOP_SUBS, SHOP_TABS } from "../../core/model.ts";
import { MAX_OPTIONS, optionText, ownedPermanentCharas, shopOffers, termText } from "../../screens/model.ts";
import { fmtInt } from "../../screens/model.ts";
import { BuyType } from "../../types.ts";
import { priceIn, type ShopOffer } from "../../state/ShopStore.ts";
import { countIsSeconds, itemTerm, type ItemFilter, type ItemTab } from "../../state/itemInfo.ts";
import { prefetchModels } from "../preview.ts";
import { charaDescription } from "../charaDescription.ts";
import { setCharaDescription } from "./charaBadges.ts";
import { itemName } from "../../state/itemNames.ts";
import {
  ItemCard, SlotGrid, WeaponDetail, askRepair, buildWindows, ownedRepairable, repairCost, rightAlign, locate, loadPack, onClick, pageGui, paintStats, setItemIcon, setIcon,
  statTexts, weaponStats, type PageCtx, type Texts,
} from "./common.ts";

type Currency = "gold" | "cash";

/** control -> STR of cross-ui-map.json (shopWin / shopBuyPopup, confidence str:exe); the have / remain labels are in
 * MONEY_LABELS */
const TEXTS: Texts = {
  shopWinCaption: ["STBL_IDX_SHOP_CAPTION", "Shop"],
  // the skinned tabs / leave button are drawn without pack art, so they need their own label (keys not in the exe map: fallbacks) [INFERIDO]
  shopWeaponTab: ["STBL_IDX_SHOP_TAB_WEAPON", "Weapon"], shopCharaTab: ["STBL_IDX_SHOP_TAB_CHARA", "Character"], shopItemTab: ["STBL_IDX_SHOP_TAB_ITEM", "Item"],
  shopLeave: ["STR_POPUP_LEAVE", "Leave"],
  shopAllWeapon: ["STBL_IDX_SHOP_FILTER_ALL", "View All"], shopPrimaryWeapon: ["STBL_IDX_SHOP_FILTER_PRIMARY", "Primary Weapon"], shopSecondaryWeapon: ["STBL_IDX_SHOP_FILTER_SECONDARY", "Secondary"],
  shopMeleeWeapon: ["STBL_IDX_SHOP_FILTER_MELEE", "Melee Weapon"], shopThrowingWeapon: ["STBL_IDX_SHOP_FILTER_THROWING", "Throwing"], shopItemWeapon: ["STBL_IDX_SHOP_FILTER_SPECIAL", "Special Weapon"],
  shopAllCharacter: ["STBL_IDX_SHOP_FILTER_ALL", "View All"], shopTypeCharacter: ["STBL_IDX_SHOP_FILTER_CHARA", "Character"], shopHairCharacter: ["STBL_IDX_SHOP_FILTER_HEAD", "Head"],
  shopItemAllGroup: ["STBL_IDX_SHOP_FILTER_ALL", "View All"],
  shopItemGroupMaintenance: ["STR_INVEN_MAINTENANCE_ITEM", "Durab."], shopItemGroupExpendable: ["STR_INVEN_EXPENDABLES", "Consumable"],
  
  shopWeaponGoodsBuy: ["STBL_IDX_SHOP_BUY", "Buy"], 
  shopWeaponGoodsGift: ["STBL_IDX_SHOP_GIFT", "Gift"],
  shopCharacterGoodsBuy: ["STBL_IDX_SHOP_BUY", "Buy"], 
  shopCharacterGoodsGift: ["STBL_IDX_SHOP_GIFT", "Gift"],
  shopItemGoodsBuy: ["STBL_IDX_SHOP_BUY", "Buy"], 
  shopItemGoodsGift: ["STBL_IDX_SHOP_GIFT", "Gift"],

  shopWeaponGoodsCombo1: ["STBL_IDX_SHOP_INFO_BUYTYPE_POINT", "Gold"], shopWeaponGoodsCombo2: ["STBL_IDX_SHOP_INFO_BUYTYPE_CASH", "Cash"],
  shopCharacterTermKey: ["STBL_IDX_SHOP_USE_TERM", "Remaining Time"],
  shopCharacterPointInfoStatic: ["STBL_IDX_SHOP_INFO_POINT", "Price"], shopItemPointInfoStatic: ["STBL_IDX_SHOP_INFO_POINT", "Price"],
  ...statTexts("shop", "STBL_IDX_SHOP_WEAPON_BULLET", "STBL_IDX_SHOP_WEAPON_RANGE"),
  shopDamageKey: ["STBL_IDX_SHOP_WEAPON_DAMAGE", "Damage"], shopRapidKey: ["STBL_IDX_SHOP_WEAPON_RAPID", "Fire Rate"],
  shopHitRateKey: ["STBL_IDX_SHOP_WEAPON_HIT_RATE", "Accuracy"], shopVertRecoilKey: ["STBL_IDX_SHOP_WEAPON_VERT_RECOIL", "V. Recoil"],
  shopHorzRecoilKey: ["STBL_IDX_SHOP_WEAPON_HORZ_RECOIL", "H. Recoil"], shopSpeedKey: ["STBL_IDX_SHOP_WEAPON_SPEED", "Weight"],
  shopBuyCaption: ["STBL_IDX_EP_SHOP_BUY_SUCCESS_CAPTION", "Confirm"], shopBuyOk: ["STBL_IDX_BUTTON_OK", "Confirm"], shopBuyCancel: ["STR_POPUP_LEAVE", "Leave"],
  shopGiftCaption: ["STBL_IDX_EP_SHOP_GIFT_CAPTION", "Send Gift"], shopGiftReceiverNameStatic: ["STBL_IDX_SHOP_RECEIVER", "Recipient"],
  shopGiftOk: ["STBL_IDX_BUTTON_OK", "Confirm"], shopGiftCancel: ["STBL_IDX_BUTTON_CANCEL", "Cancel"],
  shopWeaponInfoDetail: ["STBL_IDX_SHOP_DETAIL", "Details"],
  ...Object.fromEntries(["shopWeapon", "shopChara"].flatMap((r) => [
    [`${r}DoRepair`, ["STR_SHOP_DO_REPAIR", "Repair"]], [`${r}RepairText`, ["STR_POPUP_REPAIR_PRICE", "Repair Cost"]]])),
};

/** have / remain money labels: sprintf("%s :", STBL_IDX_SHOP_HAVE_MONEY / REMAIN_MONEY), SetTextAlign(2, 1) (right / middle).
 * Goods frames: item 0xa5ea38 (this+0xa8 / 0xb8), chara 0xa62193, weapon 0xa65f8d; repair frames: chara 0xa60bfd (+0x1c /
 * 0x28), weapon 0xa6443d; buy popup 0x890b7a (CPopupShopBuy +0xc8 / 0xcc) */
const MONEY_LABELS: [control: string, key: string, fallback: string][] = [
  ...["shopWeaponGoods", "shopCharacterGoods", "shopItemGoods", "shopBuy", "shopGift"].flatMap((g): [string, string, string][] => [
    [`${g}HavePointStatic`, "STBL_IDX_SHOP_HAVE_MONEY", "Current"], [`${g}RemainPointStatic`, "STBL_IDX_SHOP_REMAIN_MONEY", "Remainder"]]),
  ...["shopWeapon", "shopChara"].flatMap((r): [string, string, string][] => [
    [`${r}RepairHaveMoneyStatic`, "STBL_IDX_SHOP_HAVE_MONEY", "Current"], [`${r}RepairRemainMoneyStatic`, "STBL_IDX_SHOP_REMAIN_MONEY", "Remainder"]]),
];
/** slot text colours (GUI colour table 0x791000): owned term 0, "Não possui" 0x10, sale labels Cash 0x11 / Gold 0xe */
const COLOR = { term: "#adadad", noHave: "#8bd925", cash: "#ffff00", gold: "#ffffff" };

/** no web equivalent: set goods (shopSetTab / shopSet: server does not port system_shop_sets and the DB has 0 rows), cash
 * charge, Visualizar (shopWeaponInfoPreview 0xa678d0: the Cross 3D preview left of the shop already shows the picked weapon), sale
 * texts / marks, the red / blue combo, the cash-only buy buttons */
/** Presente (1048) is ported: only the receiver nick field of shopGiftPopup stays; the friend / clan pickers, the cash charge and
 * the per-class extras are hidden here */
const GIFT_HIDDEN = [
  "shopGiftFriend", "shopGiftFriendDropDown", "shopGiftFriendScroll", "shopGiftClan", "shopGiftClanDropDown", "shopGiftClanScroll",
  "shopGiftReceiverSelectStatic", "shopGiftCashOk", "shopGiftCashCancel", "shopGiftCashCharge", "shopGiftCashChargeMark", "shopGiftCashChargeStatic",
  "shopGiftCashSymbol", "shopGiftHaveCashSymbol", "shopGiftRemainCashSymbol", "shopGiftWeaponKey", "shopGiftWeaponExtension", "shopGiftWeaponFilter",
  "shopGiftWeaponUsed", "shopGiftItemUsed", "shopGiftCharacterUsed", "shopGiftSeparate1", "shopGiftSeparate2", "shopGiftSeparate3",
];
const HIDDEN = [
  // N-coin symbols of the goods frames: hidden by user choice 2026-10-12 (the exe leaves them drawn, see BUY_CASH_SYMBOLS)
  ...["shopWeaponGoods", "shopCharaGoods", "shopItemGoods", "shopSetGoods"].flatMap((g) => [1, 2, 3, 4].map((k) => `${g}CashSymbol0${k}`).concat(`${g}HaveCashSymbol`, `${g}RemainCashSymbol`)),
  ...GIFT_HIDDEN,
  "shopSetTab", "shopSet", "shopCashCharge",
  "shopWeaponInfoPreview", "shopWeaponKey", "shopWeaponInfoExtension",
  "shopCharacterTypeCombo", "shopItemDescription",
  ...[1, 2, 3, 4].map((n) => `shopWeaponGoodsSaleText0${n}`),
  "shopBuyCashOk", "shopBuyCashCancel", "shopBuyCashCharge", "shopBuyWeaponKey", "shopBuyWeaponExtension", "shopBuyWeaponUsed", "shopBuyWeaponFilter",
  "shopBuyItemUsed", "shopBuyCharacterUsed",
];

/** design px the shop window grows by (UI_Project_Shop.json shopWin 556 -> 840 wide, like the lobby panels) and the x it sits at (left, the 3D character stands on the right) */
const SHOP_GROW = 284;
const SHOP_X = 8;

const SLOTS = (pre: string) => Array.from({ length: 6 }, (_, i) => `${pre}${i + 1}`);
const TAB_BUTTON: Record<ItemTab, string> = { weapon: "shopWeaponTab", chara: "shopCharaTab", item: "shopItemTab" };
const SECTION: Record<ItemTab, string> = { weapon: "shopWeapon", chara: "shopCharacter", item: "shopItem" };
const GOODS: Record<ItemTab, string> = { weapon: "shopWeaponGoods", chara: "shopCharacterGoods", item: "shopItemGoods" };
/** N-coin symbols (template "N코인 심볼", main_ui_source01 452,157 18x18). The goods frames' %sCashSymbol0%d / Have / Remain
 * are only linked (weapon 0xa672a0 / 0xa67311 / 0xa6739b), never SetEnable'd or reshaped, and the .gui has no hidden flag:
 * the web leaves them as drawn for both currencies [INFERIDO: i3Gui default = shown]. The buy popup SetEnable(0)s these
 * three (0x89111e..0x891188) */
const BUY_CASH_SYMBOLS = ["shopBuyCashSymbol", "shopBuyHaveCashSymbol", "shopBuyRemainCashSymbol"];
/** per-slot children: name, icon dummy, term, the two sale texts, hidden extras. The slot fillers (weapon 0xa67d85, chara
 * 0xa632d0, item 0xa5fa20) put no price in the slot: the term line is the owned copy's term or STBL_IDX_ITEM_NO_HAVE, and the
 * sale texts are CStepShop::_PrintSaleText 0x84e470 (currency labels). Hidden: shopWeaponSlotPurchase (written only with
 * STR_SHOP_CANNOT_BUYING in red when 0x7f7760 / 0x7f7790 refuse the weapon, rule not decoded), shopWeaponSlotKey (the
 * weapon category, WeaponInfoDataBase::GetWeaponCategoryEx 0x5f5ef0, not ported) and the durability bars (CStepShop only
 * ever SetEnable(0)s them: chara 0xa634a2, weapon 0xa67d46) */
const SLOT_PARTS: Record<ItemTab, (k: number) => { value: string; dummy: string; term: string; sale: [string, string]; hide: string[] }> = {
  weapon: (k) => ({ value: `shopWeaponSlotValue${k}`, dummy: `shopWeaponSlotDummy${k}`, term: `shopWeaponSlotTerm${k}`, sale: [`shopWeaponFirstSaleText${k}`, `shopWeaponSecondSaleText${k}`],
    hide: [`shopWeaponSlotKey${k}`, `shopWeaponSlotSaleMark${k}`, `shopWeaponSlotExtension${k}`, `shopWeaponSlotUsed${k}`, `shopWeaponSlotFilter${k}`, `shopWeaponSlotPurchase${k}`, `shopWeaponSlotDurabilityBar${k}`] }),
  chara: (k) => ({ value: `shopCharacterValue${k}`, dummy: `shopCharacterDummy${k}`, term: `shopCharacterTerm${k}`, sale: [`shopCharaFirstSaleText${k}`, `shopCharaSecondSaleText${k}`],
    hide: [`shopCharacterSaleMark${k}`, `shopCharacterUsed${k}`, `shopCharaSlotDurabilityBar${k}`] }),
  item: (k) => ({ value: `shopItemValue${k}`, dummy: `shopItemDummy${k}`, term: `shopItemTerm${k}`, sale: [`shopItemFirstSaleText${k}`, `shopItemSecondSaleText${k}`],
    hide: [`shopItemSaleMark${k}`] }),
};
/** repair frame of the weapon / character info (shopWeaponDoRepair / shopCharaDoRepair 0xa6d120): it stands in for the goods
 * frame when the player owns the picked item and it is repairable [INFERIDO: when the exe swaps the two frames; the goods
 * frame is never SetEnable'd in CStepShop and CRepairFrameChara::Update (StepShop_TabChara.cpp, ~0xa60e00) only fills texts] */
const REPAIR: Partial<Record<ItemTab, string>> = { weapon: "shopWeapon", chara: "shopChara" };
/** Cross filter button -> 2017 filter (SHOP_SUBS) */
const FILTERS: Record<ItemTab, [string, ItemFilter][]> = {
  weapon: [["shopAllWeapon", "all"], ["shopPrimaryWeapon", "primary"], ["shopSecondaryWeapon", "secondary"], ["shopMeleeWeapon", "melee"], ["shopThrowingWeapon", "throw"], ["shopItemWeapon", "special"]],
  chara: [["shopAllCharacter", "all"], ["shopTypeCharacter", "chara"], ["shopHairCharacter", "head"]],
  item: [["shopItemAllGroup", "all"], ["shopItemGroupMaintenance", "maintenance"], ["shopItemGroupExpendable", "expendable"]],
};
const MONEY = (c: Currency): [string, string] => (c === "gold" ? ["STBL_IDX_SHOP_INFO_BUYTYPE_POINT", "Gold"] : ["STBL_IDX_SHOP_INFO_BUYTYPE_CASH", "Cash"]);

export class ShopPage {
  private gui: I3Gui;
  private grids: Record<ItemTab, SlotGrid>;
  private detail: WeaponDetail;
  private view = "";
  /** the 3D preview of an info card (common.ts ItemCard): one per tab that has one (Weapon / Character) */
  private cards: Partial<Record<"weapon" | "chara", ItemCard>> = {};
  /** a new tab / filter still has to pick its first goods (the list may still be loading) */
  private pickFirst = false;
  private repaints: (() => void)[] = [];
  /** the buy confirmation (shopBuyPopup) is open */
  private confirm = false;
  /** the gift popup (shopGiftPopup, Presente) is open: same goods / option as the buy, receiver typed in shopGiftReceiverInput */
  private gift = false;
  private nick: HTMLInputElement | null = null;
  /** veils behind the two popups (buy, gift) */
  private veils: { el: HTMLElement; on: () => boolean }[] = [];
  /** price option cards of the goods frames (goods prefix + option number -> plate behind the radio / period / price) */
  private plates = new Map<string, HTMLElement>();

  static async create(ctx: PageCtx): Promise<ShopPage> {
    const [shop, popup, detail] = await Promise.all([loadPack("UI_Project_Shop"), loadPack("UI_Project_Popup"), WeaponDetail.create(ctx)]);
    return new ShopPage(ctx, shop.root, popup.root, detail);
  }

  private constructor(private ctx: PageCtx, root: GNode, popupRoot: GNode, detail: WeaponDetail) {
    this.detail = detail;
    const gui = (this.gui = pageGui(ctx, TEXTS));
    buildWindows(gui, ctx, root, ["shopWin"]);
    buildWindows(gui, ctx, popupRoot, ["shopBuyPopup", "shopGiftPopup"]);
    this.nick = gui.edit("shopGiftReceiverInput", { maxLength: 16 });
    for (const n of HIDDEN) gui.hide(n);
    this.widen(); // before the grids / skin: they read the node places
    this.skin(root, popupRoot);
    this.hideDeadItemTabs();
    this.skinPrices();
    for (const [n, k, f] of MONEY_LABELS) { gui.setText(n, `${ctx.str(k, f)} :`); rightAlign(gui, n); }
    const c = ctx.ctl;
    const offers = () => (c.session ? shopOffers(c.session.shop, c.menu, ownedPermanentCharas(c.session.player)) : []);
    const sel = (k: number) => offers()[k]?.itemId === c.menu.selected;
    this.grids = {
      weapon: new SlotGrid(gui, c, SLOTS("shopWeaponSlot"), 2, "shopWeaponScrollList", () => offers().length, sel),
      chara: new SlotGrid(gui, c, SLOTS("shopCharacterSlot"), 3, "shopCharacterScrollList", () => offers().length, sel),
      item: new SlotGrid(gui, c, SLOTS("shopItemSlot"), 3, "shopItemScrollList", () => offers().length, sel),
    };
    // every shop click first drops a pending buy state: the controller's buy popup is modal (it blocks tabs / slots / back)
    const drop = () => { this.confirm = false; this.gift = false; if (c.buy && !c.buy.busy) c.click("buy", "SBN_Cancel"); };
    for (const g of Object.values(this.grids)) for (const n of g.names) gui.get(n)?.el.addEventListener("click", drop, { capture: true });
    for (const t of Object.keys(TAB_BUTTON) as ItemTab[]) {
      onClick(gui, TAB_BUTTON[t], () => { drop(); c.click("menu", SHOP_TABS.find(([, x]) => x === t)![0]); });
      for (const [btn, f] of FILTERS[t]) onClick(gui, btn, () => { drop(); c.click("menu", SHOP_SUBS[t].buttons.find(([, x]) => x === f)![0]); });
      const g = GOODS[t];
      for (let i = 0; i < MAX_OPTIONS; i++) onClick(gui, `${g}Radio0${i + 1}`, () => this.pick(() => c.click("buy", `i3UIRadio_SBN_0${i + 1}`)));
      this.repaints.push(gui.button(`${g}Buy`, () => this.pick(() => { this.confirm = true; c.draw(); }), () => this.canBuy()));
      this.repaints.push(gui.button(`${g}Gift`, () => this.pick(() => { this.gift = true; this.confirm = false; if (this.nick) this.nick.value = ""; c.draw(); }), () => this.canBuy()));
    }
    onClick(gui, "shopWeaponGoodsCombo1", () => this.pick(() => c.click("buy", "i3UITab")));
    onClick(gui, "shopWeaponGoodsCombo2", () => this.pick(() => c.click("buy", "i3UITab0")));
    this.repaints.push(gui.button("shopBuyOk", () => { this.confirm = false; c.click("buy", "SBN_Buy"); }, () => this.canBuy()));
    gui.button("shopBuyCancel", () => { this.confirm = false; c.draw(); });
    this.repaints.push(gui.button("shopGiftOk", () => this.sendGift(), () => this.canBuy()));
    gui.button("shopGiftCancel", () => { this.gift = false; c.draw(); });
    gui.button("shopLeave", () => { drop(); c.click("main", MAIN_BUTTONS.back); });
    // Detalhes (0xa67870): the picked goods' weapon in weExtensionWin
    this.repaints.push(gui.button("shopWeaponInfoDetail", () => { const o = this.offer(); if (o) detail.open(o.itemId); }, () => { const o = this.offer(); return !!o && !!weaponStats(o.itemId, () => c.draw()); }));
    for (const r of Object.values(REPAIR)) {
      this.repaints.push(gui.button(`${r}DoRepair`, () => { const it = this.owned(); if (it) askRepair(ctx, it); },
        () => { const it = this.owned(), s = c.session; return !!it && !!s && !c.busy && (repairCost(s, it)?.damage ?? 0) > 0; }));
    }
  }

  /**
   * A wider shop window (SHOP_GROW) moved to the left edge, laid out from UI_Project_Shop.json: caption / separators / frames /
   * scroll lists grow by the same amount (the scroll bar pieces move with the right edge), the item cards take the whole width
   * (weapon 2 columns, character / item 3, their texts and picture follow the card), the info frames grow and their goods /
   * repair frame stays at the right edge while the picture, the stat columns and the Details button spread over the new width.
   * Every change sets the node and its element together; run once, before the slot grids read the nodes.
   */
    private widen(): void {
    const g = this.gui;
    const TARGET_W = 650;
    const win = g.get("shopWin");
    const DW = win ? TARGET_W - win.node.w : 0;

    const put = (name: string, f: { x?: number; w?: number }): void => {
      const b = g.get(name);
      if (!b) return;
      if (f.x !== undefined) { b.node.x = f.x; b.el.style.left = `${f.x}px`; }
      if (f.w !== undefined) { b.node.w = f.w; b.el.style.width = `${f.w}px`; }
    };
    const move = (name: string, dx: number, dw = 0): void => {
      const b = g.get(name);
      if (b) put(name, { x: b.node.x + dx, w: b.node.w + dw });
    };

    if (win) {
      put("shopWin", { x: SHOP_X, w: TARGET_W });
    }
    move("shopWinCaption", 0, DW);
    move("shopSeparate1", 0, DW);
    move("shopSeparate2", 0, DW);
    move("shopLeave", DW);

    for (const [frame, scrollFrame, list] of [
      ["shopWeaponFrame", "shopWeaponScrollFrame", "shopWeaponScrollList"],
      ["shopCharacterFrame1", "shopCharacterScrollFrame", "shopCharacterScrollList"],
      ["shopItemFrame1", "shopItemScrollFrame", "shopItemScrollList"],
    ]) {
      move(frame, 0, DW);
      move(scrollFrame, DW);
      move(list, 0, DW);
      // the scroll bar pieces (track, thumb, arrows) sit at the list's right edge: they move with it
      for (const ch of Array.from(g.get(list)?.el.children ?? []) as HTMLElement[]) {
        const left = parseFloat(ch.style.left);
        if (!ch.dataset.name && left >= 400) ch.style.left = `${left + DW}px`;
      }
    }

    // item cards across the new width
    const lay = (prefix: string, cols: number, left: number, right: number, gap: number): void => {
      const first = g.get(`${prefix}1`);
      if (!first) return;
      const W = Math.floor((right - left - gap * (cols - 1)) / cols), dW = W - first.node.w;
      for (let i = 1; i <= 6; i++) {
        const b = g.get(`${prefix}${i}`);
        if (!b) continue;
        put(`${prefix}${i}`, { x: left + ((i - 1) % cols) * (W + gap), w: W });
        for (const c of b.node.children ?? []) {
          const a = c.txt?.align?.[0];
          if (/Dummy\d+$/.test(c.name)) move(c.name, Math.round(dW / 2));
          else if (a === 2 || /Extension|Used/.test(c.name)) move(c.name, dW);
          else if (a === 1 || /Filter/.test(c.name)) move(c.name, 0, dW);
        }
      }
    };
    lay("shopWeaponSlot", 2, 4, 494 + DW - 4, 8);
    lay("shopCharacterSlot", 3, 5, 493 + DW - 4, 6);
    lay("shopItemSlot", 3, 5, 493 + DW - 4, 6);
    // weapon info: picture centred over the left area, stats in two columns, Details centred, goods / repair frame at the right edge
    const L = 330 + DW;
    move("shopWeaponInfo", 0, DW); move("shopWeaponGoodsFrame", DW); move("shopWeaponRepairFrame", DW);
    put("shopWeaponInfoImage", { x: Math.round((L - 242) / 2) });
    for (const n of ["Vert", "Horz"]) put(`shop${n}RecoilArrow`, { x: 6 + Math.floor((L - 12) / 2) });
    for (const n of ["shopSpeedArrow", "shopRangeArrow"]) put(n, { x: 6 + Math.floor((L - 12) / 2) });
    put("shopWeaponInfoDetail", { x: Math.round((L - 82) / 2) });
    // character / item info: the goods / repair frame and the price label at the right edge, the description over the left part
    move("shopCharacterFrame2", 0, DW); move("shopCharacterGoodsFrame", DW); move("shopCharaRepairFrame", DW); move("shopCharacterFrameArrow", DW);
    put("shopCharacterDescription", { w: 266 + DW - 18 });
    move("shopItemFrame2", 0, DW); move("shopItemGoodsFrame", DW); move("shopItemBullet1", DW); move("shopItemPointInfoStatic", DW);
    put("shopItemDescription", { w: 266 + DW - 18 });
  }

  /** hides whatever shares the Item tab's filter row (same parent, top and height) but is not a wired filter: the dead tab beside "View All" */
  private hideDeadItemTabs(): void {
    const wired = new Set<string>(FILTERS.item.map(([n]) => n));
    const all = this.gui.get("shopItemAllGroup")?.el;
    for (const el of Array.from(all?.parentElement?.children ?? []) as HTMLElement[]) {
      if (el.style.top === all!.style.top && el.style.height === all!.style.height && !wired.has(el.dataset.name ?? "")) el.style.display = "none";
    }
  }

  /**
   * The shop in the lobby's language (the lb-* classes are the global CSS of app.ts skinLobbyPanels, same page): plate + header
   * bar on the windows, steel ghost / cyan buttons without pack art, tabs and filter buttons as the chat tabs (their selected
   * look is the .on class, toggled in paint), dark frames and fields, hairline separators, a veil behind each popup. Texts, ids
   * and wiring are untouched. The item grid slots, radios and currency tabs keep their pack art (their states are driven by paint).
   */
  private skin(root: GNode, popupRoot: GNode): void {
    const g = this.gui;
    const tabs = new Set<string>([...Object.values(TAB_BUTTON), ...(Object.values(FILTERS) as [string, ItemFilter][][]).flatMap((l) => l.map(([n]) => n)), "shopWeaponGoodsCombo1", "shopWeaponGoodsCombo2"]);
    const primary = new Set(["shopWeaponGoodsBuy", "shopCharacterGoodsBuy", "shopItemGoodsBuy", "shopBuyOk", "shopGiftOk"]);
    const flat = (n: GNode): void => { const b = g.get(n.name); if (b) for (const s of b.shapes) s.style.display = "none"; };
    const strip = (n: GNode): void => { const b = g.get(n.name); if (b) { for (const s of b.shapes) s.remove(); b.shapes = []; b.states = []; } };
    const cls = (n: GNode, ...c: string[]): void => { g.get(n.name)?.el.classList.add(...c); };
    const walk = (n: GNode): void => {
      const name = n.name;
      if (n.cls === "EditBox" && /Caption$/.test(name)) { flat(n); cls(n, "lb-skin-head"); }
      else if (tabs.has(name)) { strip(n); cls(n, "lb-chat-tab"); }
      // a tab the shop never wires (the empty one beside "View All" in the Item tab): gone, it has no label and no action
      else if (n.cls === "Button" && (n.tpl === "OverTab" || /^shopItemGroup/.test(name))) g.hide(name);
      else if (n.cls === "Button" && n.w >= 40 && n.h >= 18 && !/Slot|Scroll|Arrow|Thumb|Check|Radio|Combo|Tab/i.test(name)) {
        strip(n);
        cls(n, "lb-btn");
        if (!primary.has(name)) cls(n, "lb-btn-ghost");
      }
      else if (/Separate/.test(name)) { flat(n); cls(n, "cm-sep"); }
      else if (n.cls === "Static" && n.tpl === "Frame") { flat(n); cls(n, "lb-skin-frame"); }
      else if (n.cls === "EditBox" && /(Input)$/.test(name)) { flat(n); cls(n, "lb-create-field"); }
      for (const c of n.children ?? []) walk(c);
    };
    // plate: the window root when it is a real panel, else its biggest non-control child (a root spanning the whole design would hide the 3D character)
    const plateOf = (n: GNode): GNode | null => {
      if (n.w < 1000) return n;
      return [...(n.children ?? [])].filter((c) => c.cls !== "Button" && c.cls !== "EditBox" && c.w * c.h > 0 && c.w < 1000).sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null;
    };
    if (!document.head.querySelector("style[data-shop-skin]")) {
      const st = document.createElement("style");
      st.dataset.shopSkin = "";
      const FONT = "'Barlow','Segoe UI',Arial,Helvetica,sans-serif";
      // item cards: the pack art of each slot is hidden, the card is a dark plate (cyan when picked, .on toggled in paint)
      const slots = ["shopWeaponSlot", "shopCharacterSlot", "shopItemSlot"].flatMap((p) => [1, 2, 3, 4, 5, 6].map((i) => `[data-name="${p}${i}"]`));
      const art = (sels: string[]) => sels.map((s) => `${s} > :not([data-name]):not(.op-text):not(.sh-price-card)`).join(",");
      // content frames: goods (price options, have / remain, Buy / Gift), repair, and the info / preview card of the picked item
      // (also the same cards inside the buy / gift popups)
      const panels = ["shopWeaponGoodsFrame", "shopCharacterGoodsFrame", "shopItemGoodsFrame", "shopWeaponRepairFrame", "shopCharaRepairFrame",
        "shopWeaponInfo", "shopCharacterInfo", "shopItemInfo", "shopBuyWeaponInfo", "shopBuyCharacterInfo", "shopBuyItemInfo",
        "shopGiftWeaponInfo", "shopGiftCharacterInfo", "shopGiftItemInfo"].map((n) => `[data-name="${n}"]`);
      const detail = ["weExtensionWin", "weFrame", "weSeparate1", "weSeparate2", "weSeparate3", "weExtensionCaption", "weLeave"].map((n) => `[data-name="${n}"]`);
      st.textContent = ".cm-sep{background:linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent) !important;height:1px !important;border:none !important}"
        + ".sh-backdrop{position:absolute;inset:0;background:rgba(4,8,13,.68);backdrop-filter:blur(1.5px);-webkit-backdrop-filter:blur(1.5px);pointer-events:none}"
        // price option cards (skinPrices): a plate behind each radio / period / price row
        + `.sh-price-card{position:absolute;box-sizing:border-box;cursor:pointer;background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88));border:1px solid #243040;transition:background .1s,border-color .1s,box-shadow .1s}`
        + `.sh-price-card>*>.op-text{position:absolute !important;left:0 !important;top:0 !important;width:100% !important;height:100% !important;margin:0 !important;padding:0 !important;transform:none !important;display:block !important;line-height:20px !important;white-space:nowrap}`
        + `.sh-price-card:hover{background:linear-gradient(90deg,rgba(34,52,74,.95),rgba(18,30,44,.92));border-color:#4cc3ff}`
        + `.sh-price-card.on{background:linear-gradient(90deg,#1c3550,#121e2e);border:1px solid #4cc3ff;border-left:3px solid #7ad3ff;box-shadow:0 0 10px rgba(76,195,255,.28)}`
        + `[data-name*="GoodsDayValue"] .op-text,[data-name*="GoodsDayStatic"] .op-text,[data-name*="GoodsPointValue"] .op-text,[data-name*="GoodsPointStatic"] .op-text{font-family:${FONT} !important;font-weight:800 !important;color:#e8edf3 !important}`
        // radio drawn in code: ring, dot when picked, dimmed when the option has no price
        + `.sh-radio{position:absolute;cursor:pointer}`
        + `.sh-radio::before{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;box-sizing:border-box;border-radius:50%;border:1px solid #46586e;background:linear-gradient(180deg,#232f42,#101825 55%,#0a0f16);box-shadow:inset 0 1px 3px rgba(0,0,0,.65)}`
        + `.sh-radio.on::before{border-color:#7ad3ff;box-shadow:0 0 8px rgba(76,195,255,.55),inset 0 1px 3px rgba(0,0,0,.65)}`
        + `.sh-radio.on::after{content:"";position:absolute;left:5px;top:5px;width:7px;height:7px;border-radius:50%;background:linear-gradient(180deg,#8fd8ff,#2f9bd8)}`
        + `.sh-radio.off{opacity:.35;cursor:default}`
        // stat gauges drawn in code: dark track + cyan fill (the pack bar / gage sprites are hidden)
        + `${art(["Damage", "Rapid", "HitRate", "VertRecoil", "HorzRecoil", "Speed"].flatMap((p) => [`[data-name="shop${p}Bar"]`, `[data-name="shop${p}Gage"]`]))}{display:none !important}`
        + `[data-name="shopDamageBar"],[data-name="shopRapidBar"],[data-name="shopHitRateBar"],[data-name="shopVertRecoilBar"],[data-name="shopHorzRecoilBar"],[data-name="shopSpeedBar"]{background:#0c1117 !important;border:1px solid #243040;box-sizing:border-box;border-radius:2px}`
        + `[data-name="shopDamageGage"],[data-name="shopRapidGage"],[data-name="shopHitRateGage"],[data-name="shopVertRecoilGage"],[data-name="shopHorzRecoilGage"],[data-name="shopSpeedGage"]{background:linear-gradient(180deg,#8fd8ff,#4cc3ff 45%,#1e7fc4) !important;border-radius:1px;box-shadow:0 0 6px rgba(76,195,255,.45)}`
        // info / preview card: spotlight behind the picture, cyan top edge, corner brackets, a soft shadow + glow under the weapon / character
        + `[data-name="shopWeaponInfo"],[data-name="shopCharacterInfo"],[data-name="shopItemInfo"]{background:radial-gradient(ellipse at 50% 42%,rgba(76,195,255,.22),rgba(76,195,255,.05) 48%,transparent 72%),linear-gradient(180deg,rgba(24,36,52,.95),rgba(9,14,20,.9)) !important;border:1px solid #2b3a4e !important;border-top:2px solid #4cc3ff !important;box-shadow:inset 0 1px 0 rgba(180,220,255,.16),inset 0 -24px 36px rgba(0,0,0,.45),0 6px 16px rgba(0,0,0,.45)}`
        + `[data-name="shopWeaponInfo"]::before,[data-name="shopCharacterInfo"]::before,[data-name="shopItemInfo"]::before{content:"";position:absolute;left:5px;top:5px;width:14px;height:14px;border-left:2px solid #7ad3ff;border-top:2px solid #7ad3ff;pointer-events:none}`
        + `[data-name="shopWeaponInfo"]::after,[data-name="shopCharacterInfo"]::after,[data-name="shopItemInfo"]::after{content:"";position:absolute;right:5px;bottom:5px;width:14px;height:14px;border-right:2px solid #7ad3ff;border-bottom:2px solid #7ad3ff;pointer-events:none}`
        + `[data-name="shopWeaponDummy"],[data-name="shopCharacterInfoDummy"],[data-name="shopItemInfoDummy"]{filter:drop-shadow(0 8px 10px rgba(0,0,0,.75)) drop-shadow(0 0 14px rgba(76,195,255,.28))}`
        // stat names small (Damage / Fire Rate / ...), amounts a little larger
        + `[data-name="shopDamageKey"] .op-text,[data-name="shopRapidKey"] .op-text,[data-name="shopHitRateKey"] .op-text,[data-name="shopVertRecoilKey"] .op-text,[data-name="shopHorzRecoilKey"] .op-text,[data-name="shopSpeedKey"] .op-text,[data-name="shopBulletKey"] .op-text,[data-name="shopRangeKey"] .op-text{font-size:9px !important;font-weight:700 !important;letter-spacing:.3px !important;text-transform:uppercase !important}`
        + `[data-name="shopDamageValue"] .op-text,[data-name="shopRapidValue"] .op-text,[data-name="shopHitRateValue"] .op-text,[data-name="shopVertRecoilValue"] .op-text,[data-name="shopHorzRecoilValue"] .op-text,[data-name="shopSpeedValue"] .op-text,[data-name="shopBulletValue"] .op-text,[data-name="shopRangeValue"] .op-text{font-size:10px !important;font-weight:700 !important;color:#e8edf3 !important}`
        + `${art(panels)}{display:none !important}`
        + `${panels.join(",")}{background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.62)) !important;border:1px solid #243040 !important;box-sizing:border-box !important;box-shadow:inset 0 1px 0 rgba(138,180,220,.08)}`
        // labels (price unit, have / remain, term, stat names) steel blue, amounts and the item name bright
        + `[data-name*="GoodsPointStatic"] .op-text,[data-name$="HavePointStatic"] .op-text,[data-name$="RemainPointStatic"] .op-text,[data-name$="PointInfoStatic"] .op-text,[data-name$="TermKey"] .op-text,`
        + `[data-name="shopWin"] [data-name$="Key"] .op-text,[data-name$="RepairHaveMoneyStatic"] .op-text,[data-name$="RepairRemainMoneyStatic"] .op-text{color:#8a99ad !important;font-family:${FONT} !important;font-weight:800 !important;letter-spacing:.6px !important}`
        + `[data-name$="HavePointValue"] .op-text,[data-name$="RemainPointValue"] .op-text,[data-name$="TermValue"] .op-text,[data-name$="RepairPrice"] .op-text,[data-name$="RepairHaveMoneyValue"] .op-text,[data-name$="RepairRemainMoneyValue"] .op-text{color:#ffe873 !important;font-family:${FONT} !important;font-weight:800 !important}`
        + `[data-name$="InfoValue"] .op-text,[data-name="shopWeaponValue"] .op-text{color:#eaf4ff !important;font-family:${FONT} !important;font-weight:900 !important;letter-spacing:.5px !important}`
        + `[data-name="shopCharacterDescription"] .op-text{color:#cfe2f2 !important;font-family:${FONT} !important;font-weight:600 !important}`
        + `${art(slots)}{display:none !important}`
        + `${slots.join(",")}{background:linear-gradient(90deg,rgba(26,38,54,.92),rgba(14,22,32,.88)) !important;border:1px solid #243040 !important;box-sizing:border-box !important;cursor:pointer;transition:background .1s,border-color .1s,box-shadow .1s}`
        + `${slots.map((s) => `${s}:hover`).join(",")}{background:linear-gradient(90deg,rgba(34,52,74,.95),rgba(18,30,44,.92)) !important;border-color:#4cc3ff !important}`
        + `${slots.map((s) => `${s}.on`).join(",")}{background:linear-gradient(90deg,#1c3550,#121e2e) !important;border:1px solid #4cc3ff !important;border-left:3px solid #7ad3ff !important;box-shadow:0 0 12px rgba(76,195,255,.3)}`
        + `${slots.map((s) => `${s} .op-text`).join(",")}{font-family:${FONT} !important;font-weight:800 !important}`
        + `[data-name^="shopWeaponSlotValue"] .op-text,[data-name^="shopCharacterValue"] .op-text,[data-name^="shopItemValue"] .op-text{color:#e8edf3 !important}`
        // weapon detail window (weExtensionWin, WeaponDetail in common.ts): lobby plate + header bar + dark frame, no pack art
        + `${art(detail)}{display:none !important}`
        + `[data-name="weExtensionWin"]{background:linear-gradient(180deg,rgba(18,25,34,.97),rgba(12,17,23,.98) 58%,rgba(15,21,29,.97)) !important;border:1px solid #3a4a60 !important;border-top:2px solid #2b3a4e !important;box-sizing:border-box !important;box-shadow:inset 0 1px 0 rgba(138,180,220,.12),inset 0 -18px 34px rgba(0,0,0,.42),0 18px 44px rgba(0,0,0,.72) !important}`
        + `[data-name="weExtensionCaption"]{background:linear-gradient(180deg,#31465f,#182635 52%,#0d141e) !important;border-bottom:2px solid #4cc3ff !important;box-shadow:inset 4px 0 0 #4cc3ff !important}`
        + `[data-name="weExtensionCaption"] .op-text{color:#eaf4ff !important;font-family:${FONT} !important;font-weight:900 !important;letter-spacing:2.2px !important;text-transform:uppercase !important}`
        + `[data-name="weFrame"]{background:linear-gradient(180deg,rgba(12,17,23,.88),rgba(9,14,20,.62)) !important;border:1px solid #243040 !important;box-sizing:border-box !important}`
        + `[data-name^="weSeparate"]{background:linear-gradient(90deg,transparent,#4cc3ff55 18%,#4cc3ff55 82%,transparent) !important;height:1px !important;border:none !important}`
        + `[data-name="weName"] .op-text,[data-name="weCategory"] .op-text,[data-name="weDescription"] .op-text{font-family:${FONT} !important;font-weight:700 !important}`
        + `[data-name="weLeave"]{display:flex !important;align-items:center;justify-content:center;box-sizing:border-box;border:1px solid #3a4a60;border-radius:2px;cursor:pointer;color:#cfe2f2;`
        + `clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);background:linear-gradient(180deg,#26364a,#131c28 52%,#0d141e) !important;`
        + `box-shadow:inset 0 1px 0 rgba(138,180,220,.18),inset 0 -4px 10px rgba(0,0,0,.55),0 5px 12px rgba(0,0,0,.45)}`
        + `[data-name="weLeave"]:hover{border-color:#4cc3ff;color:#fff;background:linear-gradient(180deg,#31465f,#182635 52%,#101926) !important}`
        + `[data-name="weLeave"]::after{content:"Close";font:900 11px ${FONT};letter-spacing:1.4px;text-transform:uppercase}`;
      document.head.appendChild(st);
    }
    for (const [pack, w] of [[root, "shopWin"], [popupRoot, "shopBuyPopup"], [popupRoot, "shopGiftPopup"]] as const) {
      const f = locate(pack, w);
      if (!f) continue;
      const plate = plateOf(f.node);
      if (plate) {
        flat(plate); cls(plate, "lb-skin-root");
        const pel = g.get(plate.name)?.el;
        if (pel?.parentElement && plate !== f.node) pel.parentElement.insertBefore(pel, pel.parentElement.firstChild);
      }
      walk(f.node);
      if (w !== "shopWin") {
        const el = g.get(w)?.el;
        if (el?.parentElement) {
          const veil = document.createElement("div");
          veil.className = "sh-backdrop";
          veil.style.display = "none";
          el.parentElement.insertBefore(veil, el);
          this.veils.push({ el: veil, on: () => (w === "shopBuyPopup" ? this.confirm : this.gift) });
        }
      }
    }
  }

  /**
   * Price option rows of the goods frames (4 per frame: radio + period + price) as cards: the pack has no row element, so a plate
   * is built at each radio's height and the row's controls move into it, cyan when it is the picked option, and a
   * click anywhere on the row picks it, as the radio does. Shown / marked in paint.
   */
  private skinPrices(): void {
    const g = this.gui, c = this.ctx.ctl;
    const top = (el: HTMLElement | undefined) => parseFloat(el?.style.top ?? "") || 0;
    for (const goods of Object.values(GOODS)) {
      // row spacing, read before any radio moves into its card (its top becomes 0 there)
      const pitch = Math.abs(top(g.get(`${goods}Radio02`)?.el) - top(g.get(`${goods}Radio01`)?.el));
      for (let i = 0; i < MAX_OPTIONS; i++) {
        const n = `0${i + 1}`, radio = g.get(`${goods}Radio${n}`), parent = radio?.el.parentElement;
        const parts = ["Radio", "DayValue", "DayStatic", "PointValue", "PointStatic"].flatMap((p) => { const b = g.get(`${goods}${p}${n}`); return b ? [b] : []; });
        if (!radio || !parent || parts.length < 2) continue;
        // the radio is drawn in code (no pack sprite): ring + dot by CSS, its state is the .on / .off class set in paint
        for (const s of radio.shapes) s.remove();
        radio.shapes = []; radio.states = [];
        radio.el.classList.add("sh-radio");
        // the card IS the row: its controls move into it and are laid out by flex, so they cannot drift off it (their
        // pack places differ from where they are drawn after the relayout)
        const h = Math.max(17, Math.min(22, pitch ? pitch - 2 : 22));
        const frameW = g.get(parent.dataset.name ?? "")?.node.w || parseFloat(parent.style.width) || 200;
        const y = top(radio.el) + (parseFloat(radio.el.style.height) || 17) / 2 - h / 2;
        const plate = document.createElement("div");
        plate.className = "sh-price-card";
        plate.style.cssText = `left:6px;top:${y}px;width:${frameW - 12}px;height:${h}px;display:flex;align-items:center;gap:3px;padding:0 4px;overflow:hidden`;
        parent.appendChild(plate);
        for (const b of parts) {
          const name = b.el.dataset.name ?? "", isRadio = b === radio, price = name.includes("PointValue");
          Object.assign(b.el.style, {
            position: "relative", left: "0", top: "0", margin: "0",
            height: isRadio ? "17px" : `${h - 2}px`, width: isRadio ? "17px" : `${b.node.w}px`,
            flex: price ? "1 1 0" : "0 0 auto", minWidth: "0",
          });
          plate.appendChild(b.el);
        }
        this.plates.set(`${goods}${n}`, plate);
        const select = () => this.pick(() => c.click("buy", `i3UIRadio_SBN_${n}`));
        plate.addEventListener("click", select);
        for (const p of ["DayValue", "DayStatic", "PointValue", "PointStatic"]) onClick(g, `${goods}${p}${n}`, select);
      }
    }
  }

  /** a goods-frame action: the controller's buy state opened first (openBuy picks the currency / first priced option) */
  private pick(fn: () => void): void {
    const c = this.ctx.ctl;
    if (c.menu.selected === null || c.buy?.busy) return;
    if (!c.buy) c.openBuy();
    if (c.buy) fn();
  }

  /**
   * Confirmar (shopGiftOk, exe 0x894ba0): empty nick = STR_POPUP_MESSAGE_PLEASE_NAME ("Escreva o apelido"). Then 0x4e9820 checks the
   * money (deficit = STBL_IDX_EP_SHOP_DEFICIT_MONEY, here canBuy) and SetEvent(0x26) opens the gift popup 0x26 through 0x4e9a10
   * (refused while this+0x84 says it is open). 0x894f10(1) then sets the Ok / Cancel state. Popup 0x26's Ok is the 1048 send
   * (giftSend). [INFERIDO] the 1048 push (0x999591) sits in the GUI handler 0x999390 (switch on the control id), not yet tied to
   * event 0x26. [RECRIADO] the question text: no exe key found for it, so the fallback is used.
   */
  private sendGift(): void {
    const c = this.ctx.ctl, o = this.offer(), b = c.buy;
    if (!o || !b || b.busy || !c.session) return;
    const nick = (this.nick?.value ?? "").trim();
    if (!nick) { c.say(this.ctx.str("STR_POPUP_MESSAGE_PLEASE_NAME", "Enter the nickname"), true); return; }
    const { currency, option } = this.choice(o), opt = o.options[option];
    if (!opt || priceIn(opt, currency) <= 0) return;
    const goodId = opt.goodId;
    c.msg = { text: `Do you wish to send the gift to ${nick}?`, onOk: () => void this.giftSend(goodId, currency, nick), onCancel: () => {} };
    c.draw();
  }

  /**
   * Ok of popup 0x26: 1048 with the buy state's currency and the picked option, the receiver by nick. The server answers 1049
   * (sent) or 1047 (refused, the buy's code). Success = STR_POPUP_MESSAGE_SUCCESS_GIFT ("O presente foi enviado para [%s] com sucesso"),
   * the caption STR_POPUP_CAPTION_SUCCESS_GIFT is not shown (the say box has one text) [RECRIADO].
   */
  private async giftSend(goodId: number, currency: Currency, nick: string): Promise<void> {
    const c = this.ctx.ctl, b = c.buy;
    if (!b || b.busy || !c.session) return;
    b.busy = true;
    c.draw();
    try {
      await c.session.gift([{ goodId, buyType: currency === "gold" ? BuyType.Gold : BuyType.Cash }], nick);
      this.gift = false;
      b.busy = false;
      c.click("buy", "SBN_Cancel");
      c.say(this.ctx.str("STR_POPUP_MESSAGE_SUCCESS_GIFT", "The gift was sent to [%s]\nsuccessfully.").replace("%s", nick), true);
    } catch (e) {
      b.busy = false;
      this.gift = true;
      c.say(e instanceof Error ? e.message : String(e), true);
      c.draw();
    }
  }

  /** the player's repairable copy of the picked item (undefined: the goods frame shows) */
  private owned() {
    const s = this.ctx.ctl.session, o = this.offer();
    return s && o && REPAIR[this.ctx.ctl.menu.tab] ? ownedRepairable(s, o.itemId) : undefined;
  }

  private offer(): ShopOffer | undefined {
    const c = this.ctx.ctl;
    return c.menu.selected !== null ? c.session?.shop.offer(c.menu.selected) : undefined;
  }

  /** currency / option shown: the buy state's, else what openBuy would pick */
  private choice(o: ShopOffer): { currency: Currency; option: number } {
    const b = this.ctx.ctl.buy;
    if (b) return { currency: b.currency, option: b.option };
    const currency: Currency = o.options.some((x) => priceIn(x, "gold") > 0) ? "gold" : "cash";
    return { currency, option: Math.max(0, o.options.slice(0, MAX_OPTIONS).findIndex((x) => priceIn(x, currency) > 0)) };
  }

  private canBuy(): boolean {
    const c = this.ctx.ctl, o = this.offer();
    if (!o || c.busy || c.buy?.busy) return false;
    const { currency, option } = this.choice(o), opt = o.options[option];
    return !!opt && priceIn(opt, currency) > 0;
  }

  paint(): void {
    const c = this.ctx.ctl, s = c.session, gui = this.gui, ui = c.menu, str = this.ctx.str;
    const on = c.page === "shop" && !!s;
    gui.show("shopWin", on);
    if (!on || !c.buy) { this.confirm = false; this.gift = false; }
    gui.show("shopBuyPopup", on && this.confirm && !!c.buy);
    this.detail.paint(on);
    if (!on) { this.view = ""; for (const card of Object.values(this.cards)) card?.dispose(); this.cards = {}; return; }
    const tab = ui.tab;
    const view = `${tab}/${ui.filter}/${ui.search}`;
    if (view !== this.view) { this.view = view; this.pickFirst = true; for (const g of Object.values(this.grids)) g.top = 0; }
    for (const t of Object.keys(TAB_BUTTON) as ItemTab[]) {
      gui.show(SECTION[t], t === tab);
      // the skinned tabs / filters carry no state sprites: their selected look is the .on class
      gui.get(TAB_BUTTON[t])?.el.classList.toggle("on", t === tab);
      for (const [btn, f] of FILTERS[t]) gui.get(btn)?.el.classList.toggle("on", t === tab && f === ui.filter);
    }
    for (const t of ["weapon", "chara"] as const) if (tab !== t) this.cards[t]?.paint(0); // a viewer rests (render loop stops) outside its tab
    // the grid: name, the owned term / "Não possui", the currency labels
    const list = shopOffers(s.shop, ui, ownedPermanentCharas(s.player)), grid = this.grids[tab], inv = [...s.player.state.inventory.values()];
    // the shop never sits with nothing picked: the tab's OnEnter (vf 0x8, weapon 0xa663f0) and every filter change
    // (CTabWeapon::OnChangeGroup 0xa69290, CTabChara 0xa63d20, CTabItem 0xa5f930) clear the selection (+0xd4 = 0) and
    // call vf 0x18 (0xa66550 -> CShopTab 0xa6c2e0) with slot 0, which picks the list's first goods; only an empty list
    // leaves +0xd4 = 0. The +0xd8 "keep" flag (0xa69630, back from a popup) restores the old pick: here it never drops
    if (this.pickFirst && list.length) { this.pickFirst = false; if (ui.selected === null) queueMicrotask(() => c.click("hit", "slot0")); }
    grid.paint();
    prefetchModels(tab, grid.names.flatMap((_, i) => { const k = grid.at(i); return k === null || !list[k] ? [] : [list[k].itemId]; }));
    grid.names.forEach((_, i) => {
      const k = grid.at(i), o = k === null ? undefined : list[k], parts = SLOT_PARTS[tab](i + 1);
      for (const h of parts.hide) gui.hide(h);
      gui.get(grid.names[i])?.el.classList.toggle("on", !!o && o.itemId === ui.selected); // the picked card (the pack's selected sprite is hidden by the skin)
      gui.setText(parts.value, o ? itemName(o.itemId).name : "");
      const have = o && inv.find((it) => it.itemId === o.itemId);
      if (!o) gui.setText(parts.term, "");
      else if (!have) { gui.setText(parts.term, str("STBL_IDX_ITEM_NO_HAVE", "Does not have")); gui.setColor(parts.term, COLOR.noHave); }
      else if (tab === "item") {
        // item 0xa60159: "%s : {col:255,255,255,255}%d%s{/col}" (HAVE_TERM / HAVE_COUNT, the amount in white)
        const t = itemTerm(have), key = t.kind === "count" ? "STBL_IDX_ITEM_HAVE_COUNT" : "STBL_IDX_ITEM_HAVE_TERM";
        haveText(gui, parts.term, str(key, "Restante"), termText(t));
        gui.setColor(parts.term, COLOR.term);
      } else { gui.setText(parts.term, termText(itemTerm(have))); gui.setColor(parts.term, COLOR.term); }
      const labels = o ? saleLabels(o, str) : [];
      parts.sale.forEach((n, j) => { gui.setText(n, labels[j]?.[0] ?? ""); if (labels[j]) gui.setColor(n, labels[j][1]); });
      setItemIcon(gui, parts.dummy, o?.itemId ?? 0);
    });
    // info + goods frames of the selected offer
    const o = this.offer(), ch = o ? this.choice(o) : null, opt = o && ch ? o.options[ch.option] : undefined;
    const name = o ? itemName(o.itemId).name : s.shop.status === "error" ? s.shop.error ?? "" : "";
    const money = ch ? str(...MONEY(ch.currency)) : "";
    if (tab === "weapon") {
      // 0xa68620 hides Detalhes / Preview / extension / bullet / range first and returns when nothing is picked (+0xd4 = 0)
      gui.show("shopWeaponInfoDetail", !!o);
      gui.setText("shopWeaponValue", name);
      // the info card shows the picked weapon as a live 3D side view (drag to turn), not the flat icon
      (this.cards.weapon ??= new ItemCard(gui, "shopWeaponDummy", false)).paint(o?.itemId ?? 0);
      // shopWeaponInfoTerm / InfoPurchase (+0x2c0 / 0x2c4) are linked (0xa66cde / 0xa66cfe) but CStepShop never writes them
      paintStats(gui, "shop", o ? weaponStats(o.itemId, () => c.draw()) : null);
      gui.get("shopWeaponGoodsCombo1")?.el.classList.toggle("on", ch?.currency === "gold");
      gui.get("shopWeaponGoodsCombo2")?.el.classList.toggle("on", ch?.currency === "cash");
    } else {
      const pre = tab === "chara" ? "shopCharacter" : "shopItem";
      gui.setText(`${pre}InfoValue`, name);
      // Character tab: the info card shows the picked character as a live 3D upper body with the default weapon, not the flat icon
      if (tab === "chara") (this.cards.chara ??= new ItemCard(gui, `${pre}InfoDummy`, true)).paint(o?.itemId ?? 0);
      else setIcon(gui, `${pre}InfoDummy`, o?.itemId ?? 0);
      if (tab === "chara") {
        gui.setText("shopCharacterTermValue", o && opt ? optionText(opt, o) : "");
        // [RECRIADO] o Cross deixa vazio: charaDescription monta com números reais do pef (ver charaDescription.ts)
        setCharaDescription(gui, "shopCharacterDescription", o?.itemId ?? 0, o ? charaDescription(o.itemId, str) : "", () => c.draw());
        gui.show("shopCharacterDescription", !!o);
      } else {
        setCharaDescription(gui, "shopItemDescription", o?.itemId ?? 0, "", () => c.draw());
        gui.show("shopItemDescription", !!o);
      }
    }
    const g = GOODS[tab], have = ch ? (ch.currency === "gold" ? c.chrome().gold : c.chrome().cash) : 0;
    // an owned repairable item shows the repair frame instead of the goods frame
    const owned = this.owned(), fix = owned ? repairCost(s, owned) : null;
    gui.show(g.replace(/Goods$/, "GoodsFrame"), !!o && !fix);
    for (const [t, r] of Object.entries(REPAIR)) gui.show(`${r}RepairFrame`, t === tab && !!fix);
    const rp = REPAIR[tab];
    if (rp && fix) {
      const fm = str(...MONEY(fix.currency)), have = fix.currency === "gold" ? c.chrome().gold : c.chrome().cash;
      gui.setText(`${rp}RepairPrice`, fmtInt(fix.cost));
      gui.setText(`${rp}PriceType`, fm);
      gui.setText(`${rp}RepairHaveMoneyValue`, fmtInt(have));
      gui.setText(`${rp}RepairRemainMoneyValue`, fmtInt(have - fix.cost));
      gui.setText(`${rp}RepairHaveMoneyType`, fm);
      gui.setText(`${rp}RepairRemainMoneyType`, fm);
      for (const n of [`${rp}RepairPrice`, `${rp}RepairHaveMoneyValue`, `${rp}RepairRemainMoneyValue`]) rightAlign(gui, n);
    }
    for (let i = 0; i < MAX_OPTIONS; i++) {
      const x = o?.options[i], n = `0${i + 1}`, price = x && ch ? priceIn(x, ch.currency) : 0;
      for (const part of ["Radio", "DayValue", "DayStatic", "PointValue", "PointStatic"]) gui.show(`${g}${part}${n}`, !!x);
      const plate = this.plates.get(`${g}${n}`);
      if (plate) { plate.style.display = x ? "flex" : "none"; plate.classList.toggle("on", !!x && ch?.option === i); }
      if (!x || !o) continue;
      const rad = gui.get(`${g}Radio${n}`)?.el; // radio drawn in code: .on = picked, .off = no price in this currency (disabled)
      rad?.classList.toggle("on", price > 0 && ch?.option === i);
      rad?.classList.toggle("off", price <= 0);
      const [day, unit] = dayTexts(x, o, str);
      gui.setText(`${g}DayValue${n}`, day);
      gui.setText(`${g}DayStatic${n}`, unit);
      gui.setText(`${g}PointValue${n}`, price > 0 ? fmtInt(price) : "-");
      gui.setText(`${g}PointStatic${n}`, money);
    }
    const cost = opt && ch ? priceIn(opt, ch.currency) : 0;
    gui.setText(`${g}HavePointValue`, ch ? fmtInt(have) : "");
    gui.setText(`${g}RemainPointValue`, ch ? fmtInt(have - cost) : "");
    for (const k of ["05", "06"]) gui.setText(`${g}PointStatic${k}`, money);
    // amounts right / middle: SetTextAlign(2, 1) on the have / remain values (0xa5eae0 / 0xa5eb2c) and the option prices
    for (const n of [...[1, 2, 3, 4].map((i) => `${g}PointValue0${i}`), `${g}HavePointValue`, `${g}RemainPointValue`]) rightAlign(gui, n);
    // buy confirmation
    if (this.confirm && o && ch) {
      gui.show("shopBuyWeaponInfo", tab === "weapon");
      gui.show("shopBuyCharacterInfo", tab === "chara");
      gui.show("shopBuyItemInfo", tab === "item");
      const pre = tab === "weapon" ? "shopBuyWeapon" : tab === "chara" ? "shopBuyCharacter" : "shopBuyItem";
      gui.setText(`${pre}Value`, name);
      setItemIcon(gui, `${pre}Dummy`, o.itemId);
      gui.setText("shopBuyUseSaleText", opt ? optionText(opt, o) : "");
      gui.setText("shopBuyPointValue", fmtInt(cost));
      gui.setText("shopBuyHavePointValue", fmtInt(have));
      gui.setText("shopBuyRemainPointValue", fmtInt(have - cost));
      for (const k of [1, 2, 3]) gui.setText(`shopBuyPointStatic${k}`, money);
      for (const k of BUY_CASH_SYMBOLS) gui.hide(k);
    }
    // gift popup: the goods, the price and the have / remain of the buy state; the receiver is typed in shopGiftReceiverInput
    gui.show("shopGiftPopup", on && this.gift && !!c.buy && !!o && !!ch);
    if (this.gift && o && ch) {
      gui.show("shopGiftWeaponInfo", tab === "weapon");
      gui.show("shopGiftCharacterInfo", tab === "chara");
      gui.show("shopGiftItemInfo", tab === "item");
      const pre = tab === "weapon" ? "shopGiftWeapon" : tab === "chara" ? "shopGiftCharacter" : "shopGiftItem";
      gui.setText(`${pre}Value`, name);
      setItemIcon(gui, `${pre}Dummy`, o.itemId);
      gui.setText("shopGiftUseDaySaleText", opt ? optionText(opt, o) : "");
      gui.setText("shopGiftPointValue", fmtInt(cost));
      gui.setText("shopGiftHavePointValue", fmtInt(have));
      gui.setText("shopGiftRemainPointValue", fmtInt(have - cost));
      for (const k of [1, 2, 3]) gui.setText(`shopGiftPointStatic${k}`, money);
    }
    for (const f of this.repaints) f();
    for (const v of this.veils) v.el.style.display = on && v.on() ? "" : "none";
  }
}

/** a goods row's period (0xa6b560): DayValue (25 px, right) "%d", DayStatic (40 px, left) "%s :". Period (0x68aea0 = 0):
 * hours = ceil(sec / 3600) (0x7fa6b0 -> 0x7f5030), < 24 -> STR_UI_HOUR, else hours / 24 STBL_IDX_ITEM_TERM_UNIT; count
 * (= 1): the count, "%s:" STBL_IDX_ITEM_COUNT_UNIT. Unlimited (count 0) [INFERIDO]: the exe would print 0, the web puts
 * the unlimited text in DayStatic */
function dayTexts(x: ShopOffer["options"][number], o: ShopOffer, str: (k: string, f: string) => string): [string, string] {
  if (!x.count) return ["", optionText(x, o)];
  const auth = o.item?.authType;
  if (!(auth === 2 || (auth !== 1 && countIsSeconds(o.itemId)))) return [`${x.count}`, `${str("STBL_IDX_ITEM_COUNT_UNIT", " und.")}:`];
  const h = Math.ceil(x.count / 3600);
  return h < 24 ? [`${h}`, `${str("STR_UI_HOUR", "Horas")} :`] : [`${Math.floor(h / 24)}`, `${str("STBL_IDX_ITEM_TERM_UNIT", "dias")} :`];
}

/** CStepShop::_PrintSaleText 0x84e470 with the goods' buy flags 0x7f4490 (1 = Gold price, 2 = Cash price, none = 1): the
 * Cash label (colour 0x11) fills the first sale text, then the Gold one (colour 0xe) */
function saleLabels(o: ShopOffer, str: (k: string, f: string) => string): [string, string][] {
  const gold = o.options.some((x) => priceIn(x, "gold") > 0), cash = o.options.some((x) => priceIn(x, "cash") > 0);
  const out: [string, string][] = [];
  if (cash) out.push([str("STR_SHOP_CAN_BUYING_CASH", "Cash"), COLOR.cash]);
  if (gold || !cash) out.push([str("STR_SHOP_POINTITEM", "Gold"), COLOR.gold]);
  return out;
}

/** "label : " + the amount in white (the exe's {col:255,255,255,255} markup) */
function haveText(gui: I3Gui, name: string, label: string, amount: string): void {
  const text = () => gui.get(name)?.el.querySelector<HTMLElement>(":scope > .op-text");
  if (text()?.textContent === `${label} : ${amount}`) return;
  gui.setText(name, `${label} : `);
  const span = document.createElement("span");
  span.style.color = COLOR.gold;
  span.textContent = amount;
  text()?.append(span);
}