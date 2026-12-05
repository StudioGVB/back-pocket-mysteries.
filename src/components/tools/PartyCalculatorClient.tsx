'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';

type ThemeId =
  | 'christmas-nightmare'
  | 'love-on-the-rocks'
  | 'nye-countdown'
  | 'office-xmas-sfw'
  | 'cozy-cabin-friendsmas';

type DiningStyle = 'sit-down' | 'grazing' | 'lazy-host';
type BudgetTier = 'budget' | 'classic' | 'boujee';
type CurrencyKey = 'GBP' | 'USD' | 'AUD' | 'EUR';

interface ThemeDish {
  id: string;
  name: string;
  veggieSwap: string;
  ovenTemp: string;
  cookMins: number;
  restMins: number;
  prepNote: string;
  sides: string[];
  dessert: string;
  mainIngredientLabel: string;
  gramsPerEater: number;
  baseCostPerEaterGbp: number;
}

interface PartyThemeConfig {
  id: ThemeId;
  emoji: string;
  label: string;
  tagline: string;
  mysterySlug: string;
  mysteryTitle: string;
  defaultStartMinutes: number; // minutes from midnight (e.g. 19*60 = 1140)
  isNye?: boolean;
  cocktailName: string;
  cocktailMocktail: string;
  cocktailIngredients: string;
  decorChecklist: string[];
  playlistVibe: string;
  dishes: Record<DiningStyle, ThemeDish[]>;
}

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

