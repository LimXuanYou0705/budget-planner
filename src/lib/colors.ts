// Colour catalogue for categories and goals, grouped by hue. Every shade is
// chosen to read as an icon on its own light tint and against the card surface
// in BOTH themes — mid-saturation, never pastel-pale — so a free-form picker
// isn't needed and can't produce an unreadable choice.

type ColorGroup = { title: string; colors: string[] };

const COLOR_GROUPS: ColorGroup[] = [
  { title: 'Red',     colors: ['#F87171', '#EF4444', '#DC2626', '#B91C1C'] },
  { title: 'Orange',  colors: ['#FB923C', '#F97316', '#EA580C', '#C2410C'] },
  { title: 'Amber',   colors: ['#FBBF24', '#F59E0B', '#D97706', '#B45309'] },
  { title: 'Lime',    colors: ['#A3E635', '#84CC16', '#65A30D', '#4D7C0F'] },
  { title: 'Green',   colors: ['#34D399', '#10B981', '#059669', '#047857'] },
  { title: 'Teal',    colors: ['#2DD4BF', '#14B8A6', '#0D9488', '#0F766E'] },
  { title: 'Cyan',    colors: ['#22D3EE', '#06B6D4', '#0891B2', '#0E7490'] },
  { title: 'Blue',    colors: ['#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8'] },
  { title: 'Indigo',  colors: ['#818CF8', '#6366F1', '#4F46E5', '#4338CA'] },
  { title: 'Violet',  colors: ['#A78BFA', '#8B5CF6', '#7C3AED', '#6D28D9'] },
  { title: 'Pink',    colors: ['#F472B6', '#EC4899', '#DB2777', '#BE185D'] },
  { title: 'Rose',    colors: ['#FB7185', '#F43F5E', '#E11D48', '#BE123C'] },
  { title: 'Neutral', colors: ['#94A3B8', '#64748B', '#A8A29E', '#A16207'] },
];

const COLORS: string[] = COLOR_GROUPS.flatMap((g) => g.colors);

// Quick defaults offered first: one good shade per family, in a pleasing order.
// This is also what older code called PALETTE.
const PALETTE = ['#3B82F6', '#10B981', '#F59E0B', '#FB7185', '#22D3EE', '#A3E635', '#38BDF8', '#FBBF24'];

const DEFAULT_CATEGORY_COLOR = PALETTE[0];
const DEFAULT_GOAL_COLOR = PALETTE[5];

export { COLOR_GROUPS, COLORS, PALETTE, DEFAULT_CATEGORY_COLOR, DEFAULT_GOAL_COLOR };
export type { ColorGroup };
