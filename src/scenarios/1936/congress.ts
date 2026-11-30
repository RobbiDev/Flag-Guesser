// the 74th congress as of jan 1936. key leaders are real, everyone else is generated.
// party totals are approximate. // verify
// ideology: -1 left to +1 right. loyalty: to the president. both are game judgments.

export const congress1936 = {
  totals: {
    house: { D: 322, R: 103, other: 10 },
    senate: { D: 69, R: 25, other: 2 },
  },
  // third parties by state: wisconsin progressives, minnesota farmer-labor // verify
  houseOthers: { WI: { party: "P", seats: 7 }, MN: { party: "FL", seats: 3 } },
  senateOthers: [
    { state: "WI", party: "P" },
    { state: "MN", party: "FL" },
  ],
  // states with a republican senator, listed once per seat // verify
  senateRepublicans: [
    "ME", "ME", "NH", "VT", "VT", "RI", "NJ", "PA", "DE", "DE", "MI", "MI", "IA", "ND", "ND",
    "SD", "NE", "KS", "CA", "OR", "OR", "ID", "WY", "CT", "SD",
  ],
  leaders: [
    { name: "Joseph T. Robinson", chamber: "senate", state: "AR", party: "D", ideology: 0.1, loyalty: 0.85, ambition: 0.4, age: 63, role: "Senate Majority Leader" },
    { name: "Charles McNary", chamber: "senate", state: "OR", party: "R", ideology: 0.15, loyalty: 0.3, ambition: 0.4, age: 61, role: "Senate Minority Leader" },
    { name: "Key Pittman", chamber: "senate", state: "NV", party: "D", ideology: 0.2, loyalty: 0.6, ambition: 0.3, age: 63, role: "Foreign Relations chair" },
    { name: "Pat Harrison", chamber: "senate", state: "MS", party: "D", ideology: 0.35, loyalty: 0.6, ambition: 0.5, age: 54, role: "Finance chair" },
    { name: "Carter Glass", chamber: "senate", state: "VA", party: "D", ideology: 0.7, loyalty: 0.25, ambition: 0.2, age: 77, role: "Appropriations chair" },
    { name: "Burton K. Wheeler", chamber: "senate", state: "MT", party: "D", ideology: -0.45, loyalty: 0.5, ambition: 0.6, age: 53 },
    { name: "Robert F. Wagner", chamber: "senate", state: "NY", party: "D", ideology: -0.8, loyalty: 0.9, ambition: 0.3, age: 58 },
    { name: "Alben Barkley", chamber: "senate", state: "KY", party: "D", ideology: -0.3, loyalty: 0.9, ambition: 0.5, age: 58 },
    { name: "Morris Sheppard", chamber: "senate", state: "TX", party: "D", ideology: -0.2, loyalty: 0.8, ambition: 0.2, age: 60, role: "Military Affairs chair" },
    { name: "Henry F. Ashurst", chamber: "senate", state: "AZ", party: "D", ideology: 0.1, loyalty: 0.6, ambition: 0.2, age: 61, role: "Judiciary chair" },
    { name: "Hugo Black", chamber: "senate", state: "AL", party: "D", ideology: -0.6, loyalty: 0.85, ambition: 0.4, age: 49, role: "Education and Labor chair" },
    { name: "Harry F. Byrd", chamber: "senate", state: "VA", party: "D", ideology: 0.7, loyalty: 0.2, ambition: 0.3, age: 48 },
    { name: "Millard Tydings", chamber: "senate", state: "MD", party: "D", ideology: 0.5, loyalty: 0.3, ambition: 0.4, age: 45 },
    { name: "George W. Norris", chamber: "senate", state: "NE", party: "R", ideology: -0.6, loyalty: 0.7, ambition: 0.1, age: 74 },
    { name: "William Borah", chamber: "senate", state: "ID", party: "R", ideology: 0.05, loyalty: 0.3, ambition: 0.6, age: 70 },
    { name: "Arthur Vandenberg", chamber: "senate", state: "MI", party: "R", ideology: 0.5, loyalty: 0.15, ambition: 0.6, age: 51 },
    { name: "Hiram Johnson", chamber: "senate", state: "CA", party: "R", ideology: -0.1, loyalty: 0.35, ambition: 0.2, age: 69 },
    { name: "Gerald Nye", chamber: "senate", state: "ND", party: "R", ideology: 0.0, loyalty: 0.25, ambition: 0.5, age: 43 },
    { name: "Robert La Follette Jr.", chamber: "senate", state: "WI", party: "P", ideology: -0.8, loyalty: 0.6, ambition: 0.4, age: 40 },
    { name: "Henrik Shipstead", chamber: "senate", state: "MN", party: "FL", ideology: -0.4, loyalty: 0.4, ambition: 0.3, age: 54 },
    { name: "Joseph W. Byrns", chamber: "house", state: "TN", party: "D", ideology: 0.0, loyalty: 0.85, ambition: 0.3, age: 66, role: "Speaker of the House", health: 0.3 },
    { name: "William B. Bankhead", chamber: "house", state: "AL", party: "D", ideology: 0.1, loyalty: 0.85, ambition: 0.4, age: 61, role: "House Majority Leader" },
    { name: "Bertrand Snell", chamber: "house", state: "NY", party: "R", ideology: 0.6, loyalty: 0.1, ambition: 0.4, age: 65, role: "House Minority Leader" },
    { name: "John J. O'Connor", chamber: "house", state: "NY", party: "D", ideology: 0.4, loyalty: 0.35, ambition: 0.4, age: 50, role: "Rules chair" },
    { name: "Robert L. Doughton", chamber: "house", state: "NC", party: "D", ideology: 0.2, loyalty: 0.7, ambition: 0.2, age: 72, role: "Ways and Means chair" },
    { name: "Sam Rayburn", chamber: "house", state: "TX", party: "D", ideology: -0.1, loyalty: 0.85, ambition: 0.6, age: 53, role: "Interstate Commerce chair" },
    { name: "Hatton W. Sumners", chamber: "house", state: "TX", party: "D", ideology: 0.45, loyalty: 0.4, ambition: 0.2, age: 60, role: "Judiciary chair" },
    { name: "Sam D. McReynolds", chamber: "house", state: "TN", party: "D", ideology: 0.1, loyalty: 0.7, ambition: 0.2, age: 63, role: "Foreign Affairs chair" },
    { name: "John J. McSwain", chamber: "house", state: "SC", party: "D", ideology: 0.2, loyalty: 0.7, ambition: 0.2, age: 60, role: "Military Affairs chair" },
    { name: "William P. Connery", chamber: "house", state: "MA", party: "D", ideology: -0.5, loyalty: 0.8, ambition: 0.2, age: 47, role: "Labor chair" },
    { name: "Maury Maverick", chamber: "house", state: "TX", party: "D", ideology: -0.7, loyalty: 0.8, ambition: 0.5, age: 40 },
    { name: "Hamilton Fish III", chamber: "house", state: "NY", party: "R", ideology: 0.6, loyalty: 0.05, ambition: 0.6, age: 47 },
  ],
  // which chair handles which kind of bill
  committees: [
    { id: "house_rules", name: "House Rules", chamber: "house", chairRole: "Rules chair", categories: ["economy", "labor", "social", "security", "foreign", "rights", "special"] },
    { id: "ways_means", name: "Ways and Means", chamber: "house", chairRole: "Ways and Means chair", categories: ["economy", "social"] },
    { id: "house_labor", name: "House Labor", chamber: "house", chairRole: "Labor chair", categories: ["labor"] },
    { id: "house_military", name: "House Military Affairs", chamber: "house", chairRole: "Military Affairs chair", categories: ["security"] },
    { id: "house_foreign", name: "House Foreign Affairs", chamber: "house", chairRole: "Foreign Affairs chair", categories: ["foreign"] },
    { id: "house_judiciary", name: "House Judiciary", chamber: "house", chairRole: "Judiciary chair", categories: ["rights", "special"] },
    { id: "senate_finance", name: "Senate Finance", chamber: "senate", chairRole: "Finance chair", categories: ["economy", "social"] },
    { id: "senate_labor", name: "Education and Labor", chamber: "senate", chairRole: "Education and Labor chair", categories: ["labor"] },
    { id: "senate_military", name: "Senate Military Affairs", chamber: "senate", chairRole: "Military Affairs chair", categories: ["security"] },
    { id: "senate_foreign", name: "Foreign Relations", chamber: "senate", chairRole: "Foreign Relations chair", categories: ["foreign"] },
    { id: "senate_judiciary", name: "Senate Judiciary", chamber: "senate", chairRole: "Judiciary chair", categories: ["rights", "special"] },
  ],
};
