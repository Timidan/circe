"use client";

import { useActionState, useState } from "react";
import { join, makeCode, startLeague, useCode, type CodeState } from "@/app/actions";
import { button } from "@/components/ui";
import { Icon } from "@/components/icons";

const field = "h-12 w-full rounded-[12px] border border-edge bg-night px-3 text-[16px] text-chalk placeholder:text-soft/60 focus:border-volt";
const primary = button.primary;
const secondary = button.secondary;

function Problem({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="mt-2 rounded-[12px] border border-down/40 bg-down/10 px-3 py-2 text-[15px] font-semibold text-down">
      {text}
    </p>
  ) : null;
}

/** Join a league by typing its code. */
export function JoinForm() {
  const [state, action, pending] = useActionState(join, { error: "" });
  return (
    <form action={action}>
      <label className="block text-[14px] font-semibold" htmlFor="league-code">
        Join with a code
      </label>
      <div className="mt-1 flex gap-2">
        <input id="league-code" name="code" required minLength={6} maxLength={6} autoCapitalize="characters" autoComplete="off" className={`${field} num`} placeholder="ABC123" />
        <button className={`${secondary} shrink-0`} disabled={pending}>
          {pending ? "Joining" : "Join"}
        </button>
      </div>
      <Problem text={state.error} />
    </form>
  );
}

/** Join the league whose page this is. */
export function JoinButton({ code, name }: { code: string; name: string }) {
  const [state, action, pending] = useActionState(join, { error: "" });
  return (
    <form action={action}>
      <input type="hidden" name="code" value={code} />
      <button className={primary} disabled={pending}>
        {pending ? "Joining" : `Join ${name}`}
      </button>
      <Problem text={state.error} />
    </form>
  );
}

