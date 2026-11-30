// the administration on jan 1, 1936. real people, day one only. // verify
// skill, loyalty, ambition and ideology are game judgments, not history.

import { BASE_SPENDING } from "../../modules/economy";

export const executive1936 = {
  party: "D",
  firstTermYear: 1933,
  capital: 60,
  president: { name: "Franklin D. Roosevelt", age: 53, skill: 9, ideology: -0.5 },
  vicePresident: { name: "John Nance Garner", age: 67, skill: 6, ideology: 0.3 },
};

const s = (name: string, age: number, skill: number, loyalty: number, ambition: number, ideology: number, traits: string[] = [], health = 0.8) => ({
  name, age, skill, loyalty, ambition, ideology, traits, health,
});

export const departments1936 = {
  secretaries: {
    state: s("Cordell Hull", 64, 7, 0.75, 0.4, 0.1, ["free trader"]),
    treasury: s("Henry Morgenthau Jr.", 44, 7, 0.9, 0.3, 0, ["budget hawk"]),
    war: s("George Dern", 63, 5, 0.7, 0.2, -0.1, [], 0.35),
    justice: s("Homer Cummings", 65, 6, 0.8, 0.3, -0.1),
    post_office: s("James Farley", 47, 8, 0.7, 0.8, 0.1, ["party boss"]),
    navy: s("Claude Swanson", 73, 4, 0.8, 0.1, 0.2, [], 0.4),
    interior: s("Harold Ickes", 61, 8, 0.65, 0.5, -0.6, ["curmudgeon", "honest"]),
    agriculture: s("Henry A. Wallace", 47, 8, 0.8, 0.6, -0.6, ["idealist"]),
    commerce: s("Daniel Roper", 68, 4, 0.7, 0.2, 0.2),
    labor: s("Frances Perkins", 55, 8, 0.9, 0.2, -0.6, ["first woman in the cabinet"]),
  },
  priorities: {
    state: ["trade_deals", "good_neighbor"],
    treasury: ["balance_budget", "stabilize_dollar"],
    war: ["army_engineers", "modernize"],
    navy: ["shipbuilding", "pacific_fleet"],
    justice: ["organized_crime", "antitrust"],
    post_office: ["patronage", "airmail"],
    interior: ["pwa", "parks"],
    agriculture: ["dust_bowl", "crop_prices"],
    commerce: ["business_confidence", "exports"],
    labor: ["mediate_strikes", "job_placement"],
  },
  baseBudgets: BASE_SPENDING,
};

// the supreme court on jan 1, 1936. philosophy is a game judgment:
// +1 is the "four horsemen" view of limited federal power. // verify
export const courts1936 = {
  justices: [
    { name: "Charles Evans Hughes", age: 73, philosophy: 0.15, health: 0.75, appointedYear: 1930, chief: true },
    { name: "Willis Van Devanter", age: 76, philosophy: 0.9, health: 0.6, appointedYear: 1911 },
    { name: "James McReynolds", age: 73, philosophy: 0.95, health: 0.7, appointedYear: 1914 },
    { name: "Louis Brandeis", age: 79, philosophy: -0.75, health: 0.6, appointedYear: 1916 },
    { name: "George Sutherland", age: 73, philosophy: 0.9, health: 0.65, appointedYear: 1922 },
    { name: "Pierce Butler", age: 69, philosophy: 0.9, health: 0.7, appointedYear: 1923 },
    { name: "Harlan F. Stone", age: 63, philosophy: -0.55, health: 0.8, appointedYear: 1925 },
    { name: "Owen Roberts", age: 60, philosophy: 0.35, health: 0.85, appointedYear: 1930 },
    { name: "Benjamin Cardozo", age: 65, philosophy: -0.8, health: 0.55, appointedYear: 1932 },
  ],
  // real 1936 to 1937 rulings on laws we model. in historical mode these land on their real dates,
  // with the real split. strikeVotes is how many of the nine voted to strike the law down.
  // butler was 6 to 3 (not 5 to 4), jones and laughlin 5 to 4, helvering v. davis 7 to 2.
  historicalCases: [
    { name: "United States v. Butler", lawId: "farm_subsidies", revertTo: "none", date: { year: 1936, month: 1, day: 6 }, outcome: "strike", strikeVotes: 6 },
    { name: "NLRB v. Jones and Laughlin Steel", lawId: "union_rights", revertTo: "restricted", date: { year: 1937, month: 4, day: 12 }, outcome: "uphold", strikeVotes: 4 },
    { name: "Helvering v. Davis", lawId: "social_security", revertTo: "none", date: { year: 1937, month: 5, day: 24 }, outcome: "uphold", strikeVotes: 2 },
  ],
};
