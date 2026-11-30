// the budget, taxes and goods

import { useState } from "react";
import { economyApi, GOODS } from "../index";
import { Bar, Explained, KV, Sparkline, Tabs, useDispatch, useGame } from "../../../ui/components";
import { money, pct } from "../../../ui/format";

export function EconomyPanel() {
  const game = useGame();
  const [tab, setTab] = useState<"budget" | "goods" | "trends">("budget");
  return (
    <div>
      <Tabs tabs={[["budget", "Budget"], ["goods", "Goods"], ["trends", "Trends"]]} value={tab} onChange={setTab} />
      {tab === "budget" && <Budget />}
      {tab === "goods" && <Goods />}
      {tab === "trends" && <Trends />}
      <div className="faint small" style={{ marginTop: 10 }}>Day {game.meta.day}</div>
    </div>
  );
}

function Budget() {
  const game = useGame();
  const dispatch = useDispatch();
  const budget = economyApi.getBudget(game);
  const base = economyApi.getBaseSpending(game);
  const deficit = budget.totalSpending - budget.totalRevenue;
  const growth = economyApi.explainGrowth(game);
  return (
    <div>
      <KV k="Treasury (cash)" v={money(economyApi.getTreasury(game))} />
      <KV k="National debt" v={money(economyApi.getDebt(game))} />
      <KV k="GDP (yearly)" v={money(economyApi.getGdp(game))} />
      <KV k="Debt to GDP" v={pct(economyApi.getDebt(game) / economyApi.getGdp(game), 0)} />
      <KV k="Yearly deficit" v={money(deficit)} tone={deficit > 0 ? "bad" : "good"} />
      <Explained label="Productivity growth" value={pct(growth.value)} modifiers={growth.modifiers} format={(v) => pct(v, 2)} />

      <h3>Revenue (yearly) {money(budget.totalRevenue)}</h3>
      {Object.entries(budget.revenue).sort((a, b) => b[1] - a[1]).map(([line, value]) => (
        <KV key={line} k={economyApi.lineLabel(game, line)} v={money(value)} />
      ))}
      <KV k="Income tax rate (set by law)" v={pct(economyApi.getIncomeTaxRate(game))} />
      <KV k="Tariff rate (set by law)" v={pct(economyApi.getTariffRate(game))} />
      <div style={{ margin: "8px 0" }}>
        <div className="row between small"><span className="muted">Corporate tax</span><span>{pct(economyApi.getCorporateTaxRate(game), 0)}</span></div>
        <input
          type="range" min={0} max={0.5} step={0.01} style={{ width: "100%" }}
          value={economyApi.getCorporateTaxRate(game)}
          onChange={(e) => dispatch({ type: "economy/set_tax", tax: "corporate", rate: Number(e.target.value) })}
        />
      </div>

      <h3>Spending (yearly) {money(budget.totalSpending)}</h3>
      {Object.entries(budget.spending).sort((a, b) => b[1] - a[1]).map(([line, value]) => (
        <div key={line}>
          <KV k={economyApi.lineLabel(game, line)} v={money(value)} />
          {line in base && (
            <input
              type="range" min={0} max={Math.max(base[line] * 3, 100)} step={5} style={{ width: "100%", marginBottom: 4 }}
              value={base[line]}
              onChange={(e) => dispatch({ type: "economy/set_spending", line, value: Number(e.target.value) })}
            />
          )}
        </div>
      ))}
      <div className="faint small">Lines with a slider are department budgets you control. The rest come from laws and programs.</div>
    </div>
  );
}

function Goods() {
  const game = useGame();
  const production = economyApi.getNationalProduction(game);
  const imports = economyApi.getImports(game);
  const prices = economyApi.getPrices(game);
  if (!production || !imports || !prices) return <div className="muted">No data yet.</div>;
  return (
    <table className="data">
      <thead>
        <tr><th>Good</th><th className="num">Made</th><th className="num">Imported</th><th className="num">Price</th></tr>
      </thead>
      <tbody>
        {GOODS.map((good) => (
          <tr key={good}>
            <td>{economyApi.goodLabel(good)}</td>
            <td className="num">{production[good].toFixed(1)}</td>
            <td className="num">{imports[good].toFixed(1)}</td>
            <td className={`num ${prices[good] > 1.1 ? "bad" : prices[good] < 0.9 ? "good" : ""}`}>{prices[good].toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Trends() {
  const game = useGame();
  const history = economyApi.getHistory(game);
  return (
    <div>
      <h4>Unemployment {pct(economyApi.getNationalUnemployment(game))}</h4>
      <Sparkline values={history.map((h) => h.unemployment)} color="var(--bad)" />
      <h4>GDP {money(economyApi.getGdp(game))}</h4>
      <Sparkline values={history.map((h) => h.gdp)} color="var(--good)" />
      <h4>National debt {money(economyApi.getDebt(game))}</h4>
      <Sparkline values={history.map((h) => h.debt)} />
      <h4>Slump left</h4>
      <Bar value={economyApi.getSlump(game) / 0.25} tone="bad" />
    </div>
  );
}
