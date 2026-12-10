'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';
import ThemedSelect from '@/components/ui/ThemedSelect';
import { useLivePricing } from '@/utils/use-live-pricing';
import {
  PARTY_THEMES,
  DIETARY_OPTIONS,
  ThemeId,
  DiningStyle,
  BudgetTier,
  CurrencyKey,
  DietaryCounts,
} from '@/data/party-calculator-menus';

const CURRENCY_META: Record<CurrencyKey, { symbol: string; mult: number; payApps: string }> = {
  GBP: { symbol: '£', mult: 1, payApps: 'Monzo / bank transfer' },
  USD: { symbol: '$', mult: 1.28, payApps: 'Venmo / Zelle' },
  AUD: { symbol: 'A$', mult: 1.95, payApps: 'PayID / Beem' },
  EUR: { symbol: '€', mult: 1.18, payApps: 'Revolut / bank transfer' },
};

const DRUNK_LEVELS = [
  {
    level: 0,
    emoji: '🧃',
    label: 'Sober Sleuths',
    sub: '0% booze • Mocktails, spiced punch & tea',
    drinksPerHead: 3,
    boozeCostPerHeadGbp: 4.5,
    isAlcoholic: false,
    lateNightBuffer: false,
  },
  {
    level: 1,
    emoji: '🥂',
    label: 'Classy Tipsy',
    sub: '~2 drinks/head • Polite office or family vibe',
    drinksPerHead: 2.2,
    boozeCostPerHeadGbp: 7,
    isAlcoholic: true,
    lateNightBuffer: false,
  },
  {
    level: 2,
    emoji: '🍷',
    label: 'Proper Dinner Buzz',
    sub: '~4 drinks/head • Accusations get loud by Round 2',
    drinksPerHead: 4,
    boozeCostPerHeadGbp: 11.5,
    isAlcoholic: true,
    lateNightBuffer: false,
  },
  {
    level: 3,
    emoji: '🍸',
    label: 'Messy & Chaotic',
    sub: '~6 drinks/head • Extra fizz + soaking-up carbs',
    drinksPerHead: 6,
    boozeCostPerHeadGbp: 16.5,
    isAlcoholic: true,
    lateNightBuffer: true,
  },
  {
    level: 4,
    emoji: '🚨',
    label: 'Absolute Menace',
    sub: '8+ drinks/head • Open bar + emergency 11 PM toasties',
    drinksPerHead: 8,
    boozeCostPerHeadGbp: 22,
    isAlcoholic: true,
    lateNightBuffer: true,
  },
];

const BUDGET_MULTIPLIERS: Record<BudgetTier, { label: string; emoji: string; mult: number; desc: string }> = {
  budget: { label: 'Smart Budget', emoji: '🛒', mult: 0.78, desc: 'Aldi / Lidl / Trader Joe’s smart picks' },
  classic: { label: 'Classic Host', emoji: '✨', mult: 1.0, desc: 'Tesco Finest / Waitrose / Whole Foods mix' },
  boujee: { label: 'Full Boujee', emoji: '🍾', mult: 1.45, desc: 'Champagne, artisan cheeses & butcher cuts' },
};

const EMPTY_DIETARY: DietaryCounts = {
  vegetarian: 0,
  vegan: 0,
  glutenFree: 0,
  dairyFree: 0,
  nutAllergy: 0,
  halalNoPork: 0,
};

