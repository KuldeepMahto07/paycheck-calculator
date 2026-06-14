// app.js
// Paycheck calculator engine + UI wiring.

// In Node (tests) pull data from taxData.js; in the browser these are globals
// already loaded via <script>.
if (typeof module !== "undefined" && module.exports) {
  // eslint-disable-next-line no-var
  var {
    FEDERAL_BRACKETS_2025,
    STANDARD_DEDUCTION_2025,
    FICA,
    STATE_TAX,
    PAY_PERIODS,
  } = require("./taxData.js");
}

/**
 * Apply progressive tax brackets to a taxable amount.
 * @param {number} taxable - taxable income (>= 0)
 * @param {Array<{rate:number, upTo:number}>} brackets
 * @returns {number} total tax owed
 */
function calcBracketTax(taxable, brackets) {
  if (taxable <= 0) return 0;
  let tax = 0;
  let lower = 0;
  for (const b of brackets) {
    if (taxable > b.upTo) {
      tax += (b.upTo - lower) * b.rate;
      lower = b.upTo;
    } else {
      tax += (taxable - lower) * b.rate;
      break;
    }
  }
  return tax;
}

/**
 * Core paycheck computation. All money values are annual unless noted.
 * @param {Object} input
 * @param {number} input.grossAnnual
 * @param {string} input.filingStatus - single|married|head|marriedSeparate
 * @param {string} input.state - two-letter code
 * @param {string} input.frequency
 * @param {number} input.retirementPct - traditional 401(k) % of gross (pre fed/state, post FICA)
 * @param {number} input.preTaxAnnual - cafeteria/health/HSA $ (pre fed/state/FICA)
 * @param {number} input.postTaxAnnual - post-tax deductions $
 */
function computePaycheck(input) {
  const {
    grossAnnual,
    filingStatus,
    state,
    frequency,
    retirementPct,
    preTaxAnnual,
    postTaxAnnual,
  } = input;

  const periods = PAY_PERIODS[frequency] ?? 26;

  // Pre-tax deductions
  const retirement = grossAnnual * (retirementPct / 100);
  const cafeteria = Math.min(preTaxAnnual, grossAnnual); // health/HSA/FSA

  // --- FICA ---
  // 401(k) does NOT reduce FICA wages; cafeteria (section 125) plans do.
  const ficaWages = Math.max(0, grossAnnual - cafeteria);
  const socialSecurity =
    Math.min(ficaWages, FICA.socialSecurityWageBase) * FICA.socialSecurityRate;

  const medicareThreshold =
    FICA.additionalMedicareThreshold[filingStatus] ?? 200000;
  let medicare = ficaWages * FICA.medicareRate;
  if (ficaWages > medicareThreshold) {
    medicare += (ficaWages - medicareThreshold) * FICA.additionalMedicareRate;
  }

  // --- Federal income tax ---
  const stdDeduction = STANDARD_DEDUCTION_2025[filingStatus] ?? 15000;
  const federalTaxable = Math.max(
    0,
    grossAnnual - retirement - cafeteria - stdDeduction
  );
  const brackets =
    FEDERAL_BRACKETS_2025[filingStatus] ?? FEDERAL_BRACKETS_2025.single;
  const federalTax = calcBracketTax(federalTaxable, brackets);

  // --- State income tax (estimate) ---
  const stateInfo = STATE_TAX[state] ?? { name: state, rate: 0 };
  const stateTaxable = Math.max(0, grossAnnual - retirement - cafeteria);
  const stateTax = stateTaxable * stateInfo.rate;

  // --- Net ---
  const totalTax = federalTax + stateTax + socialSecurity + medicare;
  const netAnnual = Math.max(
    0,
    grossAnnual - totalTax - retirement - cafeteria - postTaxAnnual
  );

  const effectiveTaxRate = grossAnnual > 0 ? totalTax / grossAnnual : 0;

  return {
    periods,
    stateName: stateInfo.name,
    stateRate: stateInfo.rate,
    annual: {
      gross: grossAnnual,
      federalTax,
      stateTax,
      socialSecurity,
      medicare,
      retirement,
      cafeteria,
      postTax: postTaxAnnual,
      net: netAnnual,
    },
    perCheck: {
      gross: grossAnnual / periods,
      federalTax: federalTax / periods,
      stateTax: stateTax / periods,
      socialSecurity: socialSecurity / periods,
      medicare: medicare / periods,
      retirement: retirement / periods,
      cafeteria: cafeteria / periods,
      postTax: postTaxAnnual / periods,
      net: netAnnual / periods,
    },
    effectiveTaxRate,
  };
}

// ---------- UI ----------

const usd = (n) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const pct = (n) => `${(n * 100).toFixed(2)}%`;

