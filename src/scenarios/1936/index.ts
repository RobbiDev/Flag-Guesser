// the jan 1, 1936 start. each module reads its own key out of data.
// anything historical here is marked // verify until it's been fact checked.

import type { Scenario } from "../../core";
import geo from "./geo.json";
import theater from "./theater.json";
import hexes from "./hexes.json";
import { STATE_SEEDS } from "./states";
import { courts1936, departments1936, executive1936 } from "./government";
import { congress1936 } from "./congress";
import { CITIES_1936, MAIN_CITY } from "./cities";
import { AI_GOALS_1936, ALIGNMENTS_1936, COUNTRY_SEEDS, TREATIES_1936 } from "./countries";
import { MILITARY_1936 } from "./military";

export const scenario1936: Scenario = {
  id: "1936",
  name: "Before the War",
  startDate: { year: 1936, month: 1, day: 1 },
  data: {
    clock: { mode: "historical" },
    // the 1936 federal books, in millions. // verify
    economy: { treasury: 2200, debt: 33800, gdp: 83000, slump: 0.19, unemployment: 0.169, corporateTaxRate: 0.15, importValue: 2400 },
    // laws on the books on jan 1, 1936. // verify
    policy: {
      levels: {
        income_tax: "moderate", social_security: "enacted", minimum_wage: "none", union_rights: "wagner",
        farm_subsidies: "aaa", tariffs: "reciprocal", neutrality: "arms_embargo", conscription: "none",
        press_freedom: "free", policing: "standard", public_works: "wpa", banking: "strict",
        immigration: "quotas", rural_electrification: "agency", alcohol_tax: "moderate",
      },
    },
    executive: executive1936,
    departments: departments1936,
    congress: congress1936,
    courts: courts1936,
    events: { mainCity: MAIN_CITY },
    diplomacy: { countries: COUNTRY_SEEDS, alignments: ALIGNMENTS_1936, treaties: TREATIES_1936, neighbors: geo.countryNeighbors, centroids: geo.countryCentroids, tension: 28 },
    ai: { goals: AI_GOALS_1936 },
    military: MILITARY_1936,
    cities: { cities: CITIES_1936 },
    // the province graph for the ground war (tools/map/bake-world.mjs)
    theater,
    // the us provinces' hexes on the world grid (tools/map/bake-hexmap.mjs), and the provinces small cities
    // start out holding: washington is too small for a whole hex, so it holds the virginia side to
    // its west and prince george's to its east
    tiles: { hexes, annex: { washington: ["Fauquier", "Prince George's"] } },
    territory: { states: STATE_SEEDS, neighbors: geo.stateNeighbors, centroids: geo.stateCentroids },
  },
};
