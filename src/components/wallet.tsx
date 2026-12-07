"use client";

import { SolanaSignIn, SolanaSignMessage, type SolanaSignInFeature, type SolanaSignMessageFeature } from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import { StandardConnect, type StandardConnectFeature } from "@wallet-standard/features";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type WalletStep, phantomClaim, phantomLink, walletChallenge, walletFinish, walletSignIn, walletSignedIn } from "@/app/actions";
import { SolanaMark, button } from "@/components/ui";
import { Icon } from "@/components/icons";

// Sign in with Solana through any Wallet Standard wallet (Phantom, Solflare, Backpack and the rest).
// The wallet connects, signs one message, and that is all: no transaction, no fee, and the keys stay in the wallet.

const usable = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && StandardConnect in w.features && SolanaSignMessage in w.features;

// Android Chrome has no wallet extensions; Solana's Mobile Wallet Adapter reaches the wallet app on the phone instead
// (Phantom, Solflare, Seed Vault). It is loaded on the first tap of "Connect wallet", and only on Android.
// It signs in on one trip to the app (connect and sign in one approval): a second trip to sign failed on a real phone.
const PHONE_WALLET = "Mobile Wallet Adapter";
const android = () => /android/i.test(navigator.userAgent);
let phoneWallet: Promise<void> | null = null;
function addPhoneWallet() {
  if (phoneWallet || !android()) return;
  phoneWallet = import("@solana-mobile/wallet-standard-mobile").then((m) =>
    m.registerMwa({
      appIdentity: { name: "circe", uri: location.origin, icon: "icon.svg" },
      chains: ["solana:mainnet"],
      // Nothing kept between visits: with a kept authorization the adapter hands back the old connection, unsigned.
      authorizationCache: { get: async () => undefined, set: async () => {}, clear: async () => {} },
      chainSelector: m.createDefaultChainSelector(),
      // Our own sheet says what went wrong, so the package's built-in error screen is switched off.
      onWalletNotFound: async () => {},
    }),
  );
}
const nameOf = (w: Wallet) => (w.name === PHONE_WALLET ? "your wallet app" : w.name);
// In-app browsers (WhatsApp, Telegram, X, Instagram, Facebook) cannot open a wallet app.
export const inAppBrowser = () => /; wv\)|WhatsApp|Telegram|FBAN|FBAV|Instagram|Twitter/i.test(navigator.userAgent);
// Any phone browser can sign in through the Phantom app by link (Safari and every iPhone browser have no wallet inside).
// Not from in-app browsers: Phantom returns to the phone's default browser, never to them.
const phantomByLink = (wallets: Wallet[]) =>
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && !inAppBrowser() && !wallets.some((w) => w.name === "Phantom");

/** The Solana wallets this browser has, kept current as extensions register. */
function useWallets() {
  // Read once on the client; the list is only shown in the sheet, which opens after a tap, so it never meets the server render.
  const [wallets, setWallets] = useState<Wallet[]>(() => (typeof window === "undefined" ? [] : getWallets().get().filter(usable)));
  useEffect(() => {
    const api = getWallets();
    const update = () => setWallets(api.get().filter(usable));
    const offRegister = api.on("register", update);
    const offUnregister = api.on("unregister", update);
    return () => {
      offRegister();
      offUnregister();
    };
  }, []);
  return wallets;
}

type Step = { kind: "choose" } | { kind: "connect" | "sign" | "check"; wallet: string } | { kind: "done"; text: string; pick?: boolean } | { kind: "error"; text: string; detail?: string; newcomer?: boolean };

