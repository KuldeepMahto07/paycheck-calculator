// verify.js - sanity checks for the paycheck engine.
const { calcBracketTax, computePaycheck } = require("./app.js");
const { FEDERAL_BRACKETS_2025 } = require("./taxData.js");

let pass = 0;
let fail = 0;
function approx(label, got, want, tol = 1) {
  const ok = Math.abs(got - want) <= tol;
  console.log(
    `${ok ? "PASS" : "FAIL"}: ${label} -> got ${got.toFixed(2)}, want ~${want}`
  );
  ok ? pass++ : fail++;
}

// --- Bracket math: single $50,000 taxable (2025) ---
// 10%*11925 + 12%*(48475-11925) + 22%*(50000-48475)
// = 1192.50 + 4386.00 + 335.50 = 5914.00
approx(
  "Bracket tax single $50k taxable",
  calcBracketTax(50000, FEDERAL_BRACKETS_2025.single),
  5914
);

// --- Full check: $75,000 single, TX (no state tax), no deductions ---
// Federal taxable = 75000 - 15000 std = 60000
// fed = 1192.50 + 4386.00 + 22%*(60000-48475)=2535.50 => 8114.00
// SS = 75000*.062 = 4650 ; Medicare = 75000*.0145 = 1087.50
const r1 = computePaycheck({
  grossAnnual: 75000,
  filingStatus: "single",
  state: "TX",
  frequency: "biweekly",
  retirementPct: 0,
  preTaxAnnual: 0,
  postTaxAnnual: 0,
});
approx("$75k single TX federal", r1.annual.federalTax, 8114);
approx("$75k single TX SS", r1.annual.socialSecurity, 4650);
approx("$75k single TX Medicare", r1.annual.medicare, 1087.5);
approx("$75k single TX state", r1.annual.stateTax, 0);
// net = 75000 - 8114 - 0 - 4650 - 1087.50 = 61148.50
approx("$75k single TX net annual", r1.annual.net, 61148.5);
approx("$75k single TX per check", r1.perCheck.net, 61148.5 / 26, 0.5);

// --- Social Security wage cap: $300k single, TX ---
// SS capped at 176100*.062 = 10918.20
// Medicare = 300000*.0145 + (300000-200000)*.009 = 4350 + 900 = 5250
const r2 = computePaycheck({
  grossAnnual: 300000,
  filingStatus: "single",
  state: "TX",
  frequency: "monthly",
  retirementPct: 0,
  preTaxAnnual: 0,
  postTaxAnnual: 0,
});
approx("$300k SS capped", r2.annual.socialSecurity, 10918.2);
approx("$300k Medicare + addl", r2.annual.medicare, 5250);

// --- 401(k) reduces fed tax but NOT FICA ---
// $100k single, 10% 401k = 10000
// FICA wages still 100000 -> SS = 6200
const r3 = computePaycheck({
  grossAnnual: 100000,
  filingStatus: "single",
  state: "TX",
  frequency: "biweekly",
  retirementPct: 10,
  preTaxAnnual: 0,
  postTaxAnnual: 0,
});
approx("401k does not reduce SS", r3.annual.socialSecurity, 6200);
// fed taxable = 100000 - 10000 - 15000 = 75000
// fed = 1192.50 + 4386 + 22%*(75000-48475)=5835.50 => 11414.00
approx("401k reduces federal taxable", r3.annual.federalTax, 11414);

// --- Pre-tax health DOES reduce FICA ---
// $100k single, $5000 cafeteria -> FICA wages 95000 -> SS = 5890
const r4 = computePaycheck({
  grossAnnual: 100000,
  filingStatus: "single",
  state: "TX",
  frequency: "biweekly",
  retirementPct: 0,
  preTaxAnnual: 5000,
  postTaxAnnual: 0,
});
approx("cafeteria reduces SS", r4.annual.socialSecurity, 5890);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
