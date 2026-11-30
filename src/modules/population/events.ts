export const POPULATION_EVENTS = {
  // payload: { stateId, group, approval, radicalism }. fires once when a group crosses into trouble
  groupRadicalized: "population/group_radicalized",
  // requests from other modules
  setSource: "population/set_source", // payload: { key, target, value, label, group?, stateId?, days? } (value 0 removes it)
  adjust: "population/adjust", // one-off nudge: { target, value, group?, stateId? }
} as const;
