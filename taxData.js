// taxData.js
// 2025 US federal tax data and per-state income tax rates.
// Sources: IRS Rev. Proc. 2024-40 (2025 brackets & standard deduction),
// SSA 2025 wage base, and state revenue departments.
// State rates for progressive states are simplified flat approximations and
// are intended as estimates only.

const FEDERAL_BRACKETS_2025 = {
  single: [
    { rate: 0.10, upTo: 11925 },
    { rate: 0.12, upTo: 48475 },
    { rate: 0.22, upTo: 103350 },
    { rate: 0.24, upTo: 197300 },
    { rate: 0.32, upTo: 250525 },
    { rate: 0.35, upTo: 626350 },
    { rate: 0.37, upTo: Infinity },
  ],
  married: [
    { rate: 0.10, upTo: 23850 },
    { rate: 0.12, upTo: 96950 },
    { rate: 0.22, upTo: 206700 },
    { rate: 0.24, upTo: 394600 },
    { rate: 0.32, upTo: 501050 },
    { rate: 0.35, upTo: 751600 },
    { rate: 0.37, upTo: Infinity },
  ],
  head: [
    { rate: 0.10, upTo: 17000 },
    { rate: 0.12, upTo: 64850 },
    { rate: 0.22, upTo: 103350 },
    { rate: 0.24, upTo: 197300 },
    { rate: 0.32, upTo: 250500 },
    { rate: 0.35, upTo: 626350 },
    { rate: 0.37, upTo: Infinity },
  ],
  marriedSeparate: [
    { rate: 0.10, upTo: 11925 },
    { rate: 0.12, upTo: 48475 },
    { rate: 0.22, upTo: 103350 },
    { rate: 0.24, upTo: 197300 },
    { rate: 0.32, upTo: 250525 },
    { rate: 0.35, upTo: 375800 },
    { rate: 0.37, upTo: Infinity },
  ],
};

const STANDARD_DEDUCTION_2025 = {
  single: 15000,
  married: 30000,
  head: 22500,
  marriedSeparate: 15000,
};

// FICA constants (2025)
const FICA = {
  socialSecurityRate: 0.062,
  socialSecurityWageBase: 176100,
  medicareRate: 0.0145,
  additionalMedicareRate: 0.009,
  additionalMedicareThreshold: {
    single: 200000,
    married: 250000,
    head: 200000,
    marriedSeparate: 125000,
  },
};

// Per-state income tax. `rate` is an estimated effective/flat rate.
// `flat: true` means the state uses (or roughly uses) a single flat rate.
// `rate: 0` means the state has no broad-based personal income tax.
const STATE_TAX = {
  AL: { name: "Alabama", rate: 0.045 },
  AK: { name: "Alaska", rate: 0 },
  AZ: { name: "Arizona", rate: 0.025, flat: true },
  AR: { name: "Arkansas", rate: 0.039 },
  CA: { name: "California", rate: 0.08 },
  CO: { name: "Colorado", rate: 0.044, flat: true },
  CT: { name: "Connecticut", rate: 0.05 },
  DE: { name: "Delaware", rate: 0.052 },
  DC: { name: "District of Columbia", rate: 0.065 },
  FL: { name: "Florida", rate: 0 },
  GA: { name: "Georgia", rate: 0.0539, flat: true },
  HI: { name: "Hawaii", rate: 0.075 },
  ID: { name: "Idaho", rate: 0.05695, flat: true },
  IL: { name: "Illinois", rate: 0.0495, flat: true },
  IN: { name: "Indiana", rate: 0.03, flat: true },
  IA: { name: "Iowa", rate: 0.038, flat: true },
  KS: { name: "Kansas", rate: 0.0525 },
  KY: { name: "Kentucky", rate: 0.04, flat: true },
  LA: { name: "Louisiana", rate: 0.03, flat: true },
  ME: { name: "Maine", rate: 0.058 },
  MD: { name: "Maryland", rate: 0.0475 },
  MA: { name: "Massachusetts", rate: 0.05, flat: true },
  MI: { name: "Michigan", rate: 0.0425, flat: true },
  MN: { name: "Minnesota", rate: 0.068 },
  MS: { name: "Mississippi", rate: 0.044, flat: true },
  MO: { name: "Missouri", rate: 0.047 },
  MT: { name: "Montana", rate: 0.059 },
  NE: { name: "Nebraska", rate: 0.052 },
  NV: { name: "Nevada", rate: 0 },
  NH: { name: "New Hampshire", rate: 0 },
  NJ: { name: "New Jersey", rate: 0.055 },
  NM: { name: "New Mexico", rate: 0.049 },
  NY: { name: "New York", rate: 0.06 },
  NC: { name: "North Carolina", rate: 0.0425, flat: true },
  ND: { name: "North Dakota", rate: 0.0225 },
  OH: { name: "Ohio", rate: 0.035 },
  OK: { name: "Oklahoma", rate: 0.0475 },
  OR: { name: "Oregon", rate: 0.085 },
  PA: { name: "Pennsylvania", rate: 0.0307, flat: true },
  RI: { name: "Rhode Island", rate: 0.0475 },
  SC: { name: "South Carolina", rate: 0.062 },
  SD: { name: "South Dakota", rate: 0 },
  TN: { name: "Tennessee", rate: 0 },
  TX: { name: "Texas", rate: 0 },
  UT: { name: "Utah", rate: 0.0455, flat: true },
  VT: { name: "Vermont", rate: 0.066 },
  VA: { name: "Virginia", rate: 0.0525 },
  WA: { name: "Washington", rate: 0 },
  WV: { name: "West Virginia", rate: 0.0482 },
  WI: { name: "Wisconsin", rate: 0.053 },
  WY: { name: "Wyoming", rate: 0 },
};

// Number of pay periods per year by frequency.
const PAY_PERIODS = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
  annual: 1,
};


// Export for tests (Node). In the browser these are plain globals.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    FEDERAL_BRACKETS_2025,
    STANDARD_DEDUCTION_2025,
    FICA,
    STATE_TAX,
    PAY_PERIODS,
  };
}