const PARTY_THEMES: PartyThemeConfig[] = [
  {
    id: 'christmas-nightmare',
    emoji: '🎄',
    label: 'Christmas Nightmare',
    tagline: 'Snowbound black-tie Christmas Eve manor scandal',
    mysterySlug: 'christmas-nightmare',
    mysteryTitle: 'Christmas Nightmare',
    defaultStartMinutes: 19 * 60, // 7:00 PM
    cocktailName: 'The Poisoned Mulled Negroni',
    cocktailMocktail: 'Spiced Cranberry & Rosemary Spritz (0%)',
    cocktailIngredients: 'Gin (or 0% botanical), sweet vermouth, Campari, spiced cranberry juice & orange peel',
    decorChecklist: [
      'Deep red & gold taper candles down the centre of the table',
      'Printed 6-digit Game PIN card + suspect role place settings',
      'Fairy lights dimmed low + crackle fireplace video on the TV',
      'Bluetooth speaker paired for Inspector audio wiretaps',
    ],
    playlistVibe: 'Moody Jazz Christmas & Vintage Fireplace Classics',
    dishes: {
      'sit-down': [
        {
          id: 'roast-ham',
          name: 'Honey & Clove Glazed Roast Ham',
          veggieSwap: 'Butternut Squash, Chestnut & Sage Wellington',
          ovenTemp: '180°C / 350°F',
          cookMins: 135,
          restMins: 30,
          prepNote: 'Score fat, stud with cloves, cover loosely with foil; glaze in final 35 mins',
          sides: ['Crispy Rosemary Roast Potatoes', 'Maple-Glazed Carrots', 'Pigs in Blankets (or Veggie Pigs)'],
          dessert: 'Warm Sticky Toffee Pudding & Pouring Cream',
          mainIngredientLabel: 'Bone-in / Gammon Roast Ham (or Veggie Wellington)',
          gramsPerEater: 280,
          baseCostPerEaterGbp: 11.5,
        },
        {
          id: 'beef-wellington',
          name: 'Herb-Crusted Beef Wellington',
          veggieSwap: 'Portobello Mushroom & Truffle Puff Wellington',
          ovenTemp: '200°C / 400°F',
          cookMins: 45,
          restMins: 20,
          prepNote: 'Wrap in pastry earlier in the day and chill in fridge; egg-wash right before baking',
          sides: ['Dauphinoise Garlic Potatoes', 'Charred Tenderstem Broccoli', 'Red Wine Jus'],
          dessert: 'Dark Chocolate & Espresso Yule Log',
          mainIngredientLabel: 'Beef Fillet / Pastry Wellington (or Mushroom Wellington)',
          gramsPerEater: 240,
          baseCostPerEaterGbp: 15.0,
        },
      ],
      grazing: [
        {
          id: 'festive-manor-board',
          name: 'Black-Tie Baked Camembert & Festive Charcuterie Board',
          veggieSwap: 'Baked Camembert, Cranberry Brie Bites & Stuffed Vine Leaves',
          ovenTemp: '190°C / 375°F',
          cookMins: 25,
          restMins: 5,
          prepNote: 'Assemble cold cheeses, prosciutto, figs & crackers 1 hr before; bake Camembert 25 mins before Round 1',
          sides: ['Warm Rosemary Focaccia', 'Cranberry & Brie Filo Parcels', 'Spiced Mixed Nuts & Olives'],
          dessert: 'Mini Mince Pies & Salted Caramel Truffles',
          mainIngredientLabel: 'Artisan Cheeses, Baked Camembert & Charcuterie',
          gramsPerEater: 220,
          baseCostPerEaterGbp: 9.5,
        },
      ],
      'lazy-host': [
        {
          id: 'christmas-one-pot',
          name: 'Slow-Cooked Red Wine Beef Bourguignon (or Festive Pie Feast)',
          veggieSwap: 'Slow-Cooked Wild Mushroom & Chestnut Bourguignon',
          ovenTemp: '160°C / 320°F (or Slow Cooker)',
          cookMins: 150,
          restMins: 15,
          prepNote: 'Dump in slow cooker or Dutch oven in the afternoon—zero babysitting while you get ready!',
          sides: ['Creamy Buttered Mash (or Crusty Sourdough)', 'Buttered Peas & Greens'],
          dessert: 'Store-Bought Panettone Bread & Butter Pudding',
          mainIngredientLabel: 'Stewing Beef / Mushroom Bourguignon & Mash',
          gramsPerEater: 260,
          baseCostPerEaterGbp: 8.5,
        },
      ],
    },
  },
  {
    id: 'love-on-the-rocks',
    emoji: '🏝️',
    label: 'Love On The Rocks',
    tagline: 'Sun-drenched Reality TV Villa reunion & cocktail scandal',
    mysterySlug: 'love-on-the-rocks',
    mysteryTitle: 'Love On The Rocks',
    defaultStartMinutes: 19 * 60 + 30, // 7:30 PM
    cocktailName: 'The Bombshell Passionfruit Martini',
    cocktailMocktail: 'Passionfruit & Vanilla Prosecco-Zero Fizz (0%)',
    cocktailIngredients: 'Vanilla vodka, Passoa, passionfruit purée, lime juice & prosecco sidecar',
    decorChecklist: [
      'Hot pink & warm LED strip lighting or neon table sign',
      'Villa "Confessional" selfie corner with sunglasses & feather boas',
      'Cocktail coupes + mini umbrella/edible flower garnishes',
      'Printed 6-digit Game PIN card at the drinks station',
    ],
    playlistVibe: 'Ibiza Sunset House & Reality TV Drama Anthems',
    dishes: {
      'sit-down': [
        {
          id: 'spicy-vodka-rigatoni',
          name: 'Spicy Vodka Rigatoni & Burrata Feast',
          veggieSwap: 'Spicy Vodka Rigatoni with Creamy Burrata (Naturally Veggie!)',
          ovenTemp: 'Stovetop + 190°C Grill',
          cookMins: 40,
          restMins: 5,
          prepNote: 'Simmer the glossy tomato-vodka sauce 2 hrs ahead; boil pasta right before Mains!',
          sides: ['Garlic Herb Dough Balls', 'Rocket, Peach & Prosciutto (or Halloumi) Salad'],
          dessert: 'Individual Espresso Tiramisu Cups',
          mainIngredientLabel: 'Rigatoni, Creamy Vodka Sauce & Fresh Burrata',
          gramsPerEater: 240,
          baseCostPerEaterGbp: 9.0,
        },
      ],
      grazing: [
        {
          id: 'villa-mezze',
          name: 'Mediterranean Villa Mezze & Tapas Spread',
          veggieSwap: 'Whipped Feta, Truffle Hummus, Halloumi Skewers & Flatbreads',
          ovenTemp: '200°C / 400°F',
          cookMins: 25,
          restMins: 5,
          prepNote: 'Plate dips, olives, cured meats & fruit on big boards early; flash-bake skewers & flatbreads before Round 1',
          sides: ['Warm Pitta & Chilli Oil', 'Crispy Patatas Bravas', 'Stuffed Peppers & Olives'],
          dessert: 'Churros with Warm Chocolate Dipping Sauce',
          mainIngredientLabel: 'Villa Tapas, Dips, Halloumi & Flatbreads',
          gramsPerEater: 230,
          baseCostPerEaterGbp: 9.5,
        },
      ],
      'lazy-host': [
        {
          id: 'villa-taco-bar',
          name: 'Build-Your-Own Villa Birria / Crispy Fish Taco Bar',
          veggieSwap: 'Crispy Spiced Cauliflower & Black Bean Taco Bar',
          ovenTemp: '190°C / 375°F',
          cookMins: 30,
          restMins: 5,
          prepNote: 'Set out bowls of guac, salsa, pickled onions & lime wedges—guests assemble their own between rounds!',
          sides: ['Loaded Nachos & Queso', 'Tajin-Dusted Mango & Cucumber Cups'],
          dessert: 'Store-Bought Churros or Gelato Tubs',
          mainIngredientLabel: 'Taco Fillings, Tortillas, Guac & Toppings',
          gramsPerEater: 250,
          baseCostPerEaterGbp: 8.5,
        },
      ],
    },
  },
  {
    id: 'nye-countdown',
    emoji: '🥂',
    label: "New Year's Eve Countdown",
    tagline: 'Champagne gala timed so the killer reveal hits right before midnight',
    mysterySlug: 'christmas-nightmare',
    mysteryTitle: 'Christmas Nightmare (or Any Theme)',
    defaultStartMinutes: 20 * 60 + 30, // 8:30 PM
    isNye: true,
    cocktailName: 'The Midnight Murder French 75',
    cocktailMocktail: 'Sparkling Elderflower & Lemon Twist Fizz (0%)',
    cocktailIngredients: 'Gin, fresh lemon juice, sugar syrup & chilled champagne/prosecco top-up',
    decorChecklist: [
      'Black, gold & silver table runner + coupe glasses stacked for midnight',
      'Countdown TV / speaker queued for 11:58 PM',
      'Champagne ice buckets (double the ice you think you need!)',
      '6-digit Game PIN card + suspect props by the bar',
    ],
    playlistVibe: 'Disco Noir, Funk Classics & Midnight Countdown Anthems',
    dishes: {
      'sit-down': [
        {
          id: 'nye-short-ribs',
          name: 'Braised Red Wine Short Ribs & Truffle Mash',
          veggieSwap: 'Truffle Wild Mushroom Risotto & Crispy Sage',
          ovenTemp: '160°C / 320°F',
          cookMins: 165,
          restMins: 20,
          prepNote: 'Braise in oven early afternoon—practically impossible to overcook while hosting!',
          sides: ['Truffle Parmesan Mash', 'Honey-Roasted Baby Carrots', 'Warm Crusty Baguettes'],
          dessert: 'Salted Caramel Chocolate Pots',
          mainIngredientLabel: 'Beef Short Ribs (or Truffle Mushroom Risotto)',
          gramsPerEater: 270,
          baseCostPerEaterGbp: 13.5,
        },
      ],
      grazing: [
        {
          id: 'nye-canapes',
          name: 'Champagne Tower & Luxury NYE Canapé Grazing Table',
          veggieSwap: 'Truffle Arancini, Whipped Goat Cheese Crostini & Blinis',
          ovenTemp: '190°C / 375°F',
          cookMins: 20,
          restMins: 5,
          prepNote: 'Pop frozen/prepped canapés onto 2 baking trays so you can bake fresh waves at 9:15 PM and 10:30 PM!',
          sides: ['Smoked Salmon & Cream Cheese Blinis', 'Mini Sausage Rolls / Arancini', 'Artisan Cheese & Grapes'],
          dessert: 'Macaron Tower & Chocolate-Dipped Strawberries',
          mainIngredientLabel: 'Luxury Canapés, Blinis, Arancini & Cheeses',
          gramsPerEater: 240,
          baseCostPerEaterGbp: 11.0,
        },
      ],
      'lazy-host': [
        {
          id: 'nye-pizza-prosecco',
          name: 'Artisan Sourdough Pizza & Prosecco Bar',
          veggieSwap: 'Truffle Mushroom, Burrata & Hot Honey Pizzas',
          ovenTemp: '220°C / 430°F (or Delivery)',
          cookMins: 15,
          restMins: 5,
          prepNote: 'Pre-order artisan pizza delivery for 9:30 PM OR bake high-end sourdough pizzas in 12 mins flat!',
          sides: ['Caesar Salad Bowls', 'Garlic Dip & Chilli Honey Drizzle', 'Crisps & Olives'],
          dessert: 'Mini Doughnuts / Supermarket Profiterole Stack',
          mainIngredientLabel: 'Artisan Pizzas, Salad & Dips',
          gramsPerEater: 260,
          baseCostPerEaterGbp: 8.5,
        },
      ],
    },
  },
  {
    id: 'office-xmas-sfw',
    emoji: '🏢',
    label: 'Office Christmas Party (SFW)',
    tagline: 'HR-approved Clean tier social • Zero oven panic & easy platters',
    mysterySlug: 'christmas-nightmare',
    mysteryTitle: 'Christmas Nightmare (Clean SFW Mode)',
    defaultStartMinutes: 17 * 60 + 30, // 5:30 PM
    cocktailName: 'The HR-Approved Winter Spritz',
    cocktailMocktail: 'Spiced Apple, Ginger Beer & Cinnamon Fizz (0%)',
    cocktailIngredients: 'Prosecco (or 0% sparkling), Aperol or spiced cranberry syrup, soda & rosemary sprig',
    decorChecklist: [
      'Projector / big screen connected to Host Live Game Mode',
      'Printed 6-digit Game PIN + QR code taped by the snacks',
      'Plastic/recyclable cups + Sharpies for name tags',
      'Small funny prize (chocolates / trophy) for Best Detective & Best Actor',
    ],
    playlistVibe: 'Upbeat Office Festive Classics & Indie Lounge',
    dishes: {
      'sit-down': [
        {
          id: 'office-catered-feast',
          name: 'Catered Festive Turkey / Roast Buffet Trays',
          veggieSwap: 'Cranberry & Nut Roast Platter with Roasted Veggies',
          ovenTemp: 'Chafing trays / 180°C reheat',
          cookMins: 35,
          restMins: 10,
          prepNote: 'Have catering arrive 45 mins before kick-off so everyone grabs a plate before Round 1',
          sides: ['Roast Potatoes', 'Stuffing Balls & Gravy', 'Winter Slaw'],
          dessert: 'Assorted Mince Pies & Brownie Bites',
          mainIngredientLabel: 'Catered Festive Buffet Trays',
          gramsPerEater: 260,
          baseCostPerEaterGbp: 12.5,
        },
      ],
      grazing: [
        {
          id: 'office-grazing',
          name: 'No-Mess Office Finger-Food & Festive Sandwich Platters',
          veggieSwap: 'Veggie Sushi, Falafel Wraps, Brie & Cranberry Pinwheels',
          ovenTemp: 'No oven needed!',
          cookMins: 0,
          restMins: 0,
          prepNote: 'Unbox platters onto the conference table 30 mins before start—zero mess on keyboards or phones!',
          sides: ['Crisps, Dips & Crudités', 'Mini Sausage Rolls / Veggie Rolls', 'Festive Fruit Platter'],
          dessert: 'Boxed Cupcakes & Chocolate Bites',
          mainIngredientLabel: 'Finger-Food Platters, Wraps & Dips',
          gramsPerEater: 220,
          baseCostPerEaterGbp: 9.0,
        },
      ],
      'lazy-host': [
        {
          id: 'office-pizza-delivery',
          name: 'Team Pizza Delivery + Festive Sides Drop',
          veggieSwap: '50% Veggie / Vegan Artisanal Pizzas',
          ovenTemp: 'Zero cooking (Delivery)',
          cookMins: 0,
          restMins: 0,
          prepNote: 'Schedule delivery for 20 mins after start time so pizzas arrive hot right as Round 1 starts',
          sides: ['Garlic Bread', 'Wedges & Dips', 'Festive Krispy Kremes'],
          dessert: 'Doughnut Box & Mince Pies',
          mainIngredientLabel: 'Delivered Team Pizzas & Sides',
          gramsPerEater: 260,
          baseCostPerEaterGbp: 8.0,
        },
      ],
    },
  },
  {
    id: 'cozy-cabin-friendsmas',
    emoji: '🏔️',
    label: 'Cozy Cabin / Friendsmas',
    tagline: 'Mulled wine, comfort carbs & chaotic friend-group accusations',
    mysterySlug: 'christmas-nightmare',
    mysteryTitle: 'Christmas Nightmare',
    defaultStartMinutes: 18 * 60 + 30, // 6:30 PM
    cocktailName: 'Spiced Rum & Mulled Cider Cauldron',
    cocktailMocktail: 'Warm Spiced Apple & Clove Cider (0%)',
    cocktailIngredients: 'Cloudy apple cider, cinnamon sticks, star anise, orange slices & dark spiced rum',
    decorChecklist: [
      'Chunky throw blankets, warm lamps & unscented pillar candles',
      'Slow cooker simmering spiced cider so the house smells amazing',
      'Printed 6-digit Game PIN card on the coffee/dining table',
      'Polaroid camera or phone tripod for the group costume photo',
    ],
    playlistVibe: 'Cosy Indie Folk, Fleetwood Mac & Acoustic Winter',
    dishes: {
      'sit-down': [
        {
          id: 'cabin-lasagne',
          name: 'Rich Slow-Simmered Ragù Lasagne & Garlic Ciabatta',
          veggieSwap: 'Roasted Butternut, Spinach & Ricotta Lasagne',
          ovenTemp: '190°C / 375°F',
          cookMins: 50,
          restMins: 20,
          prepNote: 'Assemble the lasagne the morning of (or day before)—it slices 10x cleaner after resting 20 mins!',
          sides: ['Cheesy Pull-Apart Garlic Bread', 'Crisp Balsamic Green Salad'],
          dessert: 'Warm Apple & Blackberry Crumble with Custard',
          mainIngredientLabel: 'Baked Lasagne & Garlic Bread',
          gramsPerEater: 280,
          baseCostPerEaterGbp: 8.5,
        },
      ],
      grazing: [
        {
          id: 'cabin-fondue',
          name: 'Alpine Cheese Fondue & Raclette Dipping Board',
          veggieSwap: 'Gruyère & Emmental Fondue with Sourdough, Baby Potatoes & Apples',
          ovenTemp: 'Stovetop + Fondue Pot',
          cookMins: 20,
          restMins: 0,
          prepNote: 'Cube bread, boil baby potatoes & slice cornichons 2 hrs early; melt cheese pot right before Round 1!',
          sides: ['Crusty Sourdough Cubes', 'Cornichons, Pickled Onions & Cured Meats', 'Roasted Garlic Broccolini'],
          dessert: 'Chocolate Fondue with Marshmallows & Strawberries',
          mainIngredientLabel: 'Fondue Cheeses, Sourdough & Dippers',
          gramsPerEater: 250,
          baseCostPerEaterGbp: 10.5,
        },
      ],
      'lazy-host': [
        {
          id: 'cabin-chilli',
          name: 'Loaded Smoky Chilli Con Carne & Jacket Potato Bar',
          veggieSwap: 'Smoky Three-Bean & Sweet Potato Chilli',
          ovenTemp: 'Slow Cooker + 200°C Jackets',
          cookMins: 75,
          restMins: 10,
          prepNote: 'Keep chilli warm in a slow cooker so friends can scoop bowls whenever they want between clues!',
          sides: ['Tortilla Chips, Sour Cream & Grated Cheddar', 'Jalapeños & Coriander'],
          dessert: 'Warm Skillet Cookie with Vanilla Ice Cream',
          mainIngredientLabel: 'Chilli Pot, Jacket Potatoes & Toppings',
          gramsPerEater: 280,
          baseCostPerEaterGbp: 7.5,
        },
      ],
    },
  },
];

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
  tierName: string;
  priceGbp: number;
  rounds: number;
  note: string;
} {
  if (guests <= 6) {
    return { tierName: 'Basic Pack (Up to 6 Core Roles)', priceGbp: 15, rounds: 3, note: '3 investigation rounds' };
  }
  if (guests <= 10) {
    return { tierName: 'Premium Pack (Up to 10 Core Roles)', priceGbp: 19, rounds: 4, note: '4 investigation rounds' };
  }
  if (guests <= 16) {
    return { tierName: 'Grand Pack (Up to 16 Core Roles)', priceGbp: 25, rounds: 5, note: '5 investigation rounds' };
  }
  return {
    tierName: `Grand Pack (16 Core + ${guests - 16} Free Extra Detectives)`,
    priceGbp: 25,
    rounds: 5,
    note: '5 rounds + unlimited extra friends join £0 free!',
  };
}

