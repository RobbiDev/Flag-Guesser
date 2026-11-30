// economy details for one state, shown when it's selected on the map

import { economyApi, GOODS } from "../index";
import { Explained, KV, useGame } from "../../../ui/components";
import { money, pct, signed } from "../../../ui/format";

export function StateEconomySection({ id }: { id: string }) {
  const game = useGame();
  const local = economyApi.getStateEconomy(game, id);
  if (!local) return <div className="muted">No economy data.</div>;
  const why = economyApi.explainUnemployment(game, id);
  const top = GOODS.filter((g) => local.production[g] > 0.05).sort((a, b) => local.production[b] - local.production[a]).slice(0, 5);
  return (
    <div>
      <Explained
        label="Unemployment"
        value={`${pct(local.unemployment)} (to ${pct(why.value)})`}
        modifiers={why.modifiers}
        format={(v) => `${signed(v * 100)} pts`}
        tone={local.unemployment > 0.18 ? "bad" : local.unemployment < 0.08 ? "good" : ""}
      />
      <KV k="Labor force" v={`${(local.laborForce / 1e6).toFixed(2)}M`} />
      <KV k="Output (yearly)" v={money(local.output)} />
      <KV k="Short on goods" v={pct(economyApi.getShortage(game, id))} tone={economyApi.getShortage(game, id) > 0.05 ? "bad" : ""} />
      <h4>Makes</h4>
      {top.map((good) => (
        <KV key={good} k={economyApi.goodLabel(good)} v={`${local.production[good].toFixed(2)}${local.shortage[good] > 0.02 ? ` (short ${pct(local.shortage[good], 0)})` : ""}`} />
      ))}
    </div>
  );
}
