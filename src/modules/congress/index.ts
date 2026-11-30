// congress: the house and senate, bills, votes, trades and confirmations

import type { GameModule } from "../../core";
import { congressApi } from "./api";
import { CONGRESS_EVENTS } from "./bills";
import { initCongressState } from "./generate";
import { handleCongressOrder } from "./orders";
import type { CongressState } from "./state";
import { onCongressEvent, tickCongress } from "./tick";

export const congressModule: GameModule<CongressState> = {
  id: "congress",
  dependsOn: ["territory", "executive", "policy", "population", "clock", "regime"],
  initState: initCongressState,
  handleOrder: handleCongressOrder,
  tick: tickCongress,
  onEvent: onCongressEvent,
};

export { congressApi, CONGRESS_EVENTS };
export type { CongressState, Member, Bill, Chamber, TradeKind, CongressParty } from "./state";
export type { Position } from "./votes";
