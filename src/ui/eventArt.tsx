// the press photos for events and news (Robby's art pack 2), in one place so more can be dropped in:
// put <id>_banner.jpg (1600x480), <id>_rect.jpg (16:9) and <id>_square.jpg in public/art/events,
// add the id here with a caption, and give it a line in RULES so stories find it.
// banner: the top of the event card. rect: the paper's lead photo. square: small cards and the log.

export const PICTURES = {
  strike: "Workers on strike outside the plant",
  riot: "Riots break out in the city",
  dust_storm: "A dust storm rolls over the farm",
  flood: "Floodwaters swallow a river town",
  bank_run: "Crowds line up outside the bank",
  factory_boom: "New factories open across the country",
  dam: "Work begins on a great dam",
  supreme_court: "The Supreme Court hands down its ruling",
  congress_vote: "Congress votes on the bill",
  election_night: "Election night crowds wait for the returns",
  radio_address: "The President speaks to the nation",
  summit: "Diplomats meet to talk terms",
  spy: "A foreign agent is caught",
  crime: "Gang violence in the city",
  war_abroad: "War breaks out overseas",
  parade: "Troops parade through the capital",
  navy: "The fleet puts to sea",
  air: "New planes take to the air",
  hospital: "An epidemic fills the hospitals",
} as const;
export type PictureId = keyof typeof PICTURES;
export type PictureSize = "banner" | "rect" | "square";

// first match wins, so the specific ones go first (a court ruling on farm law is a court story)
const RULES: Array<[RegExp, PictureId]> = [
  [/supreme court|court|justice|ruling|struck down|trial|judge|unconstitutional/, "supreme_court"],
  [/elect|ballot|poll|primary|campaign|returns|vote count|landslide/, "election_night"],
  [/spy|agent|espionage|intel|bureau|fbi|cipher|defector|secret/, "spy"],
  [/riot|uprising|revolt|unrest|looting|mob|crackdown|insurrection|rebel/, "riot"],
  [/strike|union|labor|sit-down|picket|walkout|workers/, "strike"],
  [/gang|crime|mob boss|bootleg|racket|murder|police raid|robbery|kidnap/, "crime"],
  [/flood|hurricane|earthquake|tornado|disaster|levee/, "flood"],
  [/dust|drought|farm|crop|harvest|plains|grain/, "dust_storm"],
  [/epidemic|polio|flu|disease|hospital|health|doctor|plague/, "hospital"],
  [/bank|market|crash|stock|bond|panic|deficit|treasury|money|tax|budget|gold/, "bank_run"],
  [/navy|fleet|ship|naval|sea|carrier|submarine|battleship/, "navy"],
  [/air|plane|aircraft|bomber|pilot|aviation|flight/, "air"],
  [/parade|mobiliz|draft|conscript/, "parade"],
  [/war|invade|invasion|battle|front|bomb|rhineland|ethiopia|spain|attack|annex|cross into/, "war_abroad"],
  [/army|troops|soldier|guard|rearm/, "parade"],
  [/treaty|summit|conference|envoy|embass|diplomat|alliance|ambassador|league|talks|trade deal/, "summit"],
  [/dam|works|construction|highway|bridge|tva|project|build/, "dam"],
  [/factory|industry|plant|steel|boom|jobs|output|recovery|growth/, "factory_boom"],
  [/speech|radio|fireside|address|announce|president speaks|press/, "radio_address"],
  [/congress|senate|house|bill|law|vote|filibuster|veto|act\b/, "congress_vote"],
];

// an event scene's setting, when it has one
const SETTINGS: Record<string, PictureId> = {
  factory: "strike", street: "riot", farm: "dust_storm", hall: "congress_vote", office: "radio_address", summit: "summit", night: "spy",
};

// the closest picture for a story, from its words (and its setting, if it's a scene)
export function pictureFor(text: string, setting?: string, fallback: PictureId = "congress_vote"): PictureId {
  // the words decide; a scene's setting is the fallback when they say nothing
  const t = text.toLowerCase();
  for (const [re, id] of RULES) if (re.test(t)) return id;
  return (setting && SETTINGS[setting]) || fallback;
}

export const pictureUrl = (id: PictureId, size: PictureSize) => `${import.meta.env.BASE_URL}art/events/${id}_${size}.jpg`;

// the photo itself; it fills its box (object-fit cover) so any frame can hold any size
export function Photo({ id, size, className }: { id: PictureId; size: PictureSize; className?: string }) {
  return <img className={`pic ${className ?? ""}`} src={pictureUrl(id, size)} alt={PICTURES[id]} loading="lazy" decoding="async" draggable={false} />;
}
