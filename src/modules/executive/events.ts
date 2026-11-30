export const EXECUTIVE_EVENTS = {
  presidentChanged: "executive/president_changed", // payload: { name, party, how }
  pardonGranted: "executive/pardon_granted", // payload: { templateId, stateId, scandal }
  capitalSpent: "executive/capital_spent",
  visited: "executive/visited", // payload: { stateId }
  // requests
  spendCapital: "executive/spend_capital", // payload: { amount, label }
  gainCapital: "executive/gain_capital", // payload: { amount, label }
  replacePresident: "executive/replace_president", // payload: { name?, party, how }
} as const;
