export const POLICY_EVENTS = {
  lawChanged: "policy/law_changed", // payload: { lawId, from, to, how }
  customEnacted: "policy/custom_enacted", // payload: { policyId, name }
  customRepealed: "policy/custom_repealed",
  // requests other modules send
  enact: "policy/enact", // payload: { lawId, level, how }
  enactCustom: "policy/enact_custom", // payload: { policy: { name, summary, effects }, how }
  repealCustom: "policy/repeal_custom", // payload: { policyId, how }
} as const;
