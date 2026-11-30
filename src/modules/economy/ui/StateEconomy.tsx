// the economy tab of a state file: jobs, output and what the state makes

import { economyApi, GOODS } from "../index";
import { useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, H, TONE } from "../../../ui/kit";
import { WhyChips } from "../../population/ui";
import { money, pct } from "../../../ui/format";

export function StateEconomySection({ id }: { id: string }) {
  const game = useGame();
  const local = economyApi.getStateEconomy(game, id);
  if (!local) return <p className="empty">No economy data.</p>;
  const why = economyApi.explainUnemployment(game, id);
  const top = GOODS.filter((g) => local.production[g] > 0.05).sort((a, b) => local.production[b] - local.production[a]).slice(0, 6);
  const most = Math.max(0.01, ...top.map((g) => local.production[g]));
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={1 - local.unemployment} label="AT WORK" />}
        rows={[
          ["Unemployment", pct(local.unemployment)],
          ["Heading to", pct(why.value)],
          ["Labor force", `${(local.laborForce / 1e6).toFixed(2)}M`],
          ["Output a year", money(local.output)],
        ]}
      />
      <H sub="what pushes unemployment">Why</H>
      <WhyChips modifiers={why.modifiers} scale={100} unit=" pts" lowerIsBetter icon="jobs" />
      <H sub={`short on goods ${pct(economyApi.getShortage(game, id), 0)}`}>What it makes</H>
      {top.map((good) => (
        <Bar3 key={good} label={economyApi.goodLabel(good)} value={local.production[good] / most} text={local.production[good].toFixed(2)} color={local.shortage[good] > 0.02 ? TONE.bad : TONE.blue} />
      ))}
    </div>
  );
}
