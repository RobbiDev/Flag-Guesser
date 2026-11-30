# Mandate: Handoff for the UI and map pass

**One document for Claude Code.** This file has everything decided since the first run started: what changed, the map spec, the full UI spec, and the original design doc for context. The playable prototypes live in `reference/` (from Mandate-UI-handoff.zip). Read this file first, then open them.

## Contents

1. How to use this (and the prompt)
2. What changed since the first run
3. Map spec
4. UI spec
5. Reference files
6. Original design doc (context only)

---

## 1. How to use this

Paste this into Claude Code:

> The first run is done. Read HANDOFF.md top to bottom. It's the one document for this pass. Then open `reference/ui-prototype/Mandate Command Map.html` in a browser and click through everything: the flag, Cabinet, Congress and Court in the top bar, every icon on the right rail, a state card, an event, the news in all four eras, and zoom all the way into Chicago. Read the prototype source in `reference/`. Then rebuild the game's map and UI to match, inside our module architecture, with real data from the modules instead of the sample data. Remove the old left text menu and the old list panels. Fix historical facts the prototype got wrong. Update MANDATE.md (a Map and a UI section in Part 4, tasks in Part 2, changelog) and copy HANDOFF.md into `docs/`. Don't replace the live MANDATE.md with anything in `reference/`. Use those files for context only. Before ticking anything off, check it against "Done when" in section 4 and compare screenshots at 1440x900 against the prototype.

**Rules for this pass:**
- MANDATE.md stays the live source of truth. This document adds to it, it doesn't replace it.
- When this document and a prototype disagree, the prototype wins on look and this document wins on rules.
- Every system plugs into the UI through its module's public API (panels, field-card actions, map modes, events, stories). The UI shell only does layout.
- No em dashes anywhere.

---

## 2. What changed since the first run

| Area | Change | Where it's specified |
| --- | --- | --- |
| Map | Province-based map: about 3,200 US counties plus world countries, the color-pick trick, a grand strategy look | Section 3 |
| Map | 13 map modes, each supplied by the module that owns the data | Section 3 |
| Map | Country names: dark letters with a light outline (Archivo 800), automatic placement plus hand-placed `labelPins` for big countries | Section 3 |
| Map | State names fade in after one zoom step and the US name fades out. The world wraps east to west, the map stops at the poles, and - and = zoom | Section 3 |
| Layout | Flag at top left opens the nation view. Cabinet, Congress and Court are buttons in the top bar. Every other overview is an icon on a right-side rail | Section 4.2 |
| Panels | Every panel is visual: gauges, seat charts, portraits, pips, chips and bars. No plain lists | Section 4.3 |
| Interaction | Click the map to act: a paper card pins to the state, city or country you clicked | Section 4.1 |
| Events | Scene banner, quoted person with a portrait, the "Why did this happen?" chain, numbered choice cards with effect chips, number keys to pick | Section 4.4 |
| News | A news wire under the top bar, and a news view that changes by era (newspaper, TV bulletin, website, live feed). Every event writes a story | Section 4.4 |
| Cities | No separate city screen. Zoom deep into a city and the city editor fades in on the map | Section 4.5 |
| Text | Readable fonts and sizes everywhere | Section 4.1 and 4.7 |
| Later | Multiplayer is V2. New ideas after this pass go to a V1.1 list in MANDATE.md | |

---

## 3. Map spec

Reference: `reference/map-prototype/map-prototype.js` and `Mandate Map Modes.html`.

**Data**
- US counties from Census TIGER, through the `us-atlas` npm package (ISC license). Counties are the US provinces, grouped into states. World countries come from Natural Earth through `world-atlas`. These are modern borders. Log "1936 borders" as a backlog task.
- A build script in `tools/map/` bakes the data into our own files: province id, owner, state, neighbors, terrain, center and shape.

**Rendering**
- Port the drawing to PixiJS like the rest of `src/render/`. If Canvas 2D performs better for the map, keep it and log why.
- **The color-pick trick:** a hidden buffer where each province has a unique color, used for hover and clicks.
- **The look:** muted country colors, paper grain, faint county lines, thin state lines, a thick glowing country border, a dark ocean with a faint grid, and a vignette.
- **Wrap and zoom:** the world draws in copies east to west so it wraps. Up and down stop at the Arctic and Antarctica. Zoom with the mouse wheel, pinch, double-click, and the - and = keys (+ also works).

**Labels**
- **Country names:**
  - Archivo 800, dark fill with a thin light outline, scaled with zoom. They fade in when big enough to read and fade out when you zoom into the country.
  - Automatic placement finds the best line inside the country, close to level, then curves it gently along the country's middle.
  - Big or oddly shaped countries use hand-placed lines from a data file (`labelPins`): a start and end lon/lat plus how much the name arches. The prototype has pins for Canada, Mexico, Greenland, Russia, Brazil, China, Australia, Argentina, Chile, Norway, Japan and Indonesia.
- **State names:** placed at the deepest point inside each state, sized to fit, and shrunk before being dropped. They fade in after one zoom step from the starting view, and the US name fades out at the same time.
- **City names:** show at close zoom.

**Map modes**
- Political, States, Cities, Unrest, Approval (pick a group), Unemployment, Infrastructure, Military, Crime and police, Elections, Diplomacy, Intel and Terrain.
- Each module exports its map mode through its public API: a color per province, optional icons and a legend. Adding a mode never touches the renderer.
- Keys 1 to 0, Q, W and E, except while an event is open, when number keys pick choices.

---

## 4. UI spec
This replaces the first run's UI. The working prototype is `reference/ui-prototype/Mandate Command Map.html`. Open it, play with it, and match it. The source files next to it show how each part works. When this spec and the prototype disagree, the prototype wins on look, this spec wins on rules.

Everything in the prototype is sample data. Wire every number to the real modules.

### 4.1 The rules

- **The map is the screen.** Nothing covers the middle of the map unless the player asked for it. No side drawers listing every system, and no popups that block the game.
- **Act by clicking the world.** States, cities, countries, bases and event markers are all clickable. Clicking one pins a paper card to that spot with its numbers and 4 to 6 actions.
- **Every panel is visual first.** Gauges, bars, portraits, seat charts, icons and chips come before text. A panel that is just rows of label and number is not done.
- **Readable text.** Anything you read (descriptions, events, quotes, news) uses Source Serif 4 at 15 to 17 px. Numbers use Inter. Barlow Condensed caps are only for short labels and titles, never smaller than 13 px. Muted text on paper is at least `#4d4333`. On dark chrome, labels are at least `#bdb4a0`.
- **No em dashes** anywhere in the UI, events or news.
- **One look everywhere:** grainy gunmetal steel for chrome and parchment paper with grain for anything you read. Brass `#d6ad55` is the one accent and stamp red `#a3352a` is for urgent. Copy the tokens in 4.7.

### 4.2 Screen layout

