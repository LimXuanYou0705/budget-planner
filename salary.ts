// salary.ts — Malaysian gross→net pay calculator (employee side, 2026 rates).
// Deducts EPF, SOCSO, EIS from a full (gross) salary to estimate take-home pay.
// These are budgeting estimates; they match a real payslip within a couple of
// ringgit (the official EPF Third Schedule / SOCSO & EIS tables round by band).

export type SalaryBreakdown = {
  gross: number;
  epf: number;   // Employees Provident Fund (KWSP)
  socso: number; // Social security (PERKESO)
  eis: number;   // Employment Insurance System
  tax: number;   // Monthly income tax (PCB / MTD) — user-supplied
  totalDeductions: number;
  net: number;
};

// 2026 employee-side rates
export const EPF_RATE = 0.11;        // under 60 years old (60+ is 5.5%)
export const SOCSO_RATE = 0.005;     // 0.5%
export const EIS_RATE = 0.002;       // 0.2%
export const SOCSO_EIS_CEILING_SEN = 6000 * 100; // RM6,000 wage ceiling, in sen

const r = (n: number) => Math.round(n); // nearest ringgit ≈ official contribution tables

// All amounts are in integer sen (cents).
export function calcSalary(grossSen: number, monthlyTaxSen = 0): SalaryBreakdown {
  const g = Math.max(0, grossSen || 0);
  const capped = Math.min(g, SOCSO_EIS_CEILING_SEN);
  const epf = r(g * EPF_RATE);
  const socso = r(capped * SOCSO_RATE);
  const eis = r(capped * EIS_RATE);
  const tax = Math.max(0, monthlyTaxSen || 0);
  const totalDeductions = epf + socso + eis + tax;
  const net = Math.max(0, g - totalDeductions);
  return { gross: g, epf, socso, eis, tax, totalDeductions, net };
}
