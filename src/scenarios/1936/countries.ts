// every country on the jan 1936 map. // verify all of it
// gdp: rough economy size in billions of 1936 dollars. army: soldiers in thousands.
// opinion: how they feel about the united states, -100 to 100.
// league: member of the league of nations on jan 1, 1936.

export interface CountrySeed {
  id: string;
  name: string;
  government: "democracy" | "fascist" | "communist" | "monarchy" | "authoritarian" | "colony";
  leader: string; // empty = generated
  personality: "aggressive" | "cautious" | "greedy" | "idealist" | "paranoid";
  capital: string;
  gdp: number;
  army: number;
  navy: number; // rough fleet strength, 0 to 100
  opinion: number;
  league: boolean;
  major?: boolean;
}

// id | name | government | leader | personality | capital | gdp | army | navy | opinion | league
const TABLE = `
USA|United States|democracy|Franklin D. Roosevelt|idealist|Washington|83|170|80|100|0
GBR|United Kingdom|democracy|Stanley Baldwin|cautious|London|36|200|100|35|1|M
FRA|France|democracy|Pierre Laval|cautious|Paris|24|600|45|25|1|M
GER|Germany|fascist|Adolf Hitler|aggressive|Berlin|38|480|25|-10|0|M
ITA|Italy|fascist|Benito Mussolini|greedy|Rome|12|420|40|0|1|M
JPN|Japan|authoritarian|Okada Keisuke|aggressive|Tokyo|14|250|75|-20|0|M
SOV|Soviet Union|communist|Joseph Stalin|paranoid|Moscow|30|1300|20|-15|1|M
CHN|China|authoritarian|Chiang Kai-shek|cautious|Nanking|14|1700|5|30|1
CAN|Canada|democracy|W. L. Mackenzie King|cautious|Ottawa|5|8|5|60|1
MEX|Mexico|authoritarian|Lazaro Cardenas|idealist|Mexico City|2|60|2|10|1
AST|Australia|democracy|Joseph Lyons|cautious|Canberra|3|5|8|40|1
NZL|New Zealand|democracy|Michael Joseph Savage|idealist|Wellington|1|3|2|40|1
ZAF|South Africa|democracy|J. B. M. Hertzog|cautious|Pretoria|1.6|10|1|20|1
IRL|Ireland|democracy|Eamon de Valera|idealist|Dublin|0.8|7|0|45|1
ESP|Spain|democracy|Niceto Alcala-Zamora|cautious|Madrid|5|120|15|10|1
PRT|Portugal|authoritarian|Antonio de Oliveira Salazar|cautious|Lisbon|0.9|40|4|10|1
BEL|Belgium|monarchy|Leopold III|cautious|Brussels|3|60|1|25|1
NLD|Netherlands|monarchy|Hendrikus Colijn|cautious|Amsterdam|4|40|10|25|1
LUX|Luxembourg|monarchy|Grand Duchess Charlotte|cautious|Luxembourg|0.1|0.3|0|25|1
SWI|Switzerland|democracy||cautious|Bern|2|20|0|30|1
AUS|Austria|authoritarian|Kurt Schuschnigg|cautious|Vienna|1.5|30|0|15|1
CZE|Czechoslovakia|democracy|Edvard Benes|idealist|Prague|3|150|0|35|1
POL|Poland|authoritarian|Ignacy Moscicki|paranoid|Warsaw|3.5|280|3|20|1
HUN|Hungary|authoritarian|Miklos Horthy|greedy|Budapest|1.2|50|0|5|1
ROM|Romania|monarchy|Carol II|greedy|Bucharest|1.8|200|2|10|1
BUL|Bulgaria|monarchy|Boris III|cautious|Sofia|0.6|30|0|5|1
YUG|Yugoslavia|monarchy|Prince Paul|cautious|Belgrade|1.5|150|2|10|1
GRE|Greece|monarchy|George II|cautious|Athens|0.9|60|5|15|1
ALB|Albania|monarchy|Zog I|cautious|Tirana|0.1|10|0|5|1
TUR|Turkey|authoritarian|Mustafa Kemal Ataturk|cautious|Ankara|2|180|6|10|1
DEN|Denmark|democracy|Thorvald Stauning|cautious|Copenhagen|1.4|15|2|30|1
NOR|Norway|democracy|Johan Nygaardsvold|cautious|Oslo|0.9|10|2|35|1
SWE|Sweden|democracy|Per Albin Hansson|cautious|Stockholm|2.5|40|6|35|1
FIN|Finland|democracy|Pehr Evind Svinhufvud|paranoid|Helsinki|0.8|30|1|35|1
EST|Estonia|authoritarian|Konstantin Pats|cautious|Tallinn|0.2|15|0|15|1
LAT|Latvia|authoritarian|Karlis Ulmanis|cautious|Riga|0.3|20|0|15|1
LIT|Lithuania|authoritarian|Antanas Smetona|paranoid|Kaunas|0.3|20|0|15|1
AND|Andorra|monarchy||cautious|Andorra la Vella|0.01|0|0|10|0
ETH|Ethiopia|monarchy|Haile Selassie|idealist|Addis Ababa|0.3|250|0|30|1
EGY|Egypt|monarchy|Fuad I|cautious|Cairo|1|20|0|10|0
LIB|Liberia|democracy|Edwin Barclay|cautious|Monrovia|0.05|2|0|40|1
SAU|Saudi Arabia|monarchy|Ibn Saud|greedy|Riyadh|0.1|30|0|10|0
IRQ|Iraq|monarchy|Ghazi|cautious|Baghdad|0.3|20|0|5|1
IRN|Iran|monarchy|Reza Shah|paranoid|Tehran|0.8|90|0|5|1
AFG|Afghanistan|monarchy|Mohammed Zahir Shah|cautious|Kabul|0.2|60|0|0|1
YEM|Yemen|monarchy|Imam Yahya|cautious|Sanaa|0.05|20|0|0|0
OMN|Muscat and Oman|monarchy|Said bin Taimur|cautious|Muscat|0.02|3|0|0|0
NEP|Nepal|monarchy|Juddha Shumsher Rana|cautious|Kathmandu|0.1|30|0|0|0
BHU|Bhutan|monarchy|Jigme Wangchuck|cautious|Punakha|0.01|2|0|0|0
TIB|Tibet|monarchy|Reting Rinpoche|cautious|Lhasa|0.02|5|0|0|0
MON|Mongolia|communist|Peljidiin Genden|paranoid|Ulaanbaatar|0.05|20|0|-10|0
SIA|Siam|authoritarian|Phraya Phahon|cautious|Bangkok|0.7|30|3|15|1
BRA|Brazil|authoritarian|Getulio Vargas|greedy|Rio de Janeiro|4|90|8|35|0
ARG|Argentina|authoritarian|Agustin P. Justo|greedy|Buenos Aires|4|45|10|5|1
CHL|Chile|democracy|Arturo Alessandri|cautious|Santiago|0.9|20|5|20|1
PER|Peru|authoritarian|Oscar R. Benavides|cautious|Lima|0.6|20|2|20|1
COL|Colombia|democracy|Alfonso Lopez Pumarejo|idealist|Bogota|0.8|15|1|25|1
VEN|Venezuela|authoritarian|Eleazar Lopez Contreras|greedy|Caracas|0.6|15|1|20|1
ECU|Ecuador|authoritarian|Federico Paez|cautious|Quito|0.2|8|0|20|1
BOL|Bolivia|authoritarian|Jose Luis Tejada Sorzano|cautious|La Paz|0.2|20|0|15|1
PAR|Paraguay|democracy|Eusebio Ayala|cautious|Asuncion|0.1|20|0|15|1
URU|Uruguay|authoritarian|Gabriel Terra|cautious|Montevideo|0.4|8|0|30|1
CUB|Cuba|authoritarian|Jose Barnet|cautious|Havana|0.5|15|1|30|1
HAI|Haiti|authoritarian|Stenio Vincent|cautious|Port-au-Prince|0.05|3|0|25|1
DOM|Dominican Republic|authoritarian|Rafael Trujillo|greedy|Ciudad Trujillo|0.08|5|0|25|1
GUA|Guatemala|authoritarian|Jorge Ubico|paranoid|Guatemala City|0.15|8|0|25|1
HON|Honduras|authoritarian|Tiburcio Carias Andino|cautious|Tegucigalpa|0.05|4|0|25|1
SAL|El Salvador|authoritarian|Maximiliano Hernandez Martinez|paranoid|San Salvador|0.07|4|0|20|1
NIC|Nicaragua|democracy|Juan Bautista Sacasa|cautious|Managua|0.04|4|0|10|1
COS|Costa Rica|democracy|Leon Cortes Castro|cautious|San Jose|0.05|1|0|35|0
PAN|Panama|democracy|Harmodio Arias Madrid|cautious|Panama City|0.08|2|0|20|1
NFL|Newfoundland|colony||cautious|St. John's|0.05|0|0|30|0
`;

