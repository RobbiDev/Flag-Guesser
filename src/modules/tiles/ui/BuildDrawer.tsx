// build mode's drawer: the same left drawer every panel opens in, a paper sheet with folder tabs
// down its edge, one tab for what's built here and one for each kind of building. the sheet heads
// with the place (its city, its province, its spots), then lists what can go up as rows: the
// picture, what it does, what its neighbors would add on this spot, the cost and the weeks, and a
// button. every order is a real tiles order: the treasury pays, the clock builds.

import { useState, type ReactNode } from "react";
import { tilesApi, type Building, type BuildKind } from "../index";
import { territoryApi } from "../../territory";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import { Drawer } from "../../../ui/shell/Drawer";
import type { Order } from "../../../core";
import { thumb } from "./art";

const money = (n: number) => `$${n}M`;

export function BuildDrawer({ open, county, hex, done }: { open: boolean; county: number | null; hex: number | null; done: () => void }) {
  const g = useGameStore((s) => s.game)!;
  const order = useGameStore((s) => s.order);
  const [tab, setTab] = useState("");
  const map = mapHandle.map;
  const c = county !== null ? map?.counties[county] : undefined;

  if (!c) {
    return (
      <Drawer id="builddrawer" open={open} label="Build" tabs={[{ id: "build", label: "Build" }]} tab="build">
        <Guide />
      </Drawer>
    );
  }

  const tile = tilesApi.getTile(g, c.index), city = tilesApi.city(g, c.index);
  const slots = tilesApi.slots(g, c.index), used = tilesApi.used(g, c.index), hexes = tilesApi.hexCount(g, c.index);
  const home = tilesApi.homeOf(g, c.index), held = tilesApi.cityCounties(g, home);
  const stateSlots = tilesApi.stateSlots(g, c.state);
  // the picked spot: open, a building, or under the city
  const onHex = hex === null ? undefined : tile?.items.find((b) => b.hex === hex);
  const underCity = hex !== null && tilesApi.cityHexes(g, home).some((s) => s.county === c.index && s.hex === hex);
  const spot = hex !== null && !onHex && !underCity ? hex : undefined;
  // where a new building would go: the picked spot, or the next free one
  const target = spot ?? tilesApi.openHexes(g, c.index)[0];
  const items = tile?.items ?? [];
  const annexers = tilesApi.annexers(g, c.index);
  const place = city.name || c.name;

  const tabs = [{ id: "built", label: `Built${items.length ? ` · ${items.length}` : ""}` }, ...tilesApi.categories.map((k) => ({ id: k.id, label: k.name }))];
  const current = onHex ? "built" : tabs.some((t) => t.id === tab) ? tab : items.length ? "built" : city.level ? "housing" : "military";
  const cat = tilesApi.categories.find((k) => k.id === current);
  const options = tilesApi.kinds.filter((kind) => tilesApi.builds[kind].cat === current).map((kind) => ({ kind, def: tilesApi.builds[kind], why: tilesApi.whyNot(g, c.index, kind, spot) }));
  const canFound = tilesApi.canFound(g, c.index) && (options.some((o) => o.why === "Needs a town first") || current === "housing");
  const send = (o: Order, text: string) => order(o, text);
  const spotLine = hex === null ? (hexes ? "Click a hex on the map to pick the spot (at the City Level), or the next free one is used" : "") : `Spot ${hex + 1}: ${onHex ? tilesApi.builds[onHex.kind].name.toLowerCase() : underCity ? `part of ${city.name}` : "open, new buildings go here"}`;

  return (
    <Drawer id="builddrawer" open={open} label={`Build ${c.index}`} tabs={tabs} tab={current} onTab={setTab}>
      <div className="bd">
        <header className="bd-head">
          <span className="bd-tag">{city.level ? tilesApi.levelNames[city.level] : city.building ? "New town" : "Province"}</span>
          <h2>{place}</h2>
          <p>{city.name && city.name !== c.name ? `${c.name}, ` : ""}{territoryApi.getStateName(g, territoryApi.resolve(g, c.state))}{home !== c.index ? ` · part of ${city.name}` : ""}{tilesApi.coastal(g, c.index) ? " · on the water" : ""}</p>
          <button className="bd-close" onClick={done} title="Pick another province (Esc)">Done</button>
        </header>

        <div className="bd-facts">
          <Meter label="Spots here" used={used} total={slots} text={hexes ? `${used} of ${slots}` : "Too small"} />
          <Meter label="State buildings" used={stateSlots.used} total={stateSlots.total} text={`${stateSlots.used} of ${stateSlots.total}`} />
          {held.length > 1 && <div className="bd-fact"><b>{held.length}</b><span>provinces in {city.name}</span></div>}
        </div>
        {spotLine && <p className={`bd-spot ${hex !== null ? "on" : ""}`}>{spotLine}</p>}

        {current === "built" ? (
          <>
            {(annexers.length > 0 || tile?.annexing) && (
              <Section title="Grow the city" note="A city can take in the province next to it: its spots become the city's">
                {tile?.annexing && <p className="bd-empty">Joining {tilesApi.city(g, tile.annexing.by).name} in {tile.annexing.weeks} weeks.</p>}
                {annexers.map((into) => {
                  const by = tilesApi.city(g, into).name;
                  return (
                    <Row key={`annex${into}`} art="level1" name={`Annex into ${by}`} note={`Its spots become ${by}'s, and city buildings can go up here`}
                      cost={`${money(tilesApi.annex.cost)} · ${tilesApi.annex.weeks} wks`} action="Annex"
                      onClick={() => send({ type: "tiles/annex", county: c.index, into }, `${by} annexing ${c.name}, ${money(tilesApi.annex.cost)}, ${tilesApi.annex.weeks} weeks`)} />
                  );
                })}
              </Section>
            )}
            <Section title="Standing here" note={items.length ? "Click one to tear it down or stop it" : undefined}>
              {!items.length && <p className="bd-empty">{!hexes ? "Too small for a building of its own. A city next to it can annex it." : city.level ? "Nothing built yet. Pick a tab to build." : "Nothing built yet. Found a town (under Housing) for homes, factories and services; bases, airfields, defenses and farms need no town."}</p>}
              {items.map((b) => <BuiltRow key={b.id} b={b} here={onHex === b} county={c.index} place={place} lon={c.lon} lat={c.lat} />)}
            </Section>
          </>
        ) : (
          <Section title={cat?.name ?? ""} note={cat?.note}>
            {canFound && (
              <Row art="level1" name="Found a town" note="Homes, factories and services can go up once it stands" cost={`${money(tilesApi.foundTown.cost)} · ${tilesApi.foundTown.weeks} wks`} action="Found" featured
                onClick={() => send({ type: "tiles/found", county: c.index }, `New town going up in ${c.name}, ${c.state}`)} />
            )}
            {options.map(({ kind, def, why }) => (
              <Row key={kind} art={kind} name={def.name} note={def.note}
                cost={def.scope === "nation" ? `${money(def.cost)} · ${def.weeks} wks · ${tilesApi.nationCount(g, kind)}/${def.limit ?? 1}` : `${money(def.cost)} · ${def.weeks} wks`}
                why={why} bonus={why ? null : <Bonus kind={kind} county={c.index} hex={target} />} action="Build"
                onClick={() => send({ type: "tiles/build", county: c.index, kind, ...(spot !== undefined ? { hex: spot } : {}) }, `${def.name} going up in ${place}, ${money(def.cost)}, ${def.weeks} weeks`)} />
            ))}
          </Section>
        )}
      </div>
    </Drawer>
  );
}

