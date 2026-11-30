export const COURTS_EVENTS = {
  caseFiled: "courts/case_filed",
  lawStruck: "courts/law_struck", // payload: { name, lawId, lawName, votes, against }
  lawUpheld: "courts/law_upheld",
  vacancy: "courts/vacancy",
  justiceConfirmed: "courts/justice_confirmed",
} as const;
