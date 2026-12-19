import { randomBytes } from "node:crypto";
import { pool } from "../../db.ts";
import { generateToken, storedToken } from "./token.ts";
import { isReservedNick } from "./validation.ts";
import { AccountApiError } from "./accounts.ts";

/**
 * Ephemeral guest account for landing-page Watch (POST /api/guest): a real `accounts` row, so the whole
 * Auth/Game path runs unchanged (token login, enter ticket, channel, watcher seat, signal ticket), but
 * nothing else: no account_api_credentials row (so /api/login can never resume it), `token_expires` set
 * (db.accountByToken refuses it past expiry), and the server marks the Account `guestWatch` from that
 * column (dao.applyAccountRow) to keep it out of create/join-as-player/chat/signal-host. The row is deleted
 * when its Game session closes (gameServer.onClose) and swept here for guests that never entered a Game.
 */
export const GUEST_USERNAME_PREFIX = "guest_";
const GUEST_EMAIL_DOMAIN = "guest.local";
export const GUEST_TOKEN_TTL_MS = 90 * 60_000;

export interface GuestResult {
  token: string;
  playerId: string;
  nickname: string;
  /** ISO expiry of the guest token: the client stops offering Watch once it passes. */
  expiresAt: string;
}

const rand = (n: number) => randomBytes(n).toString("base64url").replace(/[^a-zA-Z0-9]/g, "");

/** Create one guest row. Retries on the (astronomically unlikely) username/nickname collision. */
export async function createGuestAccount(): Promise<GuestResult> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const username = GUEST_USERNAME_PREFIX + rand(8).slice(0, 10); // 6 + 10 = 16 = the column width
    const nickname = "Watch_" + rand(6).slice(0, 8);
    if (isReservedNick(nickname)) continue;
    const token = generateToken();
    const expiresAt = new Date(Date.now() + GUEST_TOKEN_TTL_MS);
    try {
      const r = await pool.query(
        `INSERT INTO accounts (username, password, nickname, email, token, token_expires, gold, cash, access_level)
         VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 0) RETURNING player_id, nickname`,
        [username, generateToken().slice(0, 12), nickname, `${username}@${GUEST_EMAIL_DOMAIN}`, storedToken(token), expiresAt],
      );
      return { token, playerId: String(r.rows[0].player_id), nickname: r.rows[0].nickname, expiresAt: expiresAt.toISOString() };
    } catch (err) {
      if ((err as { code?: string }).code !== "23505") throw err; // unique_violation: retry with fresh names
    }
  }
  throw new AccountApiError(503, "guest accounts unavailable right now");
}

/** Delete one guest row (its Game session ended). Only ever touches guest_ rows with an expiry. */
export async function deleteGuestAccount(playerId: bigint): Promise<void> {
  await pool.query(
    `DELETE FROM accounts WHERE player_id=$1 AND username LIKE $2 AND token_expires IS NOT NULL`,
    [String(playerId), `${GUEST_USERNAME_PREFIX}%`],
  );
}

/** Delete guest rows whose token already expired (never entered a Game, or a crashed node): the sweeper. */
export async function sweepExpiredGuests(): Promise<number> {
  const r = await pool.query(
    `DELETE FROM accounts WHERE username LIKE $1 AND token_expires IS NOT NULL AND token_expires < now() AND NOT online RETURNING player_id`,
    [`${GUEST_USERNAME_PREFIX}%`],
  );
  return r.rowCount ?? 0;
}