const rejected = (e: unknown) => /reject|denied|cancel|closed|declin/i.test(e instanceof Error ? e.message : String(e));
// The phone wallet's error when no app on the phone answers: "Found no installed wallet that supports the mobile wallet protocol."
const noWalletApp = (e: unknown) =>
  (e as { code?: string } | null)?.code === "ERROR_WALLET_NOT_FOUND" || /no installed wallet/i.test(e instanceof Error ? e.message : "");
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const outcome = (result: WalletStep): Step =>
  result.done === "ready"
    ? { kind: "done", text: "Wallet connected. Pick your five and it becomes your login.", pick: true }
    : result.done
      ? { kind: "done", text: result.done === "linked" ? `Wallet linked to ${result.nickname}.` : `Signed in as ${result.nickname}.` }
      : { kind: "error", text: result.error, newcomer: result.newcomer };

/**
 * Call circe once the page is back in front. The phone wallet can hand its answer back while the browser is still
 * behind the wallet app, where a request fails ("Failed to fetch"). A network failure is tried twice more.
 */
async function whenBack<T>(call: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    while (document.visibilityState !== "visible") await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
    try {
      return await call();
    } catch (e) {
      if (tries === 3 || !(e instanceof TypeError)) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

/** Phantom's and Solflare's links that open this page inside their app, for a phone with no wallet in its browser. */
function openIn(page: string) {
  const ref = encodeURIComponent(new URL(page).origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${encodeURIComponent(page)}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${encodeURIComponent(page)}?ref=${ref}` },
  ];
}

export function WalletConnect({ label = "Connect wallet", compact }: { label?: string; compact?: boolean }) {
  const wallets = useWallets();
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  // Phantom's link: null while it is made, false if it could not be (the row is then left out).
  const [phantom, setPhantom] = useState<string | null | false>(null);
  // What the phone wallet writes its sign-in message from, fetched when the sheet opens: undefined while it comes, null if it could not.
  const [signIn, setSignIn] = useState<Awaited<ReturnType<typeof walletSignIn>> | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = step != null;
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  // Phantom may finish in the phone's default browser instead of this one. Each time this page is back in front,
  // take over a sign-in Phantom finished elsewhere.
  const [phantomOut, setPhantomOut] = useState(false);
  useEffect(() => {
    if (!phantomOut) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      phantomClaim().then((result) => {
        if (!result) return;
        setPhantomOut(false);
        setStep(outcome(result));
        if (result.done) router.refresh();
      }, () => {});
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [phantomOut, router]);

  function close() {
    setStep(null);
  }

  /** Open the list. What a phone needs is fetched now: it opens another app only from a tap, with nothing to wait for. */
  function choose() {
    addPhoneWallet();
    setStep({ kind: "choose" });
    setPhantom(null);
    if (phantomByLink(wallets)) phantomLink(location.pathname).then((url) => setPhantom(url ?? false), () => setPhantom(false));
    setSignIn(undefined);
    if (android()) walletSignIn().then(setSignIn, () => setSignIn(null));
  }

  function fail(wallet: Wallet, e: unknown) {
    setStep({
      kind: "error",
      text: noWalletApp(e)
        ? "No wallet app on this phone answered. Install Phantom or Solflare, then try again."
        : rejected(e) ? `You closed the request in ${nameOf(wallet)}. Nothing was signed.` : "The wallet stopped before signing. Try again.",
      // The wallet's own words, so a failure on someone's phone can be told apart from the others.
      detail: (e instanceof Error ? e.message : String(e)).slice(0, 160),
    });
  }

  // Only read once the sheet is open, so the server render never touches `navigator`.
  const byLink = step?.kind === "choose" && phantom !== false && phantomByLink(wallets);

  async function use(wallet: Wallet) {
    try {
      setStep({ kind: "connect", wallet: nameOf(wallet) });
      if (wallet.name === PHONE_WALLET) {
        if (!signIn) return setStep({ kind: "error", text: "The sign-in could not be prepared. Try again." });
        const [out] = await (wallet.features[SolanaSignIn] as SolanaSignInFeature[typeof SolanaSignIn]).signIn(signIn);
        setStep({ kind: "check", wallet: nameOf(wallet) });
        return finished(await whenBack(() => walletSignedIn(out.account.address, base64(out.signedMessage), base64(out.signature))));
      }
      const { accounts } = await (wallet.features[StandardConnect] as StandardConnectFeature[typeof StandardConnect]).connect();
      const account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
      if (!account) throw new Error("The wallet shared no account.");
      const asked = await walletChallenge(account.address);
      if (!asked.message) return setStep({ kind: "error", text: asked.error });
      setStep({ kind: "sign", wallet: nameOf(wallet) });
      const [signed] = await (wallet.features[SolanaSignMessage] as SolanaSignMessageFeature[typeof SolanaSignMessage]).signMessage({
        account,
        message: new TextEncoder().encode(asked.message),
      });
      setStep({ kind: "check", wallet: nameOf(wallet) });
      finished(await walletFinish(account.address, base64(signed.signature)));
    } catch (e) {
      fail(wallet, e);
    }
  }

  function finished(result: WalletStep) {
    setStep(outcome(result));
    if (result.done) router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={choose}
        className={
          compact ? "flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 text-[15px] font-semibold active:scale-[0.96]" : `w-full gap-2 ${button.secondary}`
        }
      >
        <SolanaMark size={16} />
        {label}
      </button>

      {/* A native modal dialog: it takes focus, closes on Escape, keeps the page behind out of reach and gives focus back. */}
      <dialog
        ref={dialog}
        aria-labelledby="wallet-title"
        onCancel={(e) => {
          e.preventDefault();
          if (step?.kind !== "check") close();
        }}
        onClick={(e) => e.target === e.currentTarget && step?.kind !== "check" && close()}
        className="m-0 mx-auto mt-auto max-h-none w-full max-w-md bg-transparent p-0 text-chalk backdrop:bg-night/80 sm:my-auto"
      >
        {step && (
          <div className="rise w-full rounded-t-[28px] bg-pitch p-5 pb-8 sm:rounded-[28px] sm:pb-5">
            <div className="flex items-center justify-between">
              <h2 id="wallet-title" className="text-[20px] font-bold">
                {step.kind === "choose" ? "Choose a wallet" : step.kind === "done" ? "Done" : step.kind === "error" ? "Wallet" : "In your wallet"}
              </h2>
              {step.kind !== "check" && (
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close"
                  className="flex size-10 items-center justify-center rounded-full border border-line"
                >
                  <Icon name="close" size={18} />
                </button>
              )}
            </div>

            {step.kind === "choose" && (
              <>
                <p className="mt-1 text-[14px] text-soft">Sign one message to prove the wallet is yours. It is free and sends no transaction.</p>
                {wallets.length || byLink ? (
                  <ul className="mt-4 space-y-2">
                    {wallets.map((w) => (
                      <li key={w.name}>
                        <button
                          type="button"
                          onClick={() => use(w)}
                          // The phone wallet waits for its sign-in fields, so the tap can go straight to the app.
                          disabled={w.name === PHONE_WALLET && signIn === undefined}
                          className="flex min-h-14 w-full items-center gap-3 rounded-[14px] border border-line bg-night px-4 text-left hover:border-volt"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- the wallet's own icon, a data URI it supplies */}
                          <img src={w.icon} alt="" width={32} height={32} className="size-8 rounded-[8px]" />
                          <span className="flex-1 text-[16px] font-bold">{w.name === PHONE_WALLET ? "Wallet app on this phone" : w.name}</span>
                          <span className="text-[13px] text-soft">
                            {w.name !== PHONE_WALLET ? "Detected" : signIn === undefined ? "Preparing" : "Phantom, Solflare"}
                          </span>
                        </button>
                      </li>
                    ))}
                    {byLink && (
                      <li>
                        <a
                          href={phantom || undefined}
                          aria-disabled={!phantom}
                          onClick={() => setPhantomOut(true)}
                          className="flex min-h-14 w-full items-center gap-3 rounded-[14px] border border-line bg-night px-4 text-left hover:border-volt"
                        >
                          <span className="flex-1 text-[16px] font-bold">Phantom</span>
                          <span className="text-[13px] text-soft">{phantom ? "Opens the app" : "Preparing"}</span>
                        </a>
                      </li>
                    )}
                  </ul>
                ) : null}
                {!wallets.length && (
                  <div className="mt-4">
                    {inAppBrowser() ? (
                      <>
                        <p className="text-[15px]">This in-app browser cannot reach a wallet.</p>
                        <p className="mt-1 text-[14px] text-soft">Open circe in Chrome, or inside your wallet app:</p>
                      </>
                    ) : byLink ? (
                      <p className="text-[14px] text-soft">Or open circe inside your wallet app:</p>
                    ) : (
                      <>
                        <p className="text-[15px]">No Solana wallet in this browser.</p>
                        <p className="mt-1 text-[14px] text-soft">On a phone, open circe inside your wallet app:</p>
                      </>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {openIn(location.href).map((o) => (
                        <a key={o.name} href={o.href} className={button.secondary}>
                          Open in {o.name}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {(step.kind === "connect" || step.kind === "sign" || step.kind === "check") && (
              <ol className="mt-4 space-y-3" aria-live="polite">
                {(["connect", "sign", "check"] as const).map((k, i) => {
                  const at = ["connect", "sign", "check"].indexOf(step.kind);
                  const state = i < at ? "done" : i === at ? "now" : "next";
                  const text = { connect: `Approve the connection in ${step.wallet}`, sign: `Sign the message in ${step.wallet}`, check: "Checking the signature" }[k];
                  return (
                    <li key={k} className={`flex items-center gap-3 text-[15px] ${state === "next" ? "text-soft" : ""}`}>
                      <span
                        className={`flex size-7 items-center justify-center rounded-full border text-[13px] font-bold ${state === "done" ? "border-up bg-up text-ink" : state === "now" ? "border-volt text-volt" : "border-line"}`}
                      >
                        {state === "done" ? "✓" : i + 1}
                      </span>
                      <span className={state === "now" ? "font-semibold" : ""}>{text}</span>
                      {state === "now" && <span className="text-[13px] text-soft">Waiting</span>}
                    </li>
                  );
                })}
              </ol>
            )}

            {step.kind === "done" && (
              <>
                <p className="mt-2 text-[16px]">{step.text}</p>
                {step.pick ? (
                  <Link href="/pick" onClick={close} className={`mt-4 ${button.primary}`}>
                    Pick your five
                  </Link>
                ) : (
                  <button type="button" onClick={() => setStep(null)} className={`mt-4 ${button.primary}`}>
                    Done
                  </button>
                )}
              </>
            )}
            {step.kind === "error" && (
              <>
                <p role="alert" className="mt-2 rounded-[12px] border border-down/40 bg-down/10 px-3 py-2 text-[15px] font-semibold text-down">
                  {step.text}
                </p>
                {step.detail && <p className="mt-2 text-[13px] break-words text-soft">From the wallet: {step.detail}</p>}
                {step.newcomer ? (
                  <Link href="/pick" onClick={close} className={`mt-4 ${button.primary}`}>
                    Pick your five
                  </Link>
                ) : (
                  <button type="button" onClick={choose} className={`mt-4 ${button.primary}`}>
                    Try again
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

/** Copy a wallet address, with a word to confirm it. */
export function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(address);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line px-3 text-[14px] font-semibold active:scale-[0.96]"
    >
      {/* The copy icon becomes a tick: both stay in place and cross-fade, so the button does not jump. */}
      <span className="relative size-4">
        <span className={`absolute inset-0 transition-[opacity,scale,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${copied ? "scale-25 opacity-0 blur-[4px]" : "opacity-100"}`}>
          <Icon name="copy" size={16} />
        </span>
        <span className={`absolute inset-0 text-up transition-[opacity,scale,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${copied ? "opacity-100" : "scale-25 opacity-0 blur-[4px]"}`}>
          <Icon name="check" size={16} />
        </span>
      </span>
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}
