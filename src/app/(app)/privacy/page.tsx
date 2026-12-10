import type { Metadata } from "next";
import { CONTACT } from "@/lib/brand";
import { title } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy · circe" };

const h = "mt-8 text-lg font-medium";
const p = "mt-2 max-w-[68ch] leading-7 text-soft";

/** What circe keeps about a player, and what it never keeps. Written for the website and the Android app alike. */
export default function Privacy() {
  return (
    <main className="max-w-3xl">
      <h1 className={title}>Privacy</h1>
      <p className={p}>circe is a free weekly game on the website and the Android app. This page says what it keeps and why. Last changed 10 December 2026.</p>

      <h2 className={h}>What circe keeps</h2>
      <p className={p}>
        The nickname you choose, your picks each week and their scores, the leagues you start or join, and a random sign-in token stored as a
        cookie so this phone or browser stays yours. If you sign in with a Solana wallet, its public address, which other players see only as
        &ldquo;wallet linked&rdquo;. If you turn on reminders in the browser, the address your browser gives for sending them.
      </p>

      <h2 className={h}>What circe does not keep</h2>
      <p className={p}>
        No name, email address, phone number or location. No private keys: a wallet signs a message in its own app, and circe checks the
        signature. What a linked wallet holds is read from Coingecko when you open a page that shows it, held in memory for ten minutes, and
        never written down. The Android app&rsquo;s reminders are scheduled on the phone itself.
      </p>

      <h2 className={h}>What is public</h2>
      <p className={p}>
        After each deadline, every squad&rsquo;s fingerprint is written to Solana devnet, and after the week its final points. Tables show
        nicknames, places and points. Anyone can check a squad against the published fingerprint. If you mint a trophy, it is
        created on Solana devnet in your wallet, with your nickname in its description, so that wallet is then publicly tied to
        your nickname. Minting is only ever done when you ask for it.
      </p>

      <h2 className={h}>Who else is involved</h2>
      <p className={p}>
        Prices, lists and wallet holdings come from Coingecko&rsquo;s API, called from circe&rsquo;s server. Coin logos load straight from
        Coingecko&rsquo;s image server, which sees your address as any website would. With a wallet connected, the Android app also asks a
        public Solana mainnet node for that wallet&rsquo;s .skr name and whether it holds a Seeker Genesis Token. The fingerprints go to a
        Solana devnet node. circe sells nothing and shows no advertising.
      </p>

      <h2 className={h}>Leaving</h2>
      <p className={p}>
        {CONTACT ? (
          <>
            Write to <a className="text-chalk underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> to have your player, picks and leagues deleted.
          </>
        ) : (
          "To have your player, picks and leagues deleted, write to the support address on circe's Solana dApp Store listing."
        )}{" "}
        Fingerprints already written to Solana cannot be removed, but they say nothing about you without circe&rsquo;s copy.
      </p>
    </main>
  );
}