export default function PartyCalculatorClient({ locale = 'en' }: { locale?: string }) {
  const [themeId, setThemeId] = useState<ThemeId>('christmas-nightmare');
  const [diningStyle, setDiningStyle] = useState<DiningStyle>('sit-down');
  const [dishIdx, setDishIdx] = useState(0);
  const [guests, setGuests] = useState(8);
  const [eatFor, setEatFor] = useState(10);
  const [drunkLevel, setDrunkLevel] = useState(2);
  const [hasVeggies, setHasVeggies] = useState(true);
  const [startMinutes, setStartMinutes] = useState(19 * 60); // 7:00 PM
  const [currency, setCurrency] = useState<CurrencyKey>('GBP');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('classic');
  const [hostCoversMystery, setHostCoversMystery] = useState(false);

  // Drink preference toggles
  const [drinkPrefs, setDrinkPrefs] = useState({
    wineFizz: true,
    cocktail: true,
    beerCider: true,
    mocktails: true,
  });

  // Optional custom budget overrides (null = auto-calculated)
  const [customFoodOverride, setCustomFoodOverride] = useState<string>('');
  const [customBoozeOverride, setCustomBoozeOverride] = useState<string>('');
  const [customDecorOverride, setCustomDecorOverride] = useState<string>('');

  // Checked shopping items
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [copiedSplit, setCopiedSplit] = useState(false);

  // Email Lead Magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadName, setLeadName] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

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
  };

  // Calculations: Drinks, Food, Ice & Costs
  const totalDrinks = Math.ceil(guests * drunk.drinksPerHead);
  const iceKg = Math.max(2, Math.ceil((guests * (drunk.isAlcoholic ? 0.55 : 0.35)) / 0.5) * 0.5);

  const boozeQuantities = useMemo(() => {
    if (!drunk.isAlcoholic) {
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
      const wineDrinks = Math.ceil((totalDrinks / divisor) * 1.15);
      const wineBottles = Math.max(2, Math.ceil(wineDrinks / 5));
      const fizzBottles = Math.max(1, Math.ceil(guests / 5));
      items.push(
        `${wineBottles} bottles wine (mix of red/white) + ${fizzBottles} bottles prosecco / champagne`
      );
    }
    if (drinkPrefs.cocktail) {
      const cocktailServings = Math.max(guests, Math.ceil(totalDrinks / divisor));
      const spiritBottles = Math.max(1, Math.ceil((cocktailServings * 50) / 700));
      items.push(
        `${spiritBottles} × 700ml bottle(s) spirit + mixers for "${theme.cocktailName}" (~${cocktailServings} serves)`
      );
    }
    if (drinkPrefs.beerCider) {
      const beerCount = Math.max(6, Math.ceil(totalDrinks / divisor));
      items.push(`${beerCount} chilled beers, ciders or seltzers`);
    }
    if (drinkPrefs.mocktails) {
      items.push(
        `${Math.max(2, Math.ceil(guests * 0.35))} litres zero-proof "${theme.cocktailMocktail}" & sparkling water`
      );
    }
    items.push(`${iceKg} kg party ice bags (essential for cocktails & chilling fizz)`);
    if (drunk.lateNightBuffer) {
      items.push(
        `🚨 Late-Night Hangover Buffer: ${Math.ceil(eatFor / 3)} sourdough loaves + cheddar (for 11 PM toasties) OR 2 emergency freezer pizzas`
      );
    }
    return items;
  }, [drunk, drinkPrefs, guests, eatFor, iceKg, theme, totalDrinks]);

  const foodShoppingList = useMemo(() => {
    const mainKg = ((eatFor * dish.gramsPerEater) / 1000).toFixed(1);
    const list = [
      `${mainKg} kg ${dish.mainIngredientLabel} (sized for ${eatFor} hearty appetites)`,
      ...dish.sides.map((s) => `${s} — portions for ${eatFor}`),
      `Dessert: ${dish.dessert} (${eatFor} portions)`,
      `Welcome nibbles (olives, crisps, dips) for arrival drinks`,
    ];
    if (hasVeggies) {
      list.splice(1, 0, `🌱 Veggie / Vegan Main: ${dish.veggieSwap} (separate baking tray)`);
    }
    return list;
  }, [dish, eatFor, hasVeggies]);

  // Cost & Per-Head Split Calculation
  const autoFoodCost = Math.round(eatFor * dish.baseCostPerEaterGbp * budgetMult * curr.mult);
  const autoBoozeCost = Math.round(guests * drunk.boozeCostPerHeadGbp * budgetMult * curr.mult);
  const autoDecorCost = Math.round((budgetTier === 'budget' ? 12 : budgetTier === 'classic' ? 20 : 38) * curr.mult);
  const mysteryCost = Math.round(mysteryTier.priceGbp * curr.mult);

  const foodCost = customFoodOverride !== '' && !isNaN(Number(customFoodOverride)) ? Math.max(0, Number(customFoodOverride)) : autoFoodCost;
  const boozeCost = customBoozeOverride !== '' && !isNaN(Number(customBoozeOverride)) ? Math.max(0, Number(customBoozeOverride)) : autoBoozeCost;
  const decorCost = customDecorOverride !== '' && !isNaN(Number(customDecorOverride)) ? Math.max(0, Number(customDecorOverride)) : autoDecorCost;

  const totalPartyCost = foodCost + boozeCost + decorCost + mysteryCost;
  const splittableTotal = hostCoversMystery ? foodCost + boozeCost + decorCost : totalPartyCost;
  const perHeadCost = splittableTotal / Math.max(1, guests);
  const mysteryPerHead = mysteryCost / Math.max(1, guests);

  // Backward-Engineered Host Prep, Buffer, Oven & Mystery Timeline
  const timelineSteps = useMemo(() => {
    const doorsOpen = startMinutes;
    const mainsServed = theme.isNye ? doorsOpen + 65 : doorsOpen + 75;
    const hostGetReadyStart = doorsOpen - 35; // 35-min strictly protected Host Get-Ready & Costume window
    const panicBufferStart = hostGetReadyStart - 45; // 45-min Panic-Proof Buffer & Unexpected Errands window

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
        title: `Generate ${theme.mysteryTitle} & Chill Drinks`,
        detail: `Create your custom Back Pocket Mystery (~20 mins), send 1-click digital character invites to all ${guests} guests, and chill white wine/prosecco overnight.`,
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

    // Add oven / cooking milestones if dish needs cooking
    if (dish.cookMins > 0) {
      const ovenInMin = mainsServed - dish.cookMins - dish.restMins;
      const sidesInMin = mainsServed - 45;
      const outToRestMin = mainsServed - dish.restMins;

      steps.push({
        sortMin: ovenInMin,
        timeLabel: formatClock(ovenInMin),
        phase: 'oven',
        emoji: '🔥',
        title: `Start Main: ${dish.name} (${dish.ovenTemp})`,
        detail: `${dish.prepNote}.${hasVeggies ? ` Prep veggie tray (${dish.veggieSwap}) alongside.` : ''}`,
      });

      if (dish.cookMins >= 60) {
        steps.push({
          sortMin: sidesInMin,
          timeLabel: formatClock(sidesInMin),
          phase: 'oven',
          emoji: '🥔',
          title: 'Sides Go In & Cocktail Pitcher Prepped',
          detail: `Pop ${dish.sides[0]} in the oven, mix a welcome batch of ${drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail}, and plate arrival nibbles.`,
        });
      }

      if (dish.restMins >= 15) {
        steps.push({
          sortMin: outToRestMin,
          timeLabel: formatClock(outToRestMin),
          phase: 'oven',
          emoji: '♨️',
          title: `Take ${dish.name} Out to Rest`,
          detail: `Tent loosely with foil for ${dish.restMins} mins so it stays juicy while you welcome guests—zero oven stress!`,
        });
      }
    } else {
      steps.push({
        sortMin: panicBufferStart - 30,
        timeLabel: formatClock(panicBufferStart - 30),
        phase: 'prep',
        emoji: '🥂',
        title: 'Unbox Platters & Chill Welcome Bar',
        detail: `Plate nibbles, fill ice buckets (${iceKg} kg ice), and confirm any delivery ETAs.`,
      });
    }

    // Explicit Panic-Proof Buffer + Errands Window AND Host Get-Ready Window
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

    // Live Party & Mystery Rounds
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
        detail: `Serve ${drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail} & nibbles. Guests scan the QR / enter the 6-digit Game PIN on their phones to view custom portraits & dossiers.`,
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
        title: `Serve Mains: ${dish.name}`,
        detail: `Bring out ${dish.name}${hasVeggies ? ` & ${dish.veggieSwap}` : ''} with ${dish.sides.join(', ')}. Let theories fly across the dinner table!`,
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
  }, [dish, drunk, guests, hasVeggies, iceKg, startMinutes, theme]);

  const paybackMessage = useMemo(() => {
    const menuLabel = hasVeggies ? `${dish.name} (+ ${dish.veggieSwap})` : dish.name;
    const drinkLabel = drunk.isAlcoholic ? theme.cocktailName : theme.cocktailMocktail;
    return `Hey squad! ${theme.emoji}🔪 Here’s the game plan for our ${theme.label} murder mystery night:\n\n🍽️ Menu: ${menuLabel}\n🥂 Signature Drink: ${drinkLabel}\n⏰ Arrive at: ${formatClock(startMinutes)}\n💷 Cost Split: ${curr.symbol}${perHeadCost.toFixed(2)} each for food, drinks, decor${hostCoversMystery ? ' (I’ve covered the murder mystery pack!)' : ' & the custom murder mystery pack'} — ${curr.payApps} whenever you can!\n\nPlanned with Back Pocket Mysteries: https://backpocketmysteries.com/${locale}/tools/party-timeline-calculator`;
  }, [curr, dish, drunk, hasVeggies, hostCoversMystery, locale, perHeadCost, startMinutes, theme]);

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

    const summaryHtml = `
      <p style="margin:0 0 14px 0;color:#334155;font-size:14px;line-height:1.6;">
        Here is your custom <strong>${theme.label}</strong> host run-sheet for <strong>${guests} guests</strong> (eating like <strong>${eatFor}</strong> • <strong>${drunk.label}</strong>).
      </p>
      <div style="background:#141115;color:#ffffff;border-radius:12px;padding:16px 20px;margin-bottom:18px;">
        <p style="margin:0 0 4px 0;color:#fe04c6;font-size:10px;font-weight:800;letter-spacing:1.8px;text-transform:uppercase;">COST SPLIT SUMMARY</p>
        <p style="margin:0;font-size:22px;font-weight:900;">${curr.symbol}${perHeadCost.toFixed(2)} per person <span style="font-size:13px;font-weight:600;color:#a1a1aa;">(Total: ${curr.symbol}${totalPartyCost.toFixed(0)} • Food ${curr.symbol}${foodCost} + Drinks ${curr.symbol}${boozeCost} + Decor ${curr.symbol}${decorCost} + Mystery ${curr.symbol}${mysteryCost})</span></p>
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
      ctaText: `Launch ${theme.mysteryTitle} (${curr.symbol}${mysteryCost} Flat Rate) →`,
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
      <div className="bg-[#120914] text-white rounded-[2rem] border-2 border-white/15 p-5 sm:p-8 shadow-2xl space-y-7 print:hidden">
        {/* Top Row: Currency + Theme Selector */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-[11px] font-black uppercase tracking-[0.2em] text-brand-pink">
              1. Pick Your Mystery Theme &amp; Party Vibe
            </label>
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

        {/* Row 2: Guests vs "Typically We Eat For" + Start Time + Dining Style */}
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

          {/* Dining Style, Start Time & Veggies */}
          <div className="lg:col-span-6 bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink block">
              3. Food Effort, Start Time &amp; Dietary
            </span>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'sit-down' as const, emoji: '🍖', label: 'Oven Feast' },
                { id: 'grazing' as const, emoji: '🧀', label: 'Grazing Board' },
                { id: 'lazy-host' as const, emoji: '🍕', label: 'Lazy / One-Pot' },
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
                      ? 'bg-brand-pink text-white border-brand-pink font-black'
                      : 'bg-black/30 text-white/75 border-white/10 hover:border-white/30 font-bold'
                  }`}
                >
                  <span className="block text-lg">{opt.emoji}</span>
                  <span className="text-[11px] uppercase tracking-wider">{opt.label}</span>
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-white/60 mb-1.5">
                  🚪 Guests Arrive At
                </label>
                <select
                  value={startMinutes}
                  onChange={(e) => setStartMinutes(Number(e.target.value))}
                  className="w-full rounded-xl bg-black/50 border border-white/20 px-3 py-2.5 text-sm font-black text-white outline-none focus:border-brand-pink"
                >
                  {[
                    17 * 60,
                    17 * 60 + 30,
                    18 * 60,
                    18 * 60 + 30,
                    19 * 60,
                    19 * 60 + 30,
                    20 * 60,
                    20 * 60 + 30,
                    21 * 60,
                  ].map((m) => (
                    <option key={m} value={m}>
                      {formatClock(m)}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer mt-4 sm:mt-5">
                <input
                  type="checkbox"
                  checked={hasVeggies}
                  onChange={(e) => setHasVeggies(e.target.checked)}
                  className="w-4 h-4 accent-[#fe04c6]"
                />
                <span className="text-xs font-bold text-white">
                  🌱 Include Veggie / Vegan Main
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Row 3: "How Drunk Do Y'all Wanna Get?" Booze Dial */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-pink">
              4. How Drunk Do Y&apos;all Wanna Get? 🍸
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
      {/* LIVE OUTPUT DASHBOARD: MENU + COST SPLIT + TIMELINE + SHOPPING LIST   */}
      {/* ===================================================================== */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 7 COLUMNS: Theme Menu Card + Backward-Engineered Buffer Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* Matched Menu Card */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 sm:p-7 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-pink/10 text-brand-pink text-[10px] font-black uppercase tracking-widest">
                  {theme.emoji} Matched To {theme.label}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-brand-dark uppercase tracking-tight mt-2 leading-tight">
                  {dish.name}
                </h2>
                {hasVeggies && (
                  <p className="text-xs font-bold text-emerald-700 mt-1">
                    🌱 Veggie / Vegan Main: {dish.veggieSwap}
                  </p>
                )}
              </div>

              {availableDishes.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDishIdx((i) => i + 1)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-brand-dark hover:text-white text-brand-dark text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer print:hidden"
                >
                  ↻ Swap Main Dish
                </button>
              )}
            </div>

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
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-brand-dark hover:text-white text-slate-700 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer print:hidden"
              >
                🖨️ Print Fridge Copy
              </button>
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
                  🍽️ Food (scaled for {eatFor})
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

              <div className="flex items-center justify-between gap-2 bg-white/5 rounded-xl px-3.5 py-2.5 border border-white/10">
                <span className="font-bold text-white/85 text-xs">
                  🥂 Drinks, Mixers &amp; Ice ({drunk.label})
                </span>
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

            <label className="flex items-center gap-2.5 text-xs font-bold text-white/80 cursor-pointer print:hidden">
              <input
                type="checkbox"
                checked={hostCoversMystery}
                onChange={(e) => setHostCoversMystery(e.target.checked)}
                className="w-4 h-4 accent-[#fe04c6]"
              />
              <span>Host gifts the mystery pack (only split food, booze &amp; decor)</span>
            </label>

            <div className="pt-3 border-t border-white/15 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-widest text-white/60">
                Grand Total ({guests} Guests)
              </span>
              <span className="text-xl font-black text-white">
                {curr.symbol}
                {totalPartyCost.toFixed(0)}
              </span>
            </div>

            {/* 1-Tap Ask Friends To Pay Back Buttons */}
            <div className="grid grid-cols-2 gap-2 print:hidden">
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
          </div>

          {/* CHECKABLE SUPERMARKET SHOPPING & DECOR LIST */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                Tap Items As You Shop
              </span>
              <h3 className="text-xl font-black text-brand-dark uppercase tracking-tight mt-0.5">
                🛒 Smart Shopping &amp; Decor List
              </h3>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Food (Sized for {eatFor})
                </p>
                <div className="space-y-2">
                  {foodShoppingList.map((item) => {
                    const key = `food:${item}`;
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
                Keep your exact oven timings, 45-min errand buffer, booze list, and {curr.symbol}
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
                  {mysteryCost} Flat Rate) →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
