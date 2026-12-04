import { tx } from "@/lib/db";
import { SIGNUPS_PER_HOUR, body, clientOf, limit, route } from "@/lib/http";
import { saveSquad, type SquadExtras } from "@/lib/rounds";
import { cleanNickname, currentPlayer, insertPlayer, signIn } from "@/lib/session";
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
  // The player and their first squad are written together: if the squad is refused, so is the player.
  const created = tx(() => {
    const { player, token } = insertPlayer(data.nickname);
    return { player, token, squad: saveSquad(player.id, picks, data.captain, extras) };
  });
  await signIn(created.token);
  return Response.json({ player: created.player, squad: ownSquad(created.squad) });
});
