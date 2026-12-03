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
        Have a league code?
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
    ["h2h", "Head to head", "A different opponent each week. 3 points for a win, 1 for a draw."],
    ["survivor", "Survivor", "Your captain must finish in the top half of its list, and never the same pick twice. Nobody can join after the first deadline."],
  ];
  return (
    <form action={action}>
      <label className="block">
        <span className="block text-[14px] font-semibold">League name</span>
        <input name="name" required minLength={2} maxLength={30} className={`mt-1 ${field}`} placeholder="Yaba boys" />
      </label>

      <fieldset className="mt-5">
        <legend className="text-[14px] font-semibold">How it is won</legend>
        {formats.map(([value, title, text]) => (
          <label key={value} className="flex min-h-14 items-start gap-3 border-t border-line py-3 first-of-type:border-t-0">
            <input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} className="mt-1 size-5 accent-volt" />
            <span>
              <span className="block text-[16px] font-bold">{title}</span>
              <span className="block text-[14px] text-soft">{text}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {format === "survivor" && (
        <label className="mt-2 flex items-center justify-between gap-3 border-t border-line py-3">
          <span className="text-[16px] font-semibold">Lives</span>
          <select name="lives" defaultValue="2" className="h-12 rounded-[12px] border border-edge bg-night px-3 text-[16px] text-chalk">
            <option value="1">1, out at the first miss</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </select>
        </label>
      )}

      <details className="mt-2 border-t border-line py-3">
        <summary className="min-h-11 cursor-pointer text-[16px] font-semibold">More rules</summary>
        <label className="mt-3 block">
          <span className="block text-[14px] font-semibold">Captain</span>
          <select name="captain" defaultValue="double" className={`mt-1 ${field}`}>
            <option value="double">Scores double</option>
            <option value="confidence">Rank all five, ×5 down to ×1</option>
            <option value="none">No captain</option>
          </select>
        </label>
        <label className="mt-3 block">
          <span className="block text-[14px] font-semibold">Vice-captain</span>
          <select name="vice" defaultValue="fallback" className={`mt-1 ${field}`}>
            <option value="fallback">Takes over if the captain&apos;s pick has no price</option>
            <option value="half">Also scores ×1.5</option>
            <option value="off">Off</option>
          </select>
        </label>
        <label className="mt-3 flex min-h-12 items-center gap-3">
          <input type="checkbox" name="chips" defaultChecked className="size-5 accent-volt" />
          <span className="text-[16px]">Chips count (triple captain, shield)</span>
        </label>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name="differential" className="size-5 accent-volt" />
          <span className="text-[16px]">+2 for a pick that scores 8 or more and few others chose</span>
        </label>
        {format === "h2h" && (
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" name="median" defaultChecked className="size-5 accent-volt" />
            <span className="text-[16px]">Everyone also plays the league&apos;s middle score each week</span>
          </label>
        )}
      </details>
      {format !== "h2h" && <input type="hidden" name="median" value="on" />}

      <Problem text={state.error} />
      <button className={`mt-5 ${primary}`} disabled={pending}>
        {pending ? "Starting" : "Start the league"}
      </button>
    </form>
  );
}

/** The invite link, with the phone's share sheet where there is one. */
export function InviteLink({ url, name }: { url: string; name: string }) {
  return <ShareButton url={url} title={name} text={`Join ${name} on longball`} label="Invite friends" showUrl />;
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
      <span aria-live="polite" className={`min-w-0 truncate text-[14px] text-soft ${wide && !done ? "sr-only" : ""}`}>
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
          <p className="text-[14px] text-soft">On your other phone, open longball, go to Your profile and enter it. It works once, within 15 minutes, and signs this phone out.</p>
        </div>
      ) : (
        <button className={secondary} disabled={pending}>
          {pending ? "Making a code" : "Move to another phone"}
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
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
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
      setResult({ ok, text: ok ? `Your squad is in the sealed set. Root ${p.root!.slice(0, 12)}…` : "This squad does not match the sealed set." });
    } catch {
      setResult({ ok: false, text: "Could not check here. Open the proof below and check it by hand." });
    }
  }
  return (
    <div>
      <button type="button" onClick={check} className={`${secondary} gap-2`}>
        <Icon name="seal" size={19} />
        Check my squad
      </button>
      {result && (
        <p aria-live="polite" className="mt-2 text-[15px] font-semibold">
          {result.ok ? "Matches. " : "Does not match. "}
          <span className="font-normal">{result.text}</span>
        </p>
      )}
      <p className="mt-2 text-[14px]">
        <a className="underline underline-offset-4" href={`/api/squads/${squadId}/proof`}>
          The proof
        </a>
        {explorer && (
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
