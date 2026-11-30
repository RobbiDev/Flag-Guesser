export const ECONOMY_EVENTS = {
  bondsIssued: "economy/bonds_issued", // payload: { amount }
  // requests other modules send
  adjustTreasury: "economy/adjust_treasury", // payload: { amount, label }
  tempModifier: "economy/temp_modifier", // payload: TempModifier minus untilDay, plus days
  setExternalLine: "economy/set_external_line", // payload: { line, value, label }
  addCapacity: "economy/add_capacity", // payload: { stateId, good, amount }
  shock: "economy/shock", // payload: { slump } (positive = worse)
  setExtraDemand: "economy/set_extra_demand", // payload: { good, value, key }
  setImportAvailability: "economy/set_import_availability", // payload: { value }
} as const;
