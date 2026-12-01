// the main menu, hoi style. the world map is always behind it: blurred on the title page (continue,
// new game, load, settings), sharp on the new game page, where you pick a start date and a country:
// the majors as big flags, a curated row of others, or any country by clicking it on the map. picking
// one opens a confirm window. only the united states is playable for now; the rest say so.

import { useEffect, useMemo, useRef, useState } from "react";
import { scenarios, buildScenario } from "../scenarios";
import { COUNTRY_SEEDS } from "../scenarios/1936/countries";
import { ProvinceMap, type MapPaint } from "../render/ProvinceMap";
import { shade } from "../render/geo";
import { graphForScenario } from "../modules/theater";
import { useGameStore } from "./store";
import { listSaves, loadFromSlot, importSaveFile } from "./saves";
import { setupCustomGame, type Difficulty } from "./customGame";
import { advisorEnabled, setAdvisorEnabled } from "./Advisor";
import { loadMapData } from "./shell/MapStage";
import { politicalColor, usPolitical } from "./mapkit";
import { Flag } from "./flags";
import { Icon } from "./kit";

type Page = "title" | "new" | "load" | "settings";
const PLAYABLE = new Set(["USA"]);
const MAJORS = ["USA", "GBR", "FRA", "GER", "ITA", "JPN", "SOV"];
const OTHERS = ["CHN", "CAN", "MEX", "ESP", "POL", "CZE", "TUR", "BRA", "ARG", "AST", "SWE", "ETH"];
const GOV: Record<string, string> = { democracy: "Democracy", fascist: "Fascist state", communist: "Communist state", monarchy: "Monarchy", authoritarian: "Authoritarian regime", colony: "Colony" };
// a few lines on where each country stands on january 1, 1936
const HISTORY: Record<string, string> = {
  USA: "Six years into the Depression, one worker in six has no job. Roosevelt's New Deal is remaking the government, and the Supreme Court is striking it down piece by piece. Abroad, the country wants nothing to do with Europe's quarrels.",
  GBR: "The empire on which the sun never sets is tired and short of money. Baldwin's government hopes the League and a little rearmament will keep the peace in Europe.",
  FRA: "France has the largest army in western Europe and the Maginot Line to hide behind, but its governments fall every few months and the left and right are at each other's throats.",
  GER: "Three years into Hitler's rule the Reich is rearming openly, unemployment is falling, and the Rhineland is still demilitarized. Not for long.",
  ITA: "Mussolini's armies are deep in Ethiopia, and the League's sanctions have pushed Rome toward Berlin.",
  JPN: "Japan holds Manchuria and wants more of China. The army answers to no one, and young officers dream of a coup.",
  SOV: "Stalin's five-year plans are building factories at a terrible cost. The purges are about to begin.",
  CHN: "Chiang Kai-shek's Nationalists hold the coast and fight the Communists inland, while Japan eats away at the north.",
  CAN: "A dominion of the crown, hit hard by the Depression, with Mackenzie King back in power.",
  MEX: "Cardenas is breaking up the great estates and eyeing the foreign oil companies.",
  ESP: "The Republic is split down the middle. Elections are weeks away, and civil war is months away.",
  POL: "Wedged between Germany and the Soviet Union, Poland trusts its alliance with France and its own cavalry.",
  CZE: "A democracy with a fine army and a German minority Berlin is watching closely.",
  TUR: "Ataturk's republic is modernizing at speed and keeping out of everyone's wars.",
  BRA: "Vargas rules the largest country in South America and is drifting toward dictatorship.",
  ARG: "Rich in beef and grain, ruled by a conservative elite, and leaning toward Europe.",
  AST: "A dominion far from the empire's center, worried about Japan.",
  SWE: "Neutral, prosperous and building a welfare state.",
  ETH: "The last free kingdom in Africa is fighting Italy's invasion alone.",
};

let menuScenario: ReturnType<typeof buildScenario> | null = null;
const scenario = () => (menuScenario ??= buildScenario("1936"));

export function MainMenu() {
  const [page, setPage] = useState<Page>("title");
  const [picked, setPicked] = useState<string>("USA");
  const [picking, setPicking] = useState(false); // "other countries": pick on the map
  const [confirm, setConfirm] = useState(false);
  const saves = listSaves();
  const loadGame = useGameStore((s) => s.loadGame);
  const latest = saves[0];
  return (
    <div className={`mmenu ${page}`}>
      <MenuMap sharp={page === "new"} selected={page === "new" ? picked : null} clickable={page === "new"} onPick={(id) => { setPicked(id); setPicking(false); }} />
      {page === "title" && (
        <div className="mm-title">
          <div className="mm-logo"><b>Mandate</b><span>Run the country. Inside and out.</span></div>
          <nav className="mm-box steel">
            {latest && <button onClick={() => loadGame(loadFromSlot(latest.slot))}>Continue<small>{latest.label}</small></button>}
            <button className="mm-main" onClick={() => setPage("new")}>New game</button>
            <button onClick={() => setPage("load")}>Load game</button>
            <button onClick={() => setPage("settings")}>Settings</button>
          </nav>
        </div>
      )}
      {page === "load" && <LoadPage onBack={() => setPage("title")} />}
      {page === "settings" && <SettingsPage onBack={() => setPage("title")} />}
      {page === "new" && !picking && <NewGame picked={picked} setPicked={setPicked} onOthers={() => setPicking(true)} onBack={() => setPage("title")} onSelect={() => setConfirm(true)} />}
      {page === "new" && picking && (
        <div className="mm-pickbar steel">
          <b>Click a country on the map</b>
          <button onClick={() => setPicking(false)}>Back to the list</button>
        </div>
      )}
      {confirm && <ConfirmStart id={picked} onCancel={() => setConfirm(false)} />}
    </div>
  );
}

