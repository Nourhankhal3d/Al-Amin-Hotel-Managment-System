/**
 * Egyptian Cascading Hospitality Tax Engine (Frontend TypeScript)
 * 
 * Standard Egyptian Hospitality Tax Hierarchy:
 * 1. Base Rate (Room Rate in EGP or Piastres)
 * 2. Service Charge: 12% of Base Rate
 * 3. Municipal / Local Council Tax: 1% of (Base Rate + Service Charge)
 * 4. Tourism Development Fund: 2% of (Base Rate + Service Charge)
 * 5. VAT (Value Added Tax): 14% of VAT Base, where
 *    VAT Base = Base Rate + Service Charge + Municipal Tax
 *             = Base Rate * 1.12 * 1.01 = Base Rate * 1.1312
 * 6. Total Taxes and Fees = Service Charge + Municipal Tax + Tourism Fund + VAT
 * 7. Gross Total = Base Rate + Total Taxes and Fees
 * 
 * Mathematical Multiplier:
 * Gross = Base * (1 + 0.12 + (1.12 * 0.01) + (1.12 * 0.02) + (1.12 * 1.01 * 0.14))
 *       = Base * (1 + 0.12 + 0.0112 + 0.0224 + 0.158368)
 *       = Base * 1.311968 (effective tax rate = 31.1968%, approximate ~1.3068 - 1.312)
 */

export type PricingQuoteMode = 'NET_PLUS_PLUS' | 'GROSS_INCLUSIVE';

export interface EgyptianTaxRates {
  serviceCharge: number;
  municipalTax: number;
  tourismFund: number;
  vat: number;
  effectiveTaxRate: number;
  effectiveMultiplier: number;
}

export interface TaxBreakdownItem {
  id: string;
  label: string;
  labelAr: string;
  rate: number;
  percentage: string;
  basis: string;
  basisAr: string;
  amount: number;
  piastres: number;
}

export interface EgyptianTaxPiastres {
  baseRate: number;
  serviceCharge: number;
  municipalTax: number;
  tourismFund: number;
  vatBase: number;
  vat: number;
  totalTaxesAndFees: number;
  grossTotal: number;
}

export interface EgyptianTaxBreakdown {
  mode: PricingQuoteMode;
  currency: string;
  baseRate: number;
  serviceCharge: number;
  municipalTax: number;
  tourismFund: number;
  vatBase: number;
  vat: number;
  totalTaxesAndFees: number;
  grossTotal: number;
  effectiveTaxRate: number;
  effectiveMultiplier: number;
  approximateMultiplier: number;
  rates: EgyptianTaxRates;
  piastres: EgyptianTaxPiastres;
  breakdown: TaxBreakdownItem[];
}

export interface EgyptianTaxOptions {
  inPiastres?: boolean;
  roundToPiastres?: boolean;
  autoBalanceRounding?: boolean;
  currency?: string;
}

export interface StayTaxesResult {
  nights: number;
  mode: PricingQuoteMode;
  perNight: EgyptianTaxBreakdown;
  stayTotal: EgyptianTaxBreakdown;
}

export interface FormattedTaxBreakdownItem {
  id: string;
  label: string;
  percentage: string;
  amount: number;
  amountFormatted: string;
  basis: string;
}

/**
 * Standard tax and fee rates in Egypt hospitality sector
 */
export const SERVICE_CHARGE_RATE = 0.12;
export const MUNICIPAL_TAX_RATE = 0.01;
export const TOURISM_FUND_RATE = 0.02;
export const VAT_RATE = 0.14;

// Exact cascading tax multiplier: 1.311968
export const EFFECTIVE_MULTIPLIER = 1 + SERVICE_CHARGE_RATE + 
  ((1 + SERVICE_CHARGE_RATE) * MUNICIPAL_TAX_RATE) + 
  ((1 + SERVICE_CHARGE_RATE) * TOURISM_FUND_RATE) + 
  ((1 + SERVICE_CHARGE_RATE) * (1 + MUNICIPAL_TAX_RATE) * VAT_RATE);

export const EFFECTIVE_TAX_RATE = EFFECTIVE_MULTIPLIER - 1; // 0.311968

// Common industry approximation constant for reference
export const APPROXIMATE_MULTIPLIER = 1.3068;

export const EGYPTIAN_TAX_RATES: EgyptianTaxRates = Object.freeze({
  serviceCharge: SERVICE_CHARGE_RATE,
  municipalTax: MUNICIPAL_TAX_RATE,
  tourismFund: TOURISM_FUND_RATE,
  vat: VAT_RATE,
  effectiveTaxRate: EFFECTIVE_TAX_RATE,
  effectiveMultiplier: EFFECTIVE_MULTIPLIER,
});

