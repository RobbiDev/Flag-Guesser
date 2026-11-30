// number formatting for the ui

export function pct(value: number | undefined, places = 1): string {
  if (value === undefined || Number.isNaN(value)) return "--";
  return `${(value * 100).toFixed(places)}%`;
}

export function signed(value: number, places = 1): string {
  const text = value.toFixed(places);
  return value > 0 ? `+${text}` : text;
}

// money is stored in millions of dollars
export function money(millions: number | undefined): string {
  if (millions === undefined || Number.isNaN(millions)) return "--";
  const negative = millions < 0;
  const abs = Math.abs(millions);
  const text = abs >= 1000 ? `$${(abs / 1000).toFixed(2)}B` : `$${abs.toFixed(0)}M`;
  return negative ? `-${text}` : text;
}

export function people(count: number | undefined): string {
  if (count === undefined) return "--";
  if (count >= 1e6) return `${(count / 1e6).toFixed(2)}M`;
  if (count >= 1e3) return `${(count / 1e3).toFixed(0)}K`;
  return `${Math.round(count)}`;
}

export function num(value: number | undefined, places = 0): string {
  if (value === undefined || Number.isNaN(value)) return "--";
  return value.toFixed(places);
}

export function toneClass(value: number, goodAbove: number, badBelow: number): string {
  if (value >= goodAbove) return "good";
  if (value <= badBelow) return "bad";
  return "";
}

// "MACHINE GUNS IN THE STREETS OF BOSTON" -> "Machine Guns in the Streets of Boston".
// headline case keeps names capitalized, which sentence case would lose.
const SMALL = new Set(["a", "an", "the", "of", "in", "on", "at", "to", "for", "and", "or", "but", "by", "as", "from", "with", "into", "over", "vs", "v."]);
export function headlineCase(text: string): string {
  return text.toLowerCase().split(" ").map((word, i) => {
    if (i > 0 && SMALL.has(word)) return word;
    // keep initials and acronyms that came in as short all-caps words (FBI, U.S., WPA)
    const original = text.split(" ")[i] ?? word;
    if (/^[A-Z.]{2,4}$/.test(original) && /^(U\.S\.|FBI|WPA|CCC|TVA|NRA|AAA|FDIC|NLRB|CIO|AFL|GOP|OSS|USSR|UK|US)$/.test(original)) return original;
    return word.replace(/^([("']?)(\p{L})/u, (_, lead: string, ch: string) => lead + ch.toUpperCase()).replace(/-(\p{L})/gu, (_, ch: string) => `-${ch.toUpperCase()}`);
  }).join(" ");
}
