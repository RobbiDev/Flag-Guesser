// the event log: every event and every story, newest first. click an event to see why it happened.

import { useState } from "react";
import { eventsApi, fillText } from "../index";
import { newsApi } from "../../news";
import { territoryApi } from "../../territory";
import { clockApi } from "../../clock";
import { addDays } from "../../../core";
import { useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { Card2, Chips, Empty, Stamp, Tabs } from "../../../ui/kit";
import { effectChips, eventPicture } from "./EventFile";
import { Photo } from "../../../ui/eventArt";
import { headlineCase } from "../../../ui/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function EventLogPanel() {
  const game = useGame();
  const openFile = useGameStore((s) => s.openFile);
  const [tab, setTab] = useState<"all" | "events" | "news">("all");
  const [open, setOpen] = useState<string | null>(null);
  const dateOf = (day: number) => { const d = addDays(clockApi.getDate(game), day - game.meta.day); return `${MONTHS[d.month - 1]} ${d.day}, ${d.year}`; };
  const pending = eventsApi.getPending(game);
  type Row = { key: string; day: number; node: JSX.Element };
  const rows: Row[] = [];
  if (tab !== "news") {
    for (const instance of eventsApi.getHistory(game)) {
      const def = eventsApi.getDef(instance.eventId);
      const option = def.options.find((o) => o.id === instance.resolved);
      const where = instance.stateId ? territoryApi.getStateName(game, instance.stateId) : fillText(def.kicker, instance.vars);
      rows.push({
        key: `e:${instance.id}`, day: instance.day,
        node: (
          <Card2 key={`e:${instance.id}`} onClick={() => setOpen(open === instance.id ? null : instance.id)}>
            <div className="lawc">
              <Photo id={eventPicture(def.id, `${def.title} ${def.kicker}`)} size="square" className="log-thumb" />
              <div><b>{fillText(def.title, instance.vars)}</b><small>{where}, {dateOf(instance.day)}. {instance.outcome ? `Outcome: ${instance.outcome}.` : option ? `You chose: ${fillText(option.label, instance.vars)}` : ""}</small></div>
              <Stamp tone={def.important ? "red" : "black"}>{def.important ? "Major" : "Event"}</Stamp>
            </div>
            {open === instance.id && (
              <>
                {option && <Chips effects={effectChips(game, option.effects, instance.stateId, instance.vars)} />}
                <div className="chain">{instance.causes.map((c, i) => <span key={i} style={{ display: "contents" }}><span>{c.label}</span>{i < instance.causes.length - 1 && <i>→</i>}</span>)}</div>
              </>
            )}
          </Card2>
        ),
      });
    }
  }
  if (tab !== "events") {
    for (const s of newsApi.getStories(game)) {
      rows.push({
        key: `s:${s.id}`, day: s.day,
        node: (
          <Card2 key={`s:${s.id}`}>
            <div className="lawc"><div><b>{headlineCase(s.headline)}</b><small>{dateOf(s.day)}{s.body ? `. ${s.body}` : ""}</small></div><Stamp tone="blue">News</Stamp></div>
          </Card2>
        ),
      });
    }
  }
  rows.sort((a, b) => b.day - a.day);
  return (
    <div>
      {pending.length > 0 && <h4 className="log-wait">Waiting on you ({pending.length})</h4>}
      {pending.map((p) => {
        const def = eventsApi.getDef(p.eventId);
        return (
          <Card2 key={p.id} onClick={() => openFile({ kind: "event", id: p.id })}>
            <div className="lawc"><Photo id={eventPicture(def.id, `${def.title} ${def.kicker}`)} size="square" className="log-thumb" /><div><b>{fillText(def.title, p.vars)}</b><small>{p.stateId ? `${territoryApi.getStateName(game, p.stateId)}, ` : ""}{dateOf(p.day)}. Click to decide.</small></div><Stamp tone={def.important ? "red" : "black"}>{def.important ? "Urgent" : "Waiting"}</Stamp></div>
          </Card2>
        );
      })}
      <Tabs tabs={[["all", "Everything"], ["events", "Events"], ["news", "Stories"]]} value={tab} onChange={setTab} />
      {rows.length === 0 && <Empty>Nothing has happened yet. Give it a few days.</Empty>}
      {rows.slice(0, 80).map((r) => r.node)}
    </div>
  );
}
