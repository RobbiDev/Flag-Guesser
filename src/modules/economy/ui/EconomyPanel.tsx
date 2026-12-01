// the budget: how much of spending taxes cover, money in (green) and money out (red), the
// department budgets you control, the goods and the long trends

import { useState } from "react";
import { economyApi, GOODS } from "../index";
import { techApi } from "../../tech";
import { useDispatch, useGame, Sparkline } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, H, Slider, Tabs, TONE, Tile } from "../../../ui/kit";
import { money, pct } from "../../../ui/format";

export function EconomyPanel() {
  const [tab, setTab] = useState<"budget" | "control" | "goods" | "trends">("budget");
  return (
    <div>
      <Tabs tabs={[["budget", "Budget"], ["control", "Set spending"], ["goods", "Goods"], ["trends", "Trends"]]} value={tab} onChange={setTab} />
      {tab === "budget" && <Budget />}
      {tab === "control" && <Control />}
      {tab === "goods" && <Goods />}
      {tab === "trends" && <Trends />}
    </div>
  );
}

function Budget() {
  const game = useGame();
  const budget = economyApi.getBudget(game);
  const income = Object.entries(budget.revenue).sort((a, b) => b[1] - a[1]);
  const spending = Object.entries(budget.spending).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...income.map((x) => x[1]), ...spending.map((x) => x[1]));
  const covered = budget.totalSpending ? budget.totalRevenue / budget.totalSpending : 1;
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={covered} label="PAID BY TAXES" />}
        rows={[
          ["Income", money(budget.totalRevenue)],
          ["Spending", money(budget.totalSpending)],
          ["Deficit", money(budget.totalSpending - budget.totalRevenue)],
          ["Treasury", money(economyApi.getTreasury(game))],
        ]}
      />
      <H sub="per year">Money in</H>
      {income.map(([line, v]) => <Bar3 key={line} label={economyApi.lineLabel(game, line)} value={v / top} text={money(v)} color={TONE.good} />)}
      <H sub="per year">Money out</H>
      {spending.map(([line, v]) => <Bar3 key={line} label={economyApi.lineLabel(game, line)} value={v / top} text={money(v)} color={TONE.bad} />)}
      <H>The debt</H>
      <div className="split">
        <Tile label="National debt" value={money(economyApi.getDebt(game))} />
        <Tile label="Debt to GDP" value={pct(economyApi.getDebt(game) / economyApi.getGdp(game), 0)} />
        <Tile label="GDP a year" value={money(economyApi.getGdp(game))} />
        <Tile label="Growth" value={pct(economyApi.explainGrowth(game).value)} up={economyApi.explainGrowth(game).value > 0} />
      </div>
    </div>
  );
}

function Control() {
  const game = useGame();
  const dispatch = useDispatch();
  const base = economyApi.getBaseSpending(game);
  return (
    <div>
      <H sub="set by law">Taxes</H>
      <Bar3 label="Income tax" value={economyApi.getIncomeTaxRate(game) / 0.5} text={pct(economyApi.getIncomeTaxRate(game))} color={TONE.ink} />
      <Bar3 label="Tariffs" value={economyApi.getTariffRate(game) / 0.6} text={pct(economyApi.getTariffRate(game))} color={TONE.ink} />
      <Slider label="Corporate tax" value={economyApi.getCorporateTaxRate(game)} min={0} max={0.5} step={0.01} text={pct(economyApi.getCorporateTaxRate(game), 0)} onChange={(rate) => dispatch({ type: "economy/set_tax", tax: "corporate", rate })} />
      <H sub="a year, yours to set">Department budgets</H>
      {Object.entries(base).map(([line, value]) => (
        <Slider key={line} label={economyApi.lineLabel(game, line)} value={value} min={0} max={Math.max(value * 3, 100)} step={5} text={money(value)} onChange={(v) => dispatch({ type: "economy/set_spending", line, value: v })} />
      ))}
      {techApi.isActive(game) && (() => {
        const budget = techApi.getState(game)!.budget;
        return <Slider label="Federal research" value={budget} min={0} max={200} step={5} text={money(budget)} onChange={(value) => dispatch({ type: "tech/set_budget", value })} />;
      })()}
      <p className="note2">The rest of the budget comes from laws and programs. Change those in Laws.</p>
    </div>
  );
}

function Goods() {
  const game = useGame();
  const production = economyApi.getNationalProduction(game);
  const imports = economyApi.getImports(game);
  const prices = economyApi.getPrices(game);
  if (!production || !imports || !prices) return <p className="empty">No data yet.</p>;
  const top = Math.max(1, ...GOODS.map((g) => production[g] + imports[g]));
  return (
    <div>
      <H sub="made at home, and the price against normal">Goods</H>
      {GOODS.map((good) => (
        <Card2 key={good}>
          <Bar3 label={economyApi.goodLabel(good)} value={production[good] / top} text={production[good].toFixed(1)} color={TONE.blue} />
          {imports[good] > 0.05 && <Bar3 label="Imported" value={imports[good] / top} text={imports[good].toFixed(1)} color={TONE.brass} />}
          <Bar3 label="Price" value={prices[good] / 2} text={`${prices[good].toFixed(2)}x`} color={prices[good] > 1.1 ? TONE.bad : prices[good] < 0.9 ? TONE.good : TONE.ink} />
        </Card2>
      ))}
    </div>
  );
}

function Trends() {
  const game = useGame();
  const history = economyApi.getHistory(game);
  return (
    <div>
      <Card2><H sub={pct(economyApi.getNationalUnemployment(game))}>Unemployment</H><Sparkline values={history.map((h) => h.unemployment)} color="#7a2a20" /></Card2>
      <Card2><H sub={money(economyApi.getGdp(game))}>GDP</H><Sparkline values={history.map((h) => h.gdp)} color="#2f5a2c" /></Card2>
      <Card2><H sub={money(economyApi.getDebt(game))}>National debt</H><Sparkline values={history.map((h) => h.debt)} color="#2a231a" /></Card2>
      <Bar3 label="Depression left" value={economyApi.getSlump(game) / 0.25} text={pct(economyApi.getSlump(game) / 0.25, 0)} color={TONE.bad} />
    </div>
  );
}
