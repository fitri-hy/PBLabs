// The information painted on the original icons (character, head, mask, cash item atlases), written out as text for the
// detail panel of inven / shop. Keyed by the icon's cell in the atlas (3 columns x 6 rows, pitch 135x79), so every item id that
// uses a picture gets that picture's information. Transcribed by hand from the four sheets.
import { crossIcons, iconOf, loadCrossIcons } from "../../screens/icons.ts";
import type { I3Gui } from "../../ui/i3Gui.ts";

const R = "Red Team", B = "Blue Team", RB = "Red & Blue Team";
const R1 = `${R}, Reinforced +`, B1 = `${B}, Reinforced +`, R2 = `${R}, Reinforced ++`, B2 = `${B}, Reinforced ++`;
const EXP20 = "Bonus EXP +20%", POINT20 = "Bonus Point +20%", POINT30 = "Bonus Point +30%", GOLD30 = "Bonus Gold +30%";
const AGI = "More Movement, More Agility, More Vitality";

type Info = string[];
/** sheet -> rows -> cells; [] = the picture shows nothing (dinos, empty cells) */
const SHEETS: Info[][][] = [
  [ // item_cha_00
    [[R], [R], [B]],
    [[B], [R, EXP20], [B, EXP20]],
    [[B, GOLD30], [RB], [B, "Package 20.000 P (7 days)"]],
    [[R, "Package 20.000 P (7 days)"], [R, GOLD30], [RB]],
    [[B, "Package 30.000 P (7 days)"], [R, "Package 30.000 P (7 days)"], [R2]],
    [[B2], [B2], [R2]],
  ],
  [ // item_cha_01
    [[R2, EXP20], [B2, EXP20], [B2, POINT30]],
    [[R2, POINT30], [B2, POINT30], [B2]],
    [[B2, EXP20], [B2], [R2, POINT30]],
    [[R2], [R2, EXP20], [R2]],
    [[B1], [B1], [R1]],
    [[R1], [B1], [B1]],
  ],
  [ // item_cha_02
    [[`${R} +`], [`${R} +`], []],
    [[], [], []],
    [[], [B], [R]],
    [[B], [B], [R]],
    [[R], [B2], [R2]],
    [[], [], []],
  ],
  [ // item_cha_03
    [[B2, "Package +55.000 P (3 days)"], [R2, "Package +85.000 P (7 days)"], [R, POINT20]],
    [[B, POINT20], [B, EXP20], [R, EXP20]],
    [[RB], [`${B}, Reinforced`, "Movement +, Speed +, HP +"], [B, "Bonus EXP / Gold +15%"]],
    [[B2], [R2], [B, "Bonus EXP / Point +15%"]],
    [[B2], [R2], [`${R}, Reinforced`, AGI]],
    [[`${B}, Reinforced`, AGI], [], []],
  ],
];

// ---- head / beret / mask: one token per cell, row by row (3 per row). Digit = DEF pluses, letters = bonuses, - = nothing
const BONUS: Record<string, string> = {
  A: "Reach +", P: "Pierce +", C: "Precision +", I: "Kick-off +", R: "Reflection +", D: "Damage +", F: "Defense +",
  K: "Damage +5%", T: "Control +", X: "Defense +10%",
};
const GEAR: Record<string, string> = {
  head0: "0 1 2 1 2A 2 2A 1 3 3 2 3 2 2 3 3DC 3 4",
  head1: "2 4 4DR 4DR 4",
  head2: "4PT 4DF 4DT 4DF 4P 3D 2C 2 2 4DP",
  mask1: "1 1 2 2 2 2P 2I 2C 2R 3PI 3PC 4PR 4PD 4PF 2K 3PC 3PC 3PR",
  mask2: "3PI 2 3PR 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PR 3PC 3PI 3PC 3PC",
  mask3: "3PC 3PC 3PI 1 1 1 1 1 1P 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC",
  mask4: "3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3DI 3PC 1I",
  mask5: "3PC 3PC 3PC 4DF 3 1P 1P 1P 3DF 3DC 3DR 3DF 2K 2K 2K 2K 2K 2",
  mask6: "3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3D 2C",
  mask7: "3PC 4XC 4PD 4PR 4XC 4 2 4PR 4DC 3DF 4DF 3DI 3RT 3DF 3DT 3PC 4PC 3DT",
  mask8: "4PD 3DR 3DR 3DR 3DR 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC",
  mask9: "3PC 3PC 3PC 3PC 4CI 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC 3PC",
  mask10: "3PC 3PC 3DF 2 4DR 4DF 2 3PC 4PC 4DF 3DI 3PC 4PC 4DR 4DC 4DC 4DF 4FP",
  mask11: "4DR 4DR 3P 4DF 4DR 4DF 4DR 4DP 3P 3PC 3PD 2 4DF 4DF 2C 4DF 3C 4DF",
  mask12: "4DF 4DP 3P 4PR 2 4DF 3PC 4DF - 1 - 2 4DF 4DP 4DP 4DF 4DP 4DP",
  mask13: "4DF 4DF 4DF 4DC 4DF 4PC",
  mask14: "3P 3T - 3P 3DF 4DF 3C 4DF 4DF 4DF 2 2 2 2 2 4DF 4DF 4PR",
};

