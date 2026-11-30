// every event in the first run. conditions read metrics (see metrics.ts),
// effects are requests to other modules (see effects.ts).
// historical events fire on their real date in historical mode. // verify dates

import { eventSchema, type EventDef } from "./schema";

const RAW: unknown[] = [
  // ---------------- historical ----------------
  {
    id: "veterans_bonus", historical: true, important: true,
    title: "The Bonus Comes Due", kicker: "Capitol Hill", headline: "CONGRESS MOVES TO PAY VETERANS THEIR BONUS NOW",
    text: "Both houses want to pay the World War bonus nine years early. It's $1.7 billion the Treasury doesn't have, and the Legion is packing the galleries. Morgenthau is pale. The bill will land on your desk either way.",
    trigger: { kind: "date", date: { year: 1936, month: 1, day: 20 }, dynamicChance: 0.7 },
    options: [
      { id: "let_it_come", label: "Let it come to my desk. I'll decide then.", effects: [{ kind: "bill", specialId: "veterans_bonus", days: 6, label: "Adjusted Compensation Payment Act" }] },
      { id: "back_it", label: "Get in front of it. The boys earned it.", effects: [
        { kind: "bill", specialId: "veterans_bonus", days: 6, label: "Adjusted Compensation Payment Act" },
        { kind: "approval", group: "veterans", value: 4, scope: "nation", days: 120 },
        { kind: "approval", group: "business_owners", value: -2, scope: "nation", days: 120 },
      ] },
    ],
  },
  {
    id: "pittsburgh_flood", historical: true,
    title: "St. Patrick's Day Flood", kicker: "Pittsburgh", headline: "RIVERS SWALLOW PITTSBURGH, THOUSANDS HOMELESS",
    text: "The Allegheny and the Monongahela jumped their banks overnight. Downtown {city} is under twenty feet of water, the mills are dark and the power is out. The governor wants federal help, and he wants it yesterday.",
    trigger: { kind: "date", date: { year: 1936, month: 3, day: 18 }, stateId: "PA", dynamicChance: 0.3 },
    options: [
      { id: "full_aid", label: "Send the Army engineers and the WPA. Whatever it takes.", effects: [
        { kind: "money", value: -60 }, { kind: "approval", value: 6, days: 180 }, { kind: "capacity", good: "steel", value: -0.15, days: 30 },
        { kind: "unemployment", value: -0.005, days: 120, label: "Flood rebuilding jobs" },
      ] },
      { id: "red_cross", label: "The Red Cross can handle it. Keep the budget tight.", effects: [
        { kind: "approval", value: -6, days: 180 }, { kind: "capacity", good: "steel", value: -0.3, days: 60 }, { kind: "unemployment", value: 0.01, days: 60 },
      ] },
    ],
  },
  {
    id: "rhineland", historical: true, important: true,
    title: "Germany Marches Into the Rhineland", kicker: "Europe", headline: "HITLER'S TROOPS CROSS INTO THE RHINELAND",
    text: "German soldiers marched into the demilitarized Rhineland this morning, tearing up Versailles and Locarno in one go. Paris is in uproar, London shrugs. Reporters want to know what Washington thinks.",
    trigger: { kind: "date", date: { year: 1936, month: 3, day: 7 }, dynamicChance: 0.6 },
    options: [
      { id: "silence", label: "It's Europe's quarrel. No comment.", effects: [
        { kind: "approval", group: "veterans", value: 1, scope: "nation", days: 90 }, { kind: "tension", value: 6 }, { kind: "opinion", country: "FRA", value: -5 },
      ] },
      { id: "condemn", label: "Condemn it. Treaties mean something.", effects: [
        { kind: "opinion", country: "GER", value: -12 }, { kind: "opinion", country: "FRA", value: 8 }, { kind: "tension", value: 3 },
        { kind: "approval", group: "youth", value: -1, scope: "nation", days: 60 },
      ] },
      { id: "ask_london", label: "Quietly ask London what it plans to do.", effects: [{ kind: "opinion", country: "GBR", value: 6 }, { kind: "tension", value: 5 }] },
    ],
  },
  {
    id: "byrns_dies", historical: true,
    title: "Speaker Byrns Is Dead", kicker: "Capitol Hill", headline: "SPEAKER BYRNS DIES SUDDENLY",
    text: "Joseph Byrns of Tennessee died of a heart attack in the middle of the session. Majority Leader Bankhead takes the gavel. The House is in mourning and your bills are on hold for a few days.",
    trigger: { kind: "date", date: { year: 1936, month: 6, day: 4 }, dynamicChance: 0.2 },
    options: [{ id: "condolences", label: "Send condolences and attend the service.", effects: [{ kind: "member_died", role: "Speaker of the House" }, { kind: "capital", value: 2 }] }],
  },
  {
    id: "ethiopia_falls", historical: true, important: true,
    title: "Italy Takes Ethiopia", kicker: "Africa", headline: "ADDIS ABABA FALLS, MUSSOLINI CLAIMS AN EMPIRE",
    text: "Italian columns rolled into Addis Ababa. The Emperor has fled and Mussolini announced a new Roman Empire from his balcony. The League's sanctions never touched oil. Do we recognize the conquest?",
    trigger: { kind: "date", date: { year: 1936, month: 5, day: 9 }, dynamicChance: 0.6 },
    options: [
      { id: "refuse", label: "We don't recognize conquests. Period.", effects: [{ kind: "opinion", country: "ITA", value: -12 }, { kind: "opinion", country: "GBR", value: 4 }, { kind: "emit", type: "diplomacy/annex", payload: { annexer: "ITA", target: "ETH" } }] },
      { id: "business", label: "Keep trading. It's not our fight.", effects: [{ kind: "opinion", country: "ITA", value: 6 }, { kind: "tension", value: 3 }, { kind: "money", value: 20 }, { kind: "emit", type: "diplomacy/annex", payload: { annexer: "ITA", target: "ETH" } }] },
    ],
  },
  {
    id: "heat_wave", historical: true,
    title: "The Great Heat Wave", kicker: "Weather", headline: "HEAT WAVE KILLS THOUSANDS, CROPS WITHER",
    text: "Temperatures topped 110 across the Plains and the Midwest. People are sleeping in parks. Corn is cooking in the fields and the drought is getting worse.",
    trigger: { kind: "date", date: { year: 1936, month: 7, day: 10 }, dynamicChance: 0.4 },
    options: [
      { id: "relief", label: "Ask Congress for drought relief.", effects: [{ kind: "bill", specialId: "dust_bowl_relief", days: 8, label: "Drought Relief Act" }, { kind: "capacity", good: "food", value: -0.12, scope: "nation", days: 90 }] },
      { id: "wait", label: "It'll break. Ride it out.", effects: [{ kind: "capacity", good: "food", value: -0.18, scope: "nation", days: 120 }, { kind: "approval", group: "farmers", value: -5, scope: "nation", days: 150 }] },
    ],
  },
  {
    id: "spanish_civil_war", historical: true, important: true,
    title: "Spain Explodes", kicker: "Europe", headline: "ARMY REVOLT PLUNGES SPAIN INTO CIVIL WAR",
    text: "Generals rose against the Republic in Morocco and the revolt spread to the mainland. Madrid is arming the unions. Germany and Italy are already flying in help for the rebels. The Neutrality Act doesn't cover civil wars.",
    trigger: { kind: "date", date: { year: 1936, month: 7, day: 18 }, dynamicChance: 0.5 },
    options: [
      { id: "moral_embargo", label: "A moral embargo: nobody ships arms to either side.", effects: [{ kind: "opinion", country: "GBR", value: 4 }, { kind: "tension", value: 6 }, { kind: "emit", type: "diplomacy/civil_war", payload: { country: "ESP" } }] },
      { id: "sell_republic", label: "Sell to the elected government in Madrid.", effects: [
        { kind: "opinion", country: "GER", value: -8 }, { kind: "opinion", country: "ITA", value: -8 }, { kind: "money", value: 30 },
        { kind: "approval", group: "youth", value: 2, scope: "nation", days: 90 }, { kind: "approval", group: "middle_class", value: -2, scope: "nation", days: 90 },
        { kind: "tension", value: 8 }, { kind: "emit", type: "diplomacy/civil_war", payload: { country: "ESP" } },
      ] },
      { id: "stay_out", label: "Say nothing and do nothing.", effects: [{ kind: "tension", value: 7 }, { kind: "emit", type: "diplomacy/civil_war", payload: { country: "ESP" } }] },
    ],
  },
  {
    id: "dern_dies", historical: true,
    title: "Secretary Dern Is Dead", kicker: "The Cabinet", headline: "WAR SECRETARY DERN DIES IN OFFICE",
    text: "George Dern died after a long illness. The War Department needs a new secretary, and the Senate will want a say in who it is.",
    trigger: { kind: "date", date: { year: 1936, month: 8, day: 27 }, dynamicChance: 0.3 },
    options: [{ id: "mourn", label: "Lower the flags. Find a replacement.", effects: [{ kind: "secretary_died", deptId: "war" }] }],
  },
  {
    id: "buenos_aires", historical: true, important: true, scene: "summit",
    title: "The Buenos Aires Conference", kicker: "Abroad", headline: "PRESIDENT SAILS FOR PEACE CONFERENCE IN BUENOS AIRES",
    text: "The Inter-American Conference for the Maintenance of Peace opens in Buenos Aires. The Good Neighbor policy is on trial in front of every government in the hemisphere.",
    trigger: { kind: "date", date: { year: 1936, month: 12, day: 1 }, dynamicChance: 0.6 },
    options: [{ id: "auto", label: "Let Hull handle it.", effects: [{ kind: "opinion", country: "ARG", value: 4 }] }],
  },

  // ---------------- reacting to the sim ----------------
  {
    id: "election_won", important: true, scene: "election_night",
    title: "Election Night", kicker: "Hyde Park", headline: "{leader} WINS. LANDSLIDE IN THE STATES",
    text: "The returns are coming in by telegraph.",
    trigger: { kind: "bus", eventType: "elections/held", match: { presidential: true, incumbentWon: true } },
    options: [{ id: "auto", label: "Go to bed early.", effects: [{ kind: "capital", value: 10 }] }],
  },
  {
    id: "election_lost", important: true,
    title: "Defeat", kicker: "Election Night", headline: "VOTERS THROW OUT THE ADMINISTRATION",
    text: "It's over. The states fell one after another, and the radio men are already calling the next president by name. You have until January 20. How do you want to go?",
    trigger: { kind: "bus", eventType: "elections/held", match: { presidential: true, incumbentWon: false } },
    options: [
      { id: "concede", label: "Concede tonight, and mean it.", effects: [{ kind: "stability", value: 6 }, { kind: "approval", value: 4, scope: "nation", days: 90 }] },
      { id: "contest", label: "Demand recounts in every close state.", effects: [{ kind: "stability", value: -10 }, { kind: "radicalism", value: 0.04, scope: "nation" }, { kind: "capital", value: -20 }] },
    ],
  },
  {
    id: "midterms",
    title: "The Midterms", kicker: "Election Night", headline: "MIDTERM RESULTS RESHAPE CONGRESS",
    text: "The voters have spoken on your first two years. The new Congress will be seated in January.",
    trigger: { kind: "bus", eventType: "elections/held", match: { presidential: false } },
    options: [{ id: "ok", label: "Count the seats.", effects: [] }],
  },
  {
    id: "law_struck",
    title: "Struck Down", kicker: "The Supreme Court", headline: "SUPREME COURT STRIKES DOWN {lawName}",
    text: "In {name}, the Court struck down your {lawName} law, {votes} to {against}. The opinion says Washington has no business doing what the law does. Every reporter in town wants to know what you'll do about the Court.",
    trigger: { kind: "bus", eventType: "courts/law_struck" },
    options: [
      { id: "accept", label: "We respect the Court. We'll write a better law.", effects: [{ kind: "stability", value: 2 }] },
      { id: "fireside", label: "Take it to the people in a fireside chat.", effects: [
        { kind: "capital", value: 8 }, { kind: "approval", group: "industrial_workers", value: 3, scope: "nation", days: 120 },
        { kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 120 },
      ] },
      { id: "horse_and_buggy", label: "Call it a horse-and-buggy ruling. Start planning.", effects: [{ kind: "capital", value: 12 }, { kind: "approval", group: "middle_class", value: -3, scope: "nation", days: 120 }] },
    ],
  },
  {
    id: "law_upheld",
    title: "Upheld", kicker: "The Supreme Court", headline: "COURT UPHOLDS {lawName}",
    text: "The Court ruled for the government in {name}, {votes} to {against}. Your lawyers are celebrating in the hallways.",
    trigger: { kind: "bus", eventType: "courts/law_upheld" },
    options: [{ id: "ok", label: "A good day.", effects: [{ kind: "capital", value: 5 }] }],
  },
  {
    id: "resign_threat", scene: "cabinet_crisis",
    title: "A Letter of Resignation", kicker: "The Cabinet", headline: "CABINET RIFT: {name} SAID TO BE ON THE WAY OUT",
    text: "{name} wants a word. Alone.",
    trigger: { kind: "bus", eventType: "departments/resign_threat" },
    options: [{ id: "auto", label: "Have the chief of staff smooth it over.", effects: [] }],
  },

  // ---------------- generated by the sim ----------------
  {
    id: "sit_down_strike", scene: "sit_down_strike", important: true,
    title: "Sit-Down at {company}", kicker: "Labor", headline: "WORKERS SEIZE {company} PLANT IN {city}",
    text: "Workers at the {company} plant in {city} sat down at their machines and refused to leave.",
    trigger: { kind: "condition", scope: "state", weekly: 0.04, cooldown: 600, conditions: [
      { metric: "specialty:consumer_goods", op: ">=", value: 2 },
      { metric: "radicalism:industrial_workers", op: ">", value: 0.11 },
      { metric: "law:union_rights", op: ">=", value: 1 },
    ] },
    options: [{ id: "auto", label: "Let the governor handle it.", effects: [] }],
  },
  {
    id: "steel_strike",
    title: "Strike at {company}", kicker: "Labor", headline: "STEEL MEN WALK OUT IN {city}",
    text: "{union} pulled forty thousand men off the line at {company}. The company has hired guards with shotguns and is talking about bringing in replacements by train. {senator} says it's your mess.",
    trigger: { kind: "condition", scope: "state", weekly: 0.05, cooldown: 300, conditions: [
      { metric: "specialty:steel", op: ">=", value: 1.5 },
      { metric: "radicalism:industrial_workers", op: ">", value: 0.12 },
      { metric: "unemployment", op: ">", value: 0.1 },
    ] },
    options: [
      { id: "mediate", label: "Send Perkins's best mediator.", effects: [
        { kind: "approval", group: "industrial_workers", value: 4, days: 120 }, { kind: "capacity", good: "steel", value: -0.1, days: 21 }, { kind: "radicalism", group: "industrial_workers", value: -0.03 },
      ] },
      { id: "guard", label: "Have the governor send in the National Guard.", effects: [
        { kind: "approval", group: "industrial_workers", value: -8, days: 180 }, { kind: "approval", group: "business_owners", value: 4, days: 120 },
        { kind: "radicalism", group: "industrial_workers", value: 0.06 },
      ], next: { eventId: "march_on_capitol", days: 12 } },
      { id: "stay_out", label: "Stay out of it. Let them settle.", effects: [{ kind: "capacity", good: "steel", value: -0.25, days: 45 }, { kind: "unemployment", value: 0.01, days: 45 }] },
    ],
  },
  {
    id: "march_on_capitol",
    title: "March on {capital}", kicker: "Labor", headline: "STRIKERS MARCH ON {capital} AFTER GUARD CRACKDOWN",
    text: "After the Guard broke the picket lines, ten thousand strikers and their families marched on {capital}. They want the troops gone and the company at the table. The governor is calling you every hour.",
    trigger: { kind: "chain" },
    options: [
      { id: "deal", label: "Broker a deal: troops out, talks in.", effects: [{ kind: "approval", group: "industrial_workers", value: 6, days: 180 }, { kind: "approval", group: "business_owners", value: -3, days: 120 }, { kind: "capital", value: -5 }] },
      { id: "crackdown", label: "Order the march broken up.", effects: [{ kind: "radicalism", group: "industrial_workers", value: 0.08 }, { kind: "approval", value: -6, days: 240 }, { kind: "crime", value: 0.03 }] },
      { id: "labor_law", label: "Promise a federal labor law. A real one.", effects: [{ kind: "approval", group: "industrial_workers", value: 4, scope: "nation", days: 180 }, { kind: "bill", specialId: "relief_appropriation", days: 10, label: "Emergency Relief Appropriation" }] },
    ],
  },
  {
    id: "mine_strike",
    title: "The Mines Go Quiet", kicker: "Labor", headline: "COAL MINERS STRIKE ACROSS {state}",
    text: "{union} called out every pit in {state}. The operators say they'll starve them out. Steel mills and railroads have about three weeks of coal.",
    trigger: { kind: "condition", scope: "state", weekly: 0.04, cooldown: 300, conditions: [
      { metric: "specialty:coal", op: ">=", value: 2 },
      { metric: "group_approval:industrial_workers", op: "<", value: 56 },
    ] },
    options: [
      { id: "mediate", label: "Lean on both sides until they settle.", effects: [{ kind: "capital", value: -4 }, { kind: "capacity", good: "coal", value: -0.1, days: 21 }] },
      { id: "side_miners", label: "Back the miners publicly.", effects: [{ kind: "approval", group: "industrial_workers", value: 5, days: 150 }, { kind: "approval", group: "business_owners", value: -5, days: 150 }, { kind: "capacity", good: "coal", value: -0.2, days: 30 }] },
      { id: "wait", label: "Wait them out.", effects: [{ kind: "capacity", good: "coal", value: -0.4, days: 50 }, { kind: "radicalism", group: "industrial_workers", value: 0.04 }] },
    ],
  },
  {
    id: "bank_run",
    title: "Run on the Banks", kicker: "Finance", headline: "DEPOSITORS MOB BANKS AS PANIC SPREADS",
    text: "Lines are around the block at banks in three cities. Somebody said the FDIC can't cover it, and now everybody believes it.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.05, cooldown: 365, conditions: [
      { metric: "law:banking", op: "==", value: 0 },
      { metric: "slump", op: ">", value: 0.05 },
    ] },
    options: [
      { id: "holiday", label: "Declare a bank holiday and go on the radio.", effects: [{ kind: "slump", value: 0.01 }, { kind: "capital", value: -6 }, { kind: "stability", value: 4 }] },
      { id: "regulate", label: "Bring back Glass-Steagall. Tonight.", effects: [{ kind: "law", lawId: "banking", level: "strict" }, { kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 90 }] },
      { id: "let_fail", label: "Let the weak banks fail.", effects: [{ kind: "slump", value: 0.04 }, { kind: "approval", value: -5, scope: "nation", days: 180 }] },
    ],
  },
  {
    id: "flood",
    title: "Floodwaters in {state}", kicker: "Disaster", headline: "FLOOD DROWNS TOWNS ALONG THE RIVER IN {state}",
    text: "Days of rain sent the river over the levees. Farms and half of {city} are under water. People are on rooftops waving sheets at the airplanes.",
    trigger: { kind: "condition", scope: "state", weekly: 0.004, cooldown: 365, months: [3, 4, 5, 6], conditions: [
      { metric: "in:OH,KY,IN,IL,MO,AR,TN,MS,LA,PA,WV", op: "==", value: 1 },
    ] },
    options: [
      { id: "aid", label: "Federal aid, engineers and the CCC.", effects: [{ kind: "money", value: -40 }, { kind: "approval", value: 5, days: 180 }, { kind: "infrastructure", key: "roads", value: 0.01 }] },
      { id: "loans", label: "Disaster loans, nothing more.", effects: [{ kind: "money", value: -10 }, { kind: "approval", value: -3, days: 120 }] },
    ],
  },
  {
    id: "hurricane",
    title: "Hurricane Hits {state}", kicker: "Disaster", headline: "HURRICANE TEARS INTO {state} COAST",
    text: "The storm came ashore near {city} with winds over a hundred miles an hour. The rail line is gone, the docks are gone, and the death toll keeps climbing.",
    trigger: { kind: "condition", scope: "state", weekly: 0.008, cooldown: 365, months: [8, 9, 10], conditions: [
      { metric: "in:FL,LA,TX,NC,SC,GA,AL,MS,VA,NY,MA,RI,CT", op: "==", value: 1 },
    ] },
    options: [
      { id: "rebuild", label: "Rebuild it better, with federal money.", effects: [{ kind: "money", value: -50 }, { kind: "approval", value: 6, days: 180 }, { kind: "unemployment", value: -0.004, days: 150 }] },
      { id: "basic", label: "Food, tents and medicine. That's all we can spare.", effects: [{ kind: "money", value: -10 }, { kind: "approval", value: -2, days: 120 }, { kind: "capacity", good: "food", value: -0.1, days: 60 }] },
    ],
  },
  {
    id: "dust_storm", scene: "dust_bowl",
    title: "Black Blizzard", kicker: "The Plains", headline: "DUST STORM BURIES {state} FARMS",
    text: "The sky went black at noon.",
    trigger: { kind: "condition", scope: "state", weekly: 0.025, cooldown: 300, months: [3, 4, 5, 6], conditions: [
      { metric: "in:KS,OK,TX,CO,NE,NM", op: "==", value: 1 },
      { metric: "bonus:dust_resilience", op: "<", value: 0.6 },
    ] },
    options: [{ id: "auto", label: "Let the Agriculture Department handle it.", effects: [{ kind: "approval", group: "farmers", value: -3, days: 120 }] }],
  },
  {
    id: "scandal",
    title: "Scandal at the Department", kicker: "The Press", headline: "GRAFT INQUIRY HITS THE ADMINISTRATION",
    text: "A reporter has the books. Contracts went to friends, a few jobs went to cousins, and somebody bought a very nice car. It's going on the front page tomorrow unless you get ahead of it.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.04, cooldown: 200, conditions: [
      { metric: "max_dept_corruption", op: ">", value: 0.2 },
    ] },
    options: [
      { id: "clean", label: "Fire everyone involved. Call in the FBI.", effects: [{ kind: "capital", value: -6 }, { kind: "approval", group: "middle_class", value: 2, scope: "nation", days: 90 }, { kind: "emit", type: "departments/adjust", payload: { deptId: "post_office", corruption: -0.15, morale: -0.1 } }] },
      { id: "bury", label: "Call the publisher. Make it go away.", effects: [{ kind: "capital", value: -3 }, { kind: "approval", value: -2, scope: "nation", days: 60 }] },
      { id: "shrug", label: "Every administration has a few bad apples.", effects: [{ kind: "approval", value: -5, scope: "nation", days: 150 }] },
    ],
  },
  {
    id: "mob_violence",
    title: "Gang War in {city}", kicker: "Crime", headline: "MACHINE GUNS IN THE STREETS OF {city}",
    text: "Two outfits are fighting over the numbers racket in {city}. Six dead this week, including a newsboy. The local police are on the take and everybody knows it.",
    trigger: { kind: "condition", scope: "state", weekly: 0.03, cooldown: 240, conditions: [
      { metric: "crime", op: ">", value: 0.33 },
      { metric: "urban", op: ">", value: 0.55 },
    ] },
    options: [
      { id: "gmen", label: "Send in the G-men.", effects: [{ kind: "money", value: -5 }, { kind: "crime", value: -0.05 }, { kind: "approval", group: "middle_class", value: 3, days: 120 }] },
      { id: "local", label: "It's a local police matter.", effects: [{ kind: "crime", value: 0.03 }, { kind: "approval", value: -2, days: 90 }] },
    ],
  },
  {
    id: "senator_flips",
    title: "{senator} Breaks Ranks", kicker: "Capitol Hill", headline: "{senator} TURNS ON THE WHITE HOUSE",
    text: "{senator} gave a speech on the floor calling the New Deal a road to ruin. The cloakroom says it's about a federal judgeship that went to someone else.",
    trigger: { kind: "condition", scope: "state", weekly: 0.004, cooldown: 500, conditions: [
      { metric: "senate_loyalty", op: "<", value: 0.25 },
    ] },
    options: [
      { id: "court", label: "Invite them to dinner. Mend fences.", effects: [{ kind: "capital", value: -5 }] },
      { id: "purge", label: "Back a primary challenger.", effects: [{ kind: "capital", value: 3 }, { kind: "approval", value: -2, days: 120 }] },
    ],
  },
  {
    id: "spy_caught",
    title: "A Spy at the Navy Yard", kicker: "Counterintelligence", headline: "FBI NABS SPY WITH NAVY BLUEPRINTS",
    text: "Agents arrested a draftsman at the navy yard carrying photographs of new destroyer plans. He says a man from the German consulate paid him in cash.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.012, cooldown: 240, conditions: [{ metric: "year", op: ">=", value: 1936 }] },
    options: [
      { id: "public", label: "Make it public. Expel the consul.", effects: [{ kind: "opinion", country: "GER", value: -10 }, { kind: "approval", group: "veterans", value: 3, scope: "nation", days: 90 }, { kind: "tension", value: 2 }] },
      { id: "quiet", label: "Keep it quiet and feed them false plans.", effects: [{ kind: "emit", type: "intel/feed_disinformation", payload: { country: "GER" } }] },
    ],
  },
  {
    id: "factory_closing",
    title: "{company} Closes Its Doors", kicker: "Business", headline: "{company} SHUTS {city} PLANT, 3,000 OUT",
    text: "{company} put a notice on the gate: closed until further notice. Three thousand people in {city} found out on their way to work.",
    trigger: { kind: "condition", scope: "state", weekly: 0.02, cooldown: 300, conditions: [
      { metric: "unemployment", op: ">", value: 0.19 },
      { metric: "urban", op: ">", value: 0.45 },
    ] },
    options: [
      { id: "rfc_loan", label: "An RFC loan to keep it open.", effects: [{ kind: "money", value: -15 }, { kind: "approval", group: "industrial_workers", value: 3, days: 120 }] },
      { id: "wpa", label: "Put the workers on WPA projects.", effects: [{ kind: "money", value: -8 }, { kind: "unemployment", value: 0.002, days: 120 }] },
      { id: "nothing", label: "Businesses fail. That's the market.", effects: [{ kind: "unemployment", value: 0.008, days: 180 }, { kind: "approval", group: "industrial_workers", value: -4, days: 150 }] },
    ],
  },
  {
    id: "city_riot",
    title: "Riot in {city}", kicker: "Unrest", headline: "RELIEF RIOT IN {city}: STORES LOOTED",
    text: "A relief office in {city} ran out of money at noon. By three the windows were smashed and by dark the police were firing tear gas down Main Street.",
    trigger: { kind: "condition", scope: "state", weekly: 0.03, cooldown: 240, conditions: [
      { metric: "radicalism:unemployed", op: ">", value: 0.2 },
      { metric: "urban", op: ">", value: 0.55 },
    ] },
    options: [
      { id: "relief", label: "Rush relief money in tonight.", effects: [{ kind: "money", value: -20 }, { kind: "radicalism", group: "unemployed", value: -0.04 }] },
      { id: "order", label: "Restore order first. Questions later.", effects: [{ kind: "crime", value: -0.02 }, { kind: "radicalism", group: "unemployed", value: 0.05 }, { kind: "approval", group: "middle_class", value: 2, days: 90 }] },
    ],
  },
  {
    id: "pension_clubs",
    title: "The Pension Clubs", kicker: "Politics", headline: "OLD-AGE CLUBS DEMAND $200 A MONTH FOR EVERYONE OVER 60",
    text: "Pension clubs have signed up millions of old folks behind a plan to pay everyone over sixty two hundred dollars a month. It can't be paid for. They don't care, and they vote.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.03, cooldown: 365, conditions: [
      { metric: "group_approval:retirees", op: "<", value: 56 },
    ] },
    options: [
      { id: "expand_ss", label: "Promise to expand Social Security.", effects: [{ kind: "approval", group: "retirees", value: 5, scope: "nation", days: 240 }, { kind: "capital", value: -4 }] },
      { id: "mock", label: "Call it the crackpot scheme it is.", effects: [{ kind: "approval", group: "retirees", value: -5, scope: "nation", days: 240 }, { kind: "approval", group: "business_owners", value: 2, scope: "nation", days: 120 }] },
    ],
  },
  {
    id: "farm_foreclosure",
    title: "Penny Auction in {state}", kicker: "The Farm Belt", headline: "FARMERS BLOCK FORECLOSURE SALE WITH PITCHFORKS",
    text: "A bank tried to auction a farm outside {city}. Two hundred neighbors showed up, bid a penny for everything, and handed it back to the family. The sheriff got a rope shown to him and left.",
    trigger: { kind: "condition", scope: "state", weekly: 0.02, cooldown: 300, conditions: [
      { metric: "group_approval:farmers", op: "<", value: 48 },
      { metric: "urban", op: "<", value: 0.45 },
    ] },
    options: [
      { id: "moratorium", label: "Push a foreclosure moratorium.", effects: [{ kind: "approval", group: "farmers", value: 5, days: 180 }, { kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 120 }] },
      { id: "law", label: "The law is the law.", effects: [{ kind: "radicalism", group: "farmers", value: 0.05 }] },
    ],
  },
  {
    id: "radio_priest",
    title: "The Radio Priest", kicker: "The Airwaves", headline: "RADIO PRIEST CALLS THE NEW DEAL A BETRAYAL",
    text: "Father {person} has thirty million listeners every Sunday, and this week he called you a liar and a tool of the bankers. His new party is printing buttons.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.03, cooldown: 365, conditions: [
      { metric: "radicalism:industrial_workers", op: ">", value: 0.11 },
      { metric: "approval", op: "<", value: 60 },
    ] },
    options: [
      { id: "ignore", label: "Ignore him. It gives him oxygen.", effects: [{ kind: "approval", group: "industrial_workers", value: -2, scope: "nation", days: 120 }] },
      { id: "bishop", label: "Have a word with his bishop.", effects: [{ kind: "capital", value: -4 }, { kind: "radicalism", group: "industrial_workers", value: -0.02, scope: "nation" }] },
      { id: "fcc", label: "Have the FCC look at his license.", effects: [{ kind: "radicalism", group: "industrial_workers", value: -0.03, scope: "nation" }, { kind: "approval", group: "middle_class", value: -3, scope: "nation", days: 120 }] },
    ],
  },
  {
    id: "mexican_oil", historical: true, important: true,
    title: "Mexico Takes the Oil", kicker: "Mexico City", headline: "CARDENAS SEIZES AMERICAN OIL FIELDS",
    text: "President Cardenas nationalized every foreign oil company in Mexico tonight. Standard Oil wants the Marines. The Good Neighbor policy says no more Marines. The oilmen own a lot of senators.",
    trigger: { kind: "date", date: { year: 1938, month: 3, day: 18 }, dynamicChance: 0.5, conditions: [{ metric: "independent:MEX", op: "==", value: 1 }] },
    options: [
      { id: "compensation", label: "Accept it. Negotiate fair compensation.", effects: [{ kind: "opinion", country: "MEX", value: 10 }, { kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 180 }] },
      { id: "boycott", label: "Boycott Mexican oil and silver.", effects: [{ kind: "opinion", country: "MEX", value: -15 }, { kind: "tension", value: 2 }, { kind: "approval", group: "business_owners", value: 2, scope: "nation", days: 120 }] },
      { id: "marines", label: "Send the Marines.", effects: [{ kind: "emit", type: "diplomacy/declare_war", payload: { attacker: "USA", defender: "MEX", goal: "puppet", label: "The Oil War" } }, { kind: "approval", group: "youth", value: -6, scope: "nation", days: 240 }, { kind: "opinion", country: "BRA", value: -15 }, { kind: "opinion", country: "ARG", value: -15 }] },
    ],
  },
  // ---------------- projects ----------------
  {
    id: "project_overrun",
    title: "{name} Over Budget", kicker: "Public Works", headline: "{name} RUNNING OVER BUDGET",
    text: "The engineers found bad rock, the concrete costs more than anybody said, and the contractor wants another twenty percent. The papers have the numbers.",
    trigger: { kind: "bus", eventType: "projects/overrun" },
    options: [
      { id: "pay", label: "Pay it. Finish the job right.", effects: [{ kind: "emit", type: "projects/accept_overrun", payload: { projectId: "{projectId}" } }, { kind: "approval", group: "business_owners", value: -1, scope: "nation", days: 90 }] },
      { id: "cut", label: "Cut the scope and stretch the schedule.", effects: [{ kind: "emit", type: "projects/cut_scope", payload: { projectId: "{projectId}" } }, { kind: "approval", value: -2, days: 120 }] },
    ],
  },
  {
    id: "project_scandal",
    title: "Graft at {name}", kicker: "Scandal", headline: "KICKBACKS ALLEGED ON {name}",
    text: "A foreman says contractors on the {name} have been padding the payroll with ghosts and kicking back to a county boss. A grand jury wants the books.",
    trigger: { kind: "bus", eventType: "projects/scandal" },
    options: [
      { id: "prosecute", label: "Let the grand jury have everything.", effects: [{ kind: "approval", group: "middle_class", value: 2, scope: "nation", days: 90 }, { kind: "capital", value: -3 }] },
      { id: "protect", label: "Protect the project. Bury the story.", effects: [{ kind: "approval", value: -3, scope: "nation", days: 150 }] },
    ],
  },
  {
    id: "project_done",
    title: "{name} Is Finished", kicker: "Public Works", headline: "{name} OPENS",
    text: "The ribbon is cut. Thousands came out to see it, a brass band played, and the governor made a speech that went on far too long.",
    trigger: { kind: "bus", eventType: "projects/completed" },
    options: [{ id: "visit", label: "Go there and give a speech.", effects: [{ kind: "approval", value: 3, days: 180 }, { kind: "capital", value: 3 }] }, { id: "stay", label: "Send a telegram.", effects: [] }],
  },
  // ---------------- police, power and control ----------------
  {
    id: "police_scandal",
    title: "The Police Payroll", kicker: "Corruption", headline: "{state} POLICE CHIEF ON THE MOB'S PAYROLL",
    text: "Ledgers seized in a raid show {chief} and half his captains taking money from the numbers racket in {state}. The governor says it's a federal matter now.",
    trigger: { kind: "bus", eventType: "police/scandal" },
    options: [
      { id: "purge", label: "Clean house. Fire them all.", effects: [{ kind: "emit", type: "police/purge_event", payload: {} }, { kind: "crime", value: 0.02, days: 90 }, { kind: "approval", group: "middle_class", value: 2, days: 120 }] },
      { id: "quiet", label: "Let the chief retire quietly.", effects: [{ kind: "approval", value: -2, days: 120 }] },
    ],
  },
  {
    id: "police_shooting", important: true,
    title: "Shots on {city} Street", kicker: "Police", headline: "POLICE FIRE ON CROWD IN {city}",
    text: "Police opened fire on a crowd outside a relief office in {city}. Four dead, including a woman with a baby carriage. The crowd is bigger tonight.",
    trigger: { kind: "bus", eventType: "police/shooting" },
    options: [
      { id: "inquiry", label: "A federal inquiry. Suspend the officers.", effects: [{ kind: "radicalism", group: "unemployed", value: -0.02 }, { kind: "approval", group: "middle_class", value: -1, days: 60 }] },
      { id: "back_police", label: "Back the police. Order must be kept.", effects: [{ kind: "radicalism", group: "unemployed", value: 0.05 }, { kind: "radicalism", group: "industrial_workers", value: 0.03 }, { kind: "approval", group: "business_owners", value: 2, days: 90 }] },
    ],
  },
  {
    id: "police_strike",
    title: "The Police Walk Out", kicker: "Police", headline: "{state} POLICE STRIKE OVER UNPAID WAGES",
    text: "The {state} police haven't been paid in six weeks, and today they stopped coming to work. Shops on Main Street are boarding up.",
    trigger: { kind: "bus", eventType: "police/strike" },
    options: [
      { id: "pay", label: "Federal money to make payroll.", effects: [{ kind: "money", value: -8 }] },
      { id: "guard", label: "Send in the National Guard.", effects: [{ kind: "crime", value: 0.03, days: 60 }, { kind: "approval", value: -2, days: 90 }] },
    ],
  },
  {
    id: "prison_riot",
    title: "Riot at the Penitentiary", kicker: "Prisons", headline: "CONVICTS SEIZE CELL BLOCKS IN {state}",
    text: "Three thousand men in a prison built for twelve hundred. This morning they took the guards hostage and set the mess hall on fire. They want better food and fewer men to a cell.",
    trigger: { kind: "bus", eventType: "justice/prison_riot" },
    options: [
      { id: "talk", label: "Listen to their demands. Build more space.", effects: [{ kind: "money", value: -20 }, { kind: "approval", group: "middle_class", value: -1, days: 60 }] },
      { id: "retake", label: "Retake it by force.", effects: [{ kind: "crime", value: -0.01 }, { kind: "approval", group: "youth", value: -2, days: 90 }] },
    ],
  },
  {
    id: "states_refuse",
    title: "The States Say No", kicker: "Federalism", headline: "{names} REFUSE BORDER CHANGE",
    text: "The legislatures of {names} voted down your plan to redraw the map. In a democracy, the states get a say. You'd need them happier, or a lot more power.",
    trigger: { kind: "bus", eventType: "territory/states_refuse" },
    options: [{ id: "ok", label: "Drop it for now.", effects: [{ kind: "capital", value: -2 }] }],
  },
  {
    id: "governor_refuses",
    title: "The Governor Says No", kicker: "Federalism", headline: "GOVERNOR {governor} REFUSES MARTIAL LAW",
    text: "Governor {governor} says nobody is putting soldiers in charge of his state while he's alive, and he'll see you in court. He doesn't work for you. Not yet.",
    trigger: { kind: "bus", eventType: "localgov/refused" },
    options: [{ id: "back_off", label: "Back off.", effects: [] }, { id: "attack", label: "Call him a coward on the radio.", effects: [{ kind: "capital", value: 2 }, { kind: "approval", value: -2, days: 90 }] }],
  },
  {
    id: "power_grab", important: true,
    title: "{label}", kicker: "The Republic", headline: "PRESIDENT ORDERS: {label}",
    text: "It's done. The order is signed. Half of Washington is cheering and the other half is drafting resignation letters. Foreign embassies are cabling home tonight.",
    trigger: { kind: "bus", eventType: "regime/step_taken" },
    options: [
      { id: "radio", label: "Explain it to the country on the radio.", effects: [{ kind: "approval", value: 2, scope: "nation", days: 60 }] },
      { id: "silence", label: "Say nothing. Let the order speak.", effects: [{ kind: "stability", value: -2 }] },
    ],
  },
  {
    id: "emergency_lapsing",
    title: "The Emergency Runs Out", kicker: "The Republic", headline: "EMERGENCY POWERS EXPIRE AT MIDNIGHT",
    text: "Six months of rule by decree end tonight. Your lawyers have a renewal order ready. The papers are counting the hours.",
    trigger: { kind: "bus", eventType: "regime/emergency_lapsing" },
    options: [
      { id: "renew", label: "Renew it. The crisis isn't over.", effects: [{ kind: "emit", type: "regime/renew_emergency", payload: {} }, { kind: "approval", value: -4, scope: "nation", days: 180 }] },
      { id: "lapse", label: "Let it lapse. Back to normal.", effects: [{ kind: "approval", value: 4, scope: "nation", days: 180 }, { kind: "stability", value: 3 }] },
    ],
  },
  {
    id: "defiance", important: true,
    title: "Defiance in {state}", kicker: "The Republic", headline: "{state} DEFIES WASHINGTON",
    text: "In {state}, people who are supposed to carry out your orders have stopped. Some say they swore an oath to the Constitution, not to you.",
    trigger: { kind: "bus", eventType: "regime/defiance" },
    options: [
      { id: "concede", label: "Quietly let it go.", effects: [{ kind: "capital", value: -5 }] },
      { id: "crack", label: "Arrest whoever refused.", effects: [{ kind: "radicalism", value: 0.04 }, { kind: "stability", value: -3 }] },
    ],
  },
  {
    id: "revolt", important: true,
    title: "{place} Rises", kicker: "Uprising", headline: "REVOLT IN {place}",
    text: "{leader} and thousands of armed followers have taken downtown {place}, angry about {cause}. The police are gone. Barricades are going up. What now?",
    trigger: { kind: "bus", eventType: "unrest/revolt" },
    options: [
      { id: "perimeter", label: "Seal it off. Set up a perimeter.", effects: [{ kind: "emit", type: "unrest/perimeter_event", payload: { revoltId: "{revoltId}" } }] },
      { id: "wait", label: "Wait. It may burn itself out.", effects: [] },
    ],
  },
  {
    id: "siege_over",
    title: "The Siege Is Over", kicker: "Uprising", headline: "{headline}",
    text: "It's over in {place}. Now come the funerals, the trials and the question everybody is asking: how did it come to this?",
    trigger: { kind: "bus", eventType: "unrest/siege_ended" },
    options: [{ id: "heal", label: "Go there. Talk to people.", effects: [{ kind: "approval", value: 2, days: 120 }, { kind: "capital", value: -3 }] }, { id: "move_on", label: "Move on.", effects: [] }],
  },
  // ---------------- the shadow war ----------------
  {
    id: "mole_found", important: true,
    title: "A Mole in the {agency}", kicker: "Counterintelligence", headline: "FBI UNMASKS {countryName} AGENT INSIDE THE {agency}",
    text: "After months of watching, agents caught a clerk in the {agency} photographing files for {countryName}. He's in a room downstairs, sweating, and he wants a deal.",
    trigger: { kind: "bus", eventType: "intel/mole_found" },
    options: [
      { id: "arrest", label: "Arrest him and tell the papers.", effects: [{ kind: "opinion", country: "{country}", value: -10 }, { kind: "approval", group: "veterans", value: 2, scope: "nation", days: 90 }, { kind: "tension", value: 1 }] },
      { id: "turn", label: "Turn him. Feed {countryName} whatever we want.", effects: [{ kind: "emit", type: "intel/mole_turned", payload: { moleId: "{moleId}" } }] },
      { id: "expel", label: "Quietly send him home.", effects: [{ kind: "opinion", country: "{country}", value: -3 }] },
    ],
  },
  {
    id: "network_burned", important: true,
    title: "Burned in {countryName}", kicker: "Intelligence", headline: "{headline}",
    text: "Police in {countryName} arrested a dozen people tonight and paraded them in front of cameras with radios, codebooks and American dollars. Their foreign ministry wants an explanation by morning. The cause: {reason}.",
    trigger: { kind: "bus", eventType: "intel/exposed" },
    options: [
      { id: "deny", label: "Deny everything.", effects: [{ kind: "opinion", country: "{country}", value: -5 }, { kind: "tension", value: 2 }] },
      { id: "apologize", label: "Apologize privately and pull our people out.", effects: [{ kind: "opinion", country: "{country}", value: 6 }, { kind: "capital", value: -4 }] },
      { id: "trade", label: "Offer to trade them for one of their spies.", effects: [{ kind: "opinion", country: "{country}", value: 2 }] },
    ],
  },
  {
    id: "surveillance_leak", important: true,
    title: "The Wiretaps", kicker: "Scandal", headline: "PAPERS REVEAL FBI WIRETAPS ON CITIZENS",
    text: "A clerk handed a reporter the logs. The FBI has been tapping union halls, newspaper offices and a few senators' phones. Congress is calling for hearings.",
    trigger: { kind: "bus", eventType: "intel/surveillance_leak" },
    options: [
      { id: "end_it", label: "End the program and apologize.", effects: [{ kind: "approval", group: "middle_class", value: -3, scope: "nation", days: 180 }, { kind: "approval", group: "youth", value: -3, scope: "nation", days: 180 }, { kind: "capital", value: -5 }] },
      { id: "defend", label: "Defend it. There are spies everywhere.", effects: [{ kind: "approval", group: "middle_class", value: -7, scope: "nation", days: 240 }, { kind: "approval", group: "youth", value: -9, scope: "nation", days: 240 }, { kind: "approval", group: "veterans", value: 3, scope: "nation", days: 120 }] },
    ],
  },
  {
    id: "director_files",
    title: "The Director's Files", kicker: "The FBI", headline: "WHISPERS ABOUT THE DIRECTOR'S SECRET FILES",
    text: "{name} came by with a folder. He didn't open it. He just mentioned that he keeps careful records on everyone in this town, and that he'd like a bigger budget and fewer questions.",
    trigger: { kind: "bus", eventType: "intel/director_files" },
    options: [
      { id: "give", label: "Give him what he wants.", effects: [{ kind: "money", value: -10 }, { kind: "capital", value: -4 }] },
      { id: "oversight", label: "Tell him Congress will be watching from now on.", effects: [{ kind: "capital", value: -10 }, { kind: "approval", group: "middle_class", value: 2, scope: "nation", days: 120 }] },
    ],
  },
  {
    id: "plot_grumbling",
    title: "Talk in the Officers' Club", kicker: "The Army", headline: "OFFICERS GRUMBLE OVER {grievance}",
    text: "Military intelligence says a group of officers around {leader} meet on Thursdays and talk about {grievance}. So far it's just talk. So far.",
    trigger: { kind: "bus", eventType: "intel/plot_stage", match: { stage: 1 } },
    options: [
      { id: "investigate", label: "Have the FBI look into it.", effects: [{ kind: "emit", type: "intel/investigate_plot", payload: { plotId: "{plotId}" } }] },
      { id: "concede", label: "Find more money for the army.", effects: [{ kind: "money", value: -40 }, { kind: "approval", group: "veterans", value: 4, scope: "nation", days: 180 }, { kind: "emit", type: "intel/end_plot", payload: { plotId: "{plotId}" } }] },
      { id: "ignore", label: "Officers always grumble.", effects: [] },
    ],
  },
  {
    id: "plot_leak", important: true,
    title: "Leaked Papers", kicker: "The Army", headline: "SECRET ARMY MEMO SLAMS WHITE HOUSE",
    text: "A memo from {leader}'s staff showed up in a newspaper: a list of the administration's failings and a line about how \"the Army's oath is to the Constitution, not to a man.\" People are reading it twice.",
    trigger: { kind: "bus", eventType: "intel/plot_stage", match: { stage: 2 } },
    options: [
      { id: "investigate", label: "A full investigation. Find who wrote it.", effects: [{ kind: "emit", type: "intel/investigate_plot", payload: { plotId: "{plotId}" } }, { kind: "approval", group: "veterans", value: -2, scope: "nation", days: 90 }] },
      { id: "reassign", label: "Reassign {leader} to a post in Alaska.", effects: [{ kind: "emit", type: "intel/end_plot", payload: { plotId: "{plotId}" } }, { kind: "approval", group: "veterans", value: -3, scope: "nation", days: 120 }] },
      { id: "ignore", label: "Let it blow over.", effects: [{ kind: "stability", value: -3 }] },
    ],
  },
  {
    id: "plot_scare", important: true,
    title: "Coup Scare", kicker: "Washington", headline: "ARMY PLOT ALLEGED, CAPITAL ON EDGE",
    text: "An informant says {leader} and a few dozen officers planned to march on Washington and demand a \"government of national salvation.\" It may be fantasy. It may not be.",
    trigger: { kind: "bus", eventType: "intel/plot_stage", match: { stage: 3 } },
    options: [
      { id: "arrest", label: "Arrest them all tonight.", effects: [{ kind: "emit", type: "intel/end_plot", payload: { plotId: "{plotId}" } }, { kind: "stability", value: 3 }, { kind: "approval", group: "veterans", value: -5, scope: "nation", days: 180 }] },
      { id: "speech", label: "Go on the radio and talk to the country.", effects: [{ kind: "emit", type: "intel/investigate_plot", payload: { plotId: "{plotId}" } }, { kind: "approval", value: 3, scope: "nation", days: 120 }] },
      { id: "ignore", label: "Do nothing. It'll come to nothing.", effects: [{ kind: "stability", value: -6 }] },
    ],
  },
  {
    id: "plot_climax", important: true,
    title: "The Night of the Colonels", kicker: "Washington", headline: "REBEL OFFICERS FAIL TO SEIZE WAR DEPARTMENT",
    text: "Before dawn, troops loyal to {leader} tried to take the War Department and a radio station. Loyal units stopped them by sunrise. The country is shaken, and people want to know how it got this far.",
    trigger: { kind: "bus", eventType: "intel/plot_climax" },
    options: [
      { id: "trials", label: "Courts martial for every one of them.", effects: [{ kind: "stability", value: -4 }, { kind: "approval", value: 4, scope: "nation", days: 180 }, { kind: "radicalism", group: "veterans", value: 0.04, scope: "nation" }] },
      { id: "amnesty", label: "Amnesty for the rank and file. Hang the leaders.", effects: [{ kind: "stability", value: -2 }, { kind: "approval", group: "veterans", value: -3, scope: "nation", days: 180 }] },
    ],
  },
  {
    id: "oss_available",
    title: "A Wartime Spy Service", kicker: "Intelligence", headline: "PRESIDENT CREATES OFFICE OF STRATEGIC SERVICES",
    text: "Colonel Donovan's people have a plan: one agency for spies, saboteurs and analysts, answering to the Joint Chiefs. Hoover hates it. That might be a point in its favor.",
    trigger: { kind: "bus", eventType: "intel/oss_available" },
    options: [
      { id: "found", label: "Found the OSS.", effects: [{ kind: "emit", type: "intel/found_oss", payload: {} }, { kind: "money", value: -20 }] },
      { id: "wait", label: "Not yet. The FBI can handle it.", effects: [] },
    ],
  },
  // ---------------- the world ----------------
  {
    id: "crisis_started", important: true,
    title: "Crisis Over {label}", kicker: "Diplomacy", headline: "{aggressorName} MAKES DEMANDS ON {targetName}",
    text: "{aggressorName} is demanding concessions from {targetName} over {label}. Troops are moving to the border and the embassies are burning papers. Every capital is waiting to see who blinks.",
    trigger: { kind: "bus", eventType: "diplomacy/crisis_started" },
    options: [
      { id: "mediate", label: "Offer to mediate. Hull can host the talks.", effects: [{ kind: "emit", type: "diplomacy/mediate_crisis", payload: { crisisId: "{crisisId}" } }, { kind: "capital", value: 2 }] },
      { id: "warn", label: "Warn {aggressorName} in public.", effects: [{ kind: "emit", type: "diplomacy/warn_aggressor", payload: { crisisId: "{crisisId}" } }, { kind: "approval", group: "youth", value: -1, scope: "nation", days: 60 }] },
      { id: "stay_out", label: "Not our business.", effects: [{ kind: "approval", group: "veterans", value: 1, scope: "nation", days: 60 }] },
    ],
  },
  {
    id: "war_abroad", important: true,
    title: "War", kicker: "The World", headline: "WAR: {attackerName} ATTACKS {defenderName}",
    text: "{attackerName} has invaded {defenderName}. The radio is full of it. Isolationists in Congress say this proves we should stay home. Others say it proves the opposite.",
    trigger: { kind: "bus", eventType: "diplomacy/war_declared", except: { defender: "USA", attacker: "USA" } },
    options: [
      { id: "neutral", label: "Declare our neutrality.", effects: [{ kind: "approval", group: "youth", value: 2, scope: "nation", days: 90 }, { kind: "opinion", country: "{defender}", value: -5 }] },
      { id: "condemn", label: "Condemn {attackerName} for the aggression.", effects: [{ kind: "opinion", country: "{attacker}", value: -12 }, { kind: "opinion", country: "{defender}", value: 10 }] },
      { id: "rearm", label: "Ask Congress for more money for the military.", effects: [{ kind: "approval", group: "veterans", value: 3, scope: "nation", days: 120 }, { kind: "money", value: -100 }, { kind: "emit", type: "military/readiness_boost", payload: { value: 0.05 } }] },
    ],
  },
  {
    id: "ally_attacked", important: true,
    title: "Our Ally Is Attacked", kicker: "The Alliance", headline: "{attackerName} ATTACKS U.S. ALLY {countryName}",
    text: "{attackerName} has attacked {countryName}. We signed our name to their defense. Their ambassador is in the waiting room, and so are half the reporters in Washington.",
    trigger: { kind: "bus", eventType: "diplomacy/ally_attacked" },
    options: [
      { id: "honor", label: "We keep our word. Join the war.", effects: [{ kind: "emit", type: "diplomacy/join_war", payload: { warId: "{warId}", country: "USA", side: "defenders" } }, { kind: "approval", group: "youth", value: -6, scope: "nation", days: 240 }, { kind: "approval", group: "veterans", value: 4, scope: "nation", days: 240 }] },
      { id: "supplies", label: "Send everything short of war.", effects: [{ kind: "money", value: -200 }, { kind: "opinion", country: "{country}", value: 8 }] },
      { id: "betray", label: "We can't. Not now.", effects: [{ kind: "opinion", country: "{country}", value: -40 }, { kind: "stability", value: -2 }] },
    ],
  },
  {
    id: "we_are_attacked", important: true,
    title: "Attack on America", kicker: "War", headline: "{attackerName} ATTACKS THE UNITED STATES",
    text: "Without warning, forces of {attackerName} struck American bases this morning. Ships are burning. The country is in shock, then in fury. There is only one answer.",
    trigger: { kind: "bus", eventType: "diplomacy/war_declared", match: { defender: "USA" } },
    options: [
      { id: "war", label: "Go before Congress and ask for a declaration of war.", effects: [{ kind: "approval", value: 12, scope: "nation", days: 365 }, { kind: "stability", value: 10 }, { kind: "law", lawId: "conscription", level: "selective" }] },
    ],
  },
  {
    id: "trip_protest",
    title: "Protests in {countryName}", kicker: "Abroad", headline: "CROWDS JEER U.S. ENVOY IN {countryName}",
    text: "{who} was met by an angry crowd outside the hotel. Eggs, rocks and a burning flag. The local police took their time showing up.",
    trigger: { kind: "bus", eventType: "diplomacy/trip_incident", match: { kind: "protest" } },
    options: [
      { id: "shrug", label: "Smile for the cameras and keep going.", effects: [{ kind: "opinion", country: "{country}", value: 3 }] },
      { id: "protest", label: "File a formal protest.", effects: [{ kind: "opinion", country: "{country}", value: -6 }, { kind: "approval", group: "veterans", value: 2, scope: "nation", days: 60 }] },
    ],
  },
  {
    id: "trip_incident",
    title: "Incident in {countryName}", kicker: "Abroad", headline: "DIPLOMATIC ROW AS U.S. ENVOY IS INSULTED IN {countryName}",
    text: "At the state dinner, a minister of {countryName} made a toast mocking the United States, in front of the whole diplomatic corps. {who} walked out.",
    trigger: { kind: "bus", eventType: "diplomacy/trip_incident", match: { kind: "incident" } },
    options: [
      { id: "demand_apology", label: "Demand an apology.", effects: [{ kind: "opinion", country: "{country}", value: -8 }, { kind: "capital", value: 3 }] },
      { id: "laugh", label: "Laugh it off.", effects: [{ kind: "opinion", country: "{country}", value: 4 }, { kind: "capital", value: -2 }] },
    ],
  },
  {
    id: "assassination_attempt", important: true,
    title: "Shots at the Motorcade", kicker: "Abroad", headline: "ASSASSIN FIRES ON U.S. ENVOY IN {countryName}",
    text: "A gunman fired four shots at {who}'s car. A bodyguard took a bullet in the shoulder. The gunman is dead, and nobody knows yet who sent him.",
    trigger: { kind: "bus", eventType: "diplomacy/trip_incident", match: { kind: "assassination" } },
    options: [
      { id: "investigate", label: "Demand a joint investigation.", effects: [{ kind: "opinion", country: "{country}", value: -5 }, { kind: "approval", value: 3, scope: "nation", days: 90 }] },
      { id: "blame", label: "Blame the government that let it happen.", effects: [{ kind: "opinion", country: "{country}", value: -20 }, { kind: "tension", value: 4 }, { kind: "approval", group: "veterans", value: 4, scope: "nation", days: 120 }] },
      { id: "calm", label: "Thank the bodyguards and stay calm.", effects: [{ kind: "stability", value: 2 }] },
    ],
  },
  {
    id: "budget_warning",
    title: "Morgenthau's Warning", kicker: "The Treasury", headline: "TREASURY WARNS DEFICIT IS OUT OF HAND",
    text: "The Secretary of the Treasury came in with a stack of charts and a sour face. The debt is climbing past anything since the war, and the bond market is starting to grumble.",
    trigger: { kind: "condition", scope: "nation", weekly: 0.05, cooldown: 365, conditions: [{ metric: "debt_ratio", op: ">", value: 0.48 }] },
    options: [
      { id: "cut", label: "Start cutting. Balance the budget by next year.", effects: [{ kind: "approval", group: "business_owners", value: 4, scope: "nation", days: 180 }, { kind: "slump", value: 0.02 }] },
      { id: "spend", label: "We'll worry about the debt when people are working.", effects: [{ kind: "approval", group: "business_owners", value: -3, scope: "nation", days: 120 }] },
    ],
  },
];

export const EVENTS: EventDef[] = RAW.map((raw) => eventSchema.parse(raw));
export const EVENTS_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
