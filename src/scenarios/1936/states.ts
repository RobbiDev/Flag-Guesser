// the 48 states plus alaska and hawaii, as of jan 1936.
// population is a rough 1936 estimate between the 1930 and 1940 censuses, in millions. // verify
// house seats are the 1930 apportionment (used 1933 to 1943). // verify
// lean: how democratic the state votes, -1 (solid republican) to +1 (solid democratic). // verify
// urban: share of people living in towns and cities. // verify
// specialties: what the state is known for making, weight 1 = ordinary, 3 = a national leader.

export interface StateSeed {
  id: string;
  name: string;
  capital: string;
  population: number; // millions
  houseSeats: number;
  lean: number;
  urban: number;
  region: "northeast" | "midwest" | "south" | "west";
  territory?: boolean;
  specialties: Record<string, number>;
}

// id | name | capital | pop | seats | lean | urban | region | specialties
const TABLE = `
AL|Alabama|Montgomery|2.8|9|0.9|0.28|south|food:1.5,steel:1.5,coal:1,timber:1.5
AZ|Arizona|Phoenix|0.45|1|0.6|0.35|west|rare_minerals:2.5,food:0.6
AR|Arkansas|Little Rock|1.9|7|0.9|0.21|south|food:1.6,timber:1.5,oil:0.6,rare_minerals:1
CA|California|Sacramento|6.3|20|0.3|0.73|west|oil:2.5,food:2.4,machinery:1,consumer_goods:1.2,electronics:1.2,timber:1
CO|Colorado|Denver|1.1|4|0.3|0.50|west|rare_minerals:2,coal:1,food:1,steel:0.8
CT|Connecticut|Hartford|1.65|6|0.1|0.70|northeast|arms:2.6,machinery:1.8,consumer_goods:1.5,electronics:1
DE|Delaware|Dover|0.26|1|-0.1|0.52|northeast|chemicals:3,consumer_goods:0.8
FL|Florida|Tallahassee|1.7|5|0.8|0.52|south|food:1.8,timber:1.2,chemicals:0.8
GA|Georgia|Atlanta|3.0|10|0.9|0.31|south|food:1.6,consumer_goods:1.2,timber:1.5
ID|Idaho|Boise|0.48|2|0.2|0.30|west|food:1.4,timber:1.6,rare_minerals:1.5
IL|Illinois|Springfield|7.8|27|0.2|0.74|midwest|steel:1.8,machinery:2.2,food:2,consumer_goods:1.6,electronics:1.4,coal:1
IN|Indiana|Indianapolis|3.35|12|0.2|0.55|midwest|steel:2.4,machinery:1.4,food:1.6,consumer_goods:1.2,coal:1
IA|Iowa|Des Moines|2.5|9|0.1|0.40|midwest|food:3,machinery:0.8
KS|Kansas|Topeka|1.85|7|0|0.39|midwest|food:2.6,oil:1.2
KY|Kentucky|Frankfort|2.75|9|0.4|0.31|south|coal:2.4,food:1.4,consumer_goods:0.8
LA|Louisiana|Baton Rouge|2.2|8|0.9|0.40|south|oil:2,chemicals:1.6,food:1.4,timber:1
ME|Maine|Augusta|0.82|3|-0.6|0.40|northeast|timber:2.4,food:0.8,consumer_goods:0.8
MD|Maryland|Annapolis|1.75|6|0.3|0.60|northeast|steel:1.6,machinery:1,chemicals:1,arms:0.8
MA|Massachusetts|Boston|4.3|15|0.2|0.90|northeast|consumer_goods:2,machinery:1.8,electronics:1.6,arms:1
MI|Michigan|Lansing|5.0|17|0|0.68|midwest|consumer_goods:3,machinery:2.4,steel:1.2,rare_minerals:1,chemicals:1
MN|Minnesota|Saint Paul|2.7|9|0.1|0.49|midwest|food:2.2,rare_minerals:2.6,timber:1
MS|Mississippi|Jackson|2.1|7|1|0.17|south|food:1.6,timber:1.6
MO|Missouri|Jefferson City|3.75|13|0.4|0.51|midwest|food:1.6,consumer_goods:1.2,machinery:1,rare_minerals:1
MT|Montana|Helena|0.55|2|0.4|0.34|west|rare_minerals:2.4,food:1,timber:1
NE|Nebraska|Lincoln|1.33|5|0.1|0.35|midwest|food:2.6
NV|Nevada|Carson City|0.1|1|0.4|0.38|west|rare_minerals:2
NH|New Hampshire|Concord|0.48|2|-0.3|0.58|northeast|timber:1.2,consumer_goods:1
NJ|New Jersey|Trenton|4.1|14|0.1|0.83|northeast|chemicals:2.6,machinery:1.4,electronics:1.6,consumer_goods:1.4
NM|New Mexico|Santa Fe|0.48|1|0.4|0.25|west|oil:1,rare_minerals:1.2,food:0.8
NY|New York|Albany|13.2|45|0.2|0.83|northeast|consumer_goods:2.6,machinery:2,electronics:2,chemicals:1.4,food:1.2
NC|North Carolina|Raleigh|3.4|11|0.8|0.27|south|consumer_goods:2,food:1.6,timber:1.4
ND|North Dakota|Bismarck|0.65|2|0|0.16|midwest|food:2.4
OH|Ohio|Columbus|6.7|24|0.1|0.68|midwest|steel:2.6,machinery:2.2,rubber:3,consumer_goods:1.6,coal:1.4,chemicals:1
OK|Oklahoma|Oklahoma City|2.4|9|0.6|0.34|south|oil:2.6,food:1.6
OR|Oregon|Salem|1.0|3|0.1|0.51|west|timber:3,food:1.2
PA|Pennsylvania|Harrisburg|9.8|34|0|0.67|northeast|steel:3,coal:3,machinery:1.8,chemicals:1.2,arms:1,oil:0.6
RI|Rhode Island|Providence|0.7|2|0.1|0.92|northeast|consumer_goods:1.6,machinery:0.8
SC|South Carolina|Columbia|1.85|6|1|0.21|south|consumer_goods:1.6,food:1.2,timber:1
SD|South Dakota|Pierre|0.67|2|-0.1|0.19|midwest|food:2,rare_minerals:1
TN|Tennessee|Nashville|2.8|9|0.7|0.34|south|food:1.2,chemicals:1,coal:1,consumer_goods:1
TX|Texas|Austin|6.1|21|0.9|0.41|south|oil:3,food:2.4,chemicals:1
UT|Utah|Salt Lake City|0.53|2|0.3|0.52|west|rare_minerals:2.4,steel:0.6
VT|Vermont|Montpelier|0.36|1|-0.7|0.33|northeast|food:1,rare_minerals:0.8,timber:1
VA|Virginia|Richmond|2.6|9|0.7|0.33|south|consumer_goods:1.2,coal:1.2,food:1.2,arms:0.8
WA|Washington|Olympia|1.65|6|0.4|0.53|west|timber:2.6,food:1.2,machinery:0.8
WV|West Virginia|Charleston|1.85|6|0.5|0.28|south|coal:3,chemicals:1.2,steel:0.8
WI|Wisconsin|Madison|3.05|10|0.2|0.53|midwest|food:2.4,machinery:1.6,consumer_goods:1
WY|Wyoming|Cheyenne|0.24|1|0|0.31|west|oil:1.2,coal:0.8,food:0.6
AK|Alaska|Juneau|0.07|0|0|0.30|west|rare_minerals:1,timber:0.6,food:0.4|t
HI|Hawaii|Honolulu|0.4|0|0|0.50|west|food:1.2|t
`;

export const STATE_SEEDS: StateSeed[] = TABLE.trim()
  .split("\n")
  .map((line) => {
    const [id, name, capital, population, houseSeats, lean, urban, region, specialties, flag] = line.split("|");
    return {
      id,
      name,
      capital,
      population: Number(population),
      houseSeats: Number(houseSeats),
      lean: Number(lean),
      urban: Number(urban),
      region: region as StateSeed["region"],
      territory: flag === "t" || undefined,
      specialties: Object.fromEntries(
        specialties.split(",").map((pair) => {
          const [good, weight] = pair.split(":");
          return [good, Number(weight)];
        }),
      ),
    };
  });
