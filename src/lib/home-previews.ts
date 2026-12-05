/**
 * Home page previews: each tool's default answer, worked out at build time with the
 * same engines and the same default inputs its page starts with. No browser code here.
 */
import rates from "../../data/rates-2026.json";
import { salaryAfterTax, type RatesYear } from "./calc/salary";
import { rrspVsTfsa, grossUp, bracketRateAt, rrspRefund } from "./calc/rrsp-vs-tfsa";
import { tfsaRoom } from "./calc/tfsa";
import { fhsaPlan } from "./calc/fhsa";
import { rentVsBuy, type HousingRates, type RentBuyInput } from "./calc/rent-vs-buy";
import { affordability, type StressTest } from "./calc/affordability";
import { mortgageCalc } from "./calc/mortgage";
import { houseHackReport } from "./calc/house-hack-report";
import type { HackRules } from "./calc/house-hack";

const R = rates as unknown as RatesYear;
const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const D = Hs.defaults;
const S = Hs.stressTest as StressTest;
const HR = Hs.houseHack as unknown as HackRules;
const C0 = Hs.cities[0];
const LIM = rates.registered.tfsaLimitsByYear as Record<string, number>;
const YEAR = R.taxYear;

// ---------- P1 salary ($75,000) ----------
export const salary = (() => {
  const r = salaryAfterTax({ salary: 75000 }, R);
  const parts = [
    { k: "You keep", v: r.takeHome, c: "var(--s1)" },
    { k: "Federal tax", v: r.federal.tax, c: "var(--s2)" },
    { k: "Ontario tax", v: r.provincial.tax, c: "var(--s3)" },
    { k: "CPP", v: r.cpp + r.cpp2, c: "var(--s4)" },
    { k: "EI", v: r.ei, c: "var(--s5)" },
  ];
  // "every $100": whole squares, largest remainder so they always add to 100
  const raw = parts.map((p) => (p.v / r.gross) * 100);
  const sq = raw.map(Math.floor);
  let left = 100 - sq.reduce((a, b) => a + b, 0);
  raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f).forEach(({ i }) => { if (left-- > 0) sq[i]++; });
  return { gross: 75000, takeHome: r.takeHome, monthly: r.takeHome / 12, parts: parts.map((p, i) => ({ ...p, squares: sq[i] })) };
})();

// ---------- P2 RRSP vs TFSA ($7,000 a year, 25 years, at $75k) ----------
export const rrspTfsa = (() => {
  const g = grossUp(75000, 7000, R);
  const r = rrspVsTfsa({ cash: 7000, years: 25, growth: 0.05, rateNow: g.rate, rateLater: bracketRateAt(55000, R), yearly: true });
  return { years: 25, cash: 7000, tfsa: r.tfsa, rrsp: r.rrspInvested, winner: r.winner, gap: Math.abs(r.gap),
    series: r.series.map((p) => ({ year: p.year, tfsa: p.tfsa, rrsp: p.rrspInvested })) };
})();

// ---------- P3 TFSA room (born 1990, never contributed) ----------
export const tfsa = (() => {
  const r = tfsaRoom({ birthYear: 1990, residentSince: 0, year: YEAR, contributedBefore: 0, withdrawnBefore: 0, contributedThisYear: 0, withdrawnThisYear: 0 }, LIM);
  const bars = r.rows.filter((x) => x.earned).map((x) => ({ year: x.year, limit: x.limit }));
  return { room: r.roomToday, first: r.firstYear, year: YEAR, bars, nextLimit: r.nextLimit };
})();

// ---------- P4 rent vs buy (Toronto defaults, 10 years) ----------
const rentBuyInput: RentBuyInput = {
  price: C0.price, downPct: D.downPct, rate: Hs.mortgageRate.rate, renewalRate: Hs.mortgageRate.rate, amortYears: D.amortYears, rent: C0.rent,
  homeGrowth: D.homeGrowth, investReturn: D.investReturn, rentGrowth: D.rentGrowth, years: D.years,
  propertyTaxRate: C0.propertyTaxRate!, maintenancePct: D.maintenancePct, homeInsurance: D.homeInsurance, condoFees: 0, tenantInsurance: D.tenantInsurance,
  costGrowth: D.costGrowth, closingCosts: D.closingCosts, sellingPct: D.sellingPct, sellingFixed: D.sellingFixed,
  firstTimeBuyer: false, toronto: C0.toronto, taxedInvestments: false, marginalRate: 0,
};
export const rentBuy = (() => {
  const r = rentVsBuy(rentBuyInput, H);
  const rows = r.rows.slice(0, 21).map((x) => ({ year: x.year, buy: x.buy, rent: x.rent }));
  return { city: C0.name, price: C0.price, rent: C0.rent, years: D.years, winner: r.winner, gap: Math.abs(r.gap), breakEven: r.breakEvenYear, rows };
})();

