// diplomacy: every country, how it feels about us, treaties, wars, crises, trips

import type { GameModule } from "../../core";
import { diplomacyApi } from "./api";
import { handleDiplomacyOrder } from "./orders";
import { initDiplomacyState, type DiplomacyState } from "./state";
import { onDiplomacyEvent, tickDiplomacy } from "./tick";

export const diplomacyModule: GameModule<DiplomacyState> = {
  id: "diplomacy",
  dependsOn: ["clock", "departments", "executive", "policy", "tech"],
  initState: initDiplomacyState,
  handleOrder: handleDiplomacyOrder,
  tick: tickDiplomacy,
  onEvent: onDiplomacyEvent,
};

export { diplomacyApi };
export type { DiplomacyState, Country, Relation, Treaty, War, Crisis, Trip, Government, Personality, Alliance, Requirements, RequirementKind, MemberRecord, Level } from "./state";
export type { ComplianceRow, ComplianceCell } from "./api";
export type { JoinAnswer, LeaderAction } from "./alliances";
