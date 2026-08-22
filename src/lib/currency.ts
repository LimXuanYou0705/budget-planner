import type { RiskCurrency } from '../../store';

// A trading account can be denominated in something other than the app's own
// currency. This is a LABEL, not a conversion: the figures are stored as integer
// minor units and compared only against other figures in the same account, so
// nothing here needs a rate — and introducing one would be the only way to make
// a margin-against-balance comparison wrong.
//
// Deliberately not in lib/risk: naming a currency is not risk arithmetic, and
// keeping the two apart means the margin helpers stay dependency-free.
export const CURRENCIES: { key: RiskCurrency; symbol: string; label: string }[] = [
  { key: 'MYR', symbol: 'RM', label: 'Ringgit' },
  { key: 'USD', symbol: '$', label: 'US Dollar' },
];

// Falls back to Ringgit rather than throwing: an account restored from a backup
// written before currencies existed has no value here at all.
export const symbolOf = (c?: RiskCurrency) => (c === 'USD' ? '$' : 'RM');
