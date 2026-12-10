"use server";

import { redirect } from "next/navigation";
import { UserError, tx } from "@/lib/db";
import { createLeague, getLeague, joinLeague } from "@/lib/leagues";
import { mintTrophy } from "@/lib/mint";
import { revalidatePath } from "next/cache";
import { SEEKER_ONLY, holdsGenesisToken, markSeeker, refreshSeeker } from "@/lib/seeker";
import { saveSquad } from "@/lib/rounds";
import { SLOTS } from "@/lib/scoring";
import { cookies, headers } from "next/headers";
import { SIGNUPS_PER_HOUR, clientOf, limit } from "@/lib/http";
import { subscribe, unsubscribe } from "@/lib/push";
import { claimTransfer, cleanNickname, currentPlayer, dropHeldWallet, heldWallet, insertPlayer, linkWallet, requirePlayer, settleWallet, signIn, transferCode } from "@/lib/session";
import { challenge, prove, proveSignIn, signInInput } from "@/lib/wallet";
import { PHANTOM_COOKIE, originOf, phantomTake, startPhantom } from "@/lib/phantom";

export type FormState = { error: string };

const message = (e: unknown) => (e instanceof UserError ? e.message : "Something went wrong on our side. Try again.");
const text = (form: FormData, name: string) => String(form.get(name) ?? "");

/**
 * Save the squad from the pick form. A first-time player is created here, from a nickname alone, in the same
 * transaction as their squad, so a refused squad leaves no player behind. With `join`, the player also joins that league.
 */
export async function save(_prev: FormState, form: FormData): Promise<FormState> {
  const picks = Object.fromEntries(SLOTS.map((slot) => [slot, text(form, slot)]));
  const extras = { vice: text(form, "vice"), chip: text(form, "chip"), guess: text(form, "guess"), round: text(form, "round") };
  const join = text(form, "join");
  let token: string | null = null;
  try {
    const player = await currentPlayer();
    const client = clientOf(await headers());
    // A newcomer who connected a wallet before picking: it becomes the new player's wallet.
    const wallet = player ? null : await heldWallet();
    // A Seeker league invite is checked before anything is saved, so a refused join says why and saves nothing.
    const owner = player?.wallet ?? wallet;
    const seeker = join && getLeague(join)?.rules.seeker ? (owner ? await holdsGenesisToken(owner).catch(() => null) : false) : null;
    if (seeker === false) throw new UserError(SEEKER_ONLY, 403);
    tx(() => {
      let id = player?.id;
      if (!id) {
        cleanNickname(text(form, "nickname")); // fail before the sign-up allowance is spent
        limit(`signup:${client}`, SIGNUPS_PER_HOUR, 3600);
        const created = insertPlayer(text(form, "nickname"));
        id = created.player.id;
        token = created.token;
        try {
          if (wallet) linkWallet(id, wallet);
        } catch {
          // Linked to someone else in the meantime: the squad still saves, and the wallet can be linked from the profile.
        }
      }
      saveSquad(id, picks, text(form, "captain"), extras);
      if (seeker) markSeeker(id, true);
      if (join) joinLeague(join, id);
    });
  } catch (e) {
    return { error: message(e) };
  }
  if (token) {
    await signIn(token);
    await dropHeldWallet();
  }
  // Back to where the result of the save shows: the league just joined, or the dashboard with the saved five.
  // ("/" is the landing page.) The flag makes that page say so once.
  redirect(join ? `/l/${join.toUpperCase()}?joined=1` : "/app?saved=1");
}

export async function startLeague(_prev: FormState, form: FormData): Promise<FormState> {
  let code: string;
  try {
    const player = await requirePlayer();
    const rules = {
      format: text(form, "format"),
      lives: Number(text(form, "lives")) || undefined,
      captain: text(form, "captain"),
      vice: text(form, "vice"),
      chips: form.get("chips") === "on",
      differential: form.get("differential") === "on",
      median: form.get("median") === "on",
      seeker: form.get("seeker") === "on",
    };
    if (rules.seeker) await refreshSeeker(player.id);
    code = createLeague(player.id, form.get("name"), rules).code;
  } catch (e) {
    return { error: message(e) };
  }
  redirect(`/l/${code}`);
}

export async function join(_prev: FormState, form: FormData): Promise<FormState> {
  const code = text(form, "code").trim().toUpperCase();
  try {
    const player = await requirePlayer();
    if (getLeague(code)?.rules.seeker) await refreshSeeker(player.id);
    joinLeague(code, player.id);
  } catch (e) {
    return { error: message(e) };
  }
  redirect(`/l/${code}?joined=1`);
}

