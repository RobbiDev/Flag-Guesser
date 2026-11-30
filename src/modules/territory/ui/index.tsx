// basic facts about a selected state

import { territoryApi } from "../index";
import { KV, useGame } from "../../../ui/components";
import { pct, people } from "../../../ui/format";

export function StateOverviewSection({ id }: { id: string }) {
  const game = useGame();
  const s = territoryApi.getState(game, id);
  if (!s) return <div className="muted">Unknown state.</div>;
  return (
    <div>
      <KV k="Capital" v={s.capital} />
      <KV k="Population" v={people(s.population)} />
      <KV k="Urban" v={pct(s.urban, 0)} />
      <KV k="Seats" v={s.kind === "territory" ? "Territory, no votes" : `${s.houseSeats} House, ${s.senateSeats} Senate, ${territoryApi.getElectoralVotes(game, id)} EV`} />
      <KV k="Roads / rail / power" v={`${pct(s.infrastructure.roads, 0)} / ${pct(s.infrastructure.rail, 0)} / ${pct(s.infrastructure.power, 0)}`} />
      {s.zone && <KV k="Special zone" v={s.zone.replace("_", " ")} />}
    </div>
  );
}
