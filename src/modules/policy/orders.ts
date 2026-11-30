// policy/set_law changes a law right away. the ui only uses it for laws the
// president can change by executive order; everything else goes through a bill.
// the dev menu uses it to skip congress.

import type { ModuleContext, Order } from "../../core";
import { isActive } from "../../core";
import { buildPolicy, type BuilderInput } from "./data/builder";
import { LAWS_BY_ID } from "./data/laws";
import { POLICY_EVENTS } from "./events";
import type { PolicyState } from "./state";

export type PolicyOrder =
  | { type: "policy/set_law"; lawId: string; level: string; how?: string }
  | { type: "policy/repeal_custom"; policyId: string }
  | { type: "policy/propose_custom"; input: BuilderInput };

export function setLaw(state: PolicyState, lawId: string, level: string, how: string, ctx: ModuleContext): PolicyState {
  const law = LAWS_BY_ID[lawId];
  if (!law || !law.levels.some((l) => l.id === level)) return state;
  const from = state.levels[lawId];
  if (from === level) return state;
  state.levels[lawId] = level;
  state.history.push({ day: ctx.game.meta.day, lawId, from, to: level, how });
  if (state.history.length > 200) state.history.splice(0, state.history.length - 200);
  ctx.emit({ type: POLICY_EVENTS.lawChanged, payload: { lawId, from, to: level, how } });
  return state;
}

export function handlePolicyOrder(state: PolicyState, order: Order, ctx: ModuleContext): PolicyState {
  const o = order as PolicyOrder;
  switch (o.type) {
    case "policy/set_law":
      // a plain number is fine too, it picks the level by index (handy for scripts)
      if (typeof o.level === "number") {
        const law = LAWS_BY_ID[o.lawId];
        const level = law?.levels[o.level as number]?.id;
        return level ? setLaw(state, o.lawId, level, o.how ?? "order", ctx) : state;
      }
      return setLaw(state, o.lawId, o.level, o.how ?? "order", ctx);
    case "policy/propose_custom": {
      const built = buildPolicy(o.input);
      if (!built) return state;
      const policy = { name: built.name, summary: built.summary, effects: built.effects };
      if (isActive(ctx.game, "congress")) {
        // it goes to congress like any other bill
        ctx.emit({
          type: "congress/request_appropriation",
          payload: { title: built.name, amount: built.cost, axis: 0, controversy: built.controversy, onEnact: [{ type: "policy/enact_custom", payload: { policy, how: "congress", courtRisk: built.courtRisk } }] },
        });
      } else {
        const id = `custom_${state.nextCustomId++}`;
        state.custom.push({ ...policy, id, enactedDay: ctx.game.meta.day, active: true });
        ctx.emit({ type: POLICY_EVENTS.customEnacted, payload: { policyId: id, name: policy.name, how: "order", courtRisk: built.courtRisk } });
      }
      return state;
    }
    case "policy/repeal_custom": {
      const policy = state.custom.find((p) => p.id === o.policyId && p.active);
      if (policy) {
        policy.active = false;
        ctx.emit({ type: POLICY_EVENTS.customRepealed, payload: { policyId: policy.id, name: policy.name } });
      }
      return state;
    }
    default:
      return state;
  }
}
