import { isActive, type ModuleContext, type Order } from "../../core";
import { clockApi } from "../clock";
import { COURTS_EVENTS } from "./events";
import type { CourtsState } from "./state";

export type CourtsOrder = { type: "courts/nominate"; nomineeId: string };

export function handleCourtsOrder(courts: CourtsState, order: Order, ctx: ModuleContext): CourtsState {
  const o = order as CourtsOrder;
  if (o.type !== "courts/nominate" || courts.vacancies <= 0 || courts.pendingNominee) return courts;
  const nominee = courts.nominees.find((n) => n.id === o.nomineeId);
  if (!nominee) return courts;
  if (isActive(ctx.game, "congress")) {
    courts.pendingNominee = nominee.id;
    ctx.emit({ type: "congress/request_confirmation", payload: { kind: "justice", candidateId: nominee.id, name: nominee.name, ideology: nominee.ideology, title: "Associate Justice" } });
  } else {
    courts.justices.push({ ...nominee, philosophy: nominee.ideology, appointedYear: clockApi.getDate(ctx.game).year });
    courts.vacancies -= 1;
    courts.nominees = courts.nominees.filter((n) => n.id !== nominee.id);
    ctx.emit({ type: COURTS_EVENTS.justiceConfirmed, payload: { name: nominee.name } });
  }
  return courts;
}
