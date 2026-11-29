/**
 * Verification Script for Egyptian Cascading Hospitality Tax Engine
 * 
 * Verifies:
 * 1. Exact mathematical hierarchy and formulas
 * 2. Piastre-accurate rounding
 * 3. Forward calculation: calculateEgyptianTaxes(baseRate)
 * 4. Reverse calculation: calculateNetFromGross(grossTotal)
 * 5. Forward -> Reverse round-trip: baseRate -> grossTotal -> baseRate (within 0.01 EGP)
 * 6. Reverse -> Forward round-trip: grossTotal -> baseRate -> grossTotal (within 0.01 EGP)
 * 7. Stress test over 20,000 price points (10 to 10,000 EGP)
 * 8. Multi-night stay calculations
 * 9. Piastre input/output conversions
 * 10. Localization formatting (EN / AR)
 */

'use strict';

const path = require('path');
const {
  calculateEgyptianTaxes,
  calculateNetFromGross,
  calculateStayTaxes,
  roundToPiastres,
  egpToPiastres,
  piastresToEgp,
  formatTaxBreakdown,
  SERVICE_CHARGE_RATE,
  MUNICIPAL_TAX_RATE,
  TOURISM_FUND_RATE,
  VAT_RATE,
  EFFECTIVE_MULTIPLIER,
  EFFECTIVE_TAX_RATE,
  APPROXIMATE_MULTIPLIER,
} = require('../backend/src/utils/egyptianTax');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    failedTests++;
    console.error(`❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedTests++;
}

console.log('='.repeat(70));
console.log('🏨 EGYPTIAN CASCADING TAX ENGINE VERIFICATION SUITE');
console.log('='.repeat(70));

// 1. Verify Rate Constants
console.log('\n--- Test Suite 1: Constants & Rates ---');
assert(SERVICE_CHARGE_RATE === 0.12, 'Service Charge must be 12% (0.12)');
assert(MUNICIPAL_TAX_RATE === 0.01, 'Municipal Tax must be 1% (0.01)');
assert(TOURISM_FUND_RATE === 0.02, 'Tourism Fund must be 2% (0.02)');
assert(VAT_RATE === 0.14, 'VAT Rate must be 14% (0.14)');

const expectedMultiplier = 1 + 0.12 + (1.12 * 0.01) + (1.12 * 0.02) + (1.12 * 1.01 * 0.14);
assert(
  Math.abs(EFFECTIVE_MULTIPLIER - expectedMultiplier) < 1e-9,
  `Effective multiplier must be ${expectedMultiplier}`
);
assert(
  Math.abs(EFFECTIVE_TAX_RATE - (expectedMultiplier - 1)) < 1e-9,
  `Effective tax rate must be ${expectedMultiplier - 1}`
);
console.log(`✅ Multiplier: ${EFFECTIVE_MULTIPLIER.toFixed(6)} (~${APPROXIMATE_MULTIPLIER})`);
console.log(`✅ Effective Tax Rate: ${(EFFECTIVE_TAX_RATE * 100).toFixed(4)}%`);

// 2. Verify Exact Formula on Benchmark: 1000 EGP
console.log('\n--- Test Suite 2: Forward Calculation Benchmark (1,000.00 EGP) ---');
const quote1000 = calculateEgyptianTaxes(1000);
console.log('1,000 EGP Quote Breakdown:', JSON.stringify(quote1000, null, 2));

assert(quote1000.baseRate === 1000.00, 'Base rate must be 1000.00');
assert(quote1000.serviceCharge === 120.00, 'Service charge must be 12% = 120.00 EGP');
assert(quote1000.municipalTax === 11.20, 'Municipal tax must be 1% of 1120 = 11.20 EGP');
assert(quote1000.tourismFund === 22.40, 'Tourism fund must be 2% of 1120 = 22.40 EGP');
assert(quote1000.vatBase === 1131.20, 'VAT base must be 1120 * 1.01 = 1131.20 EGP');
assert(quote1000.vat === 158.37, 'VAT must be 14% of 1131.20 = 158.37 EGP');
assert(quote1000.totalTaxesAndFees === 311.97, 'Total taxes must be 120 + 11.20 + 22.40 + 158.37 = 311.97 EGP');
assert(quote1000.grossTotal === 1311.97, 'Gross total must be 1000 + 311.97 = 1311.97 EGP');
assert(quote1000.piastres.grossTotal === 131197, 'Gross total in piastres must be 131197');
console.log('✅ 1,000 EGP benchmark passed all checks');

// 3. Verify Reverse Calculation on 1311.97 EGP
console.log('\n--- Test Suite 3: Reverse Calculation Benchmark (1,311.97 EGP -> 1,000.00 EGP) ---');
const reverse1000 = calculateNetFromGross(1311.97);
console.log('1,311.97 EGP Reverse Breakdown:', JSON.stringify(reverse1000, null, 2));

assert(reverse1000.baseRate === 1000.00, `Reverse base rate must be 1000.00, got ${reverse1000.baseRate}`);
assert(reverse1000.grossTotal === 1311.97, `Reverse gross total must be 1311.97, got ${reverse1000.grossTotal}`);
assert(
  roundToPiastres(reverse1000.baseRate + reverse1000.totalTaxesAndFees) === reverse1000.grossTotal,
  'Base rate + total taxes must equal grossTotal exactly'
);
console.log('✅ 1,311.97 EGP reverse calculation backed out 1000.00 EGP exactly');

// 4. Verify Benchmark Prices
console.log('\n--- Test Suite 4: Benchmark Price Verification ---');
const testPrices = [50, 100, 250, 500, 750, 1200, 1850.50, 2500, 4800, 7500, 15000];

console.log('| Base (EGP) | Service (12%) | Municipal (1%) | Tourism (2%) | VAT (14%) | Total Taxes | Gross (EGP) | Rev Base | Diff (EGP) |');
console.log('|------------|---------------|----------------|--------------|-----------|-------------|-------------|----------|------------|');

for (const base of testPrices) {
  const fwd = calculateEgyptianTaxes(base);
  const rev = calculateNetFromGross(fwd.grossTotal);
  const diff = Math.abs(fwd.baseRate - rev.baseRate);

  console.log(
    `| ${fwd.baseRate.toFixed(2).padStart(10)} ` +
    `| ${fwd.serviceCharge.toFixed(2).padStart(13)} ` +
    `| ${fwd.municipalTax.toFixed(2).padStart(14)} ` +
    `| ${fwd.tourismFund.toFixed(2).padStart(12)} ` +
    `| ${fwd.vat.toFixed(2).padStart(9)} ` +
    `| ${fwd.totalTaxesAndFees.toFixed(2).padStart(11)} ` +
    `| ${fwd.grossTotal.toFixed(2).padStart(11)} ` +
    `| ${rev.baseRate.toFixed(2).padStart(8)} ` +
    `| ${diff.toFixed(2).padStart(10)} |`
  );

  assert(diff <= 0.010001, `Roundtrip discrepancy for base ${base} exceeded 0.01: ${diff}`);
  assert(
    roundToPiastres(rev.baseRate + rev.totalTaxesAndFees) === rev.grossTotal,
    `Reverse accounting balance failed for ${fwd.grossTotal}`
  );
}

// 5. Stress Test over 20,000 Price Points
console.log('\n--- Test Suite 5: Forward-to-Reverse Stress Test (20,000 steps from 10 to 10,000 EGP) ---');
let maxFwdRevDiff = 0;
let worstFwdCase = null;
let testedSteps = 0;

for (let b = 10.00; b <= 10000.00; b += 0.50) {
  testedSteps++;
  const fwd = calculateEgyptianTaxes(b);
  const rev = calculateNetFromGross(fwd.grossTotal);
  const diff = Math.abs(fwd.baseRate - rev.baseRate);

  if (diff > maxFwdRevDiff) {
    maxFwdRevDiff = diff;
    worstFwdCase = { base: b, gross: fwd.grossTotal, revBase: rev.baseRate, diff };
  }

  assert(diff <= 0.010001, `Diff exceeded 0.01 EGP at base=${b}: diff=${diff}`);
}

console.log(`✅ Tested ${testedSteps} price points.`);
console.log(`✅ Maximum Forward -> Reverse difference: ${maxFwdRevDiff.toFixed(4)} EGP (<= 0.01 EGP threshold).`);
if (worstFwdCase) {
  console.log(`   Worst case: Base=${worstFwdCase.base}, Gross=${worstFwdCase.gross}, RevBase=${worstFwdCase.revBase}, Diff=${worstFwdCase.diff.toFixed(4)}`);
}

// 6. Roundtrip Verification on Quoted Gross Prices (Within 0.01 EGP)
console.log('\n--- Test Suite 6: Reverse Calculation Precision on Quoted Gross Prices ---');
let maxGrossDiff = 0;
let worstGrossCase = null;
let testedGrossSteps = 0;

for (let b = 10.00; b <= 10000.00; b += 0.50) {
  testedGrossSteps++;
  const fwd1 = calculateEgyptianTaxes(b);
  const rev = calculateNetFromGross(fwd1.grossTotal);
  const fwd2 = calculateEgyptianTaxes(rev.baseRate);
  const diffGross = Math.abs(fwd1.grossTotal - fwd2.grossTotal);

  if (diffGross > maxGrossDiff) {
    maxGrossDiff = diffGross;
    worstGrossCase = { base: b, originalGross: fwd1.grossTotal, revBase: rev.baseRate, fwdGross: fwd2.grossTotal, diff: diffGross };
  }

  assert(diffGross <= 0.010001, `Gross discrepancy exceeded 0.01 EGP at base=${b}: diff=${diffGross}`);
  assert(
    roundToPiastres(rev.baseRate + rev.totalTaxesAndFees) === rev.grossTotal,
    `Reverse accounting equation failed for gross ${fwd1.grossTotal}`
  );
}

console.log(`✅ Tested ${testedGrossSteps} quotes.`);
console.log(`✅ Maximum Gross Roundtrip difference: ${maxGrossDiff.toFixed(4)} EGP (<= 0.01 EGP threshold).`);
if (worstGrossCase) {
  console.log(`   Worst case: Base=${worstGrossCase.base}, OriginalGross=${worstGrossCase.originalGross}, RecalculatedGross=${worstGrossCase.fwdGross}, Diff=${worstGrossCase.diff.toFixed(4)}`);
}

// 7. Verify Piastre Input & Conversion
console.log('\n--- Test Suite 7: Piastre Input and Conversions ---');
const piastreInputResult = calculateEgyptianTaxes(100000, { inPiastres: true });
assert(piastreInputResult.baseRate === 1000.00, 'inPiastres: true should interpret 100000 as 1000.00 EGP');
assert(piastreInputResult.grossTotal === 1311.97, 'Gross total should be 1311.97 EGP');

const piastreRevResult = calculateNetFromGross(131197, { inPiastres: true });
assert(piastreRevResult.baseRate === 1000.00, 'inPiastres: true reverse should back out 1000.00 EGP');

assert(egpToPiastres(12.34) === 1234, 'egpToPiastres(12.34) === 1234');
assert(piastresToEgp(1234) === 12.34, 'piastresToEgp(1234) === 12.34');
console.log('✅ Piastre conversions verified successfully');

// 8. Verify Multi-Night Stay Taxes
console.log('\n--- Test Suite 8: Multi-Night Stay Taxes ---');
const stay = calculateStayTaxes(1000, 3, 'NET_PLUS_PLUS');
assert(stay.nights === 3, 'Nights must be 3');
assert(stay.perNight.grossTotal === 1311.97, 'Per night gross must be 1311.97');
assert(stay.stayTotal.baseRate === 3000.00, 'Stay total base rate must be 3000.00');
assert(stay.stayTotal.grossTotal === 3935.90, `Stay total gross must be 3935.90, got ${stay.stayTotal.grossTotal}`);
console.log('✅ Multi-night stay calculations verified successfully');

// 9. Verify Localization Formatting
console.log('\n--- Test Suite 9: Localized Tax Breakdown Formatting ---');
const formattedEn = formatTaxBreakdown(quote1000, 'en');
const formattedAr = formatTaxBreakdown(quote1000, 'ar');

assert(formattedEn.length === 5, 'English breakdown must have 5 line items');
assert(formattedAr.length === 5, 'Arabic breakdown must have 5 line items');
assert(formattedEn[1].label === 'Service Charge (12%)', 'English label check');
assert(formattedAr[1].label === 'خدمة الغرف (12%)', 'Arabic label check');
assert(formattedEn[1].amountFormatted === '120.00 EGP', 'English currency format check');
assert(formattedAr[1].amountFormatted === '120.00 ج.م', 'Arabic currency format check');

console.log('Formatted English Breakdown:');
formattedEn.forEach((item) => console.log(`  - ${item.label}: ${item.amountFormatted} (${item.percentage})`));

console.log('Formatted Arabic Breakdown:');
formattedAr.forEach((item) => console.log(`  - ${item.label}: ${item.amountFormatted} (${item.percentage})`));

// 10. Summary
console.log('\n' + '='.repeat(70));
console.log(`🎉 ALL ${passedTests} ASSERTIONS PASSED SUCCESSFULLY! (${failedTests} failures)`);
console.log('='.repeat(70));