// ---------- P5 affordability ($100k income, $100k down) ----------
export const afford = (() => {
  const r = affordability({ income: 100000, down: 100000, debts: 0, propertyTaxRate: C0.propertyTaxRate!, heat: D.heat, condoFees: 0, rate: Hs.mortgageRate.rate,
    amortYears: D.amortYears, comfortPct: D.comfortPct, closingCosts: D.closingCosts, firstTimeBuyer: false, toronto: C0.toronto }, H, S);
  return { income: 100000, down: 100000, maxPrice: r.maxPrice, comfort: r.comfortPrice, limit: r.limit, gds: r.atMax.gds, tds: r.atMax.tds, gdsMax: S.gdsMax, tdsMax: S.tdsMax, qualRate: r.qualRate };
})();

// ---------- P6 mortgage payment (Toronto price, 10% down) ----------
export const mortgage = (() => {
  const CL = Hs.closing;
  const down = Math.round(C0.price * D.downPct);
  const r = mortgageCalc({ price: C0.price, down, rate: Hs.mortgageRate.rate, amortYears: D.amortYears, termYears: 5, frequency: "monthly", firstTimeBuyer: false,
    toronto: C0.toronto, propertyTaxRate: C0.propertyTaxRate!, legal: CL.legal, inspection: CL.inspection, other: CL.other, lumpSum: 0, extraPerPayment: 0 }, H);
  return { price: C0.price, down, rate: Hs.mortgageRate.rate, payment: r.payment, cmhc: r.cmhcPremium, cashToClose: r.cashToClose, interest: r.life.interest, mortgage: r.mortgage,
    firstInterest: r.firstPayment.interest, firstPrincipal: r.firstPayment.principal };
})();

// ---------- P7 land transfer tax ($800,000 in Toronto, the page's default) ----------
export const ltt = (() => {
  const price = 800000;
  const r = mortgageCalc({ price, down: price * 0.2, rate: Hs.mortgageRate.rate, amortYears: 25, termYears: 5, frequency: "monthly", firstTimeBuyer: false,
    toronto: true, propertyTaxRate: 0, legal: 0, inspection: 0, other: 0, lumpSum: 0, extraPerPayment: 0 }, H).ltt;
  const first = mortgageCalc({ price, down: price * 0.2, rate: Hs.mortgageRate.rate, amortYears: 25, termYears: 5, frequency: "monthly", firstTimeBuyer: true,
    toronto: true, propertyTaxRate: 0, legal: 0, inspection: 0, other: 0, lumpSum: 0, extraPerPayment: 0 }, H).ltt;
  return { price, ontario: r.ontario, toronto: r.toronto, total: r.net, firstTotal: first.net, rows: r.ontarioRows.filter((x) => x.taxed > 0).map((x) => ({ rate: x.rate, tax: x.tax })) };
})();

// ---------- P8 house hack (Toronto, basement suite) ----------
export const hack = (() => {
  const HX = Hs.houseHack;
  const rep = houseHackReport({ ...rentBuyInput, marginalRate: bracketRateAt(75000, R),
    hack: { units: "suite", rent: HX.suiteRentDefault, vacancy: HX.vacancy, share: HX.rentalShare.suite, extraCosts: HX.landlordInsurance + HX.extraUpkeep, rules: HR } }, H);
  return { rent: HX.suiteRentDefault, before: rep.outBefore, after: rep.outAfter, collected: rep.rentCollected, cover: rep.rentCover };
})();

export const stamp = { checked: R.checked, taxYear: YEAR, rateAsOf: Hs.mortgageRate.asOf, marketsAsOf: Hs.marketsRefreshed };

// ---------- RESP (newborn, $2,500 a year, 5%) ----------
import { respProject, type RespRules } from "./calc/resp";
export const resp = (() => {
  const r = respProject({ age: 0, yearly: 2500, growth: 0.05, cesg: true, income: "high" }, (rates as unknown as { resp: RespRules }).resp);
  return { yearly: 2500, total: r.total, own: r.balance + r.contributions, grant: r.grant, growth: r.growth };
})();

// ---------- P9 FHSA (the page's defaults: opened this year, $8,000 a year, buying in 3 years, 5%, $75,000, mortgage default down) ----------
export const fhsa = (() => {
  const F = rates.registered.fhsa;
  const L = { annual: F.annual, lifetime: F.lifetime, carryMax: F.carryMax, maxYears: F.maxYears };
  const p = fhsaPlan({ openYear: YEAR, year: YEAR, past: {}, soFar: 0, perYear: F.annual, years: 3, rate: 0.05, balance: null }, L);
  const down = mortgage.down;
  const taxBack = p.future.reduce((a, c) => a + rrspRefund(75000, c, R), 0);
  return { atPurchase: p.atPurchase, purchaseYear: p.purchaseYear, down, taxBack, hbp: F.hbpLimit, annual: F.annual,
    fShare: Math.min(1, p.atPurchase / down), hShare: Math.min(1 - Math.min(1, p.atPurchase / down), F.hbpLimit / down) };
})();
