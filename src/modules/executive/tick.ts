// daily: health and the odd pardon request. capital is paid on the 1st (see onEvent).

import type { BusEvent, ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { territoryApi } from "../territory";
import { PARDON_TEMPLATES } from "./data/pardons";
import { EXECUTIVE_EVENTS } from "./events";
import { monthlyCapital } from "./model";
import type { ExecutiveState, Party } from "./state";

export function tickExecutive(state: ExecutiveState, ctx: ModuleContext): ExecutiveState {
  const game = ctx.game;
  state.pardonRequests = state.pardonRequests.filter((r) => r.expiresDay >= game.meta.day);

  // presidents are mortal. only in dynamic mode, so historical games keep their history
  if (clockApi.getMode(game) === "dynamic") {
    const p = state.president;
    if (ctx.rng.chance(charactersApi.yearlyDeathChance(p.age, p.health) / 365)) {
      const old = p.name;
      const vp = state.vicePresident;
      state.president = { ...vp, id: "president", loyalty: 1, firstTermYear: clockApi.getDate(game).year };
      state.vicePresident = { ...charactersApi.generate(ctx.rng, "vice_president"), party: vp.party };
      ctx.emit({ type: EXECUTIVE_EVENTS.presidentChanged, payload: { name: state.president.name, party: state.president.party, how: "death", previous: old } });
    }
  }
  return state;
}

export function onExecutiveEvent(state: ExecutiveState, event: BusEvent, ctx: ModuleContext): ExecutiveState {
  const p = event.payload ?? {};
  switch (event.type) {
    case CLOCK_EVENTS.newMonth: {
      const gain = monthlyCapital(ctx.game);
      state.capital = Math.min(250, Math.round((state.capital + gain.value) * 10) / 10);
      logCapital(state, ctx.game.meta.day, gain.value, "Monthly political capital");
      // a pardon request now and then
      if (ctx.rng.chance(0.3)) {
        const template = ctx.rng.pick(PARDON_TEMPLATES);
        const stateId = ctx.rng.pick(territoryApi.getStateIds(ctx.game).length ? territoryApi.getStateIds(ctx.game) : ["NY"]);
        const name = territoryApi.getStateName(ctx.game, stateId);
        state.pardonRequests.push({
          id: `pardon_${state.nextId++}`,
          templateId: template.id,
          text: `${template.pleaFrom} asks you to pardon ${template.who.replace("{state}", name)}, convicted of ${template.crime}.`,
          stateId,
          expiresDay: ctx.game.meta.day + 60,
        });
      }
      break;
    }
    case CLOCK_EVENTS.newYear:
      state.president.age += 1;
      state.vicePresident.age += 1;
      break;
    case EXECUTIVE_EVENTS.spendCapital: {
      const amount = Number(p.amount ?? 0);
      state.capital = Math.round((state.capital - amount) * 10) / 10;
      logCapital(state, ctx.game.meta.day, -amount, String(p.label ?? event.source));
      break;
    }
    case EXECUTIVE_EVENTS.gainCapital: {
      const amount = Number(p.amount ?? 0);
      state.capital = Math.min(250, Math.round((state.capital + amount) * 10) / 10);
      logCapital(state, ctx.game.meta.day, amount, String(p.label ?? event.source));
      break;
    }
    case EXECUTIVE_EVENTS.replacePresident: {
      const party = (p.party as Party) ?? (state.president.party === "D" ? "R" : "D");
      const fresh = charactersApi.generate(ctx.rng, "president", { ageMin: 50, ageMax: 64, ideology: party === "R" ? 0.4 : -0.3 });
      const name = typeof p.name === "string" && p.name ? p.name : fresh.name;
      const previous = state.president.name;
      state.president = { ...fresh, name, loyalty: 1, party, firstTermYear: clockApi.getDate(ctx.game).year + 1 };
      state.vicePresident = { ...charactersApi.generate(ctx.rng, "vice_president"), party };
      state.capital = 30;
      ctx.emit({ type: EXECUTIVE_EVENTS.presidentChanged, payload: { name, party, how: String(p.how ?? "election"), previous } });
      break;
    }
  }
  return state;
}

function logCapital(state: ExecutiveState, day: number, value: number, label: string) {
  state.capitalLog.push({ day, value: Math.round(value * 10) / 10, label });
  if (state.capitalLog.length > 40) state.capitalLog.shift();
}
