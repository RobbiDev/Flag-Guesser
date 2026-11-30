// the court decides cases on schedule, justices age, die and retire

import { daysFromCivil, type BusEvent, type ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { LAWS_BY_ID, POLICY_EVENTS, policyApi } from "../policy";
import { territoryApi } from "../territory";
import { regimeApi } from "../regime";
import { COURTS_EVENTS } from "./events";
import { strikeChance } from "./model";
import type { Case, CourtsState } from "./state";

const PLAINTIFFS = ["a poultry dealer", "a coal company", "a textile mill", "a Chamber of Commerce", "a group of bankers", "a railroad", "a laundry owner", "a hosiery mill"];

export function tickCourts(courts: CourtsState, ctx: ModuleContext): CourtsState {
  const day = ctx.game.meta.day;
  for (const c of [...courts.docket]) {
    if (c.decisionDay > day) continue;
    courts.docket = courts.docket.filter((x) => x.id !== c.id);
    decide(courts, c, ctx);
  }

  // justices are old men
  for (const justice of [...courts.justices]) {
    const dies = ctx.rng.chance(charactersApi.yearlyDeathChance(justice.age, justice.health) / 365);
    const retires = !dies && justice.age >= 70 && ctx.rng.chance((justice.age >= 75 ? 0.05 : 0.02) / 365);
    // historical mode keeps the 1936 court intact until the real departures start in 1937
    if ((dies || retires) && !(clockApi.getMode(ctx.game) === "historical" && clockApi.getDate(ctx.game).year < 1937)) {
      courts.justices = courts.justices.filter((j) => j.id !== justice.id);
      courts.vacancies += 1;
      if (justice.chief && courts.justices.length) {
        const senior = [...courts.justices].sort((a, b) => a.appointedYear - b.appointedYear)[0];
        senior.chief = true;
      }
      ensureNominees(courts, ctx);
      ctx.emit({ type: COURTS_EVENTS.vacancy, payload: { name: justice.name, reason: dies ? "died" : "retired" } });
    }
  }
  return courts;
}

function decide(courts: CourtsState, c: Case, ctx: ModuleContext) {
  // if the law already changed since, the case is moot
  if (c.lawId && policyApi.getLevelId(ctx.game, c.lawId) !== c.level) return;
  if (c.customId && !policyApi.getCustomPolicies(ctx.game).some((p) => p.id === c.customId && p.active)) return;
  let strike = 0;
  for (const justice of courts.justices) if (ctx.rng.chance(strikeChance(ctx.game, courts, justice, c))) strike += 1;
  if (c.historical && c.forceOutcome && clockApi.getMode(ctx.game) === "historical") {
    strike = c.forceOutcome === "strike" ? Math.max(strike, Math.floor(courts.justices.length / 2) + 1) : Math.min(strike, Math.floor(courts.justices.length / 2));
    // the real split, as long as the court is still the nine seats it had
    if (c.forceStrikeVotes !== undefined && courts.justices.length === 9) strike = c.forceStrikeVotes;
  }
  const struck = strike > courts.justices.length / 2;
  const against = courts.justices.length - strike;
  c.result = { strike: struck, votes: struck ? strike : against, against: struck ? against : strike, majority: struck ? "struck down" : "upheld" };
  courts.decided.push(c);
  if (courts.decided.length > 30) courts.decided.shift();
  const law = LAWS_BY_ID[c.lawId ?? ""];
  if (struck && regimeApi.courtsIgnored(ctx.game)) {
    ctx.emit({ type: "courts/ruling_ignored", payload: { name: c.name, lawName: law?.name ?? c.name } });
    return;
  }
  if (struck && c.customId) ctx.emit({ type: "policy/repeal_custom", payload: { policyId: c.customId, how: "court" } });
  if (struck && c.lawId && c.revertTo) {
    ctx.emit({ type: POLICY_EVENTS.enact, payload: { lawId: c.lawId, level: c.revertTo, how: "court" } });
  }
  ctx.emit({
    type: struck ? COURTS_EVENTS.lawStruck : COURTS_EVENTS.lawUpheld,
    payload: { caseId: c.id, name: c.name, lawId: c.lawId, lawName: law?.name, votes: c.result.votes, against: c.result.against },
    causes: [{ label: `${c.name} reached the Supreme Court` }, { label: `${strike} of ${courts.justices.length} justices voted to strike` }],
  });
}

function ensureNominees(courts: CourtsState, ctx: ModuleContext) {
  if (courts.nominees.length) return;
  courts.nominees = [-0.7, -0.2, 0.4].map((lean) => {
    const person = charactersApi.generate(ctx.rng, `nominee_${courts.nextId++}`, { ageMin: 48, ageMax: 62, ideology: lean + ctx.rng.normal(0, 0.1) });
    return { ...person, skill: ctx.rng.int(5, 9) };
  });
}

export function onCourtsEvent(courts: CourtsState, event: BusEvent, ctx: ModuleContext): CourtsState {
  const p = event.payload ?? {};
  const day = ctx.game.meta.day;
  switch (event.type) {
    case "congress/law_signed":
    case POLICY_EVENTS.lawChanged: {
      if (event.type === POLICY_EVENTS.lawChanged && p.how !== "executive order") break;
      const lawId = String(p.lawId ?? "");
      const law = LAWS_BY_ID[lawId];
      if (!law || !law.courtRisk) break;
      const level = String(p.level ?? p.to);
      const from = String(p.fromLevel ?? p.from);
      // only moves toward more federal power get sued
      if (law.levels.findIndex((l) => l.id === level) <= law.levels.findIndex((l) => l.id === from)) break;
      if (!ctx.rng.chance(law.courtRisk)) break;
      const stateId = ctx.rng.pick(territoryApi.getStateIds(ctx.game).length ? territoryApi.getStateIds(ctx.game) : ["NY"]);
      courts.docket.push({
        id: `case_${courts.nextId++}`,
        name: `${ctx.rng.pick(PLAINTIFFS).replace(/^a /, "").replace(/^\w/, (x) => x.toUpperCase())} of ${territoryApi.getStateName(ctx.game, stateId)} v. United States`,
        lawId,
        level,
        revertTo: from,
        decisionDay: day + ctx.rng.int(90, 240),
      });
      ctx.emit({ type: COURTS_EVENTS.caseFiled, payload: { lawId, lawName: law.name } });
      break;
    }
    case "policy/custom_enacted": {
      if (p.how === "decree" || !ctx.rng.chance(Number(p.courtRisk ?? 0))) break;
      courts.docket.push({ id: `case_${courts.nextId++}`, name: `Citizens v. ${String(p.name)}`, customId: String(p.policyId), decisionDay: day + ctx.rng.int(60, 180) });
      ctx.emit({ type: COURTS_EVENTS.caseFiled, payload: { lawName: String(p.name) } });
      break;
    }
    case "courts/expand": {
      const seats = Math.max(0, Math.min(6, Number(p.seats ?? 0)));
      courts.seats += seats;
      courts.vacancies += seats;
      courts.publicPressure += 0.2;
      ensureNominees(courts, ctx);
      break;
    }
    case "congress/confirmation_result":
      if (p.kind !== "justice") break;
      if (courts.pendingNominee === p.candidateId) {
        const nominee = courts.nominees.find((n) => n.id === p.candidateId);
        courts.pendingNominee = null;
        if (p.confirmed && nominee && courts.vacancies > 0) {
          courts.justices.push({ ...nominee, philosophy: nominee.ideology, appointedYear: clockApi.getDate(ctx.game).year, real: false });
          courts.vacancies -= 1;
          courts.nominees = courts.nominees.filter((n) => n.id !== nominee.id);
          ctx.emit({ type: COURTS_EVENTS.justiceConfirmed, payload: { name: nominee.name } });
        }
        if (courts.vacancies > 0 && courts.nominees.length < 2) {
          courts.nominees = [];
          ensureNominees(courts, ctx);
        }
      }
      break;
    case "elections/held":
      if (Number(p.presidentialMargin ?? 0) > 0.15) courts.publicPressure = Math.min(0.4, courts.publicPressure + 0.12);
      break;
    case CLOCK_EVENTS.newYear:
      for (const j of courts.justices) j.age += 1;
      courts.publicPressure = Math.max(0, courts.publicPressure - 0.03);
      break;
  }
  return courts;
}

// convert the scenario's dated historical cases into docket entries
export function scheduleHistorical(courts: CourtsState, cases: Array<{ name: string; lawId: string; revertTo: string; date: { year: number; month: number; day: number }; outcome: "strike" | "uphold"; strikeVotes?: number }>, start: { year: number; month: number; day: number }, levels: Record<string, string>) {
  for (const c of cases) {
    courts.docket.push({
      id: `case_${courts.nextId++}`,
      name: c.name,
      lawId: c.lawId,
      level: levels[c.lawId],
      revertTo: c.revertTo,
      decisionDay: daysFromCivil(c.date) - daysFromCivil(start),
      historical: true,
      forceOutcome: c.outcome,
      ...(c.strikeVotes !== undefined ? { forceStrikeVotes: c.strikeVotes } : {}),
    });
  }
}
