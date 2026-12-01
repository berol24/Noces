export const GUEST_NAME_MAX = 80;
export const GUEST_MESSAGE_MAX = 4000;

export function characterCount(length: number, max: number, lang: "fr" | "en" = "fr") {
  return `${length} / ${max} ${lang === "fr" ? "caractères" : "characters"}`;
}
