// Coingecko's credit, in the wording and with the link its attribution guide asks for
// (brand.coingecko.com/resources/attribution-guide). One wording for prices and onchain data alike.
export const ATTRIBUTION = "Powered by Coingecko API";
export const ATTRIBUTION_URL = "https://www.coingecko.com/en/api?utm_source=circe&utm_medium=referral";

// Where the game lives. Preview cards need full addresses for their images, and a crawler cannot be asked which host it used.
export const SITE = "https://circe.timidan.xyz";

// The address on the terms, the privacy policy and the dApp Store listing. ponytail: set by the owner before deploy.
export const CONTACT = process.env.CIRCE_CONTACT_EMAIL ?? "";

// The brand colours for places CSS cannot reach, such as the share image. Keep them equal to the tokens in globals.css.
export const BRAND = {
  night: "#000000",
  pitch: "#0f0f0f",
  line: "#222222",
  chalk: "#ffffff",
  soft: "#9b9b9b",
  accent: "#a97bff",
  up: "#35d98a",
  down: "#ff6b6b",
};
