import { readSlice, type GameState } from "../../core";
import { SPECIAL_BILLS } from "./data/specialBills";
import { committeesFor } from "./bills";
import type { Bill, Chamber, CongressState } from "./state";
import { memberSupport, TRADE_INFO, whipCount } from "./votes";
import { draftCost, RIDER_COST } from "./orders";

function slice(game: GameState) {
  return readSlice<CongressState>(game, "congress");
}

export const congressApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getMembers(game: GameState, chamber?: Chamber) {
    const c = slice(game);
    if (!c) return [];
    return c.order.map((id) => c.members[id]).filter((m) => !chamber || m.chamber === chamber);
  },
  getMember: (game: GameState, id: string) => slice(game)?.members[id],
  getSeatCounts(game: GameState, chamber: Chamber): Record<string, number> {
    const counts: Record<string, number> = { D: 0, R: 0, P: 0, FL: 0 };
    for (const m of congressApi.getMembers(game, chamber)) counts[m.party] += 1;
    return counts;
  },
  getBills: (game: GameState) => slice(game)?.bills ?? [],
  getBill: (game: GameState, id: string) => slice(game)?.bills.find((b) => b.id === id),
  getBillsOnDesk: (game: GameState) => (slice(game)?.bills ?? []).filter((b) => b.status === "desk"),
  getConfirmations: (game: GameState) => slice(game)?.confirmations ?? [],
  getCommittees: (game: GameState) => slice(game)?.committees ?? [],
  committeesFor(game: GameState, bill: Bill, chamber: Chamber) {
    const c = slice(game);
    return c ? committeesFor(c, bill, chamber) : [];
  },
  whipCount(game: GameState, bill: Bill, chamber: Chamber) {
    const c = slice(game);
    return c ? whipCount(game, c, bill, chamber) : { yes: 0, no: 0, undecided: 0, total: 0, members: [] };
  },
  memberSupport(game: GameState, memberId: string, bill: Bill) {
    const c = slice(game);
    const m = c?.members[memberId];
    return c && m ? memberSupport(game, c, m, bill) : { value: 0.5, parts: [] };
  },
  getLeader: (game: GameState, role: string) => congressApi.getMembers(game).find((m) => m.role === role),
  getCongressNumber: (game: GameState) => slice(game)?.congressNumber ?? 74,
  specialBills: SPECIAL_BILLS,
  tradeInfo: TRADE_INFO,
  draftCost,
  riderCost: RIDER_COST,
};