/** Start a league. The format is the one choice most people make; the rest sit behind "More rules". */
export function LeagueForm() {
  const [state, action, pending] = useActionState(startLeague, { error: "" });
  const [format, setFormat] = useState("classic");
  const formats = [
    ["classic", "Classic", "Most points over the season wins."],
    ["h2h", "Head to head", "New opponent each week. Win 3, draw 1."],
    ["survivor", "Survivor", "Captain must finish top half. Lives run out."],
  ];
  return (
    <form action={action}>
      <label className="block">
        <span className="block text-[14px] font-semibold">League name</span>
        <input name="name" required minLength={2} maxLength={30} className={`mt-1 ${field}`} placeholder="Yaba boys" />
      </label>

      <fieldset className="mt-6 lg:mt-8">
        <legend className="text-[14px] font-semibold">How it is won</legend>
        {/* A list on a phone; three options side by side on a wide screen, the chosen one edged in violet. */}
        <div className="lg:mt-2 lg:grid lg:grid-cols-3 lg:gap-3">
          {formats.map(([value, title, text]) => (
            <label
              key={value}
              className="flex min-h-14 cursor-pointer items-start gap-3 border-t border-line py-3 first:border-t-0 lg:rounded-[14px] lg:border lg:border-line lg:p-4 lg:first:border-t lg:has-checked:border-volt lg:has-checked:bg-volt/10"
            >
              <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} className="mt-1 size-5 shrink-0 accent-volt" />
              <span>
                <span className="block text-[16px] font-bold">{title}</span>
                <span className="block text-[14px] text-pretty text-soft">{text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {format === "survivor" && (
        <div className="mt-2 border-t border-line py-3 lg:mt-4 lg:border-t-0">
          <label className="flex items-center justify-between gap-3 lg:justify-start lg:gap-4">
            <span className="text-[16px] font-semibold">Lives</span>
            <select name="lives" defaultValue="2" className="h-12 rounded-[12px] border border-edge bg-night px-3 text-[16px] text-chalk">
              <option value="1">1, out at the first miss</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
          <ul className="mt-2 text-[14px] text-soft">
            <li>Captain below the top half costs a life.</li>
            <li>Reusing a captain pick costs a life too.</li>
            <li>Closed to new players after the first deadline.</li>
          </ul>
        </div>
      )}

      <details className="mt-2 border-t border-line py-3 lg:mt-6">
        <summary className="min-h-11 cursor-pointer text-[16px] font-semibold">More rules</summary>
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-3">
          <label className="mt-3 block">
            <span className="block text-[14px] font-semibold">Captain</span>
            <select name="captain" defaultValue="double" className={`mt-1 ${field}`}>
              <option value="double">Scores double</option>
              <option value="none">No captain</option>
            </select>
          </label>
          <label className="mt-3 block">
            <span className="block text-[14px] font-semibold">Backup captain</span>
            <select name="vice" defaultValue="fallback" className={`mt-1 ${field}`}>
              <option value="fallback">Covers a captain with no price</option>
              <option value="half">Also scores ×1.5</option>
              <option value="off">Off</option>
            </select>
          </label>
        </div>
        <label className="mt-3 flex min-h-12 items-center gap-3">
          <input type="checkbox" name="chips" defaultChecked className="size-5 accent-volt" />
          <span className="text-[16px]">Boosts count (captain ×3, safety net)</span>
        </label>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name="differential" className="size-5 accent-volt" />
          <span className="text-[16px]">+2 for a rare pick that scores 8+</span>
        </label>
        {format === "h2h" && (
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" name="median" defaultChecked className="size-5 accent-volt" />
            <span className="text-[16px]">Everyone also plays the middle score</span>
          </label>
        )}
      </details>
      {format !== "h2h" && <input type="hidden" name="median" value="on" />}
      <label className="mt-3 flex min-h-12 items-center gap-3">
        <input type="checkbox" name="seeker" className="size-5 accent-volt" />
        <span className="text-[16px]">Seeker owners only: each player&rsquo;s wallet must hold a Seeker Genesis Token</span>
      </label>

      <Problem text={state.error} />
      <button className={`mt-4 ${primary} lg:w-fit lg:min-w-60`} disabled={pending}>
        {pending ? "Starting" : "Start the league"}
      </button>
    </form>
  );
}

/** The invite link, with the phone's share sheet where there is one: a full-width button, the link on its own line under it. */
export function InviteLink({ url, name }: { url: string; name: string }) {
  return <ShareButton url={url} title={name} text={`Join ${name} on circe`} label="Invite friends" showUrl wide />;
}

/** Open the phone's share sheet with a link, or copy the link where there is none. */
export function ShareButton({ url, title, text, label, showUrl, wide }: { url: string; title: string; text: string; label: string; showUrl?: boolean; wide?: boolean }) {
  const [done, setDone] = useState("");
  async function share() {
    const full = new URL(url, location.href).toString();
    try {
      if (navigator.share) await navigator.share({ title, text, url: full });
      else {
        await navigator.clipboard.writeText(full);
        setDone("Link copied");
      }
    } catch {
      // The share sheet was closed. Nothing to do.
    }
  }
  return (
    <div className={`flex items-center gap-3 ${wide ? "flex-col" : ""}`}>
      <button type="button" onClick={share} className={`group/share ${secondary} shrink-0 gap-2 ${wide ? "w-full" : ""}`}>
        <Icon name="share" size={19} className="transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] group-hover/share:-translate-y-0.5 group-active/share:-translate-y-1" />
        {label}
      </button>
      <span aria-live="polite" className={`min-w-0 truncate text-[14px] text-soft ${wide && !done && !showUrl ? "sr-only" : ""}${showUrl ? " max-w-full" : ""}`}>
        {done || (showUrl ? url.replace(/^https?:\/\//, "") : "")}
      </span>
    </div>
  );
}

/** Make a one-use code to sign in on another phone. */
export function CodeMaker() {
  const [state, action, pending] = useActionState<CodeState>(makeCode, { error: "" });
  return (
    <form action={action}>
      {state.code ? (
        <div>
          <p className="num rise text-[40px] font-black tracking-[0.12em] text-volt">{state.code}</p>
          <p className="text-[14px] text-soft">Enter it on your other phone, under You.</p>
          <p className="text-[14px] text-soft">Works once, for 15 minutes. Signs this phone out.</p>
        </div>
      ) : (
        <button className={`w-full ${secondary}`} disabled={pending}>
          {pending ? "Making a code" : "Make a code"}
        </button>
      )}
      <Problem text={state.error} />
    </form>
  );
}

/** Spend a code made on another phone. */
export function CodeForm() {
  const [state, action, pending] = useActionState(useCode, { error: "" });
  return (
    <form action={action}>
      <label className="block text-[14px] font-semibold" htmlFor="move-code">
        Code from your other phone
      </label>
      <div className="mt-1 flex gap-2">
        <input id="move-code" name="code" required minLength={8} maxLength={9} autoComplete="one-time-code" className={`${field} num`} />
        <button className={`${secondary} shrink-0`} disabled={pending}>
          {pending ? "Signing in" : "Sign in"}
        </button>
      </div>
      <Problem text={state.error} />
    </form>
  );
}

type Proof = { leaf: string; path: { hash: string; left: boolean }[]; root: string | null; sealed: string; transaction: string | null };

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));

/** Re-does the seal arithmetic in this browser: the squad hashes to its fingerprint, and the fingerprint leads to the root. */
export function ProofCheck({ squadId, explorer }: { squadId: string; explorer: string | null }) {
  const [result, setResult] = useState<{ ok: boolean; text: string; leaf?: string; root?: string; steps?: number } | null>(null);
  async function check() {
    try {
      const p = (await fetch(`/api/squads/${squadId}/proof`).then((r) => r.json())) as Proof;
      const sha = (data: Uint8Array) => crypto.subtle.digest("SHA-256", new Uint8Array(data));
      const leaf = hex(await sha(new TextEncoder().encode(p.sealed)));
      let node = bytes(leaf);
      for (const step of p.path) {
        const other = bytes(step.hash);
        node = new Uint8Array(await sha(new Uint8Array(step.left ? [...other, ...node] : [...node, ...other])));
      }
      const ok = leaf === p.leaf && hex(node.buffer) === p.root;
      setResult(ok ? { ok, text: "Your squad is in the sealed set.", leaf, root: p.root!, steps: p.path.length } : { ok, text: "This squad does not match the sealed set." });
    } catch {
      setResult({ ok: false, text: "Could not check here. Check the proof below by hand." });
    }
  }
  const mark = (
    <span aria-hidden="true" className="relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full bg-up text-ink">
      <Icon name="check" size={14} />
    </span>
  );
  const line = <span aria-hidden="true" className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-line" />;
  return (
    <div>
      <button type="button" onClick={check} className={`${secondary} gap-2`}>
        <Icon name="seal" size={19} />
        Check my squad
      </button>
      {result && (
        <p aria-live="polite" className="mt-3 text-[15px] font-semibold">
          {result.ok ? "Matches. " : "Does not match. "}
          <span className="font-normal">{result.text}</span>
        </p>
      )}
      {/* The check, drawn as the path it took: your squad, up the tree to the week's root, and the root on Solana. */}
      {result?.ok && result.leaf && result.root && (
        <ol className="mt-3">
          <li className="relative flex gap-3 pb-4">
            {line}
            {mark}
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">Your squad</span>
              <span className="mono block truncate text-[13px] text-soft">fingerprint {result.leaf.slice(0, 10)}…{result.leaf.slice(-6)}</span>
            </span>
          </li>
          <li className="relative flex gap-3 pb-4">
            {line}
            {mark}
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">The week&apos;s root</span>
              <span className="mono block truncate text-[13px] text-soft">
                {result.steps === 0 ? "the only squad" : `${result.steps} ${result.steps === 1 ? "step" : "steps"} up the tree`} · {result.root.slice(0, 10)}…{result.root.slice(-6)}
              </span>
            </span>
          </li>
          <li className="relative flex gap-3">
            {mark}
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">On Solana</span>
              {explorer ? (
                <a className="inline-flex min-h-11 items-center gap-1.5 text-[13px] text-soft underline underline-offset-4 hover:text-chalk" href={explorer} rel="noreferrer" target="_blank">
                  The transaction that carries this root
                  <Icon name="external" size={15} />
                </a>
              ) : (
                <span className="block text-[13px] text-soft">Being sent</span>
              )}
            </span>
          </li>
        </ol>
      )}
      <p className="mt-2 text-[14px]">
        <a className="underline underline-offset-4" href={`/api/squads/${squadId}/proof`}>
          The proof
        </a>
        {explorer && !result?.ok && (
          <>
            {" · "}
            <a className="underline underline-offset-4" href={explorer} rel="noreferrer" target="_blank">
              The root on Solana
            </a>
          </>
        )}
      </p>
    </div>
  );
}