function num(id) {
  const v = parseFloat(document.getElementById(id).value);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

function getGrossAnnual() {
  const mode = document.querySelector('input[name="payMode"]:checked').value;
  if (mode === "salary") {
    return num("salary");
  }
  const rate = num("hourlyRate");
  const hours = num("hoursPerWeek");
  return rate * hours * 52;
}

function populateStates() {
  const sel = document.getElementById("state");
  const entries = Object.entries(STATE_TAX).sort((a, b) =>
    a[1].name.localeCompare(b[1].name)
  );
  for (const [code, info] of entries) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent =
      info.rate === 0 ? `${info.name} (no income tax)` : info.name;
    sel.appendChild(opt);
  }
  sel.value = "CA";
}

function rowHTML(label, perCheck, annual, opts = {}) {
  const cls = opts.deduction ? "neg" : "";
  const sign = opts.deduction ? "-" : "";
  return `
    <tr class="${opts.rowClass || ""}">
      <td>${label}</td>
      <td class="num ${cls}">${sign}${usd(perCheck)}</td>
      <td class="num ${cls}">${sign}${usd(annual)}</td>
    </tr>`;
}

function render(r) {
  const freqLabel = document.getElementById("frequency").selectedOptions[0]
    .textContent;
  const a = r.annual;
  const p = r.perCheck;

  const stateRow =
    r.stateRate > 0
      ? rowHTML(`State tax (${r.stateName}, ~${pct(r.stateRate)})`, p.stateTax, a.stateTax, {
          deduction: true,
        })
      : rowHTML(`State tax (${r.stateName})`, 0, 0, { deduction: true });

  const optionalRows =
    (a.retirement > 0
      ? rowHTML("401(k) retirement", p.retirement, a.retirement, { deduction: true })
      : "") +
    (a.cafeteria > 0
      ? rowHTML("Pre-tax (health/HSA)", p.cafeteria, a.cafeteria, { deduction: true })
      : "") +
    (a.postTax > 0
      ? rowHTML("Post-tax deductions", p.postTax, a.postTax, { deduction: true })
      : "");

  document.getElementById("results").innerHTML = `
    <div class="summary">
      <div class="summary-main">
        <span class="summary-label">Take-home per paycheck</span>
        <span class="summary-value">${usd(p.net)}</span>
        <span class="summary-sub">${freqLabel} &middot; ${r.periods} checks/yr</span>
      </div>
      <div class="summary-side">
        <div><span>${usd(a.net)}</span><small>Annual net</small></div>
        <div><span>${pct(r.effectiveTaxRate)}</span><small>Effective tax rate</small></div>
      </div>
    </div>

    <table class="breakdown">
      <thead>
        <tr><th>Item</th><th class="num">Per check</th><th class="num">Annual</th></tr>
      </thead>
      <tbody>
        ${rowHTML("Gross pay", p.gross, a.gross, { rowClass: "row-gross" })}
        ${rowHTML("Federal income tax", p.federalTax, a.federalTax, { deduction: true })}
        ${stateRow}
        ${rowHTML("Social Security", p.socialSecurity, a.socialSecurity, { deduction: true })}
        ${rowHTML("Medicare", p.medicare, a.medicare, { deduction: true })}
        ${optionalRows}
      </tbody>
      <tfoot>
        ${rowHTML("Net take-home pay", p.net, a.net, { rowClass: "row-net" })}
      </tfoot>
    </table>
    <p class="disclaimer">
      Estimate only. Uses 2025 federal brackets, standard deduction, and FICA.
      State tax is a simplified estimate and ignores local taxes, credits, and
      withholding allowances. Not tax advice.
    </p>`;
}

function calculate() {
  const grossAnnual = getGrossAnnual();
  if (grossAnnual <= 0) {
    document.getElementById("results").innerHTML =
      '<p class="placeholder">Enter your salary or hourly details to see your take-home pay.</p>';
    return;
  }
  const result = computePaycheck({
    grossAnnual,
    filingStatus: document.getElementById("filingStatus").value,
    state: document.getElementById("state").value,
    frequency: document.getElementById("frequency").value,
    retirementPct: num("retirementPct"),
    preTaxAnnual: num("preTax"),
    postTaxAnnual: num("postTax"),
  });
  render(result);
}

function togglePayMode() {
  const mode = document.querySelector('input[name="payMode"]:checked').value;
  document.getElementById("salaryGroup").classList.toggle("hidden", mode !== "salary");
  document.getElementById("hourlyGroup").classList.toggle("hidden", mode !== "hourly");
  calculate();
}

function init() {
  populateStates();
  togglePayMode();
  document
    .querySelectorAll("input, select")
    .forEach((el) => {
      el.addEventListener("input", calculate);
      el.addEventListener("change", calculate);
    });
  document
    .querySelectorAll('input[name="payMode"]')
    .forEach((el) => el.addEventListener("change", togglePayMode));
  calculate();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

// Export for tests (Node).
if (typeof module !== "undefined" && module.exports) {
  module.exports = { calcBracketTax, computePaycheck };
}
