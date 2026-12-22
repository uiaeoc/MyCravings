import {
  Apple,
  Beef,
  Cake,
  CakeSlice,
  Candy,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Dessert,
  Donut,
  Drumstick,
  EggFried,
  Fish,
  Flower2,
  Gift,
  GlassWater,
  Ham,
  Heart,
  IceCreamBowl,
  IceCreamCone,
  Lollipop,
  Milk,
  PartyPopper,
  Pizza,
  Popcorn,
  Salad,
  Sandwich,
  ShoppingBag,
  Smile,
  Soup,
  Sparkles,
  Star,
  UtensilsCrossed,
  Vegan,
  Wheat,
  type LucideIcon,
} from 'lucide-react';

/**
 * Icon allow-list. `categories.icon` stores one of these keys so that the
 * database can never inject arbitrary component names into the UI.
 */
export const CATEGORY_ICONS: Array<{ name: string; Icon: LucideIcon }> = [
  { name: 'Candy', Icon: Candy },
  { name: 'Cookie', Icon: Cookie },
  { name: 'Donut', Icon: Donut },
  { name: 'IceCreamBowl', Icon: IceCreamBowl },
  { name: 'IceCreamCone', Icon: IceCreamCone },
  { name: 'CakeSlice', Icon: CakeSlice },
  { name: 'Cake', Icon: Cake },
  { name: 'Dessert', Icon: Dessert },
  { name: 'Lollipop', Icon: Lollipop },
  { name: 'Croissant', Icon: Croissant },
  { name: 'UtensilsCrossed', Icon: UtensilsCrossed },
  { name: 'Pizza', Icon: Pizza },
  { name: 'Sandwich', Icon: Sandwich },
  { name: 'Salad', Icon: Salad },
  { name: 'Soup', Icon: Soup },
  { name: 'CookingPot', Icon: CookingPot },
  { name: 'Drumstick', Icon: Drumstick },
  { name: 'Beef', Icon: Beef },
  { name: 'Ham', Icon: Ham },
  { name: 'Fish', Icon: Fish },
  { name: 'EggFried', Icon: EggFried },
  { name: 'CupSoda', Icon: CupSoda },
  { name: 'Coffee', Icon: Coffee },
  { name: 'GlassWater', Icon: GlassWater },
  { name: 'Milk', Icon: Milk },
  { name: 'Popcorn', Icon: Popcorn },
  { name: 'Apple', Icon: Apple },
  { name: 'Cherry', Icon: Cherry },
  { name: 'Citrus', Icon: Citrus },
  { name: 'Wheat', Icon: Wheat },
  { name: 'Vegan', Icon: Vegan },
  { name: 'Gift', Icon: Gift },
  { name: 'Flower2', Icon: Flower2 },
  { name: 'PartyPopper', Icon: PartyPopper },
  { name: 'ShoppingBag', Icon: ShoppingBag },
  { name: 'Heart', Icon: Heart },
  { name: 'Star', Icon: Star },
  { name: 'Sparkles', Icon: Sparkles },
  { name: 'Smile', Icon: Smile },
];

const ICON_MAP = new Map(CATEGORY_ICONS.map((entry) => [entry.name, entry.Icon]));

export function resolveCategoryIcon(name: string): LucideIcon {
  return ICON_MAP.get(name) ?? Sparkles;
}

/** Soft color tints cycled deterministically for category tiles. */
export const CATEGORY_TINTS = [
  { bg: 'bg-berry-100', text: 'text-berry-600' },
  { bg: 'bg-honey-100', text: 'text-honey-600' },
  { bg: 'bg-sky-100', text: 'text-sky-700' },
  { bg: 'bg-sage-100', text: 'text-sage-700' },
  { bg: 'bg-grape-100', text: 'text-grape-700' },
  { bg: 'bg-tangerine-100', text: 'text-tangerine-700' },
] as const;

export function categoryTint(iconName: string): { bg: string; text: string } {
  const index = Math.max(
    0,
    CATEGORY_ICONS.findIndex((entry) => entry.name === iconName),
  );
  return CATEGORY_TINTS[index % CATEGORY_TINTS.length];
}

export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'SAR',
  'AED',
  'EGP',
  'DZD',
  'MAD',
  'TND',
  'JOD',
  'KWD',
  'QAR',
  'BHD',
  'OMR',
  'TRY',
  'CAD',
  'AUD',
] as const;

export const LIMITS = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 20,
  BIO_MAX: 300,
  NOTE_MAX: 500,
  CART_MAX_QTY: 99,
  PRODUCT_NAME_MAX: 80,
  PRODUCT_DESC_MAX: 600,
  WARNING_MAX: 500,
  FRIENDS_SEARCH_MIN: 2,
} as const;

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

export const CART_STATUS_STYLES: Record<string, string> = {
  pending: 'bg-honey-100 text-honey-600',
  accepted: 'bg-sage-100 text-sage-700',
  declined: 'bg-berry-100 text-berry-600',
  completed: 'bg-sky-100 text-sky-700',
};
