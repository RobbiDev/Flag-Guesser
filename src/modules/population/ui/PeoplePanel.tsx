// the people: national approval, then one card per group (icon, size, approval with trend,
// a red to green gauge, what they want, how radical they are). click a group to see why.

import { useState } from "react";
import { GROUPS, populationApi } from "../index";
import type { GroupId } from "../../policy";
import { economyApi } from "../../economy";
import { ArcGauge, BigStat, Card2, Chips, ColorGauge, H, Icon, Peeps, Radical, Want, Bar3, TONE, type IconName } from "../../../ui/kit";
import { useGame } from "../../../ui/components";
import type { GameState, Modifier } from "../../../core";

const GROUP_ICON: Record<GroupId, IconName> = {
  industrial_workers: "workers", farmers: "farmers", business_owners: "business", middle_class: "middle",
  youth: "students", veterans: "veterans", retirees: "retirees", unemployed: "unemployed",
};

// approval a week or more ago, per group, for the trend arrows (ui only)
const seen = new Map<number, Record<string, number>>();
function trendOf(game: GameState, group: GroupId, now: number): number | null {
  const day = game.meta.day;
  if (!seen.has(day)) seen.set(day, Object.fromEntries(GROUPS.map((g) => [g.id, populationApi.getGroupNational(game, g.id).approval])));
  let best: number | null = null;
  for (const d of seen.keys()) if (d <= day - 7 && (best === null || d > best)) best = d;
  if (best === null) return null;
  return now - seen.get(best)![group];
}

// the biggest pushes on a group's approval, as chips
export function WhyChips({ modifiers, scale = 1, unit = "", lowerIsBetter = false, icon = "approval" }: { modifiers: Modifier[]; scale?: number; unit?: string; lowerIsBetter?: boolean; icon?: string }) {
  const top = [...modifiers].filter((m) => Math.abs(m.value) > 0.05 / scale).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 6);
  return <Chips effects={top.map((m) => ({ icon, good: lowerIsBetter ? m.value < 0 : m.value > 0, text: `${m.label} ${m.value > 0 ? "+" : ""}${(m.value * scale).toFixed(scale === 1 ? 0 : 1)}${unit}` }))} />;
}

export function PeoplePanel() {
  const game = useGame();
  const [open, setOpen] = useState<GroupId | null>(null);
  const all = GROUPS.map((info) => ({ info, g: populationApi.getGroupNational(game, info.id) }));
  const ranked = [...all].sort((a, b) => a.g.approval - b.g.approval);
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={populationApi.getApproval(game) / 100} label="NATIONAL APPROVAL" />}
        rows={[
          ["Stability", `${Math.round(populationApi.getStability(game))}%`],
          ["Unemployment", `${(economyApi.getNationalUnemployment(game) * 100).toFixed(1)}%`],
          ["Most upset", ranked[0].info.label],
          ["Most loyal", ranked[ranked.length - 1].info.label],
        ]}
      />
      <H sub="approval, size and what they want">Groups</H>
      {all.map(({ info, g }) => {
        const trend = trendOf(game, info.id, g.approval);
        const millions = g.people / 1e6;
        return (
          <Card2 key={info.id} onClick={() => setOpen(open === info.id ? null : info.id)}>
            <div className="grp2">
              <div className="ic"><Icon name={GROUP_ICON[info.id]} /></div>
              <div>
                <b>{info.label}</b>
                <small>{millions.toFixed(1)} million people</small>
                <Peeps filled={Math.round(millions / 2)} />
              </div>
              <div className="score">{Math.round(g.approval)}%<i className={trend === null || Math.abs(trend) < 0.2 ? "" : trend > 0 ? "up" : "down"}>{trend === null || Math.abs(trend) < 0.2 ? "steady" : `${trend > 0 ? "▲" : "▼"} ${Math.abs(trend).toFixed(1)}`}</i></div>
            </div>
            <ColorGauge value={g.approval / 100} />
            <div className="row2">
              {info.needs.map((w) => <Want key={w}>{w}</Want>)}
              <Radical value={g.radicalism} />
            </div>
            {open === info.id && (
              <div>
                <H sub="in New York, as an example">What drives them</H>
                <WhyChips modifiers={populationApi.explainApproval(game, "NY", info.id).modifiers} />
              </div>
            )}
          </Card2>
        );
      })}
    </div>
  );
}

// the people tab of a state file
export function StatePeopleSection({ id }: { id: string }) {
  const game = useGame();
  const people = populationApi.getStatePeople(game, id);
  const [open, setOpen] = useState<GroupId | null>(null);
  if (!people) return <p className="empty">No data.</p>;
  const crime = populationApi.explainCrime(game, id);
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={populationApi.getStateMood(game, id) / 100} label="APPROVAL HERE" />}
        rows={[["Crime", `${Math.round(people.crime * 100)}%`], ["Radicals", `${Math.round(populationApi.getStateRadicalism(game, id) * 100)}%`]]}
      />
      <H sub="click a group to see why">Groups here</H>
      {GROUPS.map((info) => {
        const g = people.groups[info.id];
        return (
          <div key={info.id} className="fold" onClick={() => setOpen(open === info.id ? null : info.id)}>
            <Bar3 label={`${info.label}`} value={g.approval / 100} text={`${Math.round(g.approval)}%`} color={g.approval < 40 ? TONE.bad : g.approval > 60 ? TONE.good : TONE.blue} title={`${Math.round(g.share * 100)}% of the state`} />
            {open === info.id && <WhyChips modifiers={populationApi.explainApproval(game, id, info.id).modifiers} />}
          </div>
        );
      })}
      <H sub="what pushes it">Crime</H>
      <WhyChips modifiers={crime.modifiers} scale={100} unit=" pts" lowerIsBetter icon="crime" />
    </div>
  );
}
