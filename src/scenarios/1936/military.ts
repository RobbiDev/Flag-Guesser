// the us military on jan 1, 1936: a small army, a big navy. // verify all counts
// units are abstract: one infantry unit is roughly a division.

export const MILITARY_1936 = {
  bases: [
    // army posts
    { id: "fort_bragg", name: "Fort Bragg", kind: "army", stateId: "NC", lon: -79.0, lat: 35.14, capacity: 4 },
    { id: "fort_benning", name: "Fort Benning", kind: "army", stateId: "GA", lon: -84.95, lat: 32.36, capacity: 4 },
    { id: "fort_sam_houston", name: "Fort Sam Houston", kind: "army", stateId: "TX", lon: -98.44, lat: 29.46, capacity: 4 },
    { id: "fort_knox", name: "Fort Knox", kind: "army", stateId: "KY", lon: -85.96, lat: 37.89, capacity: 3 },
    { id: "fort_lewis", name: "Fort Lewis", kind: "army", stateId: "WA", lon: -122.58, lat: 47.09, capacity: 3 },
    { id: "fort_riley", name: "Fort Riley", kind: "army", stateId: "KS", lon: -96.81, lat: 39.06, capacity: 3 },
    { id: "schofield", name: "Schofield Barracks", kind: "army", stateId: "HI", lon: -158.06, lat: 21.5, capacity: 2 },
    { id: "fort_dix", name: "Fort Dix", kind: "army", stateId: "NJ", lon: -74.62, lat: 40.0, capacity: 3 },
    // air fields
    { id: "langley", name: "Langley Field", kind: "air", stateId: "VA", lon: -76.36, lat: 37.08, capacity: 4 },
    { id: "randolph", name: "Randolph Field", kind: "air", stateId: "TX", lon: -98.28, lat: 29.53, capacity: 3 },
    { id: "march_field", name: "March Field", kind: "air", stateId: "CA", lon: -117.26, lat: 33.88, capacity: 3 },
    { id: "barksdale", name: "Barksdale Field", kind: "air", stateId: "LA", lon: -93.66, lat: 32.5, capacity: 3 },
    { id: "selfridge", name: "Selfridge Field", kind: "air", stateId: "MI", lon: -82.83, lat: 42.61, capacity: 2 },
    // navy
    { id: "norfolk", name: "Norfolk Navy Yard", kind: "naval", stateId: "VA", lon: -76.3, lat: 36.84, capacity: 6 },
    { id: "pearl_harbor", name: "Pearl Harbor", kind: "naval", stateId: "HI", lon: -157.95, lat: 21.35, capacity: 5 },
    { id: "san_diego", name: "San Diego Naval Base", kind: "naval", stateId: "CA", lon: -117.14, lat: 32.68, capacity: 6 },
    { id: "puget_sound", name: "Puget Sound Navy Yard", kind: "naval", stateId: "WA", lon: -122.63, lat: 47.56, capacity: 4 },
    { id: "philadelphia_yard", name: "Philadelphia Navy Yard", kind: "naval", stateId: "PA", lon: -75.17, lat: 39.89, capacity: 4 },
    { id: "brooklyn_yard", name: "Brooklyn Navy Yard", kind: "naval", stateId: "NY", lon: -73.97, lat: 40.7, capacity: 3 },
  ],
  units: [
    { type: "infantry", count: 9, base: ["fort_bragg", "fort_benning", "fort_sam_houston", "fort_lewis", "fort_riley", "schofield", "fort_dix", "fort_benning", "fort_sam_houston"] },
    { type: "artillery", count: 2, base: ["fort_bragg", "fort_sam_houston"] },
    { type: "armor", count: 1, base: ["fort_knox"] },
    { type: "fighters", count: 4, base: ["langley", "selfridge", "march_field", "barksdale"] },
    { type: "bombers", count: 3, base: ["langley", "march_field", "randolph"] },
    { type: "destroyers", count: 8, base: ["norfolk", "san_diego", "pearl_harbor", "norfolk", "san_diego", "puget_sound", "philadelphia_yard", "brooklyn_yard"] },
    { type: "battleships", count: 15, base: ["san_diego", "san_diego", "san_diego", "san_diego", "pearl_harbor", "pearl_harbor", "pearl_harbor", "norfolk", "norfolk", "norfolk", "norfolk", "puget_sound", "philadelphia_yard", "brooklyn_yard", "san_diego"] },
    { type: "carriers", count: 3, base: ["san_diego", "san_diego", "norfolk"] },
  ],
  // real officers on day one
  generals: [
    { name: "Malin Craig", age: 60, skill: 6, traits: ["logistician", "cautious"] },
    { name: "Douglas MacArthur", age: 55, skill: 8, traits: ["glory hound", "beloved by troops"] },
  ],
  // how hard each country is to fight in // verify
  terrain: {
    MEX: "desert", JPN: "islands", ITA: "mountains", SWI: "mountains", NOR: "mountains", GRE: "mountains",
    CHN: "plains", SOV: "plains", GER: "plains", FRA: "plains", POL: "plains", CAN: "forest", BRA: "jungle",
    COL: "jungle", VEN: "jungle", PAN: "jungle", GBR: "islands", CUB: "islands", PHL: "islands", AST: "desert",
  },
};