function formatClock(totalMinutes: number): string {
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins.toString().padStart(2, '0')} ${suffix}`;
}

function getAppetiteBadge(guests: number, eatFor: number): { emoji: string; label: string; color: string } {
  const ratio = eatFor / Math.max(1, guests);
  if (ratio < 0.9) return { emoji: '🫒', label: 'Polite Nibblers', color: 'bg-sky-100 text-sky-800 border-sky-200' };
  if (ratio <= 1.1) return { emoji: '🍽️', label: 'Normal Humans', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  if (ratio <= 1.35) return { emoji: '🍖', label: 'Leftovers Are For Quitters', color: 'bg-amber-100 text-amber-900 border-amber-200' };
  return { emoji: '🦖', label: 'Absolute Goblins', color: 'bg-pink-100 text-brand-pink border-pink-200' };
}

function getMysteryTierForGuests(guests: number): {
  tierKey: 'basic' | 'premium' | 'grand';
  tierName: string;
  rounds: number;
  note: string;
} {
  if (guests <= 6) {
    return { tierKey: 'basic', tierName: 'Basic Pack (5–6 Suspects)', rounds: 3, note: '3 investigation rounds' };
  }
  if (guests <= 10) {
    return { tierKey: 'premium', tierName: 'Premium Pack (Up to 10 Suspects)', rounds: 4, note: '4 investigation rounds' };
  }
  if (guests <= 16) {
    return { tierKey: 'grand', tierName: 'Grand Pack (Up to 16 Suspects)', rounds: 5, note: '5 investigation rounds' };
  }
  return {
    tierKey: 'grand',
    tierName: `Grand Pack (16 Suspects + ${guests - 16} Free Extra Detectives)`,
    rounds: 5,
    note: '5 rounds + extra friends join £0 free!',
  };
}

function formatPortions(val: number): string {
  const rounded = Math.max(1, Math.round(val * 2) / 2);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export default function PartyCalculatorClient({ locale = 'en' }: { locale?: string }) {
  const { getPrice: getLiveTierPrice } = useLivePricing();
  const [themeId, setThemeId] = useState<ThemeId>('christmas-nightmare');
  const [diningStyle, setDiningStyle] = useState<DiningStyle>('sit-down');
  const [dishIdx, setDishIdx] = useState(0);
  const [guests, setGuests] = useState(8);
  const [eatFor, setEatFor] = useState(10);
  const [drunkLevel, setDrunkLevel] = useState(2);
  const [dietary, setDietary] = useState<DietaryCounts>({
    ...EMPTY_DIETARY,
    vegetarian: 1,
  });
  const [startMinutes, setStartMinutes] = useState(19 * 60); // 7:00 PM
  const [currency, setCurrency] = useState<CurrencyKey>('GBP');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('classic');
  const [hostCoversMystery, setHostCoversMystery] = useState(false);
  const [guestsByob, setGuestsByob] = useState(false);

  // Drink preference toggles
  const [drinkPrefs, setDrinkPrefs] = useState({
    wineFizz: true,
    cocktail: true,
    beerCider: true,
    mocktails: true,
  });

  // Optional custom budget overrides
  const [customFoodOverride, setCustomFoodOverride] = useState<string>('');
  const [customBoozeOverride, setCustomBoozeOverride] = useState<string>('');
  const [customDecorOverride, setCustomDecorOverride] = useState<string>('');

  // Checked shopping items & clipboard feedback
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [copiedSplit, setCopiedSplit] = useState(false);
  const [copiedShopping, setCopiedShopping] = useState(false);
  const [copiedPlanLink, setCopiedPlanLink] = useState(false);

  // Email Lead Magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadName, setLeadName] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  // Hydrate shared Co-Host Plan URL params on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.size === 0) return;

    const t = params.get('t') as ThemeId | null;
    if (t && PARTY_THEMES.some((p) => p.id === t)) setThemeId(t);

    const s = params.get('s') as DiningStyle | null;
    if (s === 'sit-down' || s === 'grazing' || s === 'lazy-host') setDiningStyle(s);

    const d = Number(params.get('d'));
    if (!isNaN(d) && d >= 0 && d <= 2) setDishIdx(d);

    const g = Number(params.get('g'));
    const validGuests = !isNaN(g) && g >= 4 && g <= 24 ? g : null;
    if (validGuests !== null) setGuests(validGuests);

    const e = Number(params.get('e'));
    if (!isNaN(e) && e >= 4 && e <= 36) setEatFor(e);

    const b = Number(params.get('b'));
    if (!isNaN(b) && b >= 0 && b <= 4) setDrunkLevel(b);

    const m = Number(params.get('m'));
    if (!isNaN(m) && m >= 17 * 60 && m <= 21 * 60) setStartMinutes(m);

    const c = params.get('c') as CurrencyKey | null;
    if (c && CURRENCY_META[c]) setCurrency(c);

    const bt = params.get('bt') as BudgetTier | null;
    if (bt && BUDGET_MULTIPLIERS[bt]) setBudgetTier(bt);

    if (params.get('byob') === '1') setGuestsByob(true);
    if (params.get('hm') === '1') setHostCoversMystery(true);

    const diet = params.get('diet');
    if (diet) {
      const parts = diet.split(',').map((n) => Math.max(0, parseInt(n, 10) || 0));
      if (parts.length === 6) {
        const cap = validGuests ?? 8;
        const veg = Math.min(parts[0], cap);
        const vegan = Math.min(parts[1], Math.max(0, cap - veg));
        setDietary({
          vegetarian: veg,
          vegan,
          glutenFree: Math.min(parts[2], cap),
          dairyFree: Math.min(parts[3], cap),
          nutAllergy: Math.min(parts[4], cap),
          halalNoPork: Math.min(parts[5], cap),
        });
      }
    }
  }, []);

  const theme = useMemo(
    () => PARTY_THEMES.find((t) => t.id === themeId) || PARTY_THEMES[0],
    [themeId]
  );
  const availableDishes = theme.dishes[diningStyle];
  const dish = availableDishes[dishIdx % availableDishes.length] || availableDishes[0];
  const drunk = DRUNK_LEVELS[drunkLevel];
  const appetite = getAppetiteBadge(guests, eatFor);
  const mysteryTier = getMysteryTierForGuests(guests);
  const curr = CURRENCY_META[currency];
  const budgetMult = BUDGET_MULTIPLIERS[budgetTier].mult;

  const handleSelectTheme = (nextId: ThemeId) => {
    setThemeId(nextId);
    setDishIdx(0);
    const found = PARTY_THEMES.find((t) => t.id === nextId);
    if (found) setStartMinutes(found.defaultStartMinutes);
  };

  const handleGuestsChange = (nextGuests: number) => {
    const clamped = Math.max(4, Math.min(24, nextGuests));
    const delta = clamped - guests;
    setGuests(clamped);
    setEatFor((prev) => Math.max(4, Math.min(36, prev + delta)));
    // Keep dietary headcounts safely within the new guest total
    setDietary((prev) => {
      const nextVeg = Math.min(prev.vegetarian, clamped);
      const nextVegan = Math.min(prev.vegan, Math.max(0, clamped - nextVeg));
      return {
        vegetarian: nextVeg,
        vegan: nextVegan,
        glutenFree: Math.min(prev.glutenFree, clamped),
        dairyFree: Math.min(prev.dairyFree, clamped),
        nutAllergy: Math.min(prev.nutAllergy, clamped),
        halalNoPork: Math.min(prev.halalNoPork, clamped),
      };
    });
  };

  const updateDietaryCount = (key: keyof DietaryCounts, delta: number) => {
    setDietary((prev) => {
      const current = prev[key];
      let maxAllowed = guests;
      // Vegetarian & Vegan are mutually exclusive headcounts
      if (key === 'vegetarian') {
        maxAllowed = Math.max(0, guests - prev.vegan);
      } else if (key === 'vegan') {
        maxAllowed = Math.max(0, guests - prev.vegetarian);
      }
      const nextVal = Math.max(0, Math.min(maxAllowed, current + delta));
      return { ...prev, [key]: nextVal };
    });
  };

  // Comprehensive Dietary Portion & Swap Math
  const appetiteRatio = eatFor / Math.max(1, guests);
  const vegGuests = dietary.vegetarian;
  const veganGuests = dietary.vegan;
  const standardGuests = Math.max(0, guests - vegGuests - veganGuests);
  const isAllPlantBased = standardGuests === 0 && (vegGuests > 0 || veganGuests > 0);
  const isAllHalal = dietary.halalNoPork > 0 && dietary.halalNoPork >= standardGuests && standardGuests > 0;
  const hasAnyDietary = Object.values(dietary).some((c) => c > 0);

  const standardAppetites = standardGuests * appetiteRatio;
  const vegAppetites = vegGuests * appetiteRatio;
  const veganAppetites = veganGuests * appetiteRatio;

  const activeDietarySummaryPills = useMemo(() => {
    return DIETARY_OPTIONS.filter((opt) => dietary[opt.key] > 0).map((opt) => ({
      ...opt,
      count: dietary[opt.key],
    }));
  }, [dietary]);

  const dietaryPlanCards = useMemo(() => {
    const cards: Array<{
      id: string;
      emoji: string;
      badge: string;
      tone: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';
      title: string;
      detail: string;
    }> = [];

    if (dietary.nutAllergy > 0) {
      cards.push({
        id: 'nut',
        emoji: '🚨',
        badge: `STRICT NUT-FREE • ${dietary.nutAllergy} ${dietary.nutAllergy === 1 ? 'GUEST' : 'GUESTS'}`,
        tone: 'rose',
        title: dish.containsNuts && dish.nutFreeSwap ? dish.nutFreeSwap : 'Keep Entire Table 100% Tree-Nut & Peanut Free',
        detail:
          'Check pastry, pesto, stuffing, bakery desserts & nibbles labels carefully. Swap any nut garnishes for toasted pumpkin seeds or herbs.',
      });
    }

    if (vegGuests > 0) {
      cards.push({
        id: 'veg',
        emoji: '🥬',
        badge: `${vegGuests} VEGETARIAN • ~${formatPortions(vegAppetites)} PORTIONS`,
        tone: 'emerald',
        title: dish.veggieSwap,
        detail: `Bake or plate on a dedicated separate tray/board with clean serving tongs so vegetarian guests get a proper centrepiece main.`,
      });
    }

    if (veganGuests > 0) {
      cards.push({
        id: 'vegan',
        emoji: '🌱',
        badge: `${veganGuests} VEGAN • ~${formatPortions(veganAppetites)} PORTIONS`,
        tone: 'emerald',
        title: dish.veganSwap,
        detail: `Roast sides in olive oil (skip butter/honey) and grab a dedicated vegan dessert option for ${veganGuests} ${veganGuests === 1 ? 'guest' : 'guests'}.`,
      });
    }

    if (dietary.halalNoPork > 0 && dish.halalSwap) {
      cards.push({
        id: 'halal',
        emoji: '🕌',
        badge: `${dietary.halalNoPork} HALAL / NO PORK${isAllHalal ? ' (WHOLE TABLE)' : ''}`,
        tone: 'violet',
        title: dish.halalSwap,
        detail: isAllHalal
          ? 'Making the whole main Halal / pork-free keeps cooking to 1 tray with zero cross-contamination!'
          : `Prep a separate pork-free & alcohol-free tray for ${dietary.halalNoPork} ${dietary.halalNoPork === 1 ? 'guest' : 'guests'} (or make the entire main Halal to save oven space!).`,
      });
    }

    if (dietary.glutenFree > 0) {
      cards.push({
        id: 'gf',
        emoji: '🌾',
        badge: `${dietary.glutenFree} GLUTEN-FREE`,
        tone: 'amber',
        title: dish.gfSwap,
        detail: `Keep GF bread, crackers & pasta on a clearly labelled separate plate/tray to prevent crumb cross-contact.`,
      });
    }

    if (dietary.dairyFree > 0) {
      cards.push({
        id: 'df',
        emoji: '🥛',
        badge: `${dietary.dairyFree} DAIRY-FREE`,
        tone: 'sky',
        title: dish.dfSwap,
        detail: `Keep butter, grated cheese & pouring cream in separate side bowls so dairy-free guests can dig into every side safely.`,
      });
    }

    return cards;
  }, [dietary, dish, isAllHalal, vegAppetites, vegGuests, veganAppetites, veganGuests]);

  // Calculations: Drinks, Food, Ice & Costs
  const drinkingGuests = drunk.isAlcoholic ? Math.max(0, guests - dietary.halalNoPork) : 0;
  const totalDrinks = Math.ceil(guests * drunk.drinksPerHead);
  const alcoholicDrinks = Math.ceil(drinkingGuests * drunk.drinksPerHead);
  const iceKg = Math.max(2, Math.ceil((guests * (drunk.isAlcoholic ? 0.55 : 0.35)) / 0.5) * 0.5);

  const boozeQuantities = useMemo(() => {
    if (!drunk.isAlcoholic || drinkingGuests === 0) {
      return [
        `${Math.ceil(guests * 0.6)} bottles sparkling 0% fizz / elderflower pressé`,
        `${Math.ceil(guests * 0.5)} litres ${theme.cocktailMocktail} base + fresh garnishes`,
        `${Math.ceil(guests * 0.4)} × 1L sparkling & still water bottles`,
        `${iceKg} kg party ice bags (hosts ALWAYS run out—grab extra!)`,
      ];
    }

    const activeStreams =
      (drinkPrefs.wineFizz ? 1 : 0) +
      (drinkPrefs.cocktail ? 1 : 0) +
      (drinkPrefs.beerCider ? 1 : 0);
    const divisor = Math.max(1, activeStreams);
    const items: string[] = [];

    if (drinkPrefs.wineFizz) {
      const wineDrinks = Math.ceil((alcoholicDrinks / divisor) * 1.15);
      const wineBottles = Math.max(2, Math.ceil(wineDrinks / 5));
      const fizzBottles = Math.max(1, Math.ceil(drinkingGuests / 5));
      items.push(
        `${wineBottles} bottles wine (mix of red/white) + ${fizzBottles} bottles prosecco / champagne`
      );
    }
    if (drinkPrefs.cocktail) {
      const cocktailServings = Math.max(drinkingGuests, Math.ceil(alcoholicDrinks / divisor));
      const spiritBottles = Math.max(1, Math.ceil((cocktailServings * 50) / 700));
      items.push(
        `${spiritBottles} × 700ml bottle(s) spirit + mixers for "${theme.cocktailName}" (~${cocktailServings} serves)`
      );
    }
    if (drinkPrefs.beerCider) {
      const beerCount = Math.max(6, Math.ceil(alcoholicDrinks / divisor));
      items.push(`${beerCount} chilled beers, ciders or seltzers`);
    }
    if (drinkPrefs.mocktails || dietary.halalNoPork > 0) {
      const zeroProofLitres = Math.max(
        2,
        Math.ceil(guests * 0.35 + dietary.halalNoPork * 0.75)
      );
      items.push(
        `${zeroProofLitres} litres zero-proof "${theme.cocktailMocktail}" & sparkling water${dietary.halalNoPork > 0 ? ` (extra stocked for ${dietary.halalNoPork} non-alcoholic / Halal ${dietary.halalNoPork === 1 ? 'guest' : 'guests'})` : ''}`
      );
    }
    items.push(`${iceKg} kg party ice bags (essential for cocktails & chilling fizz)`);
    if (drunk.lateNightBuffer) {
      items.push(
        `🚨 Late-Night Hangover Buffer: ${Math.ceil(eatFor / 3)} sourdough loaves + cheddar${dietary.dairyFree > 0 || veganGuests > 0 ? ' (+ vegan cheese)' : ''}${dietary.glutenFree > 0 ? ' + 1 GF loaf' : ''} OR 2 emergency freezer pizzas`
      );
    }
    return items;
  }, [alcoholicDrinks, dietary.dairyFree, dietary.glutenFree, dietary.halalNoPork, drinkPrefs, drinkingGuests, drunk, eatFor, guests, iceKg, theme, veganGuests]);

  const foodShoppingList = useMemo(() => {
    const list: string[] = [];

    if (standardGuests > 0) {
      const mainKg = Math.max(0.4, (standardAppetites * dish.gramsPerEater) / 1000).toFixed(1);
      const mainLabel =
        isAllHalal && dish.halalSwap
          ? `${mainKg} kg ${dish.halalSwap} (sized for ${standardGuests} guests • ~${formatPortions(standardAppetites)} appetites)`
          : `${mainKg} kg ${dish.mainIngredientLabel} (sized for ${standardGuests} standard ${standardGuests === 1 ? 'guest' : 'guests'} • ~${formatPortions(standardAppetites)} appetites)`;
      list.push(mainLabel);
    }

    if (vegGuests > 0) {
      const vegKg = Math.max(0.3, (vegAppetites * 230) / 1000).toFixed(1);
      list.push(
        `🥬 Vegetarian Main (${vegGuests} ${vegGuests === 1 ? 'guest' : 'guests'} • ~${formatPortions(vegAppetites)} portions / ~${vegKg} kg): ${dish.veggieSwap}`
      );
    }

    if (veganGuests > 0) {
      const veganKg = Math.max(0.3, (veganAppetites * 230) / 1000).toFixed(1);
      list.push(
        `🌱 Vegan Main (${veganGuests} ${veganGuests === 1 ? 'guest' : 'guests'} • ~${formatPortions(veganAppetites)} portions / ~${veganKg} kg): ${dish.veganSwap}`
      );
    }

    if (dietary.halalNoPork > 0 && !isAllHalal && dish.halalSwap) {
      const halalPortions = formatPortions(dietary.halalNoPork * appetiteRatio);
      list.push(
        `🕌 Halal / No-Pork Swap (${dietary.halalNoPork} ${dietary.halalNoPork === 1 ? 'guest' : 'guests'} • ~${halalPortions} portions): ${dish.halalSwap}`
      );
    }

    if (dietary.glutenFree > 0) {
      list.push(
        `🌾 Gluten-Free Supplies (${dietary.glutenFree} ${dietary.glutenFree === 1 ? 'guest' : 'guests'}): ${dish.gfSwap}`
      );
    }

    if (dietary.dairyFree > 0) {
      list.push(
        `🥛 Dairy-Free Swaps (${dietary.dairyFree} ${dietary.dairyFree === 1 ? 'guest' : 'guests'}): ${dish.dfSwap}`
      );
    }

    if (dietary.nutAllergy > 0) {
      list.push(
        `🚨 Nut-Free Check (${dietary.nutAllergy} ${dietary.nutAllergy === 1 ? 'guest' : 'guests'}): ${dish.containsNuts && dish.nutFreeSwap ? dish.nutFreeSwap : 'Double-check zero tree nuts / peanuts in nibbles, stuffing & dessert!'}`
      );
    }

    dish.sides.forEach((s) => {
      list.push(`${s} — portions for ${eatFor}`);
    });

    list.push(
      `Dessert: ${dish.dessert} (${eatFor} portions${veganGuests > 0 || dietary.dairyFree > 0 ? ` + ${Math.max(veganGuests, dietary.dairyFree)} dairy-free/vegan dessert portions` : ''}${dietary.glutenFree > 0 ? ` + ${dietary.glutenFree} GF portions` : ''})`
    );
    list.push(
      `Welcome nibbles (olives, kettle crisps, dips${dietary.nutAllergy > 0 ? ' — strictly NO mixed nuts!' : ', spiced nuts'}) for arrival drinks`
    );

    return list;
  }, [appetiteRatio, dietary, dish, eatFor, isAllHalal, standardAppetites, standardGuests, vegAppetites, vegGuests, veganAppetites, veganGuests]);

  // Cost & Per-Head Split Calculation (slight bump when running multiple specialty allergen swaps)
  const specialtyAddonGbp =
    (dietary.glutenFree > 0 ? dietary.glutenFree * 1.5 : 0) +
    (dietary.dairyFree > 0 ? dietary.dairyFree * 1.0 : 0) +
    (veganGuests > 0 && standardGuests > 0 ? 4.5 : 0);

  const autoFoodCost = Math.round((eatFor * dish.baseCostPerEaterGbp + specialtyAddonGbp) * budgetMult * curr.mult);
  const autoBoozeCost = Math.round(
    (drinkingGuests * drunk.boozeCostPerHeadGbp + (guests - drinkingGuests) * 4.5) * budgetMult * curr.mult
  );
  const autoDecorCost = Math.round((budgetTier === 'budget' ? 12 : budgetTier === 'classic' ? 20 : 38) * curr.mult);
  const mysteryCost = getLiveTierPrice(mysteryTier.tierKey, currency);

  const foodCost = customFoodOverride !== '' && !isNaN(Number(customFoodOverride)) ? Math.max(0, Number(customFoodOverride)) : autoFoodCost;
  const boozeCost = customBoozeOverride !== '' && !isNaN(Number(customBoozeOverride)) ? Math.max(0, Number(customBoozeOverride)) : autoBoozeCost;
  const decorCost = customDecorOverride !== '' && !isNaN(Number(customDecorOverride)) ? Math.max(0, Number(customDecorOverride)) : autoDecorCost;

  const effectiveBoozeCost = guestsByob ? 0 : boozeCost;
  const totalPartyCost = foodCost + effectiveBoozeCost + decorCost + mysteryCost;
  const splittableTotal = hostCoversMystery
    ? foodCost + effectiveBoozeCost + decorCost
    : totalPartyCost;
  const perHeadCost = splittableTotal / Math.max(1, guests);
  const mysteryPerHead = mysteryCost / Math.max(1, guests);

  // Backward-Engineered Host Prep, Buffer, Oven & Mystery Timeline
  const timelineSteps = useMemo(() => {
    const doorsOpen = startMinutes;
    const mainsServed = theme.isNye ? doorsOpen + 65 : doorsOpen + 75;
    const hostGetReadyStart = doorsOpen - 35;
    const panicBufferStart = hostGetReadyStart - 45;

    const primaryDishTitle = isAllPlantBased
      ? veganGuests > 0 && vegGuests === 0
        ? dish.veganSwap
        : dish.veggieSwap
      : isAllHalal && dish.halalSwap
        ? dish.halalSwap
        : dish.name;

    const dietaryPrepNotes: string[] = [];
    if (vegGuests > 0 && !isAllPlantBased) dietaryPrepNotes.push(`separate veggie tray (${dish.veggieSwap}) for ${vegGuests}`);
    if (veganGuests > 0 && !(isAllPlantBased && vegGuests === 0)) dietaryPrepNotes.push(`separate vegan tray (${dish.veganSwap}) for ${veganGuests}`);
    if (dietary.glutenFree > 0) dietaryPrepNotes.push(`keep ${dietary.glutenFree} GF portion(s) on a clean labelled tray`);
    if (dietary.nutAllergy > 0) dietaryPrepNotes.push(`STRICT NUT-FREE check on all trays & utensils`);

    const steps: Array<{
      sortMin: number;
      timeLabel: string;
      phase: 'prep' | 'oven' | 'buffer' | 'party';
      emoji: string;
      title: string;
      detail: string;
    }> = [
      {
        sortMin: -1000,
        timeLabel: 'Day Before',
        phase: 'prep',
        emoji: '📱',
        title: `Generate ${theme.mysteryTitle} & Confirm Dietaries`,
        detail: `Create your custom Back Pocket Mystery (~20 mins), send 1-click digital character invites to all ${guests} guests, chill drinks overnight${hasAnyDietary ? `, and double-check labels for your ${activeDietarySummaryPills.map((p) => `${p.count} ${p.shortLabel}`).join(', ')} guest(s)` : ''}.`,
      },
      {
        sortMin: panicBufferStart - 75,
        timeLabel: formatClock(panicBufferStart - 75),
        phase: 'prep',
        emoji: '🕯️',
        title: 'Set the Scene, Table & Sound Check',
        detail: `Set candles & place cards, print/write your 6-digit Game PIN card, pair your Bluetooth speaker for Inspector audio clues, and queue "${theme.playlistVibe}".`,
      },
    ];

    if (dish.cookMins > 0) {
      const ovenInMin = mainsServed - dish.cookMins - dish.restMins;
      const sidesInMin = mainsServed - 45;
      const outToRestMin = mainsServed - dish.restMins;

      steps.push({
        sortMin: ovenInMin,
        timeLabel: formatClock(ovenInMin),
        phase: 'oven',
        emoji: '🔥',
        title: `Start Main: ${primaryDishTitle} (${dish.ovenTemp})`,
        detail: `${dish.prepNote}.${dietaryPrepNotes.length > 0 ? ` Dietary prep: ${dietaryPrepNotes.join('; ')}.` : ''}`,
      });

      if (dish.cookMins >= 60) {
        steps.push({
          sortMin: sidesInMin,
          timeLabel: formatClock(sidesInMin),
          phase: 'oven',
          emoji: '🥔',
          title: 'Sides Go In & Welcome Pitcher Prepped',
          detail: `Pop ${dish.sides[0]} in the oven${dietary.dairyFree > 0 || veganGuests > 0 ? ' (use olive oil so DF/Vegan guests can eat freely!)' : ''}, mix a welcome batch of ${drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail}, and plate arrival nibbles.`,
        });
      }

      if (dish.restMins >= 15) {
        steps.push({
          sortMin: outToRestMin,
          timeLabel: formatClock(outToRestMin),
          phase: 'oven',
          emoji: '♨️',
          title: `Take ${primaryDishTitle} Out to Rest`,
          detail: `Tent loosely with foil for ${dish.restMins} mins so it stays juicy while you welcome guests—zero oven stress!`,
        });
      }
    } else {
      steps.push({
        sortMin: panicBufferStart - 30,
        timeLabel: formatClock(panicBufferStart - 30),
        phase: 'prep',
        emoji: '🥂',
        title: 'Unbox Platters, Label Dietaries & Chill Bar',
        detail: `Plate nibbles, add cute toothpicks/labels for ${hasAnyDietary ? activeDietarySummaryPills.map((p) => `${p.count} ${p.shortLabel}`).join(', ') : 'each platter'}, fill ice buckets (${iceKg} kg ice), and confirm any delivery ETAs.`,
      });
    }

    steps.push({
      sortMin: panicBufferStart,
      timeLabel: `${formatClock(panicBufferStart)} – ${formatClock(hostGetReadyStart)}`,
      phase: 'buffer',
      emoji: '🛑',
      title: 'Panic-Proof Buffer & Unexpected Errands (45 Mins)',
      detail:
        'Built-in breathing room! Forgot ice, lemons, candles, or a corkscrew? This 45-min cushion covers emergency supermarket dashes, kitchen tidy-up, or running late without derailing dinner.',
    });

    steps.push({
      sortMin: hostGetReadyStart,
      timeLabel: `${formatClock(hostGetReadyStart)} – ${formatClock(doorsOpen)}`,
      phase: 'buffer',
      emoji: '💄',
      title: 'Host Shower, Costume & Pour Yourself a Drink (35 Mins)',
      detail:
        'NO NEW COOKING ALLOWED. Get dressed in your suspect costume, dim the lights, light the candles, and pour yourself a welcome drink before the doorbell rings.',
    });

    const round1Start = doorsOpen + 30;
    const round2Start = mainsServed + 45;
    const finalVoteStart = theme.isNye ? 23 * 60 + 20 : round2Start + 50;
    const revealTime = theme.isNye ? 23 * 60 + 45 : finalVoteStart + 25;

    steps.push(
      {
        sortMin: doorsOpen,
        timeLabel: formatClock(doorsOpen),
        phase: 'party',
        emoji: '🚪',
        title: 'Doors Open — Welcome Drinks & 6-Digit PIN Join',
        detail: `Serve ${drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail}${dietary.halalNoPork > 0 && drunk.isAlcoholic ? ` + 0% ${theme.cocktailMocktail}` : ''} & nibbles. Guests scan the QR / enter the 6-digit Game PIN on their phones to view custom portraits & dossiers.`,
      },
      {
        sortMin: round1Start,
        timeLabel: formatClock(round1Start),
        phase: 'party',
        emoji: '🔍',
        title: 'Round 1 Begins — Opening Scandal & Alibis',
        detail: 'Play the voice-acted Inspector briefing on your speaker. Guests mingle, interrogate suspects, and compare early alibis.',
      },
      {
        sortMin: mainsServed,
        timeLabel: formatClock(mainsServed),
        phase: 'party',
        emoji: '🍽️',
        title: `Serve Mains: ${primaryDishTitle}`,
        detail: `Bring out ${primaryDishTitle}${vegGuests > 0 && !isAllPlantBased ? ` + ${dish.veggieSwap} (${vegGuests} veg)` : ''}${veganGuests > 0 && !(isAllPlantBased && vegGuests === 0) ? ` + ${dish.veganSwap} (${veganGuests} vegan)` : ''} with ${dish.sides.join(', ')}. Let theories fly across the table!`,
      },
      {
        sortMin: round2Start,
        timeLabel: formatClock(round2Start),
        phase: 'party',
        emoji: '📸',
        title: 'Round 2 Twist — CCTV Stills & Leaked Group Chats',
        detail: 'Top up glasses and unlock Round 2 evidence on everyone’s phones. Watch who suddenly starts sweating.',
      },
      {
        sortMin: finalVoteStart,
        timeLabel: formatClock(finalVoteStart),
        phase: 'party',
        emoji: '🍰',
        title: `Dessert (${dish.dessert}) + Final Wiretap & Accusation Vote`,
        detail: 'Drop the decisive final round audio wiretap, serve dessert, and lock in everyone’s killer votes live on their phones.',
      },
      {
        sortMin: revealTime,
        timeLabel: formatClock(revealTime),
        phase: 'party',
        emoji: theme.isNye ? '🎆' : '🔪',
        title: theme.isNye
          ? '11:45 PM Big Killer Reveal → Midnight Champagne Toast!'
          : 'The Big Killer Reveal & Detective Awards!',
        detail: theme.isNye
          ? 'Unmask the murderer (even the host stayed spoiler-free!), crown Best Detective, and pop the champagne right on midnight!'
          : 'Unmask the murderer (even the host stayed spoiler-free!) and crown Best Detective & Best Costume.',
      }
    );

    if (drunk.lateNightBuffer) {
      steps.push({
        sortMin: revealTime + 25,
        timeLabel: formatClock(revealTime + 25),
        phase: 'party',
        emoji: '🧀',
        title: 'Emergency Late-Night Carbs Drop',
        detail:
          'You picked Messy/Menace mode—whack out the cheesy toasties or emergency freezer pizzas so nobody wakes up regretting Round 3.',
      });
    }

    return steps.sort((a, b) => a.sortMin - b.sortMin);
  }, [activeDietarySummaryPills, dietary, dish, drunk, guests, hasAnyDietary, iceKg, isAllHalal, isAllPlantBased, startMinutes, theme, vegGuests, veganGuests]);

  const primaryMenuLabel = isAllPlantBased
    ? veganGuests > 0 && vegGuests === 0
      ? dish.veganSwap
      : dish.veggieSwap
    : isAllHalal && dish.halalSwap
      ? dish.halalSwap
      : dish.name;

  const paybackMessage = useMemo(() => {
    const dietaryLine = hasAnyDietary
      ? `\n🥗 Dietaries covered: ${activeDietarySummaryPills.map((p) => `${p.count} ${p.label}`).join(', ')}`
      : '';
    const drinkLabel = guestsByob
      ? `BYOB your favourite bottle! (Plus welcome ${drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail})`
      : drunk.isAlcoholic
        ? theme.cocktailName
        : theme.cocktailMocktail;
    const includedItems = guestsByob
      ? hostCoversMystery
        ? 'food & decor (BYOB + I’ve covered the murder mystery pack!)'
        : 'food, decor & the custom murder mystery pack (BYOB your favourite drinks!)'
      : hostCoversMystery
        ? 'food, drinks & decor (I’ve covered the murder mystery pack!)'
        : 'food, drinks, decor & the custom murder mystery pack';

    return `Hey squad! ${theme.emoji}🔪 Here’s the game plan for our ${theme.label} murder mystery night:\n\n🍽️ Menu: ${primaryMenuLabel}${dietaryLine}\n🥂 Drinks: ${drinkLabel}\n⏰ Arrive at: ${formatClock(startMinutes)}\n💷 Cost Split: ${curr.symbol}${perHeadCost.toFixed(2)} each for ${includedItems} — ${curr.payApps} whenever you can!\n\nPlanned with Back Pocket Mysteries: https://backpocketmysteries.com/${locale}/tools/party-timeline-calculator`;
  }, [activeDietarySummaryPills, curr, drunk, guestsByob, hasAnyDietary, hostCoversMystery, locale, perHeadCost, primaryMenuLabel, startMinutes, theme]);

  // 1-Click Hand-Off URL into the Free Party Invitation Studio
  const inviteStudioHref = useMemo(() => {
    const presetMap: Record<ThemeId, { preset: string; style: string; dress: string }> = {
      'christmas-nightmare': { preset: 'christmas-nightmare', style: 'manor-supper', dress: 'Velvet, Black Tie & Gold' },
      'love-on-the-rocks': { preset: 'cocktail-film', style: 'evidence-film', dress: 'Villa Glam & Cocktail Chic' },
      'nye-countdown': { preset: 'nye-gala', style: 'swiss-noir', dress: 'Black, Pink & Sequins' },
      'office-xmas-sfw': { preset: 'suspect-pass', style: 'suspect-ticket', dress: 'Festive Smart-Casual' },
      'cozy-cabin-friendsmas': { preset: 'tabloid-mystery', style: 'gazette-tabloid', dress: 'Cosy Alpine Knits & Velvet' },
    };
    const cfg = presetMap[theme.id];
    const drinkShort = drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail;
    const foodLine = guestsByob
      ? `${primaryMenuLabel} • BYOB Drinks`
      : `${primaryMenuLabel} & ${drinkShort}`;
    const noteLine = hasAnyDietary
      ? `Dietaries covered (${activeDietarySummaryPills.map((p) => p.shortLabel).join(', ')}) • Charged phone required`
      : 'Charged phone required for live clues & voting';

    const params = new URLSearchParams({
      from: 'calculator',
      preset: cfg.preset,
      style: cfg.style,
      title: theme.label,
      subtitle: `${primaryMenuLabel} & dark secrets`,
      time: `${formatClock(startMinutes)} till late`,
      food: foodLine.slice(0, 88),
      dress: cfg.dress,
      note: noteLine.slice(0, 96),
      ...(theme.isNye ? { date: '2026-12-31' } : {}),
    });
    return `/${locale}/tools/party-invitation-generator?${params.toString()}`;
  }, [activeDietarySummaryPills, drunk, guestsByob, hasAnyDietary, locale, primaryMenuLabel, startMinutes, theme]);

  // Shopping list trolley progress
  const totalShoppingCount =
    foodShoppingList.length + boozeQuantities.length + theme.decorChecklist.length;
  const checkedShoppingCount = useMemo(() => {
    const keys = [
      ...foodShoppingList.map((i) => `food:${i}`),
      ...boozeQuantities.map((i) => `booze:${i}`),
      ...theme.decorChecklist.map((i) => `decor:${i}`),
    ];
    return keys.filter((k) => checkedItems[k]).length;
  }, [boozeQuantities, checkedItems, foodShoppingList, theme.decorChecklist]);

  const handleCopyPlanLink = async () => {
    const params = new URLSearchParams({
      t: themeId,
      s: diningStyle,
      d: String(dishIdx % availableDishes.length),
      g: String(guests),
      e: String(eatFor),
      b: String(drunkLevel),
      m: String(startMinutes),
      c: currency,
      bt: budgetTier,
      diet: [
        dietary.vegetarian,
        dietary.vegan,
        dietary.glutenFree,
        dietary.dairyFree,
        dietary.nutAllergy,
        dietary.halalNoPork,
      ].join(','),
    });
    if (guestsByob) params.set('byob', '1');
    if (hostCoversMystery) params.set('hm', '1');

    const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    try {
      window.history.replaceState(null, '', `?${params.toString()}`);
      await navigator.clipboard.writeText(shareUrl);
      setCopiedPlanLink(true);
      setTimeout(() => setCopiedPlanLink(false), 2600);
    } catch {
      // ignore
    }
  };

  const handleCopyShoppingList = async () => {
    const fmt = (prefix: string, items: string[]) =>
      items.map((item) => `${checkedItems[`${prefix}:${item}`] ? '[x]' : '[ ]'} ${item}`).join('\n');

    const text = [
      `${theme.emoji} ${theme.label.toUpperCase()} — SHOPPING LIST (${guests} Guests • Eating like ${eatFor})`,
      `Menu: ${primaryMenuLabel}`,
      hasAnyDietary ? `Dietaries: ${activeDietarySummaryPills.map((p) => `${p.count} ${p.label}`).join(', ')}` : '',
      '',
      '🍽️ FOOD & DIETARY TRAYS',
      fmt('food', foodShoppingList),
      '',
      `🥂 DRINKS, MIXERS & ICE (${guestsByob ? 'BYOB MODE' : drunk.label})`,
      fmt('booze', boozeQuantities),
      '',
      '🕯️ DECOR & VIBE SETUP',
      fmt('decor', theme.decorChecklist),
      '',
      `Planned on Back Pocket Mysteries (${curr.symbol}${perHeadCost.toFixed(2)}/head)`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedShopping(true);
      setTimeout(() => setCopiedShopping(false), 2600);
    } catch {
      // ignore
    }
  };

  const handleDownloadOvenAlarmsIcs = () => {
    // Pick next upcoming Saturday (or Dec 31 for NYE)
    const now = new Date();
    const target = theme.isNye
      ? new Date(now.getFullYear(), 11, 31)
      : (() => {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const daysUntilSat = (6 - d.getDay() + 7) % 7 || 7;
          d.setDate(d.getDate() + daysUntilSat);
          return d;
        })();

    const pad = (n: number) => String(n).padStart(2, '0');
    const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');

    const toIcsDate = (baseDate: Date, minsFromMidnight: number) => {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
      const dayOffset = Math.floor(minsFromMidnight / (24 * 60));
      const rem = ((minsFromMidnight % (24 * 60)) + 24 * 60) % (24 * 60);
      d.setDate(d.getDate() + dayOffset);
      const hh = Math.floor(rem / 60);
      const mm = rem % 60;
      return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(hh)}${pad(mm)}00`;
    };

    const timedSteps = timelineSteps.filter((s) => s.sortMin >= 0);
    const events = timedSteps.map((step, i) => {
      const durationMins = step.phase === 'buffer' ? 35 : 20;
      return [
        'BEGIN:VEVENT',
        `UID:bpm-host-${theme.id}-${i}-${Date.now()}@backpocketmysteries.com`,
        `DTSTART:${toIcsDate(target, step.sortMin)}`,
        `DTEND:${toIcsDate(target, step.sortMin + durationMins)}`,
        `SUMMARY:${esc(`${step.emoji} ${step.title}`)}`,
        `DESCRIPTION:${esc(step.detail)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT5M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${esc(`In 5 mins: ${step.title}`)}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Back Pocket Mysteries//Party Host Timeline Alarms//EN',
      `X-WR-CALNAME:${esc(`${theme.label} Host Alarms`)}`,
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `back-pocket-host-alarms-${theme.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPayback = async () => {
    try {
      await navigator.clipboard.writeText(paybackMessage);
      setCopiedSplit(true);
      setTimeout(() => setCopiedSplit(false), 2600);
    } catch {
      // ignore
    }
  };

  const handleWhatsAppPayback = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(paybackMessage)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleSendEmailPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    setLeadSubmitting(true);
    setLeadError('');

    const timelineHtml = timelineSteps
      .map(
        (s) =>
          `<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:800;color:#fe04c6;white-space:nowrap;vertical-align:top;font-size:12px;">${s.timeLabel}</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#1e191c;"><strong>${s.emoji} ${s.title}</strong><br/><span style="color:#475569;font-size:12px;">${s.detail}</span></td></tr>`
      )
      .join('');

    const shoppingHtml = [...foodShoppingList, ...boozeQuantities]
      .map((item) => `<li style="margin-bottom:5px;">${item}</li>`)
      .join('');

    const dietaryHtml = hasAnyDietary
      ? `<p style="margin:0 0 14px 0;color:#047857;font-size:13px;font-weight:700;">🥗 Dietaries Planned: ${activeDietarySummaryPills.map((p) => `${p.count} ${p.label}`).join(' • ')}</p>`
      : '';

    const summaryHtml = `
      <p style="margin:0 0 10px 0;color:#334155;font-size:14px;line-height:1.6;">
        Here is your custom <strong>${theme.label}</strong> host run-sheet for <strong>${guests} guests</strong> (eating like <strong>${eatFor}</strong> • <strong>${drunk.label}</strong> • Menu: <strong>${primaryMenuLabel}</strong>${guestsByob ? ' • Guests BYOB' : ''}).
      </p>
      ${dietaryHtml}
      <div style="background:#141115;color:#ffffff;border-radius:12px;padding:16px 20px;margin-bottom:18px;">
        <p style="margin:0 0 4px 0;color:#fe04c6;font-size:10px;font-weight:800;letter-spacing:1.8px;text-transform:uppercase;">COST SPLIT SUMMARY</p>
        <p style="margin:0;font-size:22px;font-weight:900;">${curr.symbol}${perHeadCost.toFixed(2)} per person <span style="font-size:13px;font-weight:600;color:#a1a1aa;">(Total: ${curr.symbol}${totalPartyCost.toFixed(0)} • Food ${curr.symbol}${foodCost} + ${guestsByob ? 'Drinks BYOB' : `Drinks ${curr.symbol}${boozeCost}`} + Decor ${curr.symbol}${decorCost} + Mystery ${curr.symbol}${mysteryCost})</span></p>
      </div>
      <h3 style="margin:0 0 8px 0;font-size:14px;font-weight:900;text-transform:uppercase;color:#1e191c;">⏰ Oven, Buffer &amp; Party Timeline</h3>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:18px;">${timelineHtml}</table>
      <h3 style="margin:0 0 8px 0;font-size:14px;font-weight:900;text-transform:uppercase;color:#1e191c;">🛒 Shopping List</h3>
      <ul style="margin:0 0 18px 18px;padding:0;color:#334155;font-size:13px;line-height:1.5;">${shoppingHtml}</ul>
    `;

    const res = await sendFreeToolPlanEmailAction({
      email: leadEmail,
      firstName: leadName,
      toolSource: 'tool_party_calculator',
      subject: `${theme.emoji} Your ${theme.label} Host Timeline, Oven Plan & Shopping List (${guests} Guests)`,
      kicker: `FREE HOST RUN-SHEET • ${theme.label.toUpperCase()}`,
      headline: `Your Panic-Proof ${theme.label} Party Plan!`,
      summaryHtml,
      ctaText: `Launch ${theme.mysteryTitle} (${curr.symbol}${mysteryCost} One-Time Pack) →`,
      ctaUrl: `https://backpocketmysteries.com/${locale}/themes/${theme.mysterySlug}?utm_source=tool_party_calculator&utm_medium=email`,
    });

    setLeadSubmitting(false);
    if (!res.success) {
      setLeadError(res.error || 'Could not send email. Please try again.');
    } else {
      setLeadSent(true);
    }
  };

  const toggleCheck = (key: string) =>
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-8">
      {/* ===================================================================== */}
      {/* INTERACTIVE CONTROL DECK                                              */}
      {/* ===================================================================== */}
      <div className="bg-[#120914] text-white rounded-[2rem] border-2 border-white/15 p-5 sm:p-8 shadow-2xl space-y-6 print:hidden">
        {/* Top Row: Currency + Theme Selector */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-[11px] font-black uppercase tracking-[0.2em] text-brand-pink">
              1. Pick Your Mystery Theme &amp; Party Vibe
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPlanLink}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-brand-pink text-white text-[10px] font-black uppercase tracking-wider border border-white/15 hover:border-brand-pink transition-all cursor-pointer"
              >
                {copiedPlanLink ? '✓ Plan Link Copied!' : '🔗 Copy Plan Link'}
              </button>
              <div className="flex items-center gap-1 bg-white/10 rounded-full p-1">
                {(['GBP', 'USD', 'AUD', 'EUR'] as CurrencyKey[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCurrency(c);
                      setCustomFoodOverride('');
                      setCustomBoozeOverride('');
                      setCustomDecorOverride('');
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase transition-all cursor-pointer ${
                      currency === c
                        ? 'bg-brand-pink text-white'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {CURRENCY_META[c].symbol} {c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {PARTY_THEMES.map((t) => {
              const active = t.id === themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTheme(t.id)}
                  className={`p-3.5 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-pink/20 border-brand-pink shadow-[0_0_25px_rgba(254,4,198,0.28)]'
                      : 'bg-white/5 border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="text-2xl mb-1">{t.emoji}</div>
                  <p className="text-xs font-black uppercase tracking-tight text-white leading-tight">
                    {t.label}
                  </p>
                  <p className="text-[10px] text-white/60 font-medium mt-1 line-clamp-2">
                    {t.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Guests vs "Typically We Eat For" + Food Effort & Start Time */}
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Appetite Multiplier Card */}
          <div className="lg:col-span-6 bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink">
                2. Headcount vs. Real Appetite
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${appetite.color}`}
              >
                {appetite.emoji} {appetite.label}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-black/40 rounded-xl p-3.5 border border-white/10">
                <p className="text-[11px] font-bold text-white/70 mb-2">
                  People coming to the party:
                </p>
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleGuestsChange(guests - 1)}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-brand-pink text-white font-black text-lg cursor-pointer"
                  >
                    −
                  </button>
                  <span className="text-3xl font-black text-white">{guests}</span>
                  <button
                    type="button"
                    onClick={() => handleGuestsChange(guests + 1)}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-brand-pink text-white font-black text-lg cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="bg-black/40 rounded-xl p-3.5 border border-brand-pink/40">
                <p className="text-[11px] font-bold text-amber-300 mb-2">
                  ...but typically we eat for:
                </p>
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setEatFor((v) => Math.max(4, v - 1))}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-brand-pink text-white font-black text-lg cursor-pointer"
                  >
                    −
                  </button>
                  <span className="text-3xl font-black text-brand-pink">{eatFor}</span>
                  <button
                    type="button"
                    onClick={() => setEatFor((v) => Math.min(36, v + 1))}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-brand-pink text-white font-black text-lg cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-white/60 font-medium">
              💡 Food portions &amp; oven quantities scale to <strong className="text-white">{eatFor}</strong>, while drinks &amp; per-person cost split divide across <strong className="text-white">{guests}</strong> guests.
            </p>
          </div>

          {/* Food Effort & Start Time */}
          <div className="lg:col-span-6 bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink block">
              3. Food Effort &amp; Arrival Time
            </span>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'sit-down' as const, emoji: '🍖', label: 'Oven Feast', sub: '3 showstoppers' },
                { id: 'grazing' as const, emoji: '🧀', label: 'Grazing Board', sub: '3 chic spreads' },
                { id: 'lazy-host' as const, emoji: '🍕', label: 'Lazy / One-Pot', sub: '3 low-effort hits' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDiningStyle(opt.id);
                    setDishIdx(0);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                    diningStyle === opt.id
                      ? 'bg-brand-pink text-white border-brand-pink font-black shadow-lg shadow-brand-pink/25'
                      : 'bg-black/30 text-white/75 border-white/10 hover:border-white/30 font-bold'
                  }`}
                >
                  <span className="block text-lg">{opt.emoji}</span>
                  <span className="text-[11px] uppercase tracking-wider block">{opt.label}</span>
                  <span className={`text-[9px] font-medium block mt-0.5 ${diningStyle === opt.id ? 'text-white/90' : 'text-white/45'}`}>
                    {opt.sub}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-white/60 mb-1.5">
                  🚪 Guests Arrive At
                </label>
                <ThemedSelect
                  value={startMinutes}
                  onChange={(val) => setStartMinutes(Number(val))}
                  variant="dark"
                  ariaLabel="Guests Arrive At"
                  options={[
                    17 * 60,
                    17 * 60 + 30,
                    18 * 60,
                    18 * 60 + 30,
                    19 * 60,
                    19 * 60 + 30,
                    20 * 60,
                    20 * 60 + 30,
                    21 * 60,
                  ].map((m) => ({ value: m, label: formatClock(m) }))}
                />
              </div>

              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white/70 font-medium leading-snug">
                🍽️ Below, pick from <strong className="text-white">3 tailored {theme.label} menus</strong> — timings, trays &amp; budget update live!
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Comprehensive Guest-by-Guest Dietary Breakdown */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink block">
                4. Guest Dietary &amp; Allergy Breakdown (Headcount)
              </span>
              <p className="text-[11px] text-white/60 font-medium mt-0.5">
                Tell us how many of your {guests} guests need each option — we&apos;ll scale separate trays, swaps, allergen alerts &amp; portions automatically.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-black/45 border border-white/15 text-[10px] font-black uppercase tracking-wider text-white/80">
                {standardGuests} Standard
                {activeDietarySummaryPills.length > 0
                  ? ` • ${activeDietarySummaryPills.map((p) => `${p.count} ${p.shortLabel}`).join(' • ')}`
                  : ' • No Restrictions'}
              </span>
              {hasAnyDietary && (
                <button
                  type="button"
                  onClick={() => setDietary(EMPTY_DIETARY)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase tracking-wider text-white/75 cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {DIETARY_OPTIONS.map((opt) => {
              const count = dietary[opt.key];
              const active = count > 0;
              const maxAllowed =
                opt.key === 'vegetarian'
                  ? Math.max(0, guests - dietary.vegan)
                  : opt.key === 'vegan'
                    ? Math.max(0, guests - dietary.vegetarian)
                    : guests;
              const isAlert = opt.key === 'nutAllergy' && active;

              return (
                <div
                  key={opt.key}
                  className={`rounded-xl p-3 border transition-all flex flex-col justify-between gap-2.5 ${
                    isAlert
                      ? 'bg-rose-500/20 border-rose-400/70 shadow-[0_0_18px_rgba(244,63,94,0.2)]'
                      : active
                        ? 'bg-brand-pink/15 border-brand-pink/60'
                        : 'bg-black/35 border-white/10'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-base">{opt.emoji}</span>
                      {active && (
                        <span
                          className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                            isAlert ? 'bg-rose-500 text-white' : 'bg-brand-pink text-white'
                          }`}
                        >
                          {count}/{guests}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-black text-white leading-tight mt-1">
                      {opt.label}
                    </p>
                    <p className="text-[9px] text-white/50 font-medium leading-tight mt-0.5">
                      {opt.hint}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 bg-black/45 rounded-lg p-1 border border-white/10">
                    <button
                      type="button"
                      disabled={count <= 0}
                      onClick={() => updateDietaryCount(opt.key, -1)}
                      aria-label={`Decrease ${opt.label} guests`}
                      className="w-7 h-7 rounded-md bg-white/10 hover:bg-brand-pink disabled:opacity-25 disabled:hover:bg-white/10 text-white font-black text-sm cursor-pointer transition-colors"
                    >
                      −
                    </button>
                    <span className={`text-sm font-black ${active ? 'text-white' : 'text-white/40'}`}>
                      {count}
                    </span>
                    <button
                      type="button"
                      disabled={count >= maxAllowed}
                      onClick={() => updateDietaryCount(opt.key, 1)}
                      aria-label={`Increase ${opt.label} guests`}
                      className="w-7 h-7 rounded-md bg-white/10 hover:bg-brand-pink disabled:opacity-25 disabled:hover:bg-white/10 text-white font-black text-sm cursor-pointer transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Row 4: "How Drunk Do Y'all Wanna Get?" Booze Dial */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink">
              5. How Drunk Do Y&apos;all Wanna Get? 🍸
            </span>
            <span className="text-xs font-bold text-white/70">
              {drunk.emoji} {drunk.label} — {drunk.sub}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DRUNK_LEVELS.map((lvl) => {
              const active = lvl.level === drunkLevel;
              return (
                <button
                  key={lvl.level}
                  type="button"
                  onClick={() => setDrunkLevel(lvl.level)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-pink text-white border-brand-pink shadow-lg'
                      : 'bg-black/35 text-white/75 border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="text-xl">{lvl.emoji}</div>
                  <p className="text-[11px] font-black uppercase tracking-tight mt-1">
                    {lvl.label}
                  </p>
                  <p className={`text-[10px] mt-0.5 ${active ? 'text-white/90' : 'text-white/50'}`}>
                    {lvl.isAlcoholic ? `~${Math.round(lvl.drinksPerHead)} drinks/head` : '0% booze'}
                  </p>
                </button>
              );
            })}
          </div>

          {drunk.isAlcoholic && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-white/50 mr-1">
                We&apos;re drinking:
              </span>
              {[
                { key: 'wineFizz' as const, label: '🍷 Wine & Prosecco' },
                { key: 'cocktail' as const, label: `🍸 ${theme.cocktailName}` },
                { key: 'beerCider' as const, label: '🍺 Beer / Cider' },
                { key: 'mocktails' as const, label: '🧃 Non-Alcoholic Options' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() =>
                    setDrinkPrefs((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                  }
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                    drinkPrefs[opt.key]
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-white/5 border-white/10 text-white/45'
                  }`}
                >
                  {drinkPrefs[opt.key] ? '✓ ' : '+ '}
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* LIVE OUTPUT DASHBOARD: 3 MENU OPTIONS + TIMELINE + COST + SHOPPING    */}
      {/* ===================================================================== */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 7 COLUMNS: 3 Curated Menu Picker + Dietary Plan + Buffer Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* 3-Option Theme Menu Picker + Active Dish Details */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-pink/10 text-brand-pink text-[10px] font-black uppercase tracking-widest">
                  {theme.emoji} 3 Matched Menu Ideas • {theme.label}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-brand-dark uppercase tracking-tight mt-2 leading-tight">
                  Pick Your Favourite Main Menu
                </h2>
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                Tap an option to update oven times &amp; budget
              </span>
            </div>

            {/* 3 Clickable Menu Option Cards */}
            <div className="grid sm:grid-cols-3 gap-3 print:hidden">
              {availableDishes.map((optDish, idx) => {
                const isSelected = idx === dishIdx % availableDishes.length;
                const estHead = Math.round(optDish.baseCostPerEaterGbp * budgetMult * curr.mult);
                return (
                  <button
                    key={optDish.id}
                    type="button"
                    onClick={() => {
                      setDishIdx(idx);
                      setCustomFoodOverride('');
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-[#120914] text-white border-brand-pink shadow-lg shadow-brand-pink/15'
                        : 'bg-slate-50/80 text-brand-dark border-slate-200/80 hover:border-brand-pink/50 hover:bg-white'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            isSelected
                              ? 'bg-brand-pink text-white'
                              : 'bg-white text-brand-pink border border-brand-pink/20'
                          }`}
                        >
                          Option {idx + 1} · {optDish.badge}
                        </span>
                        {isSelected && <span className="text-xs font-black text-brand-pink">✓</span>}
                      </div>
                      <p className="text-xs font-black leading-snug">
                        {optDish.name}
                      </p>
                    </div>
                    <div
                      className={`flex items-center justify-between text-[10px] font-bold pt-2 border-t ${
                        isSelected ? 'border-white/15 text-white/75' : 'border-slate-200 text-slate-500'
                      }`}
                    >
                      <span>{optDish.cookMins > 0 ? `🔥 ${optDish.cookMins}m cook` : '✨ Zero oven'}</span>
                      <span>
                        ~{curr.symbol}
                        {estHead}/eater
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Main Dish Breakdown */}
            <div className="pt-2 border-t border-slate-100 space-y-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Selected Centrepiece {isAllPlantBased ? '(100% Plant-Based Mode)' : isAllHalal ? '(Halal / Pork-Free Mode)' : ''}
                </p>
                <h3 className="text-2xl font-black text-brand-dark uppercase tracking-tight mt-0.5 leading-tight">
                  {isAllPlantBased
                    ? veganGuests > 0 && vegGuests === 0
                      ? dish.veganSwap
                      : dish.veggieSwap
                    : isAllHalal && dish.halalSwap
                      ? dish.halalSwap
                      : dish.name}
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  {dish.ovenTemp} {dish.cookMins > 0 ? `• ${dish.cookMins} mins cook` : ''}
                  {dish.restMins > 0 ? ` • ${dish.restMins} mins rest` : ''} • {dish.prepNote}
                </p>
              </div>

              {/* Comprehensive Dietary Accommodation Cards */}
              {dietaryPlanCards.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-brand-pink">
                    🥗 Tailored Dietary &amp; Allergy Plan ({activeDietarySummaryPills.map((p) => `${p.count} ${p.shortLabel}`).join(' • ')})
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {dietaryPlanCards.map((card) => {
                      const toneCls =
                        card.tone === 'rose'
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : card.tone === 'emerald'
                            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                            : card.tone === 'amber'
                              ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                              : card.tone === 'violet'
                                ? 'bg-violet-50/80 border-violet-200 text-violet-950'
                                : 'bg-sky-50/80 border-sky-200 text-sky-950';
                      const badgeCls =
                        card.tone === 'rose'
                          ? 'text-rose-700'
                          : card.tone === 'emerald'
                            ? 'text-emerald-700'
                            : card.tone === 'amber'
                              ? 'text-amber-800'
                              : card.tone === 'violet'
                                ? 'text-violet-700'
                                : 'text-sky-700';

                      return (
                        <div key={card.id} className={`p-3.5 rounded-2xl border space-y-1 ${toneCls}`}>
                          <p className={`text-[9px] font-black uppercase tracking-widest ${badgeCls}`}>
                            {card.emoji} {card.badge}
                          </p>
                          <p className="text-xs font-black leading-snug">{card.title}</p>
                          <p className="text-[11px] opacity-80 font-medium leading-relaxed">
                            {card.detail}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3 pt-1">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Sides
                  </p>
                  <p className="text-xs font-bold text-slate-800 mt-1 leading-relaxed">
                    {dish.sides.join(' • ')}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Dessert
                  </p>
                  <p className="text-xs font-bold text-slate-800 mt-1 leading-relaxed">
                    {dish.dessert}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-pink-50/70 border border-pink-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-brand-pink">
                    Signature Drink
                  </p>
                  <p className="text-xs font-black text-brand-dark mt-1 leading-snug">
                    {drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail}
                  </p>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                    {theme.cocktailIngredients}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Panic-Proof Host Prep, Oven & Mystery Timeline */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                  Includes 45-Min Errand Buffer + 35-Min Host Get-Ready Window
                </span>
                <h3 className="text-2xl font-black text-brand-dark uppercase tracking-tight mt-0.5">
                  ⏰ Your Panic-Proof Host Timeline
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleDownloadOvenAlarmsIcs}
                  className="px-3.5 py-2 rounded-xl bg-brand-pink hover:bg-brand-dark text-white text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                >
                  🔔 Phone Alarms (.ics)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-brand-dark hover:text-white text-slate-700 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer"
                >
                  🖨️ Print Fridge Copy
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {timelineSteps.map((step, idx) => {
                const badgeStyle =
                  step.phase === 'buffer'
                    ? 'bg-emerald-50 border-emerald-300'
                    : step.phase === 'oven'
                    ? 'bg-amber-50/80 border-amber-200'
                    : step.phase === 'party'
                    ? 'bg-pink-50/50 border-pink-200/70'
                    : 'bg-slate-50 border-slate-200/80';

                const timeStyle =
                  step.phase === 'buffer'
                    ? 'bg-emerald-600 text-white'
                    : step.phase === 'oven'
                    ? 'bg-amber-600 text-white'
                    : step.phase === 'party'
                    ? 'bg-brand-pink text-white'
                    : 'bg-brand-dark text-white';

                return (
                  <div
                    key={`${step.title}-${idx}`}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-start gap-3 ${badgeStyle}`}
                  >
                    <span
                      className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider shrink-0 self-start ${timeStyle}`}
                    >
                      {step.timeLabel}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-brand-dark leading-snug">
                        {step.emoji} {step.title}
                      </p>
                      <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                        {step.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT 5 COLUMNS: Cost & Per-Head Payback Splitter + Checkable Shopping List + Lead Magnet */}
        <div className="lg:col-span-5 space-y-6">
          {/* TOTAL COST & PER-HEAD PAYBACK CALCULATOR */}
          <div className="bg-brand-dark text-white rounded-3xl p-6 sm:p-7 border-2 border-brand-pink shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                  Ask Friends To Pay Back Easily
                </span>
                <h3 className="text-2xl font-black uppercase tracking-tight mt-0.5">
                  💸 Total Cost &amp; Per-Head Split
                </h3>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black uppercase tracking-widest text-white/50">
                  Per Guest
                </p>
                <p className="text-3xl font-black text-emerald-400">
                  {curr.symbol}
                  {perHeadCost.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Budget Tier Selector */}
            <div className="grid grid-cols-3 gap-1.5 print:hidden">
              {(['budget', 'classic', 'boujee'] as BudgetTier[]).map((bt) => {
                const cfg = BUDGET_MULTIPLIERS[bt];
                const active = budgetTier === bt;
                return (
                  <button
                    key={bt}
                    type="button"
                    onClick={() => {
                      setBudgetTier(bt);
                      setCustomFoodOverride('');
                      setCustomBoozeOverride('');
                      setCustomDecorOverride('');
                    }}
                    className={`py-2 px-2 rounded-xl text-center text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                      active
                        ? 'bg-brand-pink text-white border-brand-pink'
                        : 'bg-white/5 text-white/70 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {cfg.emoji} {cfg.label}
                  </button>
                );
              })}
            </div>

            {/* Editable Cost Breakdown Rows */}
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 bg-white/5 rounded-xl px-3.5 py-2.5 border border-white/10">
                <span className="font-bold text-white/85 text-xs">
                  🍽️ Food (scaled for {eatFor}{hasAnyDietary ? ' + dietaries' : ''})
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-black text-white/60">{curr.symbol}</span>
                  <input
                    type="number"
                    min={0}
                    value={customFoodOverride !== '' ? customFoodOverride : autoFoodCost}
                    onChange={(e) => setCustomFoodOverride(e.target.value)}
                    aria-label="Food budget"
                    className="w-16 bg-black/50 border border-white/20 rounded-lg px-2 py-1 text-right text-xs font-black text-white outline-none focus:border-brand-pink"
                  />
                </div>
              </div>

              <div
                className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 border transition-opacity ${
                  guestsByob
                    ? 'bg-white/[0.03] border-white/10 opacity-60'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <span className="font-bold text-white/85 text-xs flex items-center gap-1.5">
                  <span>🥂 Drinks, Mixers &amp; Ice ({drunk.label})</span>
                  {guestsByob && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                      BYOB
                    </span>
                  )}
                </span>
                {guestsByob ? (
                  <span className="text-xs font-black text-emerald-300">{curr.symbol}0</span>
                ) : (
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-black text-white/60">{curr.symbol}</span>
                    <input
                      type="number"
                      min={0}
                      value={customBoozeOverride !== '' ? customBoozeOverride : autoBoozeCost}
                      onChange={(e) => setCustomBoozeOverride(e.target.value)}
                      aria-label="Drinks budget"
                      className="w-16 bg-black/50 border border-white/20 rounded-lg px-2 py-1 text-right text-xs font-black text-white outline-none focus:border-brand-pink"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 bg-white/5 rounded-xl px-3.5 py-2.5 border border-white/10">
                <span className="font-bold text-white/85 text-xs">
                  🕯️ Candles, Table &amp; Decor
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-black text-white/60">{curr.symbol}</span>
                  <input
                    type="number"
                    min={0}
                    value={customDecorOverride !== '' ? customDecorOverride : autoDecorCost}
                    onChange={(e) => setCustomDecorOverride(e.target.value)}
                    aria-label="Decor budget"
                    className="w-16 bg-black/50 border border-white/20 rounded-lg px-2 py-1 text-right text-xs font-black text-white outline-none focus:border-brand-pink"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-brand-pink/15 rounded-xl px-3.5 py-2.5 border border-brand-pink/40">
                <div>
                  <span className="font-black text-white text-xs block">
                    🔪 {mysteryTier.tierName}
                  </span>
                  <span className="text-[10px] font-bold text-pink-200">
                    Only {curr.symbol}
                    {mysteryPerHead.toFixed(2)}/guest · {mysteryTier.note}
                  </span>
                </div>
                <span className="text-sm font-black text-white shrink-0">
                  {curr.symbol}
                  {mysteryCost}
                </span>
              </div>
            </div>

            <div className="space-y-2 print:hidden">
              <label className="flex items-center gap-2.5 text-xs font-bold text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guestsByob}
                  onChange={(e) => setGuestsByob(e.target.checked)}
                  className="w-4 h-4 accent-[#fe04c6]"
                />
                <span>🍾 Guests BYOB (exclude booze from payback split)</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-bold text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hostCoversMystery}
                  onChange={(e) => setHostCoversMystery(e.target.checked)}
                  className="w-4 h-4 accent-[#fe04c6]"
                />
                <span>🎁 Host gifts the mystery pack (only split party costs)</span>
              </label>
            </div>

            <div className="pt-3 border-t border-white/15 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-widest text-white/60">
                Grand Total ({guests} Guests)
              </span>
              <span className="text-xl font-black text-white">
                {curr.symbol}
                {totalPartyCost.toFixed(0)}
              </span>
            </div>

            {/* 1-Tap Ask Friends To Pay Back + 1-Click Invite Studio Hand-Off */}
            <div className="space-y-2 print:hidden">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleWhatsAppPayback}
                  className="py-3 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black uppercase tracking-wider text-[11px] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg"
                >
                  <span>💬</span>
                  <span>WhatsApp Split</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPayback}
                  className="py-3 px-3 rounded-xl bg-white hover:bg-slate-100 text-brand-dark font-black uppercase tracking-wider text-[11px] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>📋</span>
                  <span>{copiedSplit ? 'Copied ✓' : 'Copy Payback Text'}</span>
                </button>
              </div>
              <Link
                href={inviteStudioHref}
                className="w-full py-3 px-3 rounded-xl bg-brand-pink hover:bg-pink-500 text-white font-black uppercase tracking-wider text-[11px] transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-brand-pink/25 text-center"
              >
                <span>💌</span>
                <span>Turn This Plan Into a Party Invite →</span>
              </Link>
            </div>
          </div>

          {/* CHECKABLE SUPERMARKET SHOPPING & DECOR LIST */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                    Tap Items As You Shop
                  </span>
                  <h3 className="text-xl font-black text-brand-dark uppercase tracking-tight mt-0.5">
                    🛒 Smart Shopping &amp; Decor List
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 print:hidden">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-wider">
                    {checkedShoppingCount}/{totalShoppingCount} in trolley
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyShoppingList}
                    className="px-3 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    {copiedShopping ? '✓ Copied!' : '📋 Copy List'}
                  </button>
                </div>
              </div>

              {checkedShoppingCount > 0 && (
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden print:hidden">
                  <div
                    className="h-full bg-brand-pink rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.round((checkedShoppingCount / Math.max(1, totalShoppingCount)) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Food &amp; Dietary Trays (Sized for {eatFor})
                </p>
                <div className="space-y-2">
                  {foodShoppingList.map((item) => {
                    const key = `food:${item}`;
                    const checked = Boolean(checkedItems[key]);
                    const isUrgent = item.startsWith('🚨');
                    return (
                      <label
                        key={key}
                        className={`flex items-start gap-2.5 text-xs font-bold p-2.5 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-400 line-through'
                            : isUrgent
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-slate-50 border-slate-100 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(key)}
                          className="mt-0.5 accent-[#fe04c6]"
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Drinks, Mixers &amp; Ice ({drunk.label})
                </p>
                <div className="space-y-2">
                  {boozeQuantities.map((item) => {
                    const key = `booze:${item}`;
                    const checked = Boolean(checkedItems[key]);
                    return (
                      <label
                        key={key}
                        className={`flex items-start gap-2.5 text-xs font-bold p-2.5 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-400 line-through'
                            : 'bg-slate-50 border-slate-100 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(key)}
                          className="mt-0.5 accent-[#fe04c6]"
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Theme Decor &amp; Vibe Setup
                </p>
                <div className="space-y-2">
                  {theme.decorChecklist.map((item) => {
                    const key = `decor:${item}`;
                    const checked = Boolean(checkedItems[key]);
                    return (
                      <label
                        key={key}
                        className={`flex items-start gap-2.5 text-xs font-bold p-2.5 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-400 line-through'
                            : 'bg-slate-50 border-slate-100 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(key)}
                          className="mt-0.5 accent-[#fe04c6]"
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* LEAD MAGNET: EMAIL MY RUN-SHEET & SHOPPING LIST */}
          <div className="bg-gradient-to-br from-pink-50 via-white to-slate-50 rounded-3xl border-2 border-brand-pink/30 p-6 shadow-md space-y-4 print:hidden">
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-brand-pink text-white text-[10px] font-black uppercase tracking-widest">
                Free Host Toolkit
              </span>
              <h3 className="text-xl font-black text-brand-dark uppercase tracking-tight mt-2">
                📧 Email Me This Run-Sheet &amp; Shopping List
              </h3>
              <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                Keep your exact oven timings, 45-min errand buffer, dietary swaps, booze list, and {curr.symbol}
                {perHeadCost.toFixed(2)}/head cost split right in your inbox for party day.
              </p>
            </div>

            {leadSent ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-1">
                <p className="text-sm font-black">✓ Sent to {leadEmail}!</p>
                <p className="text-xs font-medium">
                  Check your inbox for your full {theme.label} host timeline &amp; shopping list.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendEmailPlan} className="space-y-2.5">
                <input
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Your first name (optional)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink"
                />
                <input
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink"
                />
                {leadError && <p className="text-xs font-bold text-red-600">{leadError}</p>}
                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="w-full py-3.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-black uppercase tracking-widest text-xs transition-all cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {leadSubmitting ? 'Sending Your Plan...' : 'Send My Free Party Plan →'}
                </button>
              </form>
            )}

            {/* Direct Bridge to Matched Back Pocket Mystery */}
            <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
              <p className="text-xs font-bold text-slate-700">
                Ready to make this night legendary? Cast your {guests} real friends into{' '}
                <strong className="text-brand-dark">{theme.mysteryTitle}</strong> in ~20 mins:
              </p>
              <Link
                href={`/${locale}/themes/${theme.mysterySlug}`}
                className="w-full py-3.5 px-4 rounded-xl bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-widest text-xs transition-all shadow-lg flex items-center justify-center gap-2 text-center"
              >
                <span>{theme.emoji}</span>
                <span>
                  Explore {theme.mysteryTitle} ({curr.symbol}
                  {mysteryCost} One-Time Pack) →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
