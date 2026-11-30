// the event card (with the why button) and the scene player

import { useState } from "react";
import { describeEffect, eventsApi, fillText, type EventInstance, type SceneDef } from "../index";
import { territoryApi } from "../../territory";
import { clockApi } from "../../clock";
import { formatDate, addDays } from "../../../core";
import { useDispatch, useGame } from "../../../ui/components";
import { SceneStage } from "./SceneStage";

export function EventOverlay() {
  const game = useGame();
  const pending = eventsApi.getPending(game);
  const [hidden, setHidden] = useState<string | null>(null);
  const instance = pending.find((p) => p.id !== hidden) ?? null;
  if (!instance) {
    if (pending.length) return <button className="primary" style={{ position: "absolute", top: 54, left: "50%", zIndex: 31 }} onClick={() => setHidden(null)}>{pending.length} event waiting</button>;
    return null;
  }
  const scene = eventsApi.getScene(instance.eventId);
  return (
    <div className="overlay">
      {scene ? <ScenePlayer instance={instance} scene={scene} /> : <EventCard instance={instance} onLater={() => setHidden(instance.id)} />}
    </div>
  );
}

export function WhyChain({ instance }: { instance: EventInstance }) {
  return (
    <div className="why">
      <div className="kicker" style={{ fontFamily: "var(--font-head)", color: "var(--accent)", letterSpacing: "0.14em", fontSize: 12 }}>WHY DID THIS HAPPEN?</div>
      <ol>
        {instance.causes.map((cause, i) => (
          <li key={i}>
            {cause.label}
            {i < instance.causes.length - 1 && <span className="faint"> leads to</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function EventCard({ instance, onLater }: { instance: EventInstance; onLater: () => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [why, setWhy] = useState(false);
  const def = eventsApi.getDef(instance.eventId);
  const date = addDays(clockApi.getDate(game), instance.day - game.meta.day);
  return (
    <div className="event-card">
      <div className="head">
        <div className="row between">
          <span className="kicker">{fillText(def.kicker, instance.vars)}{instance.stateId ? `, ${territoryApi.getStateName(game, instance.stateId)}` : ""}</span>
          <span className="small faint">{formatDate(date)}</span>
        </div>
        <h2 style={{ marginTop: 4 }}>{fillText(def.title, instance.vars)}</h2>
      </div>
      <div className="body">{fillText(def.text, instance.vars)}</div>
      <div className="options">
        {def.options.map((option) => (
          <button key={option.id} onClick={() => dispatch({ type: "events/choose", instanceId: instance.id, optionId: option.id })}>
            {option.label}
            <span className="effects">
              {option.effects.map((e) => describeEffect(game, e, instance.stateId)).filter(Boolean).join(". ") || "No direct effect."}
              {option.next ? " This won't be the end of it." : ""}
            </span>
          </button>
        ))}
      </div>
      <div className="row between" style={{ padding: "0 16px 12px" }}>
        <button className="small ghost" onClick={() => setWhy(!why)}>{why ? "Hide" : "Why did this happen?"}</button>
        <button className="small ghost" onClick={onLater}>Decide later</button>
      </div>
      {why && <WhyChain instance={instance} />}
    </div>
  );
}

function ScenePlayer({ instance, scene }: { instance: EventInstance; scene: SceneDef }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [why, setWhy] = useState(false);
  const beat = scene.beats.find((b) => b.id === (instance.beat ?? scene.beats[0].id)) ?? scene.beats[0];
  const speaker = scene.cast.find((c) => c.id === beat.speaker);
  const def = eventsApi.getDef(instance.eventId);
  return (
    <div className="scene">
      <div className="stage">
        <SceneStage scene={scene} speaking={beat.speaker} />
        <div className="caption">{fillText(def.kicker, instance.vars)}: {fillText(def.title, instance.vars)}</div>
        <div style={{ position: "absolute", right: 12, top: 8 }} className="row">
          <button className="small ghost" onClick={() => setWhy(!why)}>Why?</button>
          <button className="small" onClick={() => dispatch({ type: "events/auto_resolve", instanceId: instance.id })} title="Quicker, but the outcome is a bit worse on average">Auto-resolve</button>
        </div>
      </div>
      <div className="dialog">
        {why && <WhyChain instance={instance} />}
        {(instance.transcript ?? []).slice(-4).map((t, i) => (
          <div key={i} className="small muted" style={{ marginBottom: 4 }}>
            <b>{t.speaker === "you" ? "You" : fillText(scene.cast.find((c) => c.id === t.speaker)?.name ?? "", instance.vars)}:</b> {fillText(t.line, instance.vars)}
          </div>
        ))}
        <div className="speaker">{fillText(speaker?.name ?? "", instance.vars)} <span className="faint small">{fillText(speaker?.role ?? "", instance.vars)}</span></div>
        <div className="line">{fillText(beat.line, instance.vars)}</div>
        <div className="choices">
          {beat.choices.map((choice, i) => (
            <button key={i} onClick={() => dispatch({ type: "events/scene_choice", instanceId: instance.id, choiceIndex: i })}>
              {fillText(choice.label, instance.vars)}
              {choice.effects.length > 0 && <span className="effects small muted" style={{ display: "block" }}>{choice.effects.map((e) => describeEffect(game, e, instance.stateId)).join(". ")}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
