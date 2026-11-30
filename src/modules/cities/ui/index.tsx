// cities on the map: the city field card, the city file (districts and services), the cities tab
// of a state file, and the zoom-in editor

import { useState } from "react";
import { citiesApi, type DistrictKind, type Service } from "../index";
import { localgovApi } from "../../localgov";
import { useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { Bar3, Card2, H, Person, Stamp, TONE, Tile } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { pct } from "../../../ui/format";
import { enterCity } from "../../../ui/shell/FieldCard";

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

export function CitySection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [cell, setCell] = useState<number | null>(null);
  const city = citiesApi.getCity(game, id);
  if (!city) return <p className="empty">Unknown city.</p>;
  const stats = citiesApi.stats(game, city);
  const growth = citiesApi.growth(game, city);
  const mayor = localgovApi.getMayor(game, city.id);
  const kinds = Object.keys(citiesApi.districts) as DistrictKind[];
  return (
    <div>
      <h2>{city.name}</h2>
      <p className="lede">Known for {city.industry.join(", ") || "not much yet"}. Zoom deep into it on the map to run it block by block.</p>
      <div className="split">
        {mayor ? <Person name={mayor.name} lines={`Mayor, ${mayor.party === "D" ? "Democrat" : "Republican"}`} /> : <div />}
        <div className="split">
          <Tile label="People" value={`${Math.round(city.population)}K`} trend={`${growth.value >= 0 ? "▲" : "▼"} ${pct(Math.abs(growth.value))}`} up={growth.value >= 0} />
          <Tile label="Housing" value={`${Math.round(stats.housing)}K`} />
          <Tile label="Jobs for" value={`${Math.round(stats.jobCapacity)}K`} />
          <Tile label="Crime" value={pct(stats.crime, 0)} />
        </div>
      </div>
      <H sub="click a district to rezone it">Districts</H>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${citiesApi.gridWidth}, 1fr)`, gap: 2, maxWidth: 420 }}>
        {city.grid.map((k, i) => (
          <button key={i} title={citiesApi.districts[k].label} onClick={() => setCell(cell === i ? null : i)}
            style={{ aspectRatio: "1", border: cell === i ? "2px solid #d6ad55" : "1px solid rgba(42,35,26,.5)", background: hex(citiesApi.districts[k].color), cursor: "pointer", padding: 0 }} />
        ))}
      </div>
      {cell !== null && (
        <div className="row2" style={{ marginTop: 6 }}>
          <span className="mini">District {cell + 1}, now {citiesApi.districts[city.grid[cell]].label}:</span>
          {kinds.filter((k) => k !== city.grid[cell] && (k !== "port" || city.port)).map((k) => (
            <button key={k} className="pbtn" onClick={() => dispatch({ type: "cities/zone", cityId: city.id, districtIndex: cell, district: k })}>
              {citiesApi.districts[k].label}{citiesApi.districts[k].cost ? <small>${citiesApi.districts[k].cost}M</small> : null}
            </button>
          ))}
        </div>
      )}
      <H sub={`about $${citiesApi.serviceCost(city).toFixed(1)}M a year in grants`}>Services</H>
      {(Object.keys(citiesApi.services) as Service[]).map((service) => (
        <div key={service} className="row">
          <div style={{ flex: 1 }}><Bar3 label={`${citiesApi.services[service].label} ${city.services[service]}`} value={Math.min(1, stats.coverage[service])} text={pct(Math.min(1, stats.coverage[service]), 0)} color={stats.coverage[service] < 0.6 ? TONE.bad : TONE.good} /></div>
          <button className="pbtn" onClick={() => dispatch({ type: "cities/service", cityId: city.id, service, delta: -1 })}>−</button>
          <button className="pbtn" onClick={() => dispatch({ type: "cities/service", cityId: city.id, service, delta: 1 })}>+</button>
        </div>
      ))}
      <div className="btns">
        <button className="pbtn" disabled={city.rows >= citiesApi.maxRows} onClick={() => dispatch({ type: "cities/expand", cityId: city.id })}>Expand the city limits<small>$8M</small></button>
        <button className="pbtn" onClick={() => { useGameStore.getState().openFile(null); enterCity(city.lon, city.lat); }}>Enter the city</button>
      </div>
    </div>
  );
}

// the cities tab of a state file, and founding a new town
export function StateCitiesSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const openFile = useGameStore((s) => s.openFile);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"planned" | "military" | "company">("planned");
  const cities = citiesApi.getCitiesIn(game, id);
  return (
    <div>
      <h2>Cities</h2>
      <p className="lede">{cities.length ? `${cities.length} big cit${cities.length > 1 ? "ies" : "y"} in this state.` : "No big cities. You could found one."}</p>
      {cities.map((c) => (
        <Card2 key={c.id} onClick={() => openFile({ kind: "city", id: c.id })}>
          <div className="lawc"><div><b>{c.name}</b><small>{Math.round(c.population)}K people. {c.industry.join(", ")}</small></div><Stamp tone="black">Open</Stamp></div>
        </Card2>
      ))}
      <H sub="$40M">Found a town</H>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <input placeholder="Town name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="planned">Planned town</option>
          <option value="military">Military town</option>
          <option value="company">Company town</option>
        </select>
        <button className="pbtn" disabled={!name.trim()} onClick={() => { dispatch({ type: "cities/found", name, stateId: id, kind }); setName(""); }}>Found it</button>
      </div>
    </div>
  );
}

export const cityCard: CardSource = {
  kind: "city",
  header: (game, id) => {
    const c = citiesApi.getCity(game, id);
    if (!c) return null;
    const mayor = localgovApi.getMayor(game, id);
    return { title: c.name, sub: `${Math.round(c.population).toLocaleString("en-US")}K people.${mayor ? ` Mayor ${mayor.name} (${mayor.party}).` : ""}`, stamp: "City", stampTone: "black" };
  },
  meters: (game, id) => {
    const c = citiesApi.getCity(game, id);
    if (!c) return [];
    const s = citiesApi.stats(game, c);
    return [
      { label: "Jobs filled", value: Math.min(1, s.jobCapacity / Math.max(1, c.population)), text: pct(Math.min(1, s.jobCapacity / Math.max(1, c.population)), 0) },
      { label: "Housing", value: Math.min(1, s.housing / Math.max(1, c.population)), text: pct(Math.min(1, s.housing / Math.max(1, c.population)), 0) },
      { label: "Crime", value: s.crime, text: pct(s.crime, 0) },
    ];
  },
  actions: (game, id) => {
    const c = citiesApi.getCity(game, id);
    if (!c) return [];
    const takeover = localgovApi.getMeasures(game, c.stateId).find((m) => m.kind === "city_takeover" && m.cityId === id);
    return [
      { id: "enter", label: "Enter the city", hint: "or just keep zooming in", ui: "enter_city" },
      { id: "police", label: "Fund city police", hint: "one more level, crime down", disabled: c.services.police >= 5, order: { type: "cities/service", cityId: id, service: "police", delta: 1 }, orderText: `More police for ${c.name}` },
      { id: "expand", label: "Expand the limits", hint: "$8M, room to grow", disabled: c.rows >= citiesApi.maxRows, order: { type: "cities/expand", cityId: id }, orderText: `${c.name} city limits expanded` },
      takeover
        ? { id: "takeover", label: "Give city hall back", hint: "the mayor returns", order: { type: "localgov/lift", measureId: takeover.id }, orderText: `${c.name} gets its mayor back` }
        : { id: "takeover", label: "Take over city hall", hint: `${localgovApi.measures.city_takeover.capital} capital, a federal administrator`, order: { type: "localgov/impose", kind: "city_takeover", stateId: c.stateId, cityId: id }, orderText: `A federal administrator takes over ${c.name}` },
      { id: "file", label: "Open city file", hint: "districts and services", ui: "file" },
    ];
  },
};

export const cityFileTabs: FileTab[] = [
  { kind: "city", id: "city", label: "City file", component: CitySection },
  { kind: "state", id: "cities", label: "Cities", component: StateCitiesSection },
];

export { CityEditor, useInCity } from "./CityEditor";
export { citiesMode } from "./mapModes";
