// the house and senate: members, committees, bills in flight, confirmations

import type { Character } from "../characters";

export type Chamber = "house" | "senate";
export type CongressParty = "D" | "R" | "P" | "FL";

export interface Member extends Character {
  chamber: Chamber;
  stateId: string;
  party: CongressParty;
  role?: string;
  senateClass?: 1 | 2 | 3;
  grudges: number; // times you leaned on them
  favors: number; // things you've done for them
  firstElected: number;
}

export type TradeKind = "project" | "endorsement" | "appointment" | "pressure";

export type BillStatus =
  | "committee" | "house" | "senate" | "desk" | "signed" | "vetoed" | "override" | "dead";

export interface Bill {
  id: string;
  kind: "law" | "special";
  lawId?: string;
  level?: string; // target level
  fromLevel?: string; // level when drafted
  specialId?: string;
  title: string;
  sponsor: "president" | "congress";
  riders: Array<{ stateId: string; amount: number }>;
  trades: Record<string, TradeKind[]>;
  status: BillStatus;
  stageDay: number; // when the current stage ends
  createdDay: number;
  log: string[];
  houseVote?: { yes: number; no: number };
  senateVote?: { yes: number; no: number; cloture?: { yes: number; needed: number } };
  overrideVote?: { house: number; senate: number };
  dischargeUsed?: boolean;
  // a spending bill for something specific (a dam, a highway): what to do when it passes
  appropriation?: { amount: number; stateId?: string; axis: number; controversy: number; onEnact: Array<{ type: string; payload: Record<string, unknown> }> };
}

export interface Committee {
  id: string;
  name: string;
  chamber: Chamber;
  chairId: string;
  categories: string[];
}

export interface Confirmation {
  id: string;
  kind: string; // "cabinet", "justice"
  name: string;
  title: string;
  ideology: number;
  payload: Record<string, unknown>;
  voteDay: number;
}

export interface CongressState {
  members: Record<string, Member>;
  order: string[];
  committees: Committee[];
  bills: Bill[];
  confirmations: Confirmation[];
  nextId: number;
  congressNumber: number;
  pauseRequestedDay?: number;
}
