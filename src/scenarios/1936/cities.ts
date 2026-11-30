// the 20 biggest us cities around 1936 (between the 1930 and 1940 censuses), in thousands. // verify
// plus a well-known city per state that events can name when the state has none on the list.

export interface CitySeed {
  id: string;
  name: string;
  stateId: string;
  population: number; // thousands
  lon: number;
  lat: number;
  port?: boolean;
  industry: string[]; // what the city is known for
}

export const CITIES_1936: CitySeed[] = [
  { id: "new_york", name: "New York", stateId: "NY", population: 7200, lon: -74.0, lat: 40.71, port: true, industry: ["finance", "garments", "port"] },
  { id: "chicago", name: "Chicago", stateId: "IL", population: 3390, lon: -87.63, lat: 41.88, industry: ["steel", "meatpacking", "rail"] },
  { id: "philadelphia", name: "Philadelphia", stateId: "PA", population: 1940, lon: -75.16, lat: 39.95, port: true, industry: ["shipyards", "textiles"] },
  { id: "detroit", name: "Detroit", stateId: "MI", population: 1600, lon: -83.05, lat: 42.33, industry: ["cars"] },
  { id: "los_angeles", name: "Los Angeles", stateId: "CA", population: 1350, lon: -118.24, lat: 34.05, port: true, industry: ["oil", "film", "aircraft"] },
  { id: "cleveland", name: "Cleveland", stateId: "OH", population: 890, lon: -81.69, lat: 41.5, industry: ["steel", "machinery"] },
  { id: "baltimore", name: "Baltimore", stateId: "MD", population: 830, lon: -76.61, lat: 39.29, port: true, industry: ["steel", "port"] },
  { id: "st_louis", name: "St. Louis", stateId: "MO", population: 818, lon: -90.2, lat: 38.63, industry: ["shoes", "brewing"] },
  { id: "boston", name: "Boston", stateId: "MA", population: 775, lon: -71.06, lat: 42.36, port: true, industry: ["shoes", "port"] },
  { id: "pittsburgh", name: "Pittsburgh", stateId: "PA", population: 670, lon: -79.99, lat: 40.44, industry: ["steel", "coal"] },
  { id: "washington", name: "Washington", stateId: "MD", population: 560, lon: -77.04, lat: 38.9, industry: ["government"] },
  { id: "san_francisco", name: "San Francisco", stateId: "CA", population: 634, lon: -122.42, lat: 37.77, port: true, industry: ["port", "finance"] },
  { id: "milwaukee", name: "Milwaukee", stateId: "WI", population: 585, lon: -87.91, lat: 43.04, industry: ["brewing", "machinery"] },
  { id: "buffalo", name: "Buffalo", stateId: "NY", population: 575, lon: -78.88, lat: 42.89, industry: ["steel", "grain"] },
  { id: "new_orleans", name: "New Orleans", stateId: "LA", population: 475, lon: -90.07, lat: 29.95, port: true, industry: ["port", "oil"] },
  { id: "minneapolis", name: "Minneapolis", stateId: "MN", population: 480, lon: -93.27, lat: 44.98, industry: ["flour", "lumber"] },
  { id: "cincinnati", name: "Cincinnati", stateId: "OH", population: 455, lon: -84.51, lat: 39.1, industry: ["machine tools", "soap"] },
  { id: "newark", name: "Newark", stateId: "NJ", population: 435, lon: -74.17, lat: 40.74, port: true, industry: ["chemicals", "electrical"] },
  { id: "kansas_city", name: "Kansas City", stateId: "MO", population: 400, lon: -94.58, lat: 39.1, industry: ["meatpacking", "rail"] },
  { id: "indianapolis", name: "Indianapolis", stateId: "IN", population: 375, lon: -86.16, lat: 39.77, industry: ["cars", "machinery"] },
];

// a known city for every state, for event text
export const MAIN_CITY: Record<string, string> = {
  AL: "Birmingham", AZ: "Phoenix", AR: "Little Rock", CA: "Los Angeles", CO: "Denver", CT: "Hartford", DE: "Wilmington",
  FL: "Miami", GA: "Atlanta", ID: "Boise", IL: "Chicago", IN: "Indianapolis", IA: "Des Moines", KS: "Wichita",
  KY: "Louisville", LA: "New Orleans", ME: "Portland", MD: "Baltimore", MA: "Boston", MI: "Detroit", MN: "Minneapolis",
  MS: "Jackson", MO: "St. Louis", MT: "Butte", NE: "Omaha", NV: "Reno", NH: "Manchester", NJ: "Newark",
  NM: "Albuquerque", NY: "New York", NC: "Charlotte", ND: "Fargo", OH: "Cleveland", OK: "Tulsa", OR: "Portland",
  PA: "Pittsburgh", RI: "Providence", SC: "Charleston", SD: "Sioux Falls", TN: "Memphis", TX: "Houston", UT: "Salt Lake City",
  VT: "Burlington", VA: "Richmond", WA: "Seattle", WV: "Charleston", WI: "Milwaukee", WY: "Cheyenne", AK: "Juneau", HI: "Honolulu",
};
