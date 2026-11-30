// the news companies of the modern era. all made up. each has its own look and its own idea of
// what matters, so the same day reads differently depending on who you read.
// later: foreign outlets (how the world reports on us) and real slant in the wording.

export type StoryKind = "event" | "congress" | "court" | "politics" | "economy" | "world" | "poll";

export interface Outlet {
  id: string;
  name: string;
  short: string; // the logo mark
  tagline: string;
  country: "USA";
  color: string; // brand color
  dark: boolean; // a dark site or a light one
  nav: string[];
  // how much this outlet cares about each kind of story (1 = normal)
  slant: Partial<Record<StoryKind, number>>;
}

export const OUTLETS: Outlet[] = [
  { id: "meridian", name: "Meridian News", short: "MN", tagline: "The whole story, around the clock", country: "USA", color: "#c8102e", dark: false,
    nav: ["U.S.", "World", "Politics", "Business", "Opinion", "Live TV"], slant: { world: 1.3, event: 1.1 } },
  { id: "liberty", name: "Liberty Daily", short: "LD", tagline: "Freedom, markets, the Constitution", country: "USA", color: "#1d3d7a", dark: false,
    nav: ["Politics", "Markets", "Courts", "Security", "Opinion"], slant: { economy: 1.6, court: 1.4, congress: 1.2, poll: 0.7 } },
  { id: "capitol", name: "Capitol Signal", short: "CS", tagline: "Power, explained", country: "USA", color: "#0f8a6a", dark: true,
    nav: ["The White House", "Congress", "Polls", "Policy", "Newsletters"], slant: { congress: 1.6, poll: 1.8, politics: 1.4, world: 0.7 } },
  { id: "heartland", name: "Heartland Herald", short: "HH", tagline: "News from the rest of the country", country: "USA", color: "#b8641c", dark: false,
    nav: ["Local", "Jobs", "Farm", "Faith", "Sports"], slant: { event: 1.5, economy: 1.3, world: 0.5, court: 0.8 } },
];

export function outletById(id: string | null | undefined): Outlet {
  return OUTLETS.find((o) => o.id === id) ?? OUTLETS[0];
}
