import { tx } from "@/lib/db";
import { SIGNUPS_PER_HOUR, body, clientOf, limit, route } from "@/lib/http";
import { saveSquad, type SquadExtras } from "@/lib/rounds";
import { cleanNickname, currentPlayer, dropHeldWallet, heldWallet, insertPlayer, linkWallet, signIn } from "@/lib/session";
import { ownSquad } from "@/lib/views";

/** Save the squad for the open round. A first-time player sends a nickname with it and is created here. */
export const POST = route(async (request: Request) => {
  limit(`squad:${clientOf(request.headers)}`, 30, 60);
  const data = await body(request);
  const picks = (data.picks ?? {}) as Record<string, unknown>;
  const extras: SquadExtras = { vice: data.vice, ranking: data.ranking, chip: data.chip, guess: data.guess, round: data.round };
  const player = await currentPlayer();
  if (player) return Response.json({ player, squad: ownSquad(saveSquad(player.id, picks, data.captain, extras)) });

  cleanNickname(data.nickname); // fail before the sign-up allowance is spent
  limit(`signup:${clientOf(request.headers)}`, SIGNUPS_PER_HOUR, 3600);
  // A newcomer who connected a wallet before picking: it becomes the new player's wallet, as with the pick form.
  const wallet = await heldWallet();
  // The player and their first squad are written together: if the squad is refused, so is the player.
  const created = tx(() => {
    const { player, token } = insertPlayer(data.nickname);
    let linked: string | null = null;
    try {
      if (wallet) {
        linkWallet(player.id, wallet);
        linked = wallet;
      }
    } catch {
      // Linked to someone else in the meantime: the squad still saves, and the wallet can be linked from the profile.
    }
    return { player: { ...player, wallet: linked }, token, squad: saveSquad(player.id, picks, data.captain, extras) };
  });
  await signIn(created.token);
  await dropHeldWallet();
  return Response.json({ player: created.player, squad: ownSquad(created.squad) });
});