```
+-------------------------------------------------------------------------------------------+
| [FLAG] UNITED STATES | CABINET | CONGRESS | COURT | treasury | capital | approval | ... | date | speed |  top bar, 60px
+-------------------------------------------------------------------------------------------+
| THE NEWS >> scrolling headlines ...                                                       |  news wire, 32px
+---------------------+---------------------------------------------------+-------+---------+
| left panel slot     |                                                   | dispatch| icon  |
| (nation view,       |                 THE MAP                           | slips   | rail  |
|  cabinet, congress, |                                                   |         | (11)  |
|  court)             |                                                   |         |       |
|                     |                                     +-------------+         |       |
|                     |          [ event folder slides up ] | map lenses  |         |       |
+---------------------+-------------------------------------+-------------+---------+-------+
```

- **Top bar:**
  - The flag, country name and leader, which open the nation view.
  - Then **Cabinet, Congress and Court** as icon buttons with labels (like HOI4's political buttons).
  - Then the stat chips: treasury, political capital, approval, stability, unemployment, plus world tension and influence when those modules exist. Each chip has a trend arrow.
  - Then the date and speed controls (pause, 1 to 5; space pauses).
- **News wire:** a thin bar under the top bar with scrolling headlines. Click it to open the news.
- **Left panel slot:** the nation view (from the flag), Cabinet, Congress and Court open here. Only one at a time. Esc closes it.
- **Icon rail:** a vertical strip of square icon buttons on the far right. There are no text labels, just a tooltip on hover. The icons are The people, Laws, Budget, Public works, Research, The world, Military, Intelligence, Police and control, Elections, and Event log. Each icon opens its overview in a panel right beside the rail. Badges show counts, like events waiting.
- **Dispatches:** torn paper slips stacked to the left of the rail, for news, orders and results. Urgent ones pause the clock. Slips hide while a rail panel is open.
- **Map lenses:** bottom right, with the current mode name, legend, mode buttons with short names, and the ID map, US and zoom buttons. They hide while a rail panel is open.
- **Event folder:** slides up from the bottom center for events, state files and foreign files.

### 4.3 Panels

All panels share one header: a small stamp (Government or Overview), a big condensed title, one serif lede sentence, and a Close button. Build them from the shared components in 4.6.

| Panel | Opens from | Must show |
| --- | --- | --- |
| Nation view | flag | big flag, government and election countdown, leader portrait card with a trait, party popularity bar, 4 national spirit cards with icons, quick stats, buttons to Cabinet, Congress and Court |
| Cabinet | top bar | grid of secretary cards: portrait, name, department, loyalty pips, skill pips. VP card below |
| Congress | top bar | Senate and House as half-circle seat charts colored by party, a legend, the bill on the floor with a yes/undecided/no whip bar and actions, and the leaders |
| Court | top bar | the 9 justices as portraits with a lean-colored frame (red conservative, khaki swing, blue liberal), a balance bar, upcoming cases with risk stamps, and actions |
| The people | rail | half-circle approval gauge and key stats, then one card per group: icon, name, population (number and people pictogram), approval % with trend, a color gauge with a marker, wants as chips, radical % with a flame icon |
| Laws | rail | a law card per law with a status stamp (In force, Not passed), and a "Write a new law" button for the policy builder |
| Budget | rail | half-circle gauge of the share paid by taxes, income/spending/deficit/treasury, green bars for money in and red bars for money out |
| Public works | rail | each project with a progress bar and what it does |
| Research | rail | current research with progress and branch |
| The world | rail | opinion bars for the major powers, blue when positive and red when negative |
| Military | rail | force summary, readiness bars, and a link to the Army map mode |
| Intelligence | rail | network reach bars by country, plus home stats (director, known agents, moles) |
| Police and control | rail | police and guard numbers, active curfews and perimeters, and the hard tools (martial law, emergency powers, press controls, secret police) with what each costs |
| Elections | rail | next election, days left, opponent, an electoral vote bar, and a link to the Votes map mode |
| Event log | rail | every story and event, newest first |

### 4.4 Events and news

- **Events** open in the bottom folder:
  - a drawn scene banner (halftone style) with the title and place over it
  - the story in serif
  - a quoted person with a portrait
  - **Why did this happen?** as linked boxes joined by arrows
  - numbered choice cards, each with green or red effect chips with icons, like "Michigan unrest -20%"
  - Keys 1 to 9 pick a choice while the folder is open. Urgent events pause the clock and put a pulsing marker on the map. Choosing changes the real numbers.
- **News:** every event and every big decision writes a story. The news view's look depends on the in-game year:
  - **1930s to 1940s:** a broadsheet newspaper. Masthead, dateline, lead story with a halftone photo, three columns, a "Stop the press" box for breaking news. Headlines print in one at a time.
  - **1950s to 1980s:** a black-and-white TV bulletin with scanlines, a lower-third caption and a teletype typing headlines.
  - **1990s to 2010s:** a news website in an old browser window, with a red breaking-news bar and linked headlines.
  - **2020s:** a dark live feed with a LIVE badge, with stories sliding in as cards.
- Use made-up outlet names only, never real brands.

### 4.5 City editor

- No separate city screen. Zooming deep into one of the 20 cities fades the city in on top of the map, sitting on the real coastline.
- Once it's fully in:
  - the rest of the map dims
  - the city hall card shows on the left (mayor portrait, population, jobs, happiness, budget, land-use bar, info views, what the city wants)
  - the tool bar sits bottom center (Zoning, Roads, Transit, Services, Districts, Landmarks, Bulldoze), each with an option row and costs
  - tools lock by era (highways before 1956, for example)
- Hovering a block shows its zone, land value, crime and smoke. Zooming out exits.
- UI only for now. Zoning paint may work.

### 4.6 Shared components

- **Paper card** (`.card2`): bordered box on paper for any list item.
- **Half-circle gauge:** one headline percentage per panel.
- **Bar row:** label, bar and value, with color showing meaning (green good, red bad, blue neutral or friendly).
- **Color gauge with marker:** approval of a group.
- **Pips:** loyalty and skill, 5 squares.
- **Chips:** wants (outline), effects (green or red with an icon).
- **Stamp:** status words like In force, At risk, Urgent or Passed.
- **Portrait:** generated bust for every named person, always next to their name.
- **Seat chart:** half-circle of dots for any legislature.
- **Icon set:** one stroke style, 24px, 1.6 stroke. Every rail and top button has one.

### 4.7 Style tokens

```
steel      #151a20 to #1d232b, with a grain overlay, 1px border rgba(230,222,200,.13)
paper      #d8ceb2 to #cbbf9f, with grain, ink #2a231a, muted ink #4d4333
brass      #d6ad55   (selected, accent)
stamp red  #a3352a   (urgent, bad)
blue       #2f4f7a   (friendly, democrats, liberal)
green      #2f5a2c   (good)
fonts      Barlow Condensed 600 to 800 (labels, titles), Source Serif 4 (reading),
           Inter (numbers, small text), Archivo 800 (map country names),
           Playfair Display (1930s newspaper only)
corners    cut corners on steel panels (clip-path), square everything else
motion     panels slide 0.26s, news items fade in staggered, nothing else moves
```

### 4.8 Done when

- No screen in the game shows a plain list of label and number rows.
- Cabinet, Congress and Court are in the top bar, and every other overview is an icon on the right rail.
- Every panel in 4.3 matches the prototype's look, with real data.
- The text passes a squint test at 1440x900: you can read every word without leaning in.

---

## 5. Reference files (from the zip)

| File | What it is |
| --- | --- |
| `reference/ui-prototype/Mandate Command Map.html` | Playable prototype of the whole UI, open it in a browser |
| `reference/ui-prototype/ui-prototype-layout.html` | Layout and every style (CSS tokens, components) |
| `reference/ui-prototype/panels-prototype.js` | Top bar buttons, the icon rail and every panel |
| `reference/ui-prototype/ui-prototype.js` | Field cards, dispatches, events, news, the nation view and the clock |
| `reference/ui-prototype/city-prototype.js` | The zoom-in city editor |
| `reference/map-prototype/map-prototype.js` | The map: provinces, picking, labels, labelPins, wrap, map modes |
| `reference/map-prototype/Mandate Map Modes.html` | Playable map-only prototype |
| `reference/design-doc-original.md` | Same as section 6 |
| `reference/MANDATE-at-handoff.md` | MANDATE.md as it was when the first run started (context only) |

Known fact to fix: the prototype and the first run both have *United States v. Butler* decided 5 to 4. It was 6 to 3.

---

## 6. Original design doc (context only)

This is the design doc written before the first run. It's here for intent and detail. MANDATE.md and this handoff win if anything conflicts.

This is the design doc written before the first run. MANDATE.md is the live source of truth. Use this file for context and intent, not as a replacement. Anything here that MANDATE.md or UI_SPEC.md changed, they win.

Nov 30, 2026 · @Robby

### Overview

You run one country, inside and out. It's HOI4's map and fronts plus Civ's eras and diplomacy, with a deep inner sim that most strategy games skip.

**Pillars**

1. **Everything is connected.** A law, a war or a trade deal ripples through regions, people and the economy. Nothing happens randomly.
2. **Home pays for everything.** Armies, influence and diplomacy all run on how healthy your country is.
3. **You can step inside.** Big moments become event scenes you play out, not just popups.
4. **Military matters, but isn't the whole game.** It's about as deep as Civ, not HOI4's division designer.
5. **Diplomacy is a full system.** Countries remember, hold grudges, form blocs and have their own goals.

**Time span:** you pick one of four start dates, and every campaign can run to 2075 (a sandbox mode keeps going after that). Time runs in days, with pause and speeds 1 to 5, like Paradox games.

| Start | Date | What's going on |
| --- | --- | --- |
| Before the War | Jan 1, 1936 | The US is recovering from the Depression under the New Deal while Europe and Japan rearm |
| Cold War | Jan 1, 1950 | A superpower standoff, the Korean War months away, decolonization |
| New Millennium | Jan 1, 2001 | The US at the height of its power, with the dot-com bust and the War on Terror ahead |
| Modern | Jan 1, 2026 | Today's world |

The 1936 start gets built first. In Historical mode, World War 2 can happen on schedule. In Dynamic mode, it might come early, late or not at all.

**Map:** the world is split into countries, then regions (states or provinces), then cities. Every region has terrain, resources, population, infrastructure and a border it shares with its neighbors.

**Decided:** real countries.

#### Real countries

The game uses real countries, with real borders, regions, populations and economies as of each start date.

- **Start dates:** four of them, from 1936 to 2026 (see Time span).
- **Historical leaders at the start**, then leaders get generated. In the 1936, 1950 and 2001 starts, the day-one leader is real, and every leader after that is a fictional successor. The Modern start uses made-up leaders from day one, so the game never puts real current politicians on screen.
- **Two modes:** **Historical**, where real events like the Suez Crisis or the oil shocks can fire when their conditions are met, and **Dynamic**, where history goes wherever the sim takes it.
- **Disputed territory** shows up as disputed on the map, claimed by both sides, instead of picking a winner.
- **Data sources:** Natural Earth for borders (public domain), UN and World Bank numbers for population and economy, and the CIA World Factbook (public domain) for government and industry details.
- **Hard lines:** genocide and ethnic cleansing are never player options. Occupation stays abstract (Lenient, Standard or Harsh), not graphic.
- **Platform risk:** real borders and real politics can get a game blocked in some countries (HOI4 isn't sold in China, for example). Roblox also has rules on real-world political content, so check its policies before picking it as the engine.

#### Custom Game mode

Custom Game lets you build your own starting setup on top of any real country and any start date.

- **Base country:** pick any real country as the starting point, then change whatever you want. The US gets full content in V1. Other base countries use generic events until they get their own flavor packs.
- **Leader:** use the real one or make your own, with a name, portrait, age, ideology and traits.
- **Identity:** the country's name, flag (from a simple flag editor), map color and capital.
- **Size:** add or remove regions on the map, or pick a preset: Small, Normal, Large or Superpower.
- **Government:** government type, ruling party, which parties exist, and the laws you start with.
- **Economy:** starting money, debt, industry levels and resources.
- **People:** population size, the mix of population groups, and starting approval and stability.
- **Military:** starting army size and tech level.
- **Diplomacy:** starting alliances, bloc membership and rivals.
- **World settings:** how aggressive the AI is, how often events fire, Historical or Dynamic mode, difficulty, and which victory conditions are on.
- **Sharing:** save a setup as a preset file and share it with other players. This ties into modding later.
- Achievements only count in standard games, not Custom Game.

### Zoom levels

You scroll smoothly from the world map down to a single city, and the controls change at each level.

| Level | What you see | What you do |
| --- | --- | --- |
| World | All countries, alliances, trade routes, wars | Diplomacy, declare war, move fleets, watch blocs |
| National | Your country's regions, fronts, borders | Budget, laws, ministers, place armies |
| Regional | One state or province | Build industry and infrastructure, set a governor, handle local unrest |
| City | Districts, services, landmarks | Fund police, schools and hospitals, deal with protests and local elections |
| Event scene | A single moment up close | Make the calls on the ground (see Events) |

Most players live at the national level. The deeper levels are optional, but they're where you find problems early and fix them cheaply.

### Inside the country

Your real resource is stability: a country with money, support and order can do anything, and one without them falls apart.

#### Government

- **Government type** (democracy, one-party state, monarchy, military junta and so on) decides what tools you get. Democracies have elections and a parliament. Juntas skip elections but risk coups.
- **Ministers:** finance, defense, foreign affairs, interior, industry, health and education. Each has traits, loyalty and ambition, and some might be corrupt or plotting.
- **Laws:** taxes, conscription, press freedom, trade policy, labor rights, policing, healthcare and so on. Passing them takes political capital, and in a democracy it takes votes.
- **Political capital:** you earn it each month from approval and stability, and spend it on laws, decrees and big decisions.

#### Politics

- **Parties** have ideologies, leaders and seats. You can form coalitions, cut deals and get stabbed in the back.
- **Elections:** you campaign region by region and can win, lose, or rig them (rigging carries risk).
- **Media** shapes how people see you. A free press means scandals come out, while controlling it brings international criticism.
- **Threats:** coups, revolutions, separatists and assassination attempts.

#### Population groups

Every region holds a mix of groups, such as workers, farmers, students, business owners, the military, religious groups, retirees and ethnic minorities.

- Each group has **needs** (jobs, safety, cheap food, freedom), **approval** of you and **radicalism**.
- Unhappy groups protest, then strike, then riot, and may eventually rebel or back a coup.
- Groups have leaders you can bribe, jail, negotiate with or bring into government.

#### Economy

- **Budget:** money comes in from taxes, tariffs and state companies, and goes out on the military, services, debt and subsidies.
- **Industries** live in specific regions (steel, farming, oil, tech, tourism), and each one has jobs, output and pollution.
- **Supply chains** run between regions. If a port closes, the factories that rely on it slow down.
- **Trade** with other countries (see Diplomacy).
- Inflation, debt and unemployment are what you watch. Printing money works, until it really doesn't.

#### Regions and cities

- Each region has a governor, infrastructure (roads, rail, power, internet), services, crime and a local mood.
- Cities grow or shrink based on jobs and services.
- Regions can ask for autonomy. You can give it, refuse it, or crush the movement.

### Running the US government

You're the President, and the other two branches can block you. Most of your power comes from deals, not orders. Other countries get the same setup, matched to their own system (a parliament and prime minister, a politburo, a monarchy and so on).

#### Executive branch (you)

- **Executive orders:** fast and need no vote, but the courts can strike them down and the next president can undo them.
- **Veto:** block bills from Congress. Congress can override with 2/3 of both chambers.
- **Appointments:** the cabinet, agency heads, ambassadors, generals and judges. Most need Senate confirmation.
- **Commander in chief:** you can send troops without Congress for a while, but a long war without a vote causes a backlash.
- **Treaties** need 2/3 of the Senate. Executive agreements skip that, but they're weaker.
- **Pardons:** useful and risky.

#### Congress

- **House:** 435 seats. **Senate:** 96 seats in 1936 and 1950 (48 states), and 100 once Alaska and Hawaii are states.
- Every member is a named character with a party, state, ideology, loyalty and ambitions. Some want your job.
- **Leaders** like the Speaker, the majority leaders and committee chairs control what gets a vote.

#### How a bill becomes law

1. **Write the bill:** pick the policy, then add riders and spending for specific states to buy votes.
2. **Committee:** the chair can kill it, change it or fast-track it.
3. **House vote**, then **Senate vote**. A whip count shows you who's a yes, a no or undecided before each vote.
4. **Filibuster:** in the Senate, ending debate takes 2/3 of senators before 1975 and 3/5 after.
5. **Sign or veto.**
6. **Court challenges:** anyone affected can sue, and the case might reach the Supreme Court.

To get votes, you can trade projects in a member's home state, endorsements, appointments or favors, or apply pressure. Pressure works, but members remember it.

#### Supreme Court

- There are 9 justices, each with an age, a judicial philosophy and health.
- You appoint a justice when a seat opens from retirement or death, and the Senate has to confirm them.
- The Court can strike down your laws and executive orders.
- **Court packing** (adding seats) is possible, but it's a political earthquake, just like in 1937.

#### Elections and limits

- Presidential elections are every 4 years. The whole House and 1/3 of the Senate are up every 2 years.
- **Term limits:** before the 22nd Amendment (1951), you can run as many times as you want.
- **Constitutional amendments** need 2/3 of Congress and 3/4 of the states.
- **Impeachment:** scandals and abuse of power build up until the House impeaches you and the Senate holds a trial.
- **States:** each state has a governor and a legislature that can work with you or fight you.

### Departments and agencies

Every department is something you actively run. It has a leader, a budget and its own priorities, and it can make you look good or blow up in your face.

#### What every department has

- **A secretary** (a character): skill, loyalty, ambition, party and scandals waiting to happen.
- **Budget:** set by you, but Congress has to approve it.
- **Efficiency, morale and corruption.**
- **Priorities:** you pick 2 or 3 focuses, like "crack down on organized crime" or "build highways."
- **Reports and requests:** each department sends you briefings, warnings and asks for more money or power.

#### US departments by era

In Historical mode, departments get founded on their real dates. In any mode, you can found one early by passing the law, or never found it at all.

| Department | Founded | What you do with it |
| --- | --- | --- |
| State | 1789 | Embassies, diplomats, trips abroad, visas |
| Treasury | 1789 | Taxes, money supply, debt, the Secret Service (until 2003) |
| War and Navy (merged into Defense in 1947 to 1949) | 1789 and 1798 | Army, navy, bases, generals |
| Justice | 1870 | FBI, prosecutions, US Marshals, prisons |
| Interior | 1849 | Federal land, national parks, resources |
| Agriculture | 1862 | Farm prices, subsidies, food supply |
| Commerce and Labor (split in 1913) | 1903 | Business, trade, unions, workplace rules |
| Health, Education and Welfare | 1953 | Hospitals, schools, Social Security (split in 1979) |
| Housing and Urban Development | 1965 | Public housing, city renewal |
| Transportation | 1967 | Highways, airports, rail, high-speed rail later |
| Energy | 1977 | Power grid, oil reserves, nuclear power |
| Veterans Affairs | 1989 | Veteran care and benefits |
| Homeland Security | 2002 | Borders, disasters, counterterrorism |

Independent agencies like NASA (1958), the EPA (1970) and FEMA (1979) follow the same rule.

#### Sending people abroad

- Send your Secretary of State, Secretary of Defense, the Vice President or yourself on a trip. You pick the destination and the goal, like a treaty, an arms deal, calming a crisis or simply showing support.
- The outcome depends on their skill, relations with the host and how well the trip is prepared.
- **Risk:** depending on how stable the host country is, how active hostile groups are there, your intel and the security detail, trips can bring protests, diplomatic incidents, kidnappings or assassination attempts.
- If an attempt succeeds, it triggers an event scene, a national crisis and possibly a reason for war. A good security detail and good intel lower the odds, and canceling the trip has its own costs.

### Intelligence and secret operations

This is the shadow side of running the country. It's powerful, it's cheap compared to war, and it's a scandal waiting to happen if it leaks.

#### Agencies

| Agency | Founded | What it does in the game |
| --- | --- | --- |
| FBI | 1908 (named FBI in 1935) | Catches foreign spies, organized crime and domestic threats. A director who stays too long can start keeping files on you |
| OSS | 1942 to 1945 | The wartime spy agency, which can grow into the CIA |
| CIA | 1947 | Foreign intel, covert ops, assets and defectors abroad |
| NSA | 1952 | Signals intel, code breaking and surveillance |
| DIA | 1961 | Military intel, enemy army strength, readiness |
| WITSEC (US Marshals) | 1971 | Protects witnesses who flip on the mob, cartels or spy rings |

Each agency has a **director** (a character), **budget**, **capability**, and **reach** in each country. You also decide how much **oversight** it gets.

#### What you can do

- **Run spy networks** in other countries. These power all the covert actions in Diplomacy.
- **Turn people:** recruit assets, accept defectors and flip informants.
- **Domestic surveillance:** it catches threats faster, but if it leaks, you get a huge scandal and lose support from groups that care about civil liberties.
- **Witness protection:** flip a mob boss's accountant or a captured spy to bring down a whole network. If the witness gets found, the case collapses and someone dies.
- **Moles:** enemy spies hide inside your agencies, and counterintelligence has to find them before they leak your plans.
- **Black projects:** off-the-books programs for aircraft, weapons or space tech. You get tech faster, but you're hiding money from Congress.

#### Conspiracies

These are plots the sim generates on its own. They are never based on real-world conspiracy theories.

- **Military plots:** officers who are unhappy about budget cuts, a lost war or your politics can start planning. That ranges from leaking documents, to running their own operations, to a coup.
- **Rogue operations:** an agency that's been given too little oversight starts acting without your OK.
- **Cover-ups:** accidents, failed operations or scandals that you can bury, at least until someone talks.
- **Investigations:** use the FBI, inspectors general or loyal officers to uncover plots before they act.
- **Getting caught:** leaks, whistleblowers, reporters and congressional hearings can expose anything. Real history has its own version of this in the 1975 Church Committee.

### Military bases

Bases are real places on the map that you build, upgrade and manage. Your armies, fleets and air wings live there, and they're tied to politics at home.

#### Base types

| Type | What it does |
| --- | --- |
| Army base | Trains and houses land units, and sets how fast you can mobilize |
| Air base | Sets how far your aircraft can reach and how many can fly |
| Naval base | Fleet home port, repairs, shipbuilding |
| Training center | Better troops, and better generals over time |
| Missile site | Deterrence (Cold War onward) |
| Intelligence station | Listening posts that boost NSA and DIA reach |
| Secret site | Black projects and testing, hidden from Congress and the public |

#### Managing a base

- Each base has a **commander** (a character), **capacity**, **readiness**, **upkeep**, **morale** and a **security** level.
- Upgrades include runways, dry docks, barracks, hardened bunkers and radar.
- Bases can have events of their own, like accidents, spy break-ins, scandals, protests outside the gates, or a commander gone rogue.

#### Bases abroad

- You need **basing rights** from the host country (see Diplomacy).
- A base abroad lets you project power and protect allies, but it can make locals angry, become a target, or get you kicked out if the government there changes.

#### Bases and politics at home

- Bases bring jobs to the region they're in. Closing one makes its senators and the local population groups furious.
- Members of Congress fight to keep bases in their states, so a base can be a bargaining chip when you need votes.

### Cities and building

Like in Civ, your cities are visible on the map and you watch them grow. You can zoom into any city and build in it.

#### Cities on the map

- Each city has a visible footprint that grows with its population. Skylines get taller, suburbs spread and ports get busier.
- You can **found new cities**, like planned towns, military towns or company towns near new industry.

#### Inside a city (zoomed in)

- The city view is a stylized 2D or 2.5D map of its **districts**: residential, industrial, commercial, port, government, university, military and so on.
- **Grow it:** zone new districts, add housing, expand the city's edges.
- **Build services:** hospitals, schools, police, fire stations, transit.
- **Landmarks:** stadiums, airports, research labs, monuments.
- How a city grows depends on jobs, housing, services, crime and pollution, the same numbers that drive its population groups.
- Events happen at real places in the city, like a strike at a specific factory or a protest at city hall.

#### Big projects by era

Big projects take years, need money from Congress, create jobs, and can run over budget or get hit by scandals.

| Era | Examples |
| --- | --- |
| Interwar | Giant dams and power projects (like the TVA), airfields, the first highways |
| Postwar | The interstate highway system, nuclear power plants, jet airports |
| Cold War | A space program and launch centers, missile defense, a national rail network |
| Global | Internet backbone, container megaports, modern airports |
| Digital | High-speed rail, a green power grid, AI data centers, a space station |

High-speed rail is possible starting in the 1960s (Japan opened the first line in 1964), but it's very expensive until the Digital era makes it cheaper.

#### Between cities

- Roads, rail, air routes and power lines connect your cities on the map, and these are the same routes supply and trade run on.
- Better connections make cities grow faster and help your armies move.

### Police, policy and control

You can run the country gently or with an iron fist. Every power you take has a price, and the sim keeps track of who pays it.

#### Police

- Police exist at three levels: federal (FBI, Marshals), state police and city police. Each has a budget, size, training, equipment, corruption and how aggressive it is.
- **Policing style:** community, standard, tough or paramilitary. Tougher policing cuts crime fast, but it raises radicalism in some groups and the risk of riots.
- **Police chiefs** are characters. They can be good, corrupt or loyal only to themselves.
- Events include corruption scandals, a shooting that sparks protests, a mob bribing a department, and police strikes.

#### Make your own policies

- A **policy builder** lets you write any law: pick a target (everyone, a state, a city, a group, an industry), what it does (ban, require, tax, subsidize, limit), and how strictly it's enforced.
- Examples: **No Pets**, a 10 pm curfew, banning cars downtown, a four-day work week, mandatory military service, a national dress code, or tax-free Fridays.
- The game reads what the policy touches and works out its effects from that. A No Pets ban hits the middle class and retirees hardest, needs police to enforce it, creates a black market, kills off the pet industry and gets mocked by the press.
- Crazy policies are allowed. They just have real consequences, and in a democracy you still need Congress and the courts to go along.

#### Redrawing the map

- **Change states:** merge two states, split one in half, rename them, move counties from one state to another, or move the capital.
- **Create new regions:** carve out administrative zones, military districts or special economic zones.
- Redrawing borders changes Senate seats, House districts, state budgets and identities. People get angry when their state disappears.
- In a democracy, changing a state needs Congress and the states involved to agree. In a dictatorship you just decree it, but resistance follows.

#### Turning the US into a dictatorship

You can get there step by step, and each step has a cost.

1. **Emergency powers:** declare an emergency, then rule by decree for a while.
2. **Pack or ignore the courts.**
3. **Delay elections** or rig them.
4. **Suspend or dissolve Congress.**
5. **Control the press**, ban parties, and set up a secret police.
6. **Self-coup:** officially change the government type.

Each step raises the risk of a backlash at home (protests, states refusing your orders, generals refusing to march), and abroad (sanctions, allies leaving). Going back to democracy is possible but hard, the same way it is in real life.

#### Punishment and justice

- **Death penalty** as a law: on or off, which crimes, and in which states.
- **Political prisoners and executions** are only possible in a dictatorship. They scare people into line, but they create martyrs, radicalize groups, tank world opinion and can trigger sanctions. These stay abstract (a decision and its consequences), never shown graphically.
- **Prisons:** capacity, conditions and labor programs, each with its own events.

#### State and city management

- **Governors and mayors** are characters you can work with, fight, back in elections or, as a dictator, appoint and remove.
- States and cities have their own budgets, laws, police and mood. You can override them, fund them or cut them off.
- **Tools for unrest:** curfews, martial law, sending in the National Guard, federalizing a state's police, or taking over a city's government.

#### Perimeters and sieges

When a city or a state revolts, you can lock it down.

- **Set up a perimeter** around a city or state. Checkpoints block movement, goods and money in and out.
- **Squeeze them:** cut food, power, fuel and communications in steps. Each step lowers the rebels' strength, and also their morale and supplies.
- **Ways it can end:** they surrender, you negotiate terms, you storm it, or the perimeter breaks.
- **The costs:** a humanitarian crisis, world opinion crashing, sympathy uprisings in other states, soldiers defecting, and reporters sneaking stories out. A long siege can win the battle and lose the country.
- Every siege is an event scene, played day by day with the key people inside and outside the wall.

### Events and event scenes

Events come from the sim's own numbers, not from a random roll, so every event has a cause you can trace back.

**How an event fires:** each event has conditions it checks for, like "steel jobs fell 20% in a region with a strong union." When those conditions are met, the event fires, and it pulls in names and places from that region.

**Event chains:** a strike can lead to a march on the capital, which can lead to a crackdown or a deal. Depending on what you choose there, you end up with martial law or a new labor law.

**Two ways to handle any big event:**

1. **From the map:** pick an option from a card, quick and HOI4-style.
2. **Step into the scene:** a zoomed-in view of the place with the key people. You talk to them, look at what's going on and make choices along the way. It takes longer, but you get better outcomes and see details the map version hides.

**Scene types to start with:**

- Negotiating a strike (talk to the union leader, the factory owner and the police chief)
- Responding to a disaster (a flood or an earthquake: send aid, choose which areas to save first)
- Handling a protest (let it run, negotiate, or break it up)
- A cabinet crisis (a minister threatens to resign or leak something)
- A summit (face-to-face diplomacy, see Diplomacy)
- A battle or siege (big moments only, see Military)
- An election night (watch results come in, decide whether to accept or contest them)

Decided: scenes are 2D illustrated and choice-based, like Suzerain. That's far cheaper to build and scales to hundreds of events.

### Military

Military is about as deep as Civ: you choose where to fight and how hard, and the game handles the fighting itself.

#### Forces

| Branch | Units | Role |
| --- | --- | --- |
| Land | Infantry, motorized, armor, artillery, special forces | Take and hold regions |
| Air | Fighters, bombers, transport | Air superiority, bombing, airlifting supplies |
| Navy | Patrol boats, destroyers, subs, carriers, transports | Control the sea, blockades, landings |
| Strategic | Missiles, later nukes | Deterrence (with huge diplomatic costs) |

Each unit type gets upgrade tiers through tech. Units have **strength**, **organization** (morale) and **experience**.

#### Armies and fronts

- You group units into **armies** and give each one a **general**, who has 2 or 3 traits and gains experience over time.
- **Drag an army onto a border** to create a front. Then you pick a stance: **Defend**, **Hold**, **Push** or **All-out**.
- Fights are resolved region by region. The result depends on terrain, supply, air cover, numbers and experience.
- You can draw simple arrows for offensives, but there's no micromanaging individual divisions.

#### Supply

- Supply flows out from your industry along roads, rail and ports.
- Push too far past your infrastructure, and your armies starve and lose organization.
- You can bomb or blockade an enemy's supply lines, and they can do the same to you.

#### War at home

- **Conscription laws** decide how many soldiers you can draft, and every soldier is a worker you lose.
- **War weariness** builds up from casualties and how long the war drags on. Each population group feels it differently.
- Bombed regions lose industry and suffer unrest.
- Military spending competes with schools, hospitals and subsidies in the same budget.

#### The military as a political actor

- The armed forces are a population group. If they're neglected or humiliated, their coup risk goes up.
- Your generals can become popular enough to be a political threat themselves.

### Diplomacy

Diplomacy runs on three numbers per country pair (opinion, trust and leverage), plus a memory of what you've done to each other.

#### The core numbers

- **Opinion** (from -100 to +100) is how much they like you. It's shaped by ideology, shared enemies, trade, history and insults.
- **Trust** is whether they believe you'll keep your word. Breaking treaties tanks it with everyone who was watching, not just the country you betrayed.
- **Leverage** is what you hold over them, like trade they depend on, debt they owe you, your troops on their border, or secrets.
- **Memory:** every country remembers events ("invaded us in 1962", "sent aid during the flood"). These fade over time, but big ones never fully go away.

#### Diplomatic currency

- **Influence points** are earned monthly from your embassies, your economy's size and your culture. You spend them on diplomatic actions.
- **Diplomats:** you have a limited number to send at any one time, which forces you to choose who matters.

#### Relations and embassies

- Open or close **embassies**. Without one, most actions cost more or aren't possible.
- **Expel diplomats** or **recall your ambassador** as a protest.
- **Improve relations** or **insult** a country, both of which are slow and cheap.

#### Treaties and agreements

| Agreement | What it does |
| --- | --- |
| Non-aggression pact | Both sides promise not to attack for X years |
| Defensive alliance | Join the war if the other is attacked |
| Full alliance | Join each other's wars, offensive ones included |
| Military access | Move troops through their land |
| Basing rights | Station your forces in their country |
| Guarantee of independence | Protect a smaller country from being attacked |
| Trade agreement | Lower tariffs between the two of you, both economies grow |
| Free trade zone | Multi-country trade bloc |
| Research pact | Share tech progress |
| Arms deal | Sell or buy weapons and equipment |
| Border treaty | Settle a disputed region peacefully |
| Extradition and intel sharing | Hunt rebels and spies across borders |

Every treaty has a **length**, **terms** and a **break cost**. You can renegotiate when the deal comes up for renewal.

#### Economic diplomacy

- **Loans:** lend money to get leverage. If they default, you can seize assets, demand concessions or let it slide.
- **Foreign aid:** buys opinion and influence, and can also prop up a government you like.
- **Sanctions:** targeted (on specific people or industries) or full. They hurt both sides, and work better if your allies join in.
- **Embargoes and blockades** cut a country off completely.
- **Investment:** your companies build in their regions, which gives you leverage and possibly a reason to intervene later.

#### Covert actions

- **Spy network** in a country: it's slow to build and gets you intel on their army, economy and leaders.
- **Fund the opposition**, back rebels or separatists, rig their elections, or **stage a coup**.
- **Propaganda** to shift their population groups' opinions.
- **Sabotage** industry or infrastructure.
- Getting caught causes a diplomatic incident, which lowers opinion and trust, and can even give them a reason to go to war with you.

#### Blocs and international bodies

- **Blocs** are the real ones, like NATO, the Warsaw Pact, the EU and the Non-Aligned Movement, with their real members at the start date. You can create a bloc, join one, leave it or get kicked out.
- Bloc members vote on things like admitting new members, sanctions and joint wars.
- A **world assembly** (like the UN): proposals, votes, resolutions, peacekeepers and condemnations. Its resolutions give countries legitimacy, or take it away.
- **Spheres of influence:** big powers compete over smaller countries. Pushing too hard into another power's sphere causes tension.

#### Subjects

- **Puppets** have their own government, but you control their foreign policy.
- **Protectorates** get protected in exchange for tribute or bases.
- **Satellites** are your ideology installed in their government.
- Subjects can push back and demand independence, especially if you weaken.

#### Pressure and crises

- **Demand** a region, a payment, a policy change or a leader's removal, backed by threats.
- **Ultimatums** have a deadline, and refusing one means war.
- **Mobilize on the border** to scare them. It's costly, and they might mobilize too.
- **Crises** are a tension meter that rises with every move. If it maxes out, war breaks out, unless someone backs down or a third party mediates.
- **Mediation:** you can offer to broker peace between two other countries for influence and prestige.

#### Casus belli (reasons for war)

- War without a valid reason causes huge **infamy**, which hurts trust worldwide and angers your own population groups.
- You get a reason for war from disputed borders, your people living in their land, a broken treaty, an attack on an ally, a caught spy or a world assembly resolution, or you can fabricate one with covert action.
- How easily your country goes to war depends on your government type. Democracies need public support first.

#### Summits (event scenes)

For big deals, you go into a summit scene: you sit across from the other leader, put terms on the table, read their reactions, bluff and trade concessions. Their personality and memory of you decide what they'll accept.

#### Refugees and migration

- Wars and disasters push refugees across borders. You can take them in (gaining population but causing tension with some groups) or close the border (which hurts opinion abroad).
- Migration agreements let you trade workers for goodwill.

### Conquest, occupation and peace

Taking land is where a new problem starts: its people join your inner sim, and they didn't ask to.

#### Peace deals

- **War score** builds up from regions taken, battles won and blockades held.
- When the war ends, you spend war score on peace terms: annex regions, demand reparations, install a puppet, force a change of government, disarm them, or impose a treaty.
- Other countries can **join the peace conference** and push back if your demands are too greedy.
- Your options at the table: a **white peace** (no gains), **conditional surrender** or **unconditional surrender**.

#### Occupation

- Occupied regions get an **occupation policy**: Lenient, Standard or Harsh.
- Lenient means less resistance, but you get less out of the region. Harsh gets you more output, but brings more resistance, infamy and anger abroad.
- **Resistance** grows over time, leading to sabotage, partisans and attacks on supply.
- You can **set up a collaborator government** to run the region for you.

#### Integration

- Annexed regions start out as **unintegrated**, which means low output and no loyalty.
- Their population groups keep their own culture and their memory of the war.
- Integration happens over years through investment, services, rights and time, or you can force it, which carries the risk of revolt.
- Neglected regions can break away and form their own country later on.

### Tech, eras, culture and victory

Tech moves you through five eras, and there are four ways to win.

#### Eras

| Era | Rough years | Unlocks |
| --- | --- | --- |
| Interwar | 1936 to 1945 | Tanks, early aircraft, radio, rearmament, the first jets and atomic research by the end |
| Postwar | 1945 to 1970 | Jets, early nukes, mass media, industrial build-up |
| Cold War | 1970 to 1990 | Missiles, satellites, computers, oil economy |
| Global | 1990 to 2015 | Internet, free trade blocs, precision weapons |
| Digital | 2015 onward | AI, drones, cyber warfare, green energy |

#### Tech trees

There are four branches: **Industry**, **Military**, **Society** (laws, healthcare, education) and **Information** (media, intel, cyber). Research speed comes from your universities, your budget and research pacts.

#### Culture and influence

- **Culture score** comes from your media, education, tourism and stability.
- High culture spreads your ideology, makes other countries' population groups like you, and makes diplomacy cheaper.

#### Victory conditions

- **Domination:** control a set share of the world's land or population.
- **Economic:** have the biggest economy for X years in a row.
- **Diplomatic:** lead the strongest bloc, or win a world assembly leadership vote.
- **Survival:** reach 2075 with your country stable and intact, and get scored on how well it's doing.
- **Sandbox:** no win condition, just play.

### AI nations and "any country"

Every country runs on the same sim as yours, so the AI plays by your rules and doesn't cheat.

#### How AI countries think

- Each leader has a **personality**: aggressive, cautious, greedy, idealist or paranoid.
- Each country has **goals**, like reclaiming a lost region, becoming the top power in its area, getting rich or just surviving.
- Every month, the AI scores its options against its goals and personality, and picks one.
- AI countries also have their own inner sims, so they can collapse, have coups or change ideology. The world changes even if you do nothing.

#### Making any country playable

Every country is a **data file** listing its regions, population groups, industries, government, parties, leaders, starting relations and claims.

- **Events are templates** that fill in from that data, so a "port strike" only fires in countries with ports and uses the real port city's name.
- **Flavor packs** add handwritten events, leaders and storylines for a few countries, layered on top of the generic ones.
- **Modding:** since everything is data, players can add countries or events themselves, which keeps the game alive for a long time.

### Design decisions

These are the answers to all 44 design questions, all confirmed.

#### The big picture

- **Title:** *Mandate*.
- **Audience:** strategy players who like HOI4's idea but find it overwhelming. Easy to learn, deep to master.
- **Game length:** a full campaign from 1936 to 2075 takes about 60 to 100 hours, and later starts are shorter. Short scenarios take 3 to 5 hours, like a single crisis or one decade.
- **Players:** single player in V1. Multiplayer comes in V2. The sim is built so the same inputs always give the same result, which makes adding multiplayer later much easier.
- **Engine:** web. It's built in TypeScript and runs in the browser (see Build plan).
- **Team:** you build it solo with AI help. Since everything is data-driven, content can be added without touching the code.
- **Business:** paid on Steam for $20. A free demo can come later.

#### Countries and the map

- **Start:** four start dates (1936, 1950, 2001, 2026). The 1936 start gets built first.
- **Playable countries:** in V1, only the US is playable. Every other country runs as an AI. More playable countries come in later updates.
- **First country:** the United States. Every other country exists as a full AI nation from day one, so you can trade, ally, spy, sanction and go to war with any of them.
- **Regions:** states or provinces, which is about 10 to 50 per country (tiny countries get 1 to 3).
- **Cities:** cities show up on the map like in Civ, and you can zoom into any of them to see it, grow it and build in it (see Cities and building).

#### Government and politics

- **Government changes:** yes, through elections, reforms, coups or revolutions.
- **Who you are:** you play as the country, like in Paradox games. The leader is a character who can be replaced.
- **Losing power:** you keep playing as the country. It's only game over if your country gets annexed. An optional Leader mode ends the game when you lose power.
- **Parliament:** a real wall in democracies. You get around it with coalitions, deals and political capital.
- **Corruption:** both something you manage and something you can use. Every corrupt move carries scandal risk.

#### People

- **Groups:** 8 to 10 broad groups per country, split by region where it matters.
- **Religion and ethnicity:** included as identity groups with neutral, respectful labels. They shape opinion and politics, but they're never something you can target.
- **Named people:** yes, recurring characters. Union leaders, journalists, rivals and generals all remember what you did.

#### Economy

- **Trade:** about 12 real goods (food, oil, coal, steel, chemicals, machinery, consumer goods, electronics, arms, rare minerals and more).
- **Companies:** a few big companies per country act on their own and lobby you. Everything else is handled as part of the economy.
- **Bankruptcy:** yes. You choose between an IMF-style bailout with strings attached or a default that throws the economy into crisis.

#### Events and scenes

- **Scenes:** 2D illustrated and choice-based, with characters and dialogue.
- **How often:** small events about weekly, and 3 to 6 major events a year.
- **Skipping:** you can auto-resolve any scene. It's quicker, but the outcome is a bit worse on average.
- **Choices:** always real trade-offs, never a hidden right answer.
- **First events:** a steel strike, a coup plot, an oil shock, election night, a hurricane, the space race and a refugee crisis.

#### Military

- **Units:** factories build units in a production queue. There are a limited number of unit types.
- **Naval and air:** both are in from the start at a simple level.
- **Nukes:** in, but they come late and have huge consequences worldwide.
- **Battle scenes:** you make command calls at key moments, not play an RTS minigame.

#### Diplomacy

- **Top 3 features:** the memory and trust system, crises and ultimatums, and summits.
- **AI personalities:** some traits are visible. Hidden ones get revealed as you build up intel.
- **Summits:** you talk to other leaders directly by picking dialogue lines.
- **Spying:** a medium-sized system, important but not the core of the game.
- **World assembly:** in, as the real UN, which already exists in 1950.

#### Feel and UI

- **Look:** serious and stylized, like a government command terminal in dark mode with bold condensed fonts.
- **News:** yes, a news ticker plus newspaper headlines that react to what you do.
- **Advisor:** an optional chief of staff who explains what's going on. You can turn them off.
- **Pace:** slow and thoughtful by default. Higher speeds are there when you want chaos.

#### Scope

- **The unique feature:** a **"Why did this happen?"** button on every event that shows its full chain of causes, plus stepping into the event itself. No other strategy game does both.
- **Never in:** HOI4-style division micromanagement, Civ's late-game slog of clicking units, random events with no cause, and AI that cheats.
- **V1 done means:** you play the US from any start date to 2075 against a full world of AI countries, with every system in this doc working.

### Build plan

V1 is the full game for one country: you play the United States from any of the four start dates, and every other country in the world runs as an AI you can deal with.

1. **Core sim:** the US map (48 states, plus Alaska and Hawaii as territories until 1959), the day clock, the budget and population groups.
2. **Inner sim:** laws, the cabinet, Congress, parties, elections, industries and supply chains.
3. **The world:** every country as a data file with its own AI, regions and economy.
4. **Diplomacy:** every system in the Diplomacy section.
5. **Military:** armies, fronts, supply, war score and peace deals.
6. **Event scenes** and the "Why did this happen?" button.
7. **Tech, eras and victory.**
8. **Polish and balance.**

**After V1:** more playable countries, starting with the big ones (the USSR, the UK, China and France). V2 adds multiplayer, then modding.

**Engine:** web. The game is written in TypeScript, with a canvas or WebGL map (PixiJS is a good fit), regular HTML for the UI, and save games stored in the browser. For Steam, it can be wrapped as a desktop app later with Electron or Tauri.

#### First Run (the first Claude Code build)

The first build is a fully playable 1936 campaign as the US, with a small version of every system, so it's fun from minute one and every later layer just goes deeper.

**In the First Run:**

- **The world:** a 1936 world map with every country present as an AI. Germany, Japan, Italy, the UK, France and the USSR get real goals, and the rest run on simple behavior.
- **The US:** 48 states plus Alaska and Hawaii as territories, with population, industry, unemployment, mood, and 8 population groups.
- **Clock:** days, pause, speeds 1 to 5, and the November 1936 election as the first big moment.
- **Government:** FDR, the real 1936 cabinet (10 departments), a Congress with the real party split (key leaders real, other members generated), the bill flow with whip counts, vetoes and the filibuster, and the 9 real justices who can strike down New Deal laws.
- **Economy:** the budget, taxes, about 15 laws, 12 goods, and supply between states.
- **Departments:** a secretary, budget and priorities for each one.
- **Diplomacy:** opinion, trust, leverage and memory, embassies, the core treaties, trade deals, sanctions, ultimatums and crises, and Secretary of State trips that carry a risk.
- **Military:** 7 unit types, a production queue, army, air and naval bases, armies on fronts with stances, simple supply and peace deals.
- **Intelligence:** the FBI with the OSS unlockable, spy networks, a few covert actions, moles and a domestic surveillance choice.
- **Cities:** the 20 biggest US cities on the map, a zoomed-in district view to grow them, and big projects (dams, highways, airfields).
- **Events:** about 30 events, 5 of them playable scenes, all with the "Why did this happen?" button.
- **Tech:** the Interwar tree, about 30 techs.
- **Feel:** a news ticker and newspaper, an optional chief of staff, and saving and loading.

**Also in the First Run:** police at all three levels, the policy builder (No Pets included), redrawing states, the path to dictatorship, the death penalty and prisons, governors and mayors, and perimeters around revolting cities and states.

**Not in the First Run:** the other three start dates (their data folders are stubbed), the full Custom Game (only a leader name and difficulty), deep occupation and integration, sound, and multiplayer (V2).

#### Tech spec

- **Stack:** Vite, TypeScript (strict), PixiJS for the world map and city views, React for the UI panels, Vitest for tests.
- **Sim and UI stay separate:** the sim is plain TypeScript with no browser code. It takes the game state plus your orders and returns the next day's state. The UI just reads snapshots and sends orders.
- **Deterministic:** a seeded random number generator, and no `Math.random` or real clock time inside the sim. That's what makes V2 multiplayer possible.
- **Everything is data:** countries, states, people, laws, events, techs and units live in JSON or TS data files, checked with schemas.
- **Causes are tracked:** every modifier records where it came from, which is what powers the "Why did this happen?" button.
- **Order each day runs in:** economy, then population, politics, diplomacy and AI, military, intelligence, events, and finally news.

**Modular and encapsulated:** every system (economy, congress, courts, police, diplomacy, military, intel, cities, events and so on) is its own module, with its own folder, state, orders, data and UI panel. Modules only talk to each other through small public APIs and a shared event bus, never by reaching into each other's state. You can add, remove or replace a module without touching the others.

#### Open questions

Nothing open right now.
