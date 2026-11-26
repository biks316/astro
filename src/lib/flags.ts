/**
 * Turns a two-letter country code into its flag emoji, using regional indicator symbols.
 * "US" becomes the US flag, and "EU" becomes the EU flag. Returns '' for anything else.
 */
export function flagEmoji(code: string): string {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '';
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
