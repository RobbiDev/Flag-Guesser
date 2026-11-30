// the shadow side: agencies, spy networks, moles, plots

import type { InitContext } from "../../core";
import { charactersApi, type Character } from "../characters";

export type AgencyId = "fbi" | "oss" | "cia";

export interface Agency {
  id: AgencyId;
  name: string;
  founded: boolean;
  director: Character;
  budget: number; // millions per year
  capability: number; // 0 to 1
  oversight: number; // 0 to 1: how closely congress and you watch it
  files: number; // dirt the director has on people, including you
}

export interface Network {
  country: string;
  strength: number; // 0 to 1
  building: boolean;
  exposure: number; // risk building up, 0 to 1
}

export interface Mole {
  id: string;
  country: string; // who they work for
  agency: AgencyId;
  since: number;
  found: boolean;
}

export interface Plot {
  id: string;
  stage: number; // 1 grumbling, 2 a leak, 3 a coup scare
  leader: string;
  grievance: string;
  startDay: number;
  nextDay: number;
}

export interface IntelState {
  agencies: Record<AgencyId, Agency>;
  networks: Record<string, Network>;
  moles: Mole[];
  plots: Plot[];
  surveillance: boolean;
  ossOfferedDay: number;
  log: Array<{ day: number; text: string }>;
  nextId: number;
}

export function initIntelState({ rng }: InitContext): IntelState {
  const hoover: Character = { id: "hoover", name: "J. Edgar Hoover", age: 41, skill: 8, loyalty: 0.5, ambition: 0.9, ideology: 0.6, traits: ["keeps files"], real: true, health: 0.9 };
  return {
    agencies: {
      fbi: { id: "fbi", name: "FBI", founded: true, director: hoover, budget: 6, capability: 0.35, oversight: 0.3, files: 0.2 },
      oss: { id: "oss", name: "OSS", founded: false, director: charactersApi.generate(rng, "oss_director", { ageMin: 50, ageMax: 60 }), budget: 0, capability: 0, oversight: 0.5, files: 0 },
      cia: { id: "cia", name: "CIA", founded: false, director: charactersApi.generate(rng, "cia_director", { ageMin: 50, ageMax: 60 }), budget: 0, capability: 0, oversight: 0.5, files: 0 },
    },
    networks: {},
    moles: [],
    plots: [],
    surveillance: false,
    ossOfferedDay: -9999,
    log: [],
    nextId: 1,
  };
}
