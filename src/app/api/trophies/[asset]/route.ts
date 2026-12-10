import { UserError } from "@/lib/db";
import { route } from "@/lib/http";
import { trophyMetadata } from "@/lib/mint";

/** A minted trophy's metadata, by its Solana asset address: what wallets and explorers show for it. */
export const GET = route(async (_request: Request, { params }: { params: Promise<{ asset: string }> }) => {
  const meta = trophyMetadata((await params).asset);
  if (!meta) throw new UserError("No trophy has that address.", 404);
  return Response.json(meta);
});