/**
 * Round an amount to 2 decimal places (piastre-accurate in EGP).
 */
export function roundToPiastres(amount: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Convert EGP to integer Piastres (1 EGP = 100 Piastres)
 */
export function egpToPiastres(egp: number): number {
  const num = Number(egp);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100);
}

/**
 * Convert integer Piastres to EGP
 */
export function piastresToEgp(piastres: number): number {
  const num = Number(piastres);
  if (!Number.isFinite(num)) return 0;
  return roundToPiastres(num / 100);
}

/**
 * Build line-item breakdown objects for receipts, quotes, and invoices.
 */
function buildBreakdownItems(values: {
  baseRate: number;
  serviceCharge: number;
  municipalTax: number;
  tourismFund: number;
  vat: number;
}): TaxBreakdownItem[] {
  const { baseRate, serviceCharge, municipalTax, tourismFund, vat } = values;
  return [
    {
      id: 'base_rate',
      label: 'Room Base Rate',
      labelAr: 'سعر الغرفة الأساسي',
      rate: 1.0,
      percentage: '100%',
      basis: 'Base Rate',
      basisAr: 'سعر الغرفة الأساسي',
      amount: baseRate,
      piastres: egpToPiastres(baseRate),
    },
    {
      id: 'service_charge',
      label: 'Service Charge (12%)',
      labelAr: 'خدمة الغرف (12%)',
      rate: SERVICE_CHARGE_RATE,
      percentage: '12%',
      basis: 'Base Rate',
      basisAr: 'سعر الغرفة الأساسي',
      amount: serviceCharge,
      piastres: egpToPiastres(serviceCharge),
    },
    {
      id: 'municipal_tax',
      label: 'Municipal Tax (1%)',
      labelAr: 'ضريبة المحليات (1%)',
      rate: MUNICIPAL_TAX_RATE,
      percentage: '1%',
      basis: 'Base Rate + Service Charge',
      basisAr: 'الأساسي + خدمة الغرف',
      amount: municipalTax,
      piastres: egpToPiastres(municipalTax),
    },
    {
      id: 'tourism_fund',
      label: 'Tourism Development Fund (2%)',
      labelAr: 'صندوق دعم وتطوير السياحة (2%)',
      rate: TOURISM_FUND_RATE,
      percentage: '2%',
      basis: 'Base Rate + Service Charge',
      basisAr: 'الأساسي + خدمة الغرف',
      amount: tourismFund,
      piastres: egpToPiastres(tourismFund),
    },
    {
      id: 'vat',
      label: 'Value Added Tax - VAT (14%)',
      labelAr: 'ضريبة القيمة المضافة (14%)',
      rate: VAT_RATE,
      percentage: '14%',
      basis: 'Base Rate + Service Charge + Municipal Tax',
      basisAr: 'الأساسي + خدمة الغرف + ضريبة المحليات',
      amount: vat,
      piastres: egpToPiastres(vat),
    },
  ];
}

/**
 * Calculate Egyptian cascading taxes forward from a base room rate.
 * 
 * Formula:
 * - serviceCharge = 12% of baseRate
 * - municipalTax = 1% of (baseRate + serviceCharge)
 * - tourismFund = 2% of (baseRate + serviceCharge)
 * - vatBase = (baseRate + serviceCharge + municipalTax) = baseRate * 1.12 * 1.01
 * - vat = 14% of vatBase
 * - totalTaxesAndFees = serviceCharge + municipalTax + tourismFund + vat
 * - grossTotal = baseRate + totalTaxesAndFees
 */