export const COUNTRY_SEEDS: CountrySeed[] = TABLE.trim()
  .split("\n")
  .map((line) => {
    const [id, name, government, leader, personality, capital, gdp, army, navy, opinion, league, major] = line.split("|");
    return {
      id, name,
      government: government as CountrySeed["government"],
      leader,
      personality: personality as CountrySeed["personality"],
      capital,
      gdp: Number(gdp),
      army: Number(army),
      navy: Number(navy),
      opinion: Number(opinion),
      league: league === "1",
      ...(major === "M" ? { major: true } : {}),
    };
  });

// standing alignments in 1936. blocs as they were starting to form. // verify
export const ALIGNMENTS_1936: Record<string, string> = {
  GBR: "allies", FRA: "allies", POL: "allies", CZE: "allies", BEL: "allies",
  GER: "axis", ITA: "axis", JPN: "axis",
  SOV: "comintern", MON: "comintern",
};

// standing treaties: france and the soviets, france and the czechs, the soviets and the czechs // verify
export const TREATIES_1936 = [
  { kind: "defensive_alliance", a: "FRA", b: "SOV" },
  { kind: "defensive_alliance", a: "FRA", b: "CZE" },
  { kind: "defensive_alliance", a: "SOV", b: "CZE" },
  { kind: "defensive_alliance", a: "FRA", b: "POL" },
  { kind: "defensive_alliance", a: "GBR", b: "FRA" },
];

