// events territory emits, and requests it listens for

export const TERRITORY_EVENTS = {
  bordersChanged: "territory/borders_changed", // payload: { kind, states }
  // requests other modules send (handled in onEvent)
  improveInfrastructure: "territory/improve_infrastructure", // payload: { stateId, roads?, rail?, power? }
  populationShift: "territory/population_shift", // payload: { stateId, people }
} as const;