// ---- cash items: one row per line, 5 cells split by |
const EXP24 = "EXP Up 200%, 12.000 Gold, 24 hours", BOX24 = "EXP Up 200%, +4000 Gold, 24 hours";
const G24 = "Gold +200%, 24 hours", E24 = "EXP +200%, 24 hours";
const CASH: Record<string, string[]> = {
  cash_a0: [
    "Change Name|Reset Win/Loss|Reset Kill/Death|Reset Surrenders|Change Clan Name",
    "Change Clan Emblem|Reset Clan Win/Loss|Storage Memory|Clan Members +50|Reset Clan Points",
    "Send Custom Crosshair|Free Pass|Win/Loss + Name, 20,000 Gold|Kill/Death + Name, 20,000 Gold|Surrenders + Name, 20,000 Gold",
    "Change Name, 20,000 Gold|Fast Respawn, 20,000 Gold, 7 days|Free Pass, 20,000 Gold, 7 days|Gold +130%, 20,000 Gold, 7 days|Mega Bomb",
    "Weapon Crate|Giga Bomb|Defcon 1|Defcon 2|Defcon 3",
    "Weapon Crate|Mini Bomb|Mega Bomb, +5,500 Gold|Mega Bomb, +12,000 Gold|New M4 Supply Kit",
    "Gold Item|PB Detective|Chocolate, HP +10|RngMaster Supply Kit|Raging Bull 454 Supply Kit",
  ],
  cash_b0: [
    "EXP +110%|EXP +130%|EXP +150%|Gold +130%|Change Clan Name Color",
    "Change Nickname Color|Respawn Time -100%|Ammo Increase|Temporary Nickname|Change Chat Color",
    "Change Crosshair Color|Fake Rank Coupon|Custom Crosshair|Clan EXP +150%|Free Pass",
    "EXP + Gold 130%|Ammo +, Gold +130%|Ammo +, EXP +130%|Pick Up Opponent Weapons|" + BOX24,
    [EXP24, EXP24, EXP24, EXP24, BOX24].join("|"),
    [G24, G24, G24, G24, BOX24].join("|"),
    [E24, E24, E24, E24, BOX24].join("|"),
  ],
  cash_b1: [
    "Max HP +5%|Invisible +1 sec|Defense +5%|Ammo Damage +10%, Accuracy -10%|Accuracy +10%, Ammo Damage -10%",
    "Damage and Accuracy +5%, Movement -10%|Flashbang Protection|C4 Speed +|Grenade +1|Quick Swap",
    "Fast Reload|EXP +200%, +1,500 Gold, 1 day|EXP +200%, +5,500 Gold, 3 days|EXP + Gold 200%|Gold +200%",
    "EXP +200%|Max HP +10%|Defense +10%|Accuracy +10%, Ammo Damage +10%|Gold +150%",
    "Defense +90%|Respawn Time -20%|Respawn Time -30%|Respawn Time -50%|SP Boost",
    "Drop Plus|Dummy Item 01|Dummy Item 02|Point Up 150%|Defense +20%, Accuracy and Damage +10%",
    "Special Combat Kit|Combat Kit A|Combat Kit B|Defense +20%|Accuracy +, Damage +",
  ],
};

/** the picture's information of an item ([] = none, or the icon index is still loading) */
export function charaBadges(itemId: number): Info {
  const r = iconOf(itemId);
  const m = r && /item_(cha|head|mask|cash_[ab])_?0*(\d+)\./i.exec(r.sheet);
  if (!r || !m) return [];
  const kind = m[1].toLowerCase(), n = Number(m[2]), cash = kind.startsWith("cash");
  // atlas pitch = cell + 1 px gutter; the cell centre keeps the index right with or without it
  const col = Math.floor((r.x + r.w / 2) / (cash ? 91 : 135)), row = Math.floor((r.y + r.h / 2) / (cash ? 66 : 79));
  if (cash) return CASH[`${kind}${n}`]?.[row]?.split("|")[col]?.split(", ") ?? [];
  if (kind === "cha") return SHEETS[n]?.[row]?.[col] ?? [];
  const t = GEAR[`${kind}${n}`]?.split(" ")[row * 3 + col];
  if (!t || t === "-") return [];
  const def = Number(t[0]);
  return [def ? `DEF ${"+".repeat(def)}` : "Basic helmet", [...t.slice(1)].map((k) => BONUS[k]).join(", ")].filter(Boolean);
}

/** writes a character's detail: the picture's information first, then `base` (charaDescription); one line each */
export function setCharaDescription(gui: I3Gui, name: string, itemId: number, base: string, redraw: () => void): void {
  if (itemId && !crossIcons()) void loadCrossIcons().then(redraw);
  gui.setText(name, itemId ? [...charaBadges(itemId), base].filter(Boolean).join("\n") : "");
  const text = gui.get(name)?.el.querySelector<HTMLElement>(":scope > .op-text");
  if (text) text.style.whiteSpace = "pre-line";
}