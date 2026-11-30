// bills that aren't a law level: they do something once when signed.
// effects are bus events sent on enactment.

export interface SpecialBill {
  id: string;
  name: string;
  description: string;
  axis: number; // like LAW_AXIS, the direction of the move
  controversy: number;
  capitalCost: number;
  // events to send when it becomes law
  onEnact: Array<{ type: string; payload: Record<string, unknown> }>;
  // events to send the moment it's proposed (backlash)
  onDraft?: Array<{ type: string; payload: Record<string, unknown> }>;
  partyPenalty?: number; // support lost across the board
  courtRisk?: number;
}

export const SPECIAL_BILLS: SpecialBill[] = [
  {
    id: "court_packing",
    name: "Judicial Procedures Reform",
    description: "One new justice for every justice over 70, up to six. Everyone will call it court packing.",
    axis: 1,
    controversy: 0.95,
    capitalCost: 40,
    partyPenalty: 0.14,
    onDraft: [
      { type: "population/set_source", payload: { key: "congress:court_packing", target: "approval", value: -6, label: "Court packing plan", days: 365 } },
      { type: "population/set_source", payload: { key: "congress:court_packing_mc", target: "approval", group: "middle_class", value: -6, label: "Court packing plan", days: 365 } },
    ],
    onEnact: [{ type: "courts/expand", payload: { seats: 6 } }],
  },
  {
    id: "veterans_bonus",
    name: "Adjusted Compensation Payment Act",
    description: "Pay the World War veterans their bonus now instead of in 1945. About $1.7 billion.",
    axis: 0.3,
    controversy: 0.4,
    capitalCost: 10,
    onEnact: [
      { type: "economy/adjust_treasury", payload: { amount: -1700, label: "Veterans bonus" } },
      { type: "population/set_source", payload: { key: "congress:bonus", target: "approval", group: "veterans", value: 12, label: "Bonus paid early", days: 540 } },
      { type: "economy/temp_modifier", payload: { target: "unemployment", value: -0.006, days: 240, source: "bill:veterans_bonus", label: "Bonus checks being spent" } },
    ],
  },
  {
    id: "relief_appropriation",
    name: "Emergency Relief Appropriation",
    description: "A one-time $1.5 billion for relief work this year.",
    axis: 1,
    controversy: 0.5,
    capitalCost: 10,
    onEnact: [
      { type: "economy/adjust_treasury", payload: { amount: -1500, label: "Relief appropriation" } },
      { type: "economy/temp_modifier", payload: { target: "unemployment", value: -0.02, days: 300, source: "bill:relief", label: "Emergency relief money" } },
      { type: "population/set_source", payload: { key: "congress:relief", target: "approval", group: "unemployed", value: 6, label: "Emergency relief", days: 300 } },
    ],
  },
  {
    id: "dust_bowl_relief",
    name: "Drought Relief Act",
    description: "Emergency loans, feed and seed for the Plains.",
    axis: 0.6,
    controversy: 0.25,
    capitalCost: 6,
    onEnact: [
      { type: "economy/adjust_treasury", payload: { amount: -300, label: "Drought relief" } },
      { type: "population/set_source", payload: { key: "congress:drought", target: "approval", group: "farmers", value: 6, label: "Drought relief", days: 365 } },
    ],
  },
];

export const SPECIAL_BILLS_BY_ID: Record<string, SpecialBill> = Object.fromEntries(SPECIAL_BILLS.map((b) => [b.id, b]));
