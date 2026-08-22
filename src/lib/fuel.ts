// The arithmetic behind a fuel fill, kept free of imports so it can be tested
// without a React tree — the same reason lib/risk.ts has none.

// ---- reading a typed number that is not money ----

// An odometer: whole kilometres. Zero and below are invalid rather than clamped,
// so the form can refuse a fill that measures nothing instead of booking one.
export const parseKm = (s: string): number => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n), 100000000);
};

// Litres, to two places — the resolution a pump prints.
export const parseLitres = (s: string): number => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n * 100) / 100, 100000);
};

// Trims the trailing zeros a typed "38.50" leaves behind.
export const fmtLitres = (n: number) => String(Number(n.toFixed(2)));
// Grouped by hand, the way theme.ts's money() does it. toLocaleString relies on
// Intl, which Hermes does not reliably carry — the odometer would silently come
// out ungrouped on device while looking right in a browser.
export const fmtKm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ---- the auto-compute ----
//
// Cost, litres and price per litre: any two of them fix the third. Which one is
// derived is decided by WHICH YOU TOUCHED LEAST RECENTLY, not by a fixed
// priority — type a price and a volume and you want the cost; correct the cost
// afterwards and you want the price to follow, not the volume you just read off
// the pump.
//
// All three are held as the strings the fields contain, so a half-typed "2." is
// a state this can survive rather than a parse error.
export type FuelField = 'cost' | 'litres' | 'price';
export type FuelDraft = { cost: string; litres: string; price: string; order: FuelField[] };

const ORDER: FuelField[] = ['cost', 'litres', 'price'];

// Most recently edited first. Anything not named keeps its relative place, so
// the pair you are working with stays the pair that drives the third.
export const touch = (order: FuelField[], f: FuelField): FuelField[] =>
  [f, ...order.filter((x) => x !== f), ...ORDER.filter((x) => x !== f && !order.includes(x))];

const num = (s: string) => {
  const n = parseFloat(String(s ?? '').replace(/,/g, ''));
  return isFinite(n) && n > 0 ? n : null;
};

// Recompute whichever field is last in `order` from the other two. Returns the
// draft unchanged when the pair is incomplete: a blank field is a field you have
// not filled in yet, and guessing at it would overwrite what you are typing.
export function derive(d: FuelDraft): FuelDraft {
  const order = d.order.length === 3 ? d.order : touch(d.order, d.order[0] ?? 'cost');
  const target = order[2];
  const cost = num(d.cost);
  const litres = num(d.litres);
  const price = num(d.price);
  // A price per litre is money to 2dp like everything else, but a total of
  // RM78.93 over 38.5 L is 2.0501…, so the *displayed* price keeps 3 places
  // where it needs them rather than rounding to a figure that would not
  // reproduce the total.
  const trim = (n: number, dp: number) => String(Number(n.toFixed(dp)));
  if (target === 'cost' && litres != null && price != null) {
    // Integer arithmetic, in thousandths of a ringgit per litre and hundredths
    // of a litre. 38.5 x 2.05 is exactly 78.925, but the binary double for it
    // sits a hair BELOW that, so rounding the float lands on 78.92 — a sen
    // adrift from what the pump charged, on the one figure you would check the
    // receipt against.
    const mils = Math.round(price * 1000);
    const cl = Math.round(litres * 100);
    return { ...d, cost: trim(Math.round((mils * cl) / 1000) / 100, 2), order };
  }
  if (target === 'litres' && cost != null && price != null) return { ...d, litres: trim(cost / price, 2), order };
  if (target === 'price' && cost != null && litres != null) return { ...d, price: trim(cost / litres, 3), order };
  return { ...d, order };
}

// One edit, start to finish: move the field to the front, then recompute the one
// that fell to the back.
export const editFuel = (d: FuelDraft, f: FuelField, value: string): FuelDraft =>
  derive({ ...d, [f]: value, order: touch(d.order, f) });

// ---- display ----

// Economy to one place: 13.5 km/L. More precision than that is noise — a fill is
// only as accurate as how full "full" was.
export const fmtEconomy = (kmPerL: number | null) => (kmPerL == null ? '—' : kmPerL.toFixed(1));
export const fmtPer100 = (lPer100: number | null) => (lPer100 == null ? '—' : lPer100.toFixed(1));
// Cost per kilometre in sen, shown in ringgit to 3 places: RM0.152/km. Two
// places would round most cars to the same number.
export const fmtPerKm = (senPerKm: number | null) => (senPerKm == null ? '—' : (senPerKm / 100).toFixed(3));

// ---- the form's own shape ----
//
// Held as strings because these are fields being typed into, and the cost is
// deliberately NOT here: it is the transaction's amount, which the Add screen
// already owns. Two copies of the money would be one too many.
export type FuelForm = {
  vehicleId: string | null;
  odometer: string;
  litres: string;
  price: string;
  full: boolean;
  order: FuelField[];
};

// A fresh form, pre-filled with what you last chose. The odometer is
// deliberately not remembered — it is the one number that is different every
// time, and a stale reading is worse than an empty one.
export const emptyFuelForm = (vehicleId: string | null, price: string): FuelForm => ({
  vehicleId,
  odometer: '',
  litres: '',
  price,
  // Almost every fill is a full one, and it is the only kind that measures
  // anything, so the useful default is the one that produces a reading.
  full: true,
  order: ['price', 'litres', 'cost'],
});

// Is there a reading here at all? All three states matter: a fill with nothing
// entered is just a petrol expense, a complete one is a measurement, and a
// half-entered one is neither and must be refused.
export const fuelState = (f: FuelForm): 'empty' | 'partial' | 'ready' => {
  const km = parseKm(f.odometer);
  const l = parseLitres(f.litres);
  if (km === 0 && l === 0) return 'empty';
  return km > 0 && l > 0 ? 'ready' : 'partial';
};
