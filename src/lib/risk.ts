// Shared bits of the risk calculator that both the form and the register need,
// kept out of both so the working shown under a record is formatted by the same
// code that parsed it.

// A count, not money: a contract size or a lot size. Zero and below come back as
// 0 rather than being clamped up, so the form can say why it won't save instead
// of quietly booking a position that ties up nothing.
//
// The ceiling matches the one loadState enforces — price, multiplier and
// quantity are multiplied together, and an unbounded pair could produce a margin
// past the largest integer JavaScript holds exactly.
export const parseCount = (s: string): number => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n * 10000) / 10000, 1000000);
};

// Trims the trailing zeros a typed "2.50" leaves behind, so "× 2.5" reads the
// way you would say it out loud.
export const fmtCount = (n: number) => String(Number(n.toFixed(4)));

// A share of a total as a whole number, with the two ends that would otherwise
// lie: something real never rounds down to "0%", and something short of the
// whole never rounds up to "100%".
export const pctLabel = (part: number, whole: number) => {
  if (whole <= 0) return '0%';
  const p = (part / whole) * 100;
  if (p > 0 && p < 1) return '<1%';
  if (p < 100 && p > 99) return '99%';
  return `${Math.round(p)}%`;
};