// what the big powers want. historical moves fire on their real date in historical mode,
// in dynamic mode the ai decides for itself when (or whether) to try them.
export const AI_GOALS_1936 = [
  { id: "anschluss", country: "GER", kind: "annex", target: "AUS", date: { year: 1938, month: 3, day: 12 }, label: "Anschluss with Austria" },
  { id: "sudetenland", country: "GER", kind: "crisis", target: "CZE", date: { year: 1938, month: 9, day: 15 }, label: "The Sudetenland" },
  { id: "bohemia", country: "GER", kind: "annex", target: "CZE", date: { year: 1939, month: 3, day: 15 }, label: "Occupation of Bohemia", requires: "sudetenland" },
  { id: "guarantee_poland", country: "GBR", kind: "guarantee", target: "POL", date: { year: 1939, month: 3, day: 31 }, label: "The guarantee to Poland", requires: "bohemia" },
  { id: "poland", country: "GER", kind: "war", target: "POL", date: { year: 1939, month: 9, day: 1 }, label: "Danzig and the Corridor" },
  { id: "china_war", country: "JPN", kind: "war", target: "CHN", date: { year: 1937, month: 7, day: 7 }, label: "The China Incident" },
  { id: "albania", country: "ITA", kind: "annex", target: "ALB", date: { year: 1939, month: 4, day: 7 }, label: "Albania" },
  { id: "winter_war", country: "SOV", kind: "war", target: "FIN", date: { year: 1939, month: 11, day: 30 }, label: "Karelia" },
  { id: "france", country: "GER", kind: "war", target: "FRA", date: { year: 1940, month: 5, day: 10 }, label: "The West", requires: "poland" },
];
