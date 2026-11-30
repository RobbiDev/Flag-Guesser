import type { ModuleContext, Order } from "../../core";
import { isActive } from "../../core";
import { DEPARTMENTS_BY_ID } from "./data/departments";
import type { DepartmentsState } from "./state";
import { installSecretary, makeCandidates } from "./tick";

export type DepartmentsOrder =
  | { type: "departments/set_priorities"; deptId: string; priorities: string[] }
  | { type: "departments/fire"; deptId: string }
  | { type: "departments/nominate"; deptId: string; candidateId: string };

export function handleDepartmentsOrder(state: DepartmentsState, order: Order, ctx: ModuleContext): DepartmentsState {
  const o = order as DepartmentsOrder;
  const dept = state.departments[o.deptId];
  const info = DEPARTMENTS_BY_ID[o.deptId];
  if (!dept || !info) return state;
  switch (o.type) {
    case "departments/set_priorities": {
      const valid = [...new Set(o.priorities)].filter((p) => info.priorities.some((x) => x.id === p)).slice(0, 3);
      if (valid.length >= 1) dept.priorities = valid;
      break;
    }
    case "departments/fire":
      if (!dept.vacant) {
        dept.vacant = true;
        dept.morale = Math.max(0, dept.morale - 0.08);
        dept.candidates = makeCandidates(state, ctx);
        ctx.emit({ type: "departments/secretary_changed", payload: { deptId: dept.id, name: dept.secretary.name, how: "fired" } });
      }
      break;
    case "departments/nominate": {
      const candidate = dept.candidates.find((c) => c.id === o.candidateId);
      if (!candidate || dept.pendingConfirmation) break;
      if (isActive(ctx.game, "congress")) {
        dept.pendingConfirmation = candidate.id;
        ctx.emit({ type: "congress/request_confirmation", payload: { kind: "cabinet", deptId: dept.id, candidateId: candidate.id, name: candidate.name, ideology: candidate.ideology, title: info.title } });
      } else {
        installSecretary(state, dept.id, candidate, ctx);
      }
      break;
    }
  }
  return state;
}
