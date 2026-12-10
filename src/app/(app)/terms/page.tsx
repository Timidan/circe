import type { Metadata } from "next";
import { ATTRIBUTION, ATTRIBUTION_URL, CONTACT } from "@/lib/brand";
import { title } from "@/components/ui";

export const metadata: Metadata = { title: "Terms · circe" };

const h = "mt-8 text-lg font-medium";
const p = "mt-2 max-w-[68ch] leading-7 text-soft";

/** The terms of the game, for the website and the Android app. */
export default function Terms() {
  return (
    <main className="max-w-3xl">
      <h1 className={title}>Terms</h1>
      <p className={p}>By playing circe on the website or the Android app you agree to these terms. Last changed 10 December 2026.</p>

      <h2 className={h}>A free game</h2>
      <p className={p}>
        circe costs nothing to play. There is no entry fee, nothing to stake, and no money or tokens to win. Points, places, trophies and
        boosts have no cash value and cannot be bought, sold or exchanged.
      </p>

      <h2 className={h}>Not advice</h2>
      <p className={p}>
        circe is a game about how listed assets move over a week. Nothing in it is financial, investment or trading advice, and a high score
        is not a reason to buy anything. The lists are built by fixed rules from public market data and endorse nothing in them.
      </p>

      <h2 className={h}>Fair play</h2>
      <p className={p}>
        One player per person. Do not automate entries, attack the service or pretend to be someone else. circe may remove nicknames that are
        abusive and squads that break these rules.
      </p>

      <h2 className={h}>Data and prices</h2>
      <p className={p}>
        Prices and market data are{" "}
        <a className="text-chalk underline" href={ATTRIBUTION_URL}>
          {ATTRIBUTION}
        </a>
        . They can be late or wrong; scores use what circe recorded at each deadline and at the end of the week, as published on Solana devnet.
      </p>

      <h2 className={h}>The service</h2>
      <p className={p}>
        circe is provided as it is, may change or stop, and is not liable for losses connected to using it.{" "}
        {CONTACT ? (
          <>
            Questions: <a className="text-chalk underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>.
          </>
        ) : null}
      </p>
    </main>
  );
}
