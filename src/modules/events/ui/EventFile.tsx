// an event in the bottom folder: a scene banner with the title and place, the story, a quoted
// person with a portrait, "why did this happen?" as linked boxes, and numbered choice cards with
// effect chips. number keys 1 to 9 pick a choice (see the shell's hotkeys).

import { useEffect, useState } from "react";
import { describeEffect, eventsApi, fillText, type EventEffect, type EventInstance, type SceneDef } from "../index";
import { territoryApi } from "../../territory";
import { localgovApi } from "../../localgov";
import { departmentsApi } from "../../departments";
import { congressApi } from "../../congress";
import { clockApi } from "../../clock";
import { addDays, type GameState, type Order } from "../../../core";
import { project } from "../../../render/geo";
import { useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { mapHandle } from "../../../ui/shell/MapStage";
import { Chips, Portrait, Stamp, type Effect } from "../../../ui/kit";
import { Photo, pictureFor, type PictureId } from "../../../ui/eventArt";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// the orders the numbered choices send, in order
export function eventChoiceOrders(game: GameState, instanceId: string): Order[] {
  const instance = eventsApi.getPending(game).find((p) => p.id === instanceId);
  if (!instance) return [];
  const scene = eventsApi.getScene(instance.eventId);
  if (scene) {
    const beat = scene.beats.find((b) => b.id === (instance.beat ?? scene.beats[0].id)) ?? scene.beats[0];
    return beat.choices.map((_, i) => ({ type: "events/scene_choice", instanceId, choiceIndex: i }));
  }
  return eventsApi.getDef(instance.eventId).options.map((o) => ({ type: "events/choose", instanceId, optionId: o.id }));
}

// is this effect good for you? (more crime is bad, more money is good)
const LOWER_IS_BETTER = new Set(["radicalism", "crime", "unemployment", "slump", "tension"]);
const FX_ICON: Record<string, string> = {
  approval: "approval", radicalism: "unrest", crime: "crime", money: "treasury", unemployment: "jobs", capital: "capital",
  opinion: "opinion", tension: "opinion", stability: "stability", law: "law", bill: "law", capacity: "jobs", slump: "jobs", infrastructure: "jobs",
};
export function effectChips(game: GameState, effects: EventEffect[], stateId?: string, vars: Record<string, string> = {}): Effect[] {
  return effects.flatMap((e) => {
    const text = describeEffect(game, e, stateId, vars);
    if (!text) return [];
    const v = e.value ?? 0;
    const good = e.kind === "law" || e.kind === "bill" ? true : LOWER_IS_BETTER.has(e.kind) ? v < 0 : v > 0;
    return [{ icon: FX_ICON[e.kind] ?? "law", text, good }];
  });
}

// who briefs you on this event, and what they say
function voiceFor(game: GameState, instance: EventInstance, text: string, kicker: string): { name: string; role: string; line: string } {
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  const line = (sentences[sentences.length - 1] ?? text).trim();
  const k = kicker.toLowerCase();
  if (/capitol|congress|senate|house/.test(k)) {
    const leader = congressApi.getLeader(game, "Senate Majority Leader");
    if (leader) return { name: leader.name, role: "Senate Majority Leader", line };
  }
  if (/europe|asia|world|abroad|league|africa|pacific|london|paris|berlin|tokyo|rome|moscow|madrid|geneva/.test(k)) {
    const sec = departmentsApi.getSecretary(game, "state");
    if (sec) return { name: sec.name, role: "Secretary of State", line };
  }
  const treasury = departmentsApi.getSecretary(game, "treasury");
  if (/bank|market|treasury|wall street/.test(k) && treasury) return { name: treasury.name, role: "Secretary of the Treasury", line };
  const gov = instance.stateId ? localgovApi.getGovernor(game, instance.stateId) : undefined;
  if (gov) return { name: gov.name, role: `Governor of ${territoryApi.getStateName(game, instance.stateId!)}`, line };
  return { name: "Stephen Early", role: "Press Secretary", line };
}

export function EventFile({ instanceId, onClose }: { instanceId: string; onClose: () => void }) {
  const game = useGame();
  const instance = eventsApi.getPending(game).find((p) => p.id === instanceId);
  const resolved = !instance;
  // decided: put the folder away
  useEffect(() => { if (resolved) onClose(); }, [resolved, onClose]);
  // frame the place behind the card
  useEffect(() => {
    const s = instance?.stateId ? territoryApi.getState(game, territoryApi.resolve(game, instance.stateId)) : undefined;
    const map = mapHandle.map;
    if (s && map) map.flyToWorld(project(s.centroid), Math.max(map.cam.k, 5.6), 0.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instanceId]);
  if (!instance) return null;
  const scene = eventsApi.getScene(instance.eventId);
  return scene ? <ScenePlay instance={instance} scene={scene} onClose={onClose} /> : <EventCardView instance={instance} onClose={onClose} />;
}

// an event's press photo: from its id and words (the id says the most: "steel_strike", "bank_panic")
export function eventPicture(eventId: string, text: string, setting?: string): PictureId {
  return pictureFor(`${eventId.replace(/_/g, " ")} ${text}`, setting);
}

function Banner({ title, place, pic, date }: { title: string; place: string; pic: PictureId; date: string }) {
  return (
    <div className="scene">
      <Photo id={pic} size="banner" />
      <div className="cap">
        <small>{place}, {date}</small>
        <h2>{title}</h2>
      </div>
    </div>
  );
}

function WhyBoxes({ instance }: { instance: EventInstance }) {
  if (!instance.causes.length) return null;
  return (
    <>
      <div className="h">Why did this happen?</div>
      <div className="chain">
        {instance.causes.map((c, i) => (
          <span key={i} style={{ display: "contents" }}>
            <span title={c.detail}>{c.label}</span>
            {i < instance.causes.length - 1 && <i>→</i>}
          </span>
        ))}
      </div>
    </>
  );
}

function dateOf(game: GameState, day: number) {
  const d = addDays(clockApi.getDate(game), day - game.meta.day);
  return `${d.day} ${MONTHS[d.month - 1]} ${d.year}`;
}

function EventCardView({ instance, onClose }: { instance: EventInstance; onClose: () => void }) {
  const game = useGame();
  const dispatch = useGameStore((s) => s.dispatch);
  const def = eventsApi.getDef(instance.eventId);
  const title = fillText(def.title, instance.vars);
  const text = fillText(def.text, instance.vars);
  const kicker = fillText(def.kicker, instance.vars);
  const stateName = instance.stateId ? territoryApi.getStateName(game, instance.stateId) : "";
  const place = !stateName || kicker.includes(stateName) ? kicker : /capitol|washington|white house/i.test(kicker) ? kicker : `${kicker}, ${stateName}`;
  const voice = voiceFor(game, instance, text, kicker);
  const orders = eventChoiceOrders(game, instance.id);
  return (
    <div>
      <Banner title={title} place={place} pic={eventPicture(def.id, `${kicker} ${title} ${text}`)} date={dateOf(game, instance.day)} />
      <div className="evbody">
      <div className="evleft">
      {def.important && <Stamp>Urgent</Stamp>}
      <p className="evtext">{text}</p>
      <div className="voice">
        <Portrait name={voice.name} />
        <div><blockquote>"{voice.line}"</blockquote><cite>{voice.name}, {voice.role}</cite></div>
      </div>
      <WhyBoxes instance={instance} />
      </div>
      <div className="evright">
      <div className="h">{def.options.length === 1 ? "Nothing to decide" : "Your call"}{def.options.length > 1 && <small>keys 1 to {def.options.length}</small>}</div>
      {def.options.length === 1 ? (
        // nothing to decide: what it means, and one button to acknowledge it
        <div className="ack">
          {effectChips(game, def.options[0].effects, instance.stateId, instance.vars).length > 0 && (
            <><div className="h">What it means</div><Chips effects={effectChips(game, def.options[0].effects, instance.stateId, instance.vars)} /></>
          )}
          <button className="ackbtn" autoFocus onClick={() => dispatch(orders[0])}>{fillText(def.options[0].label, instance.vars)}<small>Enter</small></button>
        </div>
      ) : (
        <>
          <div className="choices">
            {def.options.map((option, i) => (
              <button key={option.id} className="choice" onClick={() => dispatch(orders[i])}>
                <span className="n">{i + 1}</span>
                <span>
                  <b>{fillText(option.label, instance.vars)}</b>
                  <Chips effects={effectChips(game, option.effects, instance.stateId, instance.vars)} />
                  {option.next && <small className="mini">This won't be the end of it.</small>}
                </span>
              </button>
            ))}
          </div>
          <div className="btns"><button className="pbtn" onClick={onClose}>Decide later</button></div>
        </>
      )}
      </div>
      </div>
    </div>
  );
}

function ScenePlay({ instance, scene, onClose }: { instance: EventInstance; scene: SceneDef; onClose: () => void }) {
  const game = useGame();
  const dispatch = useGameStore((s) => s.dispatch);
  const [showLog, setShowLog] = useState(false);
  const def = eventsApi.getDef(instance.eventId);
  const beat = scene.beats.find((b) => b.id === (instance.beat ?? scene.beats[0].id)) ?? scene.beats[0];
  const speaker = scene.cast.find((c) => c.id === beat.speaker);
  const fill = (t: string) => fillText(t, instance.vars);
  const title = fill(def.title);
  const place = instance.stateId ? territoryApi.getStateName(game, instance.stateId) : fill(def.kicker);
  return (
    <div>
      <Banner title={title} place={place} pic={eventPicture(def.id, `${title} ${fill(def.text)}`, scene.setting)} date={dateOf(game, instance.day)} />
      <div className="evbody">
      <div className="evleft">
      <p className="evtext">{fill(def.text)}</p>
      {(instance.transcript ?? []).length > 0 && (
        <button className="pbtn" onClick={() => setShowLog(!showLog)}>{showLog ? "Hide what was said" : "What was said so far"}</button>
      )}
      {showLog && (instance.transcript ?? []).map((t, i) => (
        <p key={i} className="log"><b>{t.speaker === "you" ? "You" : fill(scene.cast.find((c) => c.id === t.speaker)?.name ?? "")}:</b> {fill(t.line)}</p>
      ))}
      <div className="voice">
        <Portrait name={fill(speaker?.name ?? "Speaker")} />
        <div><blockquote>"{fill(beat.line)}"</blockquote><cite>{fill(speaker?.name ?? "")}, {fill(speaker?.role ?? "")}</cite></div>
      </div>
      <WhyBoxes instance={instance} />
      </div>
      <div className="evright">
      <div className="h">Your answer<small>keys 1 to {beat.choices.length}</small></div>
      <div className="choices">
        {beat.choices.map((choice, i) => (
          <button key={i} className="choice" onClick={() => dispatch({ type: "events/scene_choice", instanceId: instance.id, choiceIndex: i })}>
            <span className="n">{i + 1}</span>
            <span><b>{fill(choice.label)}</b><Chips effects={effectChips(game, choice.effects, instance.stateId, instance.vars)} /></span>
          </button>
        ))}
      </div>
      <div className="btns">
        <button className="pbtn" title="Quicker, but the outcome is a bit worse on average" onClick={() => dispatch({ type: "events/auto_resolve", instanceId: instance.id })}>Let your staff handle it<small>auto-resolve, a bit worse on average</small></button>
        <button className="pbtn" onClick={onClose}>Decide later</button>
      </div>
      </div>
      </div>
    </div>
  );
}