export function calculateEgyptianTaxes(
  baseRateInput: number,
  options: EgyptianTaxOptions = {}
): EgyptianTaxBreakdown {
  const inPiastres = Boolean(options.inPiastres);
  const round = options.roundToPiastres !== false;
  const currency = options.currency || 'EGP';

  const baseRateEgp = inPiastres ? Number(baseRateInput) / 100 : Number(baseRateInput);

  if (!Number.isFinite(baseRateEgp) || baseRateEgp < 0) {
    throw new TypeError(`baseRate must be a non-negative number, received: ${baseRateInput}`);
  }

  // Exact formulas:
  const baseRateRaw = baseRateEgp;
  const serviceChargeRaw = baseRateRaw * SERVICE_CHARGE_RATE;
  const subtotalAfterServiceRaw = baseRateRaw + serviceChargeRaw; // baseRate * 1.12

  const municipalTaxRaw = subtotalAfterServiceRaw * MUNICIPAL_TAX_RATE; // baseRate * 1.12 * 0.01
  const tourismFundRaw = subtotalAfterServiceRaw * TOURISM_FUND_RATE;   // baseRate * 1.12 * 0.02

  const vatBaseRaw = subtotalAfterServiceRaw + municipalTaxRaw; // baseRate * 1.12 * 1.01 = baseRate * 1.1312
  const vatRaw = vatBaseRaw * VAT_RATE;                         // baseRate * 1.1312 * 0.14 = baseRate * 0.158368

  const totalTaxesAndFeesRaw = serviceChargeRaw + municipalTaxRaw + tourismFundRaw + vatRaw;
  const grossTotalRaw = baseRateRaw + totalTaxesAndFeesRaw;

  // Piastre-rounded values (2 decimal places)
  const baseRate = round ? roundToPiastres(baseRateRaw) : baseRateRaw;
  const serviceCharge = round ? roundToPiastres(serviceChargeRaw) : serviceChargeRaw;
  const municipalTax = round ? roundToPiastres(municipalTaxRaw) : municipalTaxRaw;
  const tourismFund = round ? roundToPiastres(tourismFundRaw) : tourismFundRaw;
  const vatBase = round ? roundToPiastres(vatBaseRaw) : vatBaseRaw;
  const vat = round ? roundToPiastres(vatRaw) : vatRaw;
  const totalTaxesAndFees = round 
    ? roundToPiastres(serviceCharge + municipalTax + tourismFund + vat) 
    : totalTaxesAndFeesRaw;
  const grossTotal = round 
    ? roundToPiastres(baseRate + totalTaxesAndFees) 
    : grossTotalRaw;

  const breakdown = buildBreakdownItems({
    baseRate,
    serviceCharge,
    municipalTax,
    tourismFund,
    vat,
  });

  return {
    mode: 'NET_PLUS_PLUS',
    currency,
    baseRate,
    serviceCharge,
    municipalTax,
    tourismFund,
    vatBase,
    vat,
    totalTaxesAndFees,
    grossTotal,
    effectiveTaxRate: EFFECTIVE_TAX_RATE,
    effectiveMultiplier: EFFECTIVE_MULTIPLIER,
    approximateMultiplier: APPROXIMATE_MULTIPLIER,
    rates: {
      serviceCharge: SERVICE_CHARGE_RATE,
      municipalTax: MUNICIPAL_TAX_RATE,
      tourismFund: TOURISM_FUND_RATE,
      vat: VAT_RATE,
      effectiveTaxRate: EFFECTIVE_TAX_RATE,
      effectiveMultiplier: EFFECTIVE_MULTIPLIER,
    },
    piastres: {
      baseRate: egpToPiastres(baseRate),
      serviceCharge: egpToPiastres(serviceCharge),
      municipalTax: egpToPiastres(municipalTax),
      tourismFund: egpToPiastres(tourismFund),
      vatBase: egpToPiastres(vatBase),
      vat: egpToPiastres(vat),
      totalTaxesAndFees: egpToPiastres(totalTaxesAndFees),
      grossTotal: egpToPiastres(grossTotal),
    },
    breakdown,
  };
}

/**
 * Exact reverse calculation that backs out the exact baseRate, serviceCharge,
 * municipalTax, tourismFund, vat, and totalTaxesAndFees from a gross inclusive price.
 * 
 * Formula:
 * - baseRate = grossTotal / EFFECTIVE_MULTIPLIER (1.311968)
 * - All component taxes and fees are backed out and balanced to exactly match grossTotal.
 */