// what to do before a province is picked
function Guide() {
  return (
    <div className="bd">
      <header className="bd-head">
        <span className="bd-tag">Build</span>
        <h2>Pick a province</h2>
        <p>Every province is filled with hexes, one building on each.</p>
      </header>
      <ol className="bd-steps">
        <li><b>Click a province</b> on the map. Gold outlines already have something built.</li>
        <li><b>Zoom in to the City Level</b> to see its hexes and pick the exact spot. Further out, the next free spot is used.</li>
        <li><b>Pick a building</b> from the tabs. Neighbors matter: an industrial zone by a rail yard makes more jobs, a suburb by smoke loses homes.</li>
        <li><b>Grow small cities</b> by annexing the province next door, from its Built tab.</li>
      </ol>
      <p className="bd-empty">Esc leaves build mode. B turns it back on.</p>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="bd-sec">
      <h3>{title}{note && <small>{note}</small>}</h3>
      <div className="bd-rows">{children}</div>
    </section>
  );
}

function Meter({ label, used, total, text }: { label: string; used: number; total: number; text: string }) {
  const full = total > 0 && used >= total;
  return (
    <div className="bd-fact">
      <b className={full ? "full" : ""}>{text}</b>
      <span>{label}</span>
      <i className="bd-bar"><i style={{ width: `${total ? Math.min(100, (used / total) * 100) : 0}%` }} className={full ? "full" : ""} /></i>
    </div>
  );
}