// ---------- the map behind the menu: our map, just the land and colors ----------
function MenuMap({ sharp, selected, clickable, onPick }: { sharp: boolean; selected: string | null; clickable: boolean; onPick: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<ProvinceMap | null>(null);
  const pickRef = useRef({ clickable, onPick });
  pickRef.current = { clickable, onPick };
  const paintFor = (sel: string | null): MapPaint => ({
    id: `menu:${sel ?? ""}`,
    terrain: true,
    county: (c) => (sel && sel !== "USA" ? shade(usPolitical(c.state), -0.4) : sel === "USA" ? shade(usPolitical(c.state), 0.18) : usPolitical(c.state)),
    country: (r) => (sel && r.owner !== sel ? shade(politicalColor(r.owner), -0.4) : sel === r.owner ? shade(politicalColor(r.owner), 0.2) : politicalColor(r.owner)),
  });
  useEffect(() => {
    const map = new ProvinceMap(ref.current!);
    mapRef.current = map;
    // no labels, no cities: just the map
    map.layers.push({ suppressLabels: () => true });
    const g = graphForScenario(scenario());
    map.onClick = (hit) => {
      if (!pickRef.current.clickable || !hit) return;
      const id = hit.kind === "county" ? "USA" : hit.kind === "country" ? hit.country.owner : hit.kind === "foreign" ? g?.owner[hit.province.index] : null;
      if (id && COUNTRY_SEEDS.some((c) => c.id === id)) pickRef.current.onPick(id);
    };
    let alive = true;
    loadMapData().then(([file, regions, states]) => {
      if (!alive) return;
      map.load(file, regions, states, (owner) => COUNTRY_SEEDS.find((c) => c.id === owner)?.name ?? owner);
      map.setPaint(paintFor(null));
      map.flyTo(-20, 32, 1.05);
      fetch(`${import.meta.env.BASE_URL}maps/lakes.json`).then((r) => r.json()).then((f) => alive && map.loadLakes(f)).catch(() => undefined);
      fetch(`${import.meta.env.BASE_URL}maps/world-provinces.json`).then((r) => r.json()).then((f) => alive && map.loadForeign(f)).catch(() => undefined);
    });
    return () => { alive = false; map.destroy(); mapRef.current = null; };
  }, []);
  useEffect(() => { mapRef.current?.setPaint(paintFor(selected)); }, [selected]);
  return <canvas ref={ref} className={`mm-map ${sharp ? "sharp" : ""} ${clickable ? "click" : ""}`} aria-label="World map" />;
}

// ---------- new game: start date, the countries, and the one you picked ----------
function NewGame({ picked, setPicked, onOthers, onBack, onSelect }: { picked: string; setPicked: (id: string) => void; onOthers: () => void; onBack: () => void; onSelect: () => void }) {
  const [scenarioId, setScenarioId] = useState("1936");
  const seed = COUNTRY_SEEDS.find((c) => c.id === picked);
  return (
    <>
      <div className="mm-dates steel">
        {scenarios.map((s) => (
          <button key={s.id} aria-pressed={s.id === scenarioId} disabled={!s.playable} title={s.playable ? s.date : "Coming soon"} onClick={() => setScenarioId(s.id)}>
            <b>{s.id}</b><span>{s.name}</span>{!s.playable && <small>Soon</small>}
          </button>
        ))}
      </div>
      <section className="mm-select steel" aria-label="Select country">
        <div className="mm-group"><span>Major powers</span></div>
        <div className="mm-majors">
          {MAJORS.map((id) => (
            <button key={id} className={`mm-major ${picked === id ? "on" : ""}`} aria-pressed={picked === id} onClick={() => setPicked(id)}>
              <span className="mm-flagbox"><Flag id={id} className="mm-bigflag" /></span>
              <span className="mm-name">{COUNTRY_SEEDS.find((c) => c.id === id)?.name}</span>
            </button>
          ))}
          <button className="mm-major other" onClick={onOthers}>
            <span className="mm-flagbox"><span className="mm-globe"><Icon name="world" /></span></span>
            <span className="mm-name">Pick on map</span>
          </button>
        </div>
        <div className="mm-group"><span>Other nations</span></div>
        <div className="mm-others">
          {OTHERS.map((id) => (
            <button key={id} className={picked === id ? "on" : ""} aria-pressed={picked === id} title={COUNTRY_SEEDS.find((c) => c.id === id)?.name} onClick={() => setPicked(id)}>
              <Flag id={id} className="mm-smallflag" />
            </button>
          ))}
        </div>
        {seed && (
          <div className="mm-detail">
            <div className="mm-info paper">
              <h3>Information</h3>
              <dl>
                <div><dt>Leader</dt><dd>{seed.leader || "Not yet known"}</dd></div>
                <div><dt>Government</dt><dd>{GOV[seed.government] ?? seed.government}</dd></div>
                <div><dt>Capital</dt><dd>{seed.capital}</dd></div>
                <div><dt>Army</dt><dd>{seed.army}K men</dd></div>
                <div><dt>Economy</dt><dd>${seed.gdp}B</dd></div>
              </dl>
            </div>
            <div className="mm-center">
              <b>{seed.name}</b>
              <Flag id={seed.id} className="mm-centerflag" />
              <span className={PLAYABLE.has(seed.id) ? "ok" : "no"}>{PLAYABLE.has(seed.id) ? "Playable" : "Not playable yet"}</span>
              <div className="mm-btns">
                <button onClick={onBack}>Back</button>
                <button className="go" onClick={onSelect}>Select</button>
              </div>
            </div>
            <div className="mm-history paper">
              <h3>Brief history</h3>
              <p>{HISTORY[seed.id] ?? `${seed.name} in 1936: ${GOV[seed.government]?.toLowerCase() ?? "a nation"}, its capital ${seed.capital}.`}</p>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

// ---------- the confirm window ----------
function ConfirmStart({ id, onCancel }: { id: string; onCancel: () => void }) {
  const startGame = useGameStore((s) => s.startGame);
  const seed = COUNTRY_SEEDS.find((c) => c.id === id)!;
  const playable = PLAYABLE.has(id);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [mode, setMode] = useState<"historical" | "dynamic">("historical");
  const [leaderName, setLeaderName] = useState(seed.leader || "");
  const seedNum = useMemo(() => Math.floor(Math.random() * 1e9), []);
  const begin = () => startGame("1936", seedNum, (game) => setupCustomGame(game, { leaderName: leaderName || seed.leader, difficulty, mode }));
  return (
    <div className="confirm" role="dialog" aria-label={`Play as ${seed.name}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="cf-sheet steel mm-confirm">
        <Flag id={id} className="mm-cflag" />
        <span className="cf-where">January 1, 1936</span>
        <h3>Play as {seed.name}?</h3>
        {playable ? (
          <>
            <div className="mm-opts">
              <label>Leader<input value={leaderName} onChange={(e) => setLeaderName(e.target.value)} /></label>
              <label>Difficulty<select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}><option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></label>
              <label>History<select value={mode} onChange={(e) => setMode(e.target.value as "historical" | "dynamic")}><option value="historical">Historical</option><option value="dynamic">Dynamic</option></select></label>
            </div>
            <div className="cf-btns">
              <button className="cf-yes" autoFocus onClick={begin}>Start</button>
              <button onClick={onCancel}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <div className="cf-what"><b>Not playable yet</b><p>Only the United States can be played for now. {seed.name} is on the map and acts on its own; playing it is coming.</p></div>
            <div className="cf-btns"><button className="cf-yes" autoFocus onClick={onCancel}>Back</button></div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- load and settings ----------
function LoadPage({ onBack }: { onBack: () => void }) {
  const loadGame = useGameStore((s) => s.loadGame);
  const [error, setError] = useState<string | null>(null);
  const saves = listSaves();
  return (
    <div className="mm-title">
      <section className="mm-box mm-page steel">
        <h2>Load game</h2>
        {saves.length === 0 && <p className="mm-note">No saves yet.</p>}
        {saves.map((save) => (
          <button key={save.slot} className="mm-slot" onClick={() => { try { loadGame(loadFromSlot(save.slot)); } catch (err) { setError((err as Error).message); } }}>
            <b>{save.slot === "autosave" ? "Autosave" : `Slot ${save.slot}`}</b>
            <span>{save.label}</span>
          </button>
        ))}
        <button onClick={() => document.getElementById("mm-import")?.click()}>Import a save file</button>
        <input id="mm-import" type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try { loadGame(await importSaveFile(file)); } catch (err) { setError((err as Error).message); }
        }} />
        {error && <p className="mm-note bad">{error}</p>}
        <button className="mm-back" onClick={onBack}>Back</button>
      </section>
    </div>
  );
}

function SettingsPage({ onBack }: { onBack: () => void }) {
  const [, bump] = useState(0);
  return (
    <div className="mm-title">
      <section className="mm-box mm-page steel">
        <h2>Settings</h2>
        <label className="pm-check">
          <input type="checkbox" defaultChecked={advisorEnabled()} onChange={(e) => { setAdvisorEnabled(e.target.checked); bump((n) => n + 1); }} />
          <span><b>Chief of staff tips</b><small>Advice slips about what needs your attention</small></span>
        </label>
        <button className="mm-back" onClick={onBack}>Back</button>
      </section>
    </div>
  );
}
