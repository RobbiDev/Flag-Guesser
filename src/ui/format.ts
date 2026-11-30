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
