// which way each law leans. +1: each step up the levels is a more liberal,
// bigger-government move. -1: each step up is more conservative. 0: it splits
// both parties (members decide on home-state interest instead).

export const LAW_AXIS: Record<string, number> = {
  income_tax: 1,
  social_security: 1,
  minimum_wage: 1,
  union_rights: 1,
  farm_subsidies: 0.5,
  tariffs: -0.6,
  neutrality: 0,
  conscription: 0,
  press_freedom: -0.6,
  policing: -0.5,
  public_works: 1,
  banking: 0.8,
  immigration: 0.4,
  rural_electrification: 0.7,
  alcohol_tax: -0.2,
};
