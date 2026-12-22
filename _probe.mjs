// geometry probe v2: pack shape is { format, source, atlas, root }
const urls = {
  rr: "http://localhost:8000/assets/ui/cross/UI_Project_ReadyRoom.json",
  lb: "http://localhost:8000/assets/ui/cross/UI_Project_Lobby.json",
};
const want = {
  rr: ["rrRoomWin", "rrRecordWin", "rrRecordCaption", "rrRed", "rrBlue", "rrInfoFrame", "rrStart", "rrLeave", "rrCommon", "rrNormalBottom", "rrTextBox", "rrList", "rrRoomCaption"],
  lb: ["lbUserListWin", "lbUserListWinCaption", "lbRoomWin", "lbInfoWin", "lbRoomWinCaption"],
};
function kids(n) { return n.children ?? n.kids ?? n.nodes ?? []; }
for (const [k, url] of Object.entries(urls)) {
  const j = await (await fetch(url)).json();
  const map = new Map();
  (function collect(n) { if (!n) return; const nm = n.name ?? n.id; if (nm) map.set(nm, n); for (const c of kids(n)) collect(c); })(j.root);
  console.log("=== " + k + " " + map.size + " nodes ===");
  for (const name of want[k]) {
    const n = map.get(name);
    if (!n) { console.log(name + " => MISSING"); continue; }
    console.log(`${name}: x=${n.x} y=${n.y} w=${n.width ?? n.w} h=${n.height ?? n.h} kids=${kids(n).length}`);
    if (name === "rrRecordWin" || name === "lbUserListWin") {
      for (const c of kids(n)) console.log(`    kid: ${c.name ?? c.id} x=${c.x} y=${c.y} w=${c.width ?? c.w} h=${c.height ?? c.h}`);
    }
  }
}
