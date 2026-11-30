// the playable scenes. each choice adds to a score; the final score picks the
// outcome. no choice is free: higher scores usually cost something on the way.

import { sceneSchema, type SceneDef } from "./schema";

const RAW: unknown[] = [
  {
    id: "sit_down_strike",
    title: "The Sit-Down",
    setting: "factory",
    cast: [
      { id: "union", name: "{person}", role: "Union organizer", side: "left" },
      { id: "owner", name: "{person2}", role: "Plant manager, {company}", side: "right" },
      { id: "chief", name: "Chief of police", role: "{city} police", side: "center" },
    ],
    beats: [
      {
        id: "arrival", speaker: "chief",
        line: "Two thousand men inside, the doors welded shut, and the company's got a court order to throw them out. My boys can do it, but people will get hurt. Your call, Mr. President.",
        choices: [
          { label: "Nobody moves on that plant until I've talked to both sides.", score: 2, next: "union" },
          { label: "Enforce the court order. Gently, if you can.", score: -2, effects: [{ kind: "approval", group: "industrial_workers", value: -3 }], next: "owner" },
          { label: "Get the governor on the phone. This is his state.", score: 0, next: "union" },
        ],
      },
      {
        id: "union", speaker: "union",
        line: "We're not leaving. Seven years of speedups, stopwatch bosses and getting fired for talking union. We want recognition. That's all. A seat at the table.",
        choices: [
          { label: "You'll get your seat. But you have to let the supply trucks through.", score: 2, next: "owner" },
          { label: "The law's on your side, but sitting on company property isn't.", score: 0, next: "owner" },
          { label: "Come out now and I'll make sure nobody gets fired.", score: 1, reply: "Promises are cheap. We'll see.", next: "owner" },
        ],
      },
      {
        id: "owner", speaker: "owner",
        line: "This is theft, plain and simple. If you let them hold my plant hostage, every factory in America will be next. I want them out, and I want the ringleaders arrested.",
        choices: [
          { label: "The Wagner Act says you bargain. So bargain.", score: 2, effects: [{ kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 120 }], next: "deal" },
          { label: "Talk to them for one week. If they're unreasonable, I'll back you.", score: 1, next: "deal" },
          { label: "You're right. They're out by morning.", score: -3, next: "deal" },
        ],
      },
      {
        id: "deal", speaker: "chief",
        line: "Both sides are in the same room for the first time. It's tense, but they're talking. What's the last push?",
        choices: [
          { label: "Lock the door and order sandwiches. Nobody leaves without a deal.", score: 2, next: null },
          { label: "Offer federal contracts to the company if it signs.", score: 2, effects: [{ kind: "money", value: -20 }], next: null },
          { label: "Leave them to it and go back to Washington.", score: -1, next: null },
        ],
      },
    ],
    outcomes: [
      { minScore: 6, label: "A contract", text: "The company recognized the union. The men walked out singing, and within a month a dozen other plants signed too.", effects: [
        { kind: "approval", group: "industrial_workers", value: 7, scope: "nation", days: 240 }, { kind: "radicalism", group: "industrial_workers", value: -0.05 },
        { kind: "approval", group: "business_owners", value: -4, scope: "nation", days: 180 }, { kind: "capital", value: 6 },
      ] },
      { minScore: 2, label: "An uneasy truce", text: "The men came out with a promise of talks and no firings. Nobody's happy, but nobody's dead.", effects: [
        { kind: "approval", group: "industrial_workers", value: 2, days: 150 }, { kind: "capacity", good: "consumer_goods", value: -0.1, days: 30 },
      ] },
      { minScore: -99, label: "Blood on the shop floor", text: "Police went in with tear gas. Fourteen men were shot, and the union is calling for a general strike.", effects: [
        { kind: "approval", group: "industrial_workers", value: -10, scope: "nation", days: 300 }, { kind: "radicalism", group: "industrial_workers", value: 0.1 },
        { kind: "approval", group: "business_owners", value: 4, scope: "nation", days: 120 }, { kind: "crime", value: 0.03 },
      ] },
    ],
  },
  {
    id: "election_night",
    title: "Election Night",
    setting: "night",
    cast: [
      { id: "farley", name: "Campaign manager", role: "Party chairman", side: "left" },
      { id: "radio", name: "Radio announcer", role: "Network news", side: "right" },
      { id: "you", name: "{leader}", role: "The President", side: "center" },
    ],
    beats: [
      {
        id: "early", speaker: "radio",
        line: "Early returns from the East. New York, Pennsylvania, Massachusetts, all leaning to the President. The challenger's people say wait for the Farm Belt.",
        choices: [
          { label: "Pour a drink. We wait for the Farm Belt too.", score: 1, next: "midnight" },
          { label: "Tell the press we're confident. Very confident.", score: 0, next: "midnight" },
        ],
      },
      {
        id: "midnight", speaker: "farley",
        line: "Boss, it's a landslide. {incumbentEV} electoral votes, maybe more. You can write your own ticket now. What are we going to do with it?",
        choices: [
          { label: "Finish what we started. Bigger, bolder.", score: 2, effects: [{ kind: "capital", value: 15 }, { kind: "approval", group: "business_owners", value: -4, scope: "nation", days: 180 }], next: "speech" },
          { label: "Govern for everybody, including the ones who voted against us.", score: 1, effects: [{ kind: "approval", value: 3, scope: "nation", days: 180 }], next: "speech" },
          { label: "Make the Court and the conservatives pay for the last four years.", score: 1, effects: [{ kind: "capital", value: 20 }, { kind: "approval", group: "middle_class", value: -3, scope: "nation", days: 180 }], next: "speech" },
        ],
      },
      {
        id: "speech", speaker: "radio",
        line: "The President is coming out onto the porch now. There's a crowd with torches, thousands of them. Let's listen.",
        choices: [
          { label: "\"The people have spoken. Now Washington had better listen.\"", score: 1, next: null },
          { label: "\"Tonight is not my victory. It's yours.\"", score: 1, effects: [{ kind: "stability", value: 3 }], next: null },
        ],
      },
    ],
    outcomes: [
      { minScore: 3, label: "A mandate", text: "The papers call it the biggest win in a century. Congress will think twice before crossing you.", effects: [{ kind: "capital", value: 10 }, { kind: "approval", value: 2, scope: "nation", days: 120 }] },
      { minScore: -99, label: "A win", text: "You won. Tomorrow the work starts again.", effects: [{ kind: "capital", value: 5 }] },
    ],
  },
  {
    id: "cabinet_crisis",
    title: "The Resignation Letter",
    setting: "office",
    cast: [
      { id: "secretary", name: "{name}", role: "Cabinet secretary", side: "right" },
      { id: "aide", name: "Chief of staff", role: "The White House", side: "left" },
    ],
    beats: [
      {
        id: "letter", speaker: "secretary",
        line: "I've written it. It's on your desk. I've been cut out of every decision that matters, my budget gets raided every quarter, and I read about my own department's policy in the newspaper.",
        choices: [
          { label: "Sit down. Tell me what you need.", score: 2, next: "demands" },
          { label: "If you want to go, go. Nobody's irreplaceable.", score: -3, next: "threat" },
          { label: "Let's not do anything rash. Take the weekend.", score: 0, next: "demands" },
        ],
      },
      {
        id: "demands", speaker: "secretary",
        line: "More money for my department, and you announce my program yourself. Publicly. So the rest of this cabinet knows I speak for you.",
        choices: [
          { label: "Done. Both.", score: 3, effects: [{ kind: "capital", value: -5 }, { kind: "money", value: -15 }], next: "aide" },
          { label: "The money, yes. The announcement, no.", score: 1, effects: [{ kind: "money", value: -15 }], next: "aide" },
          { label: "Neither. But you have my word you'll be in the room.", score: 0, next: "aide" },
        ],
      },
      {
        id: "threat", speaker: "secretary",
        line: "Then I'll go. And I'll tell the Times why. Every last thing.",
        choices: [
          { label: "...Wait. Let's talk.", score: 1, next: "demands" },
          { label: "Tell them whatever you like.", score: -2, next: "aide" },
        ],
      },
      {
        id: "aide", speaker: "aide",
        line: "Whatever you decide, the reporters already smell something. What do we tell them?",
        choices: [
          { label: "The cabinet is united. No further comment.", score: 1, next: null },
          { label: "Leak that the secretary is a prima donna.", score: -2, effects: [{ kind: "capital", value: 3 }], next: null },
        ],
      },
    ],
    outcomes: [
      { minScore: 4, label: "Back on board", text: "The letter went into the fireplace. Your secretary is fired up and loyal, at least for now.", effects: [{ kind: "emit", type: "departments/adjust", payload: { deptId: "{deptId}", morale: 0.15, loyalty: 0.2 } }] },
      { minScore: 0, label: "A grudging truce", text: "They're staying. They're not happy about it.", effects: [{ kind: "emit", type: "departments/adjust", payload: { deptId: "{deptId}", morale: -0.05, loyalty: 0.05 } }] },
      { minScore: -99, label: "Gone, loudly", text: "The resignation hit the front pages with a long list of grievances. The Senate will be in no hurry to confirm a replacement.", effects: [
        { kind: "emit", type: "departments/secretary_resigned", payload: { deptId: "{deptId}" } }, { kind: "approval", value: -3, scope: "nation", days: 120 }, { kind: "capital", value: -6 },
      ] },
    ],
  },
  {
    id: "summit",
    title: "Buenos Aires",
    setting: "summit",
    cast: [
      { id: "host", name: "The Argentine foreign minister", role: "Conference president", side: "right" },
      { id: "hull", name: "Secretary of State", role: "Your delegation", side: "left" },
      { id: "delegate", name: "A Mexican delegate", role: "Delegation of Mexico", side: "center" },
    ],
    beats: [
      {
        id: "welcome", speaker: "host",
        line: "Welcome, Mr. President. Half this hall remembers the Marines in Nicaragua and Haiti. They will listen to your speech, but they will judge you by what you sign.",
        choices: [
          { label: "We came to sign a pledge: no American state will intervene in another. Including us.", score: 3, next: "delegate" },
          { label: "We came to talk about Europe. What happens there threatens us all.", score: 1, next: "delegate" },
          { label: "We came to talk trade. Lower tariffs, more business for everyone.", score: 1, effects: [{ kind: "money", value: 20 }], next: "delegate" },
        ],
      },
      {
        id: "delegate", speaker: "delegate",
        line: "Fine words. But American oil companies in my country think our laws don't apply to them. Will Washington stand behind them if we act?",
        choices: [
          { label: "Your oil is your business. We won't send gunboats.", score: 2, effects: [{ kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 120 }], next: "hull" },
          { label: "We expect fair compensation. That's all.", score: 1, next: "hull" },
          { label: "American property will be protected.", score: -2, effects: [{ kind: "approval", group: "business_owners", value: 2, scope: "nation", days: 90 }], next: "hull" },
        ],
      },
      {
        id: "hull", speaker: "hull",
        line: "We have the votes for a consultation pact: if any of us is threatened, all of us talk. Do we push for more?",
        choices: [
          { label: "Push for a real defense pact for the hemisphere.", score: 1, effects: [{ kind: "tension", value: 1 }], next: null },
          { label: "Take the consultation pact and go home friends.", score: 2, next: null },
        ],
      },
    ],
    outcomes: [
      { minScore: 6, label: "The Good Neighbor", text: "The hall gave you a standing ovation. Latin America hasn't felt this warm toward Washington in a generation.", effects: [
        { kind: "opinion", country: "ARG", value: 12 }, { kind: "opinion", country: "MEX", value: 12 }, { kind: "opinion", country: "BRA", value: 10 }, { kind: "capital", value: 6 },
      ] },
      { minScore: 2, label: "A modest success", text: "A pact, a few toasts and polite headlines.", effects: [{ kind: "opinion", country: "ARG", value: 5 }, { kind: "opinion", country: "MEX", value: 4 }] },
      { minScore: -99, label: "Cold reception", text: "Delegates walked out during your speech. The Yankee is still the Yankee.", effects: [{ kind: "opinion", country: "MEX", value: -8 }, { kind: "opinion", country: "ARG", value: -5 }] },
    ],
  },
  {
    id: "dust_bowl",
    title: "Black Blizzard",
    setting: "farm",
    cast: [
      { id: "farmer", name: "{person}", role: "Farmer near {city}", side: "left" },
      { id: "agent", name: "{person2}", role: "County agent", side: "right" },
    ],
    beats: [
      {
        id: "storm", speaker: "farmer",
        line: "It came at noon. Black as midnight. My wife put wet sheets on the windows and the dust came through anyway. The wheat's gone. The topsoil's in Oklahoma by now. Or the Atlantic.",
        choices: [
          { label: "What do you need to stay on this land?", score: 2, next: "agent" },
          { label: "Have you thought about California? There's work out there.", score: 0, effects: [{ kind: "population", value: -20000 }], next: "agent" },
          { label: "The government can't fix the weather.", score: -2, next: "agent" },
        ],
      },
      {
        id: "agent", speaker: "agent",
        line: "We know how to fix this. Contour plowing, shelterbelts of trees, letting the worst land go back to grass. But farmers can't afford to plant nothing for three years.",
        choices: [
          { label: "Pay them to do it. Soil conservation checks.", score: 3, effects: [{ kind: "money", value: -40 }], next: "farmer_end" },
          { label: "Plant the shelterbelt with CCC boys.", score: 2, effects: [{ kind: "money", value: -15 }], next: "farmer_end" },
          { label: "Loans. They'll pay it back when it rains.", score: 0, next: "farmer_end" },
        ],
      },
      {
        id: "farmer_end", speaker: "farmer",
        line: "My father broke this sod in '88. I'd rather die than leave it. Will Washington stand with us or not?",
        choices: [
          { label: "We'll stand with you as long as it takes.", score: 1, next: null },
          { label: "We'll do what we can. I won't lie to you.", score: 1, next: null },
        ],
      },
    ],
    outcomes: [
      { minScore: 5, label: "Holding the land", text: "Shelterbelts are going in from Texas to the Dakotas. The farmers think Washington finally gets it.", effects: [
        { kind: "approval", group: "farmers", value: 6, days: 240 }, { kind: "radicalism", group: "farmers", value: -0.04 },
      ] },
      { minScore: 1, label: "Getting by", text: "Some families stay, some pack the truck. The dust will be back next spring.", effects: [{ kind: "approval", group: "farmers", value: 1, days: 120 }, { kind: "capacity", good: "food", value: -0.08, days: 90 }] },
      { minScore: -99, label: "Exodus", text: "A thousand families left this county in a month. The roads west are full of jalopies.", effects: [
        { kind: "approval", group: "farmers", value: -6, days: 240 }, { kind: "population", value: -40000 }, { kind: "capacity", good: "food", value: -0.15, days: 150 },
      ] },
    ],
  },
];

export const SCENES: SceneDef[] = RAW.map((raw) => sceneSchema.parse(raw));
export const SCENES_BY_ID: Record<string, SceneDef> = Object.fromEntries(SCENES.map((s) => [s.id, s]));