export type CodeState = { error: string; code?: string; expires_at?: number };

export async function makeCode(): Promise<CodeState> {
  try {
    return { error: "", ...transferCode((await requirePlayer()).id) };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function useCode(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await claimTransfer(form.get("code"));
  } catch (e) {
    return { error: message(e) };
  }
  redirect("/app");
}

export type WalletStep = { error: string; message?: string; done?: "linked" | "signed-in" | "ready"; nickname?: string; newcomer?: boolean };
// A proven wallet that no player has yet (404): the sheet sends them to pick their five instead of trying again.
const walletFailed = (e: unknown): WalletStep => ({ error: message(e), newcomer: e instanceof UserError && e.status === 404 });

/** Step one of signing in with Solana: the message for this wallet to sign. */
export async function walletChallenge(address: string): Promise<WalletStep> {
  try {
    limit(`wallet:${address}`, 10, 600);
    const host = (await headers()).get("host") ?? "circe";
    return { error: "", message: challenge(address, host) };
  } catch (e) {
    return { error: message(e) };
  }
}

/**
 * Phantom's connect link for a phone browser with no wallet in it. Made when the sheet opens, so the tap goes straight
 * to Phantom. A cookie marks this browser as the one that started, the only one that may finish.
 */
export async function phantomLink(back: string): Promise<string | null> {
  try {
    const h = await headers();
    limit(`phantom:${clientOf(h)}`, 30, 600);
    const { id, url } = startPhantom(originOf(h.get("host") ?? ""), String(back));
    (await cookies()).set(PHANTOM_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
    return url;
  } catch {
    return null;
  }
}

/** Back in the browser that started: finish a Phantom sign-in that Phantom sent to another browser. Null until there is one. */
export async function phantomClaim(): Promise<WalletStep | null> {
  const jar = await cookies();
  const taken = phantomTake(jar.get(PHANTOM_COOKIE)?.value ?? "");
  if (!taken) return null;
  jar.delete(PHANTOM_COOKIE);
  try {
    return await settle(taken.address);
  } catch (e) {
    return walletFailed(e);
  }
}

/** Sign this browser up for deadline reminders, or stop them. `endpoint` is the address the browser's push service gave it. */
export async function reminders(endpoint: string, on: boolean): Promise<FormState> {
  try {
    const player = await requirePlayer();
    limit(`push:${player.id}`, 10, 600);
    if (on) subscribe(player.id, String(endpoint));
    else unsubscribe(player.id, String(endpoint));
    return { error: "" };
  } catch (e) {
    return { error: message(e) };
  }
}

/**
 * Step two: check the signature. A signed-in player gets the wallet linked; a visitor is signed in as the player
 * who owns it.
 */
export async function walletFinish(address: string, signature: string): Promise<WalletStep> {
  try {
    return await settle(prove(address, signature));
  } catch (e) {
    return walletFailed(e);
  }
}

const settle = async (proven: string): Promise<WalletStep> => ({ error: "", ...(await settleWallet(proven)) });

/** One trip for a phone wallet: the fields it writes its own sign-in message from. Made when the sheet opens. */
export async function walletSignIn(): Promise<ReturnType<typeof signInInput> | null> {
  try {
    const h = await headers();
    limit(`signin:${clientOf(h)}`, 30, 600);
    return signInInput(h.get("host") ?? "circe");
  } catch {
    return null;
  }
}

/** The phone wallet's signed sign-in message: checked, then the wallet is linked or this browser signed in, as above. */
export async function walletSignedIn(address: string, signedMessage: string, signature: string): Promise<WalletStep> {
  try {
    return await settle(proveSignIn(address, Buffer.from(String(signedMessage), "base64"), Buffer.from(String(signature), "base64")));
  } catch (e) {
    return walletFailed(e);
  }
}

/** Mint one of the signed-in player's trophies to their linked wallet, from the profile's trophy shelf. */
export async function mintTrophyForm(form: FormData): Promise<void> {
  const player = await requirePlayer();
  limit(`mint:${player.id}`, 10, 3600);
  let failed = "";
  try {
    await mintTrophy(player.id, Number(text(form, "round")), text(form, "league"), text(form, "kind"));
  } catch (e) {
    failed = message(e);
  }
  revalidatePath("/me");
  if (failed) redirect(`/me?mint=${encodeURIComponent(failed)}`);
}