// one thing you can build or do
function Row({ art, name, note, cost, why, bonus, action, onClick, featured }: { art: string; name: string; note: string; cost: string; why?: string; bonus?: ReactNode; action: string; onClick: () => void; featured?: boolean }) {
  return (
    <button className={`bd-row ${featured ? "feat" : ""}`} disabled={!!why} onClick={onClick} title={why || note}>
      <span className="bd-art"><img src={thumb(art)} alt="" draggable={false} /></span>
      <span className="bd-text">
        <b>{name}</b>
        <small>{note}</small>
        {why ? <em className="bd-why">{why}</em> : bonus}
      </span>
      <span className="bd-cost">
        <small>{cost}</small>
        {!why && <span className="bd-go">{action}</span>}
      </span>
    </button>
  );
}

// what this building's neighbors add on that spot, like a civ district
function Bonus({ kind, county, hex, id }: { kind: BuildKind; county: number; hex: number | undefined; id?: number }) {
  const g = useGameStore((s) => s.game)!;
  const b = tilesApi.bonus(g, county, hex, kind, id);
  if (!b.notes.length) return null;
  return (
    <span className="bd-bonus">
      {b.notes.map((n, i) => <em key={i} className={n.bad ? "bad" : ""} title={n.why}>{n.text} · {n.why.toLowerCase()}</em>)}
    </span>
  );
}

// something standing here: a building (tear it down), a site (stop it), a base or the embassy row
function BuiltRow({ b, here, county, place, lon, lat }: { b: Building; here: boolean; county: number; place: string; lon: number; lat: number }) {
  const g = useGameStore((s) => s.game)!;
  const order = useGameStore((s) => s.order);
  const def = tilesApi.builds[b.kind];
  const status = b.razing ? `Coming down in ${b.razing} wk` : b.weeks ? `${b.weeks} weeks left` : "Standing";
  const cls = `bd-row built ${here ? "here" : ""} ${b.weeks || b.razing ? "wip" : ""}`;
  if (b.kind === "embassy_row") {
    return (
      <button className={`${cls} gov`} onClick={() => useGameStore.getState().showCard({ kind: "embassies", id: "USA", lon, lat })}>
        <span className="bd-art"><img src={thumb(b.kind)} alt="" draggable={false} /></span>
        <span className="bd-text"><b>{def.name}</b><small>Every foreign embassy in Washington</small></span>
        <span className="bd-cost"><small>State Dept.</small><span className="bd-go ghost">Embassies</span></span>
      </button>
    );
  }
  if (b.baseId) {
    return (
      <button className={`${cls} gov`} onClick={() => useGameStore.getState().setOpenPanel("military")} title="Opened and closed by the War Department">
        <span className="bd-art"><img src={thumb(b.kind)} alt="" draggable={false} /></span>
        <span className="bd-text"><b>{tilesApi.baseName(g, b.baseId) || def.name}</b><small>{def.name}, run by the War Department</small></span>
        <span className="bd-cost"><small>War Dept.</small><span className="bd-go ghost">Military</span></span>
      </button>
    );
  }
  const raze = Math.round(def.cost * tilesApi.raze.share * 100) / 100;
  return (
    <button className={cls} disabled={!!b.razing}
      title={b.weeks ? "Stop building it" : `Tear it down: ${money(raze)}, ${tilesApi.raze.weeks} weeks`}
      onClick={() => order({ type: "tiles/raze", county, buildingId: b.id }, b.weeks ? `Stopped the ${def.name.toLowerCase()} in ${place}` : `Tearing down a ${def.name.toLowerCase()} in ${place}`)}>
      <span className="bd-art"><img src={thumb(b.weeks || b.razing ? "construction" : b.kind)} alt="" draggable={false} /></span>
      <span className="bd-text">
        <b>{def.name}</b>
        <small className={b.weeks || b.razing ? "busy" : ""}>{status}{b.hex !== undefined ? ` · spot ${b.hex + 1}` : ""}</small>
        {!b.seed && <Bonus kind={b.kind} county={county} hex={b.hex} id={b.id} />}
      </span>
      <span className="bd-cost">
        {!b.razing && <small>{b.weeks ? "Stop" : `${money(raze)} · ${tilesApi.raze.weeks} wks`}</small>}
        {!b.razing && <span className="bd-go danger">{b.weeks ? "Stop" : "Tear down"}</span>}
      </span>
    </button>
  );
}