export function calculateNetFromGross(
  grossTotalInput: number,
  options: EgyptianTaxOptions = {}
): EgyptianTaxBreakdown {
  const inPiastres = Boolean(options.inPiastres);
  const round = options.roundToPiastres !== false;
  const autoBalance = options.autoBalanceRounding !== false;
  const currency = options.currency || 'EGP';

  const grossTotalEgp = inPiastres ? Number(grossTotalInput) / 100 : Number(grossTotalInput);

  if (!Number.isFinite(grossTotalEgp) || grossTotalEgp < 0) {
    throw new TypeError(`grossTotal must be a non-negative number, received: ${grossTotalInput}`);
  }

  // Exact backing out using cascading multiplier
  const baseRateRaw = grossTotalEgp / EFFECTIVE_MULTIPLIER;
  const serviceChargeRaw = baseRateRaw * SERVICE_CHARGE_RATE;
  const subtotalAfterServiceRaw = baseRateRaw + serviceChargeRaw;

  const municipalTaxRaw = subtotalAfterServiceRaw * MUNICIPAL_TAX_RATE;
  const tourismFundRaw = subtotalAfterServiceRaw * TOURISM_FUND_RATE;

  const vatBaseRaw = subtotalAfterServiceRaw + municipalTaxRaw;
  const vatRaw = vatBaseRaw * VAT_RATE;

  const totalTaxesAndFeesRaw = serviceChargeRaw + municipalTaxRaw + tourismFundRaw + vatRaw;

  let baseRate = round ? roundToPiastres(baseRateRaw) : baseRateRaw;
  let serviceCharge = round ? roundToPiastres(serviceChargeRaw) : serviceChargeRaw;
  let municipalTax = round ? roundToPiastres(municipalTaxRaw) : municipalTaxRaw;
  let tourismFund = round ? roundToPiastres(tourismFundRaw) : tourismFundRaw;
  let vatBase = round ? roundToPiastres(vatBaseRaw) : vatBaseRaw;
  let vat = round ? roundToPiastres(vatRaw) : vatRaw;
  let totalTaxesAndFees = round 
    ? roundToPiastres(serviceCharge + municipalTax + tourismFund + vat) 
    : totalTaxesAndFeesRaw;
  const grossTotal = round ? roundToPiastres(grossTotalEgp) : grossTotalEgp;

  // Hospitality accounting standard: balance rounding discrepancy (at most +/- 0.02 EGP)
  // so that (baseRate + totalTaxesAndFees === grossTotal) exactly.
  if (round && autoBalance) {
    const computedGross = roundToPiastres(baseRate + totalTaxesAndFees);
    const diff = roundToPiastres(grossTotal - computedGross);
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.03) {
      vat = roundToPiastres(vat + diff);
      totalTaxesAndFees = roundToPiastres(serviceCharge + municipalTax + tourismFund + vat);
    }
  }

  const breakdown = buildBreakdownItems({
    baseRate,
    serviceCharge,
    municipalTax,
    tourismFund,
    vat,
  });

  return {
    mode: 'GROSS_INCLUSIVE',
    currency,
    baseRate,
    serviceCharge,
    municipalTax,
    tourismFund,
    vatBase,
    vat,
    totalTaxesAndFees,
    grossTotal,
    effectiveTaxRate: EFFECTIVE_TAX_RATE,
    effectiveMultiplier: EFFECTIVE_MULTIPLIER,
    approximateMultiplier: APPROXIMATE_MULTIPLIER,
    rates: {
      serviceCharge: SERVICE_CHARGE_RATE,
      municipalTax: MUNICIPAL_TAX_RATE,
      tourismFund: TOURISM_FUND_RATE,
      vat: VAT_RATE,
      effectiveTaxRate: EFFECTIVE_TAX_RATE,
      effectiveMultiplier: EFFECTIVE_MULTIPLIER,
    },
    piastres: {
      baseRate: egpToPiastres(baseRate),
      serviceCharge: egpToPiastres(serviceCharge),
      municipalTax: egpToPiastres(municipalTax),
      tourismFund: egpToPiastres(tourismFund),
      vatBase: egpToPiastres(vatBase),
      vat: egpToPiastres(vat),
      totalTaxesAndFees: egpToPiastres(totalTaxesAndFees),
      grossTotal: egpToPiastres(grossTotal),
    },
    breakdown,
  };
}

/**
 * Calculate multi-night stay taxes and pricing breakdown.
 */
export function calculateStayTaxes(
  nightlyRate: number,
  nights: number,
  mode: PricingQuoteMode = 'NET_PLUS_PLUS',
  options: EgyptianTaxOptions = {}
): StayTaxesResult {
  const numNights = Math.max(1, Math.floor(Number(nights) || 1));
  const totalAmount = Number(nightlyRate) * numNights;

  const perNight = mode === 'GROSS_INCLUSIVE'
    ? calculateNetFromGross(nightlyRate, options)
    : calculateEgyptianTaxes(nightlyRate, options);

  const stayTotal = mode === 'GROSS_INCLUSIVE'
    ? calculateNetFromGross(totalAmount, options)
    : calculateEgyptianTaxes(totalAmount, options);

  return {
    nights: numNights,
    mode,
    perNight,
    stayTotal,
  };
}

/**
 * Format tax breakdown into displayable human-readable strings.
 */
export function formatTaxBreakdown(
  taxResult: EgyptianTaxBreakdown,
  locale: 'en' | 'ar' = 'en'
): FormattedTaxBreakdownItem[] {
  if (!taxResult || !Array.isArray(taxResult.breakdown)) {
    throw new TypeError('Invalid taxResult object provided to formatTaxBreakdown');
  }

  const isAr = locale === 'ar';
  return taxResult.breakdown.map((item) => ({
    id: item.id,
    label: isAr ? item.labelAr : item.label,
    percentage: isAr ? item.percentage.replace('%', '٪') : item.percentage,
    amount: item.amount,
    amountFormatted: `${item.amount.toFixed(2)} ${isAr ? 'ج.م' : 'EGP'}`,
    basis: isAr ? item.basisAr : item.basis,
  }));
}
