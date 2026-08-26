// Icon catalogue for categories and goals. Every name is checked against the
// MaterialCommunityIcons glyph map at compile time, so a typo here fails `tsc`
// instead of rendering a blank square on someone's phone.

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

type MciName = keyof typeof MaterialCommunityIcons.glyphMap;

type IconGroup = { title: string; icons: MciName[] };

const ICON_GROUPS = [
  {
    title: 'Food & Drink',
    icons: [
      'food', 'food-fork-drink', 'silverware-fork-knife', 'hamburger', 'pizza', 'noodles', 'rice', 'food-variant',
      'chef-hat', 'food-apple', 'carrot', 'fish', 'egg', 'bread-slice', 'cake-variant', 'cupcake', 'ice-cream',
      'coffee', 'tea', 'cup', 'bottle-soda', 'beer', 'glass-wine', 'glass-cocktail', 'glass-mug-variant',
    ],
  },
  {
    title: 'Groceries & Shopping',
    icons: [
      'cart', 'cart-outline', 'basket', 'shopping', 'shopping-outline', 'store', 'storefront', 'sale', 'tag', 'tag-multiple',
      'gift', 'gift-outline', 'package-variant', 'tshirt-crew', 'hanger', 'shoe-heel', 'shoe-sneaker', 'glasses', 'watch',
      'ring', 'diamond-stone', 'lipstick', 'spray', 'hair-dryer', 'lotion', 'mirror',
    ],
  },
  {
    title: 'Transport',
    icons: [
      'car', 'car-side', 'car-sports', 'taxi', 'bus', 'train', 'tram', 'subway-variant', 'motorbike', 'bicycle', 'scooter',
      'walk', 'gas-station', 'ev-station', 'parking', 'car-wash', 'car-wrench', 'highway', 'road-variant', 'ticket',
      'truck', 'ferry', 'airplane',
    ],
  },
  {
    title: 'Home & Utilities',
    icons: [
      'home', 'home-outline', 'home-city', 'home-heart', 'sofa', 'bed', 'door', 'key-variant', 'lock', 'lightbulb', 'flash',
      'water', 'water-pump', 'fire', 'gas-cylinder', 'wifi', 'router-wireless', 'television', 'fan', 'air-conditioner',
      'washing-machine', 'fridge', 'broom', 'spray-bottle', 'hammer-wrench', 'tools',
    ],
  },
  {
    title: 'Bills & Subscriptions',
    icons: [
      'receipt', 'file-document-outline', 'cellphone', 'cellphone-wireless', 'phone', 'sim', 'laptop', 'monitor', 'cloud',
      'shield-check', 'netflix', 'spotify', 'youtube', 'music', 'movie', 'movie-open', 'headphones', 'gamepad-variant',
      'book-open-variant', 'newspaper',
    ],
  },
  {
    title: 'Health & Fitness',
    icons: [
      'medical-bag', 'hospital-box', 'pill', 'needle', 'stethoscope', 'tooth', 'tooth-outline', 'heart-pulse',
      'wheelchair-accessibility', 'dumbbell', 'run', 'bike', 'swim', 'yoga', 'meditation', 'spa', 'basketball', 'soccer',
      'tennis', 'badminton',
    ],
  },
  {
    title: 'Entertainment & Leisure',
    icons: [
      'ticket-confirmation', 'party-popper', 'balloon', 'cards', 'dice-multiple', 'puzzle', 'music-note', 'microphone-variant',
      'guitar-acoustic', 'piano', 'camera', 'palette', 'brush', 'theater', 'drama-masks', 'beach', 'tent', 'campfire',
      'controller-classic', 'bowling',
    ],
  },
  {
    title: 'Travel',
    icons: [
      'airplane-takeoff', 'bag-suitcase', 'bag-checked', 'passport', 'wallet-travel', 'map-marker', 'map', 'compass',
      'earth', 'island', 'train-car', 'bus-clock', 'bed-outline',
    ],
  },
  {
    title: 'Education & Work',
    icons: [
      'school', 'book-open-page-variant', 'book', 'notebook', 'library', 'pencil', 'pen', 'certificate', 'calculator',
      'briefcase', 'office-building', 'printer', 'account-tie', 'account-group',
    ],
  },
  {
    title: 'Finance & Savings',
    icons: [
      'piggy-bank', 'piggy-bank-outline', 'bank', 'bank-transfer', 'cash', 'cash-multiple', 'cash-refund', 'credit-card',
      'credit-card-outline', 'wallet', 'wallet-outline', 'safe', 'chart-line', 'chart-areaspline', 'finance', 'trending-up',
      'percent', 'currency-usd', 'bitcoin', 'hand-coin', 'gold', 'shield-home', 'umbrella',
    ],
  },
  {
    title: 'Family & Pets',
    icons: [
      'human-male-female-child', 'mother-heart', 'baby-carriage', 'baby-face-outline', 'baby-bottle', 'teddy-bear',
      'heart', 'hand-heart', 'charity', 'paw', 'dog', 'cat', 'bird', 'church', 'mosque', 'temple-buddhist', 'temple-hindu',
    ],
  },
  {
    title: 'Personal',
    icons: [
      'face-woman', 'face-man', 'content-cut', 'smoking', 'leaf', 'tree', 'flower', 'weather-sunny', 'snowflake',
      'lightning-bolt', 'star', 'star-outline', 'trophy', 'medal', 'crown', 'rocket', 'robot', 'recycle',
    ],
  },
  {
    title: 'Other',
    icons: ['shape-outline', 'shape', 'flag', 'alert-circle', 'help-circle', 'dots-horizontal-circle', 'circle-outline', 'square-rounded-outline'],
  },
] satisfies IconGroup[];

// Flat list, kept for callers that only need "some default icon".
const ICONS: MciName[] = ICON_GROUPS.flatMap((g) => g.icons);

const DEFAULT_CATEGORY_ICON: MciName = 'cart';
const DEFAULT_GOAL_ICON: MciName = 'piggy-bank';

// Case-insensitive search over icon names; hyphens are treated as spaces so
// "gas station" finds 'gas-station'.
function searchIcons(query: string): IconGroup[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, '-');
  if (!q) return ICON_GROUPS;
  return ICON_GROUPS
    .map((g) => ({ title: g.title, icons: g.icons.filter((ic) => ic.includes(q) || g.title.toLowerCase().includes(q)) }))
    .filter((g) => g.icons.length > 0);
}

export { ICON_GROUPS, ICONS, DEFAULT_CATEGORY_ICON, DEFAULT_GOAL_ICON, searchIcons };
export type { MciName, IconGroup };
