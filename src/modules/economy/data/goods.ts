// the 12 goods. "baseline" is how much of the national demand the us makes
// itself at the start; under 1 means we import the rest.

export const GOODS = [
  "food", "coal", "oil", "steel", "chemicals", "machinery",
  "consumer_goods", "electronics", "arms", "rubber", "rare_minerals", "timber",
] as const;

export type Good = (typeof GOODS)[number];

export const GOOD_INFO: Record<Good, { label: string; selfSufficiency: number; farm?: boolean }> = {
  food: { label: "Food", selfSufficiency: 1.04, farm: true },
  coal: { label: "Coal", selfSufficiency: 1.05 },
  oil: { label: "Oil", selfSufficiency: 1.1 },
  steel: { label: "Steel", selfSufficiency: 1.0 },
  chemicals: { label: "Chemicals", selfSufficiency: 0.98 },
  machinery: { label: "Machinery", selfSufficiency: 1.02 },
  consumer_goods: { label: "Consumer goods", selfSufficiency: 0.99 },
  electronics: { label: "Electronics", selfSufficiency: 0.97 },
  arms: { label: "Arms", selfSufficiency: 1.0 },
  rubber: { label: "Rubber", selfSufficiency: 0.15 }, // almost all from malaya and the dutch east indies
  rare_minerals: { label: "Rare minerals", selfSufficiency: 0.6 },
  timber: { label: "Timber", selfSufficiency: 1.03 },
};

// standing yearly spending lines in millions, before laws add theirs. // verify
// these are the department budgets; the departments module adjusts them.
export const BASE_SPENDING: Record<string, number> = {
  dept_state: 20,
  dept_treasury: 300,
  dept_war: 380,
  dept_navy: 530,
  dept_justice: 45,
  dept_post_office: 100,
  dept_interior: 150,
  dept_agriculture: 250,
  dept_commerce: 40,
  dept_labor: 25,
  veterans: 550,
  ccc: 480,
};

export const SPENDING_LABELS: Record<string, string> = {
  dept_state: "State Department",
  dept_treasury: "Treasury",
  dept_war: "War Department (army)",
  dept_navy: "Navy Department",
  dept_justice: "Justice Department",
  dept_post_office: "Post Office",
  dept_interior: "Interior",
  dept_agriculture: "Agriculture",
  dept_commerce: "Commerce",
  dept_labor: "Labor",
  veterans: "Veterans benefits",
  ccc: "Civilian Conservation Corps",
  social_security: "Social Security",
  agriculture_programs: "Farm programs",
  public_works: "Public works",
  electrification: "Rural electrification",
  law_enforcement: "Federal law enforcement",
  debt_interest: "Interest on the debt",
};

export const REVENUE_LABELS: Record<string, string> = {
  income_tax: "Income tax",
  corporate_tax: "Corporate tax",
  tariffs: "Tariffs",
  excise: "Excise taxes",
  payroll_tax: "Payroll tax",
  processing_tax: "Processing taxes",
};
