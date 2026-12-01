// policy: the laws of the land, their levels, and the custom policies from the builder

import type { BusEvent, GameModule, ModuleContext } from "../../core";
import { forgetEffects, policyApi } from "./api";
import { POLICY_EVENTS } from "./events";
import { handlePolicyOrder, setLaw } from "./orders";
import { customPolicySchema, initPolicyState, type PolicyState } from "./state";

function onPolicyEvent(state: PolicyState, event: BusEvent, ctx: ModuleContext): PolicyState {
  const payload = event.payload ?? {};
  if (event.type === POLICY_EVENTS.enact) {
    return setLaw(state, String(payload.lawId), String(payload.level), String(payload.how ?? event.source), ctx);
  }
  if (event.type === POLICY_EVENTS.enactCustom) {
    const parsed = customPolicySchema.omit({ id: true }).safeParse(payload.policy);
    if (!parsed.success) return state;
    const id = `custom_${state.nextCustomId++}`;
    state.custom.push({ ...parsed.data, id, enactedDay: ctx.game.meta.day, active: true });
    ctx.emit({ type: POLICY_EVENTS.customEnacted, payload: { policyId: id, name: parsed.data.name, how: payload.how, courtRisk: Number(payload.courtRisk ?? 0) } });
  }
  if (event.type === POLICY_EVENTS.repealCustom) {
    const policy = state.custom.find((p) => p.id === payload.policyId && p.active);
    if (policy) {
      policy.active = false;
      ctx.emit({ type: POLICY_EVENTS.customRepealed, payload: { policyId: policy.id, name: policy.name } });
    }
  }
  return state;
}

export const policyModule: GameModule<PolicyState> = {
  id: "policy",
  dependsOn: [],
  initState: initPolicyState,
  // laws and policies can change: drop the cached effects of this policy state afterwards
  handleOrder: (state, order, ctx) => { const next = handlePolicyOrder(state, order, ctx); forgetEffects(state); forgetEffects(next); return next; },
  onEvent: (state, event, ctx) => { const next = onPolicyEvent(state, event, ctx); forgetEffects(state); forgetEffects(next); return next; },
};

export { policyApi, POLICY_EVENTS };
export { LAWS, LAWS_BY_ID } from "./data/laws";
export { GROUP_IDS, EFFECT_TARGETS } from "./data/schema";
export { buildPolicy, PRESETS, SUBJECTS } from "./data/builder";
export type { BuilderInput, BuilderAction, Enforcement, TargetKind } from "./data/builder";
export type { Law, LawLevel, Effect, GroupId, EffectTarget } from "./data/schema";
export type { PolicyState, CustomPolicy, LawChange } from "./state";
