// Direct Watch: a landing "Watch" click goes straight into the live battle, fullscreen, with NO login form,
// NO lobby and NO server/channel pickers. The Auth -> Game -> channel -> join-room(watcher) -> preStart walk the
// lobby controller normally owns is run headless here, over the exact same protocol (AuthClient / GameClient /
// RoomScreen.join(watcher) / RoomScreen.watch). The ephemeral guest account is still minted server-side
// (POST /api/guest): the /signal gate (signalGate.allow -> RoomModel.maySignal) proves the ticket's account
// actually sits in that seat, so a real account row must exist — it is invisible to the spectator (never shown,
// no form, no lobby). On ENDBATTLE / error the caller reloads to the landing (same as the old guest session).
import { AuthClient, gameTargetForServer, serverRowId } from "./authClient.ts";
import { GameClient } from "./gameClient.ts";
import { guestAccount, tokenToBytes } from "./accountApi.ts";
import { gatewayForServer } from "./gateway.ts";
import { defaultServerUrl } from "./connection.ts";
import { RoomScreen, type RoomScreenHost } from "../ui/roomScreen.ts";
import type { LandingWatchTarget } from "../ui/accountScreen.ts";

export interface DirectWatchBattle {
  /** Room battle went live: hand the net + room to the game loop (boot.ts playBattle). */
  onBattle(net: import("./battle.ts").PbBattleNet, room: import("./roomClient.ts").RoomClient): void;
  /** Progress line for the landing overlay (already removed by the caller when this fires). */
  status?(msg: string): void;
}

/** Runs the headless Auth -> Game -> channel -> watcher join -> mid-match bootstrap for `target`.
 * Resolves once the battle is live (onBattle has fired). Throws on any failure; the caller reports it and
 * stays on the landing. Password rooms: the server still checks the password — a direct Watch carries none,
 * so a locked room fails the join and the caller shows the error. */
export async function watchDirect(target: LandingWatchTarget, deps: DirectWatchBattle): Promise<void> {
  const say = (m: string) => { try { deps.status?.(m); } catch { /* overlay gone */ } console.info(`[watch] ${m}`); };
  say("Starting guest session…");
  const g = await guestAccount();
  const entryUrl = defaultServerUrl();
  const auth = new AuthClient(entryUrl);
  let game: GameClient | null = null;
  let rs: RoomScreen | null = null;
  try {
    say("Signing in…");
    // per-device MAC: a fixed literal made every watcher present the same hardware address; mint a random
    // locally-administered one per Watch attempt so concurrent watchers are indistinguishable from players
    const mac = new Uint8Array(6);
    crypto.getRandomValues(mac);
    mac[0] = (mac[0] & 0xfe) | 0x02;
    const login = await auth.connectAndLogin({ token: tokenToBytes(g.token), mac, width: 1024, height: 768 });
    if (!login.ok) throw new Error(`Login refused: ${login.errorName}`);
    say("Finding match server…");
    const servers = (await auth.getServers()).filter((s) => s.index > 0);
    const row = servers.find((s) => serverRowId(s) === target.serverId) ?? servers.find((s) => s.index === target.serverId);
    if (!row) throw new Error(`Match server ${target.serverId} not found.`);
    // USER_LEAVE on Auth, then Game USER_ENTER on the match's own node (multi-VPS: the row's gateway).
    try { await auth.leave(); } catch { /* the server closes Auth after USER_LEAVE anyway */ }
    auth.conn.onClose = null;
    const gateway = await gatewayForServer(serverRowId(row), entryUrl);
    game = new GameClient(gameTargetForServer(row), gateway);
    say("Entering channel…");
    await game.enter(login.username, login.playerId, row.index);
    await game.selectChannel(target.channel);
    await game.enterLobby();
    const host: RoomScreenHost = {
      render: () => { /* headless: no room window is ever drawn */ },
      status: (m) => say(m),
      loading: () => { /* the battleLoading curtain is driven by boot.ts once onBattle fires */ },
      onLeave: () => { /* ENDBATTLE is handled by boot.ts -> reload to the landing */ },
      popup: (m) => say(m),
      onBattle: (net, room) => deps.onBattle(net, room),
      serverUrl: gateway,
      playerId: login.playerId,
    };
    say("Joining match as spectator…");
    rs = await RoomScreen.join(game, host, target.roomId, "", false, true);
    say("Connecting to live match…");
    await rs.watch();
  } catch (e) {
    try { rs?.dispose(); } catch { /* ignore */ }
    try { game?.close(); } catch { /* ignore */ }
    try { auth.conn.close(); } catch { /* ignore */ }
    throw e;
  }
}
