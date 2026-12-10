export function extractHairColorFromAvatarUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/[&?]hairColor=([^&]+)/);
  return match ? match[1] : null;
}

export function extractHairLengthFromAvatarUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/[&?]hairLength=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function extractHairTextureFromAvatarUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/[&?]hairTexture=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function getFriendlyHairColor(hex: string | null): string {
  if (!hex) return '';
  const cleanHex = hex.replace('#', '').toLowerCase();
  const mapping: Record<string, string> = {
    '282828': 'black',
    '4a3123': 'dark brown',
    'a0785a': 'light brown',
    'a55728': 'auburn',
    'c2a67e': 'ash blonde',
    'e8b07d': 'strawberry blonde',
    'd6b370': 'golden blonde',
    'f4f0e6': 'white blonde',
    'd95319': 'orange red',
    'ca4444': 'cherry red',
    'e8e1e1': 'silver / white',
    'f59797': 'pastel pink',
    'e84393': 'hot pink',
    '4b0082': 'indigo',
    '00a8ff': 'bright blue',
    '00b894': 'mint green',
  };
  return mapping[cleanHex] || '';
}

const LEGACY_PLACEHOLDER_TO_ROLE: Record<string, string> = {
  gabby: 'The Reality TV Queen',
  skye: 'The Reality TV Queen',
  sienna: 'The Sister',
  nova: 'The Sister',
  dane: 'The Ex',
  blaze: 'The Ex',
  colt: 'The Bombshell',
  cole: 'The Bombshell',
  milo: 'The Superfan',
  rex: 'The Superfan',
  jeremy: 'The Producer',
  jordan: 'The Producer',
  ava: 'The Runner-Up',
  brooke: 'The Runner-Up',
  zayn: 'The Fan-Favourite Flameout',
  zane: 'The Fan-Favourite Flameout',
  rikki: 'The Hair & Makeup Artist',
  mara: 'The Hair & Makeup Artist',
  'elias thorne': 'The Tycoon',
  elias: 'The Tycoon',
  'vivienne thorne': 'The Artist',
  vivienne: 'The Artist',
  'dr. aris thorne': 'The Doctor',
  'aris thorne': 'The Doctor',
  aris: 'The Doctor',
  'sergeant vance': 'The Sergeant',
  'sgt. vance': 'The Sergeant',
  'mallory vance': 'The Sergeant',
  mallory: 'The Sergeant',
  'clara bellwether': 'The Entrepreneur',
  clara: 'The Entrepreneur',
  robin: 'The Caretaker',
};

const LEGACY_ROLES_BY_BASE: Record<string, string[]> = {
  gabby: ['The Reality TV Queen', 'The Star'],
  sienna: ['The Sister'],
  dane: ['The Ex'],
  colt: ['The Bombshell', 'The Host'],
  milo: ['The Superfan'],
  jeremy: ['The Producer', 'The Producer Plant'],
  ava: ['The Runner-Up'],
  zayn: ['The Fan-Favourite Flameout'],
  rikki: ['The Hair & Makeup Artist', 'The Stylist', 'The Makeup Artist'],
  elias: ['The Tycoon', 'Tycoon'],
  vivienne: ['The Artist', 'Artist'],
  aris: ['The Doctor', 'Doctor'],
  mallory: ['The Sergeant', 'Sergeant'],
  clara: ['The Entrepreneur', 'Entrepreneur'],
  robin: ['The Caretaker', 'Caretaker'],
};

const LEGACY_NICKNAMES_BY_BASE: Record<string, string[]> = {
  gabby: ['Gabby', 'Skye'],
  sienna: ['Sienna', 'Nova'],
  dane: ['Dane', 'Blaze'],
  colt: ['Colt', 'Cole'],
  milo: ['Milo', 'Rex'],
  jeremy: ['Jeremy', 'Jer', 'Jordan'],
  ava: ['Ava', 'Aves', 'Brooke'],
  zayn: ['Zayn', 'Zane'],
  rikki: ['Rikki', 'Rikks', 'Mara'],
  elias: ['Elias Thorne', 'Elias'],
  vivienne: ['Vivienne Thorne', 'Vivienne'],
  aris: ['Dr. Aris Thorne', 'Aris Thorne', 'Aris'],
  mallory: ['Sergeant Vance', 'Sgt. Vance', 'Mallory Vance', 'Mallory'],
  clara: ['Clara Bellwether', 'Clara'],
  robin: ['Robin'],
};

const IGNORED_PREFIX_LABELS = new Set(['victim', 'suspect', 'innocent', 'killer', 'assistant']);

const HONORIFIC_ROLE_PREFIXES = /^(?:the|madame|professor|prof\.?|captain|capt\.?|doctor|dr\.?|lady|lord|sir|detective|inspector|general|colonel|father|sister|brother|coach|judge|mayor|senator|prince|princess|king|queen|chef)\b/i;

export function ensureRoleTitleHasThe(rawRole: string): string {
  const trimmed = (rawRole || '').trim();
  if (!trimmed) return 'The Suspect';
  const mapped = LEGACY_PLACEHOLDER_TO_ROLE[trimmed.toLowerCase()];
  if (mapped) return mapped;
  if (/^the\s+/i.test(trimmed)) return trimmed;
  // Single-word role nouns (e.g. "Tycoon", "Artist", "Doctor", "Sergeant", "Entrepreneur", "Caretaker")
  // or multi-word role titles that don't start with an honorific name prefix get "The " prepended
  if (!trimmed.includes(' ') || !HONORIFIC_ROLE_PREFIXES.test(trimmed)) {
    return `The ${trimmed}`;
  }
  return trimmed;
}

/**
 * Returns the character's Role / Title (e.g. "The Star", "The Sister", "The Runner-Up").
 * Never returns a fake placeholder person name.
 */
export function getBaseCharacterRoleTitle(char: any): string {
  if (!char) return 'The Suspect';
  const orig = String(
    char.originalRoleTitle || char.profile_data?.original_role_title || ''
  ).trim();
  if (orig) return ensureRoleTitleHasThe(orig);

  const parts = (char.name || '').split('|');
  const rawBase = (parts[0] || '').trim();
  const rawTitle = (parts[1] || '').trim();

  if (rawTitle) {
    return ensureRoleTitleHasThe(rawTitle);
  }

  if (rawBase) {
    return ensureRoleTitleHasThe(rawBase);
  }

  return char.is_victim ? 'The Victim' : 'The Suspect';
}

/**
 * Bidirectionally adapts a gendered role title when a guest of a different gender is cast into the role.
 * Preserves default role titles when the guest matches the role's default gender.
 */
export function adaptRoleTitleForGuestGender(
  roleTitle: string,
  guestGender?: string | null
): string {
  const cleanRole = (roleTitle || '').trim();
  const g = String(guestGender || '').toLowerCase().trim();
  const isFemale = g === 'female' || g === 'f' || g === 'woman';
  const isMale = g === 'male' || g === 'm' || g === 'man';

  if (isFemale) {
    if (/^the husband$/i.test(cleanRole)) return 'The Host';
    if (/^the brother-in-law$/i.test(cleanRole)) return 'The Sister-in-Law';
    if (/^the brother$/i.test(cleanRole)) return 'The Sister';
    if (/^the boyfriend$/i.test(cleanRole)) return 'The Girlfriend';
  } else if (isMale) {
    if (/^the wife$/i.test(cleanRole)) return 'The Spouse';
    if (/^the sister-in-law$/i.test(cleanRole)) return 'The Brother-in-Law';
    if (/^the sister$/i.test(cleanRole)) return 'The Brother';
    if (/^the mistress$/i.test(cleanRole)) return 'The Secret Lover';
    if (/^the girlfriend$/i.test(cleanRole)) return 'The Boyfriend';
  }
  return cleanRole;
}

/**
 * Adapts a character's outfit description to match the assigned guest's gender
 * so AI portrait & clue generation never dresses a male guest in a cocktail dress or vice versa.
 */
export function adaptOutfitForGuestGender(
  outfit: string,
  guestGender?: string | null
): string {
  if (!outfit) return '';
  const g = String(guestGender || '').toLowerCase().trim();
  const isFemale = g === 'female' || g === 'f' || g === 'woman' || g === 'feminine';
  const isMale = g === 'male' || g === 'm' || g === 'man' || g === 'masculine';

  let result = outfit;
  if (isMale) {
    result = result
      .replace(
        /\ban emerald green silk midi dress or velvet jumpsuit\b/gi,
        'an emerald green velvet dinner jacket over a crisp dark dress shirt'
      )
      .replace(
        /\ba shimmering silver sweater dress or satin blouse with tailored trousers\b/gi,
        'a shimmering silver merino knit sweater layered over a charcoal dress shirt with tailored trousers'
      )
      .replace(
        /\ba gold sequin or scarlet cocktail dress\b/gi,
        'a tailored scarlet or gold-accented velvet evening jacket and dark dress trousers'
      )
      .replace(
        /\ba champagne or rose-gold silk slip dress,\s*sparkling drop earrings,\s*and resort evening heels\b/gi,
        'a champagne or ivory linen dinner jacket, open-collar silk resort shirt, and tailored evening loafers'
      )
      .replace(
        /\ba chic tailored linen or satin two-piece resort set,\s*layered gold necklaces,\s*and designer sunglasses\b/gi,
        'a sharp tailored linen resort blazer over a fitted dark crew-neck, tailored trousers, and designer sunglasses'
      )
      .replace(
        /\ban emerald or black satin cocktail dress,\s*sleek styling,\s*and a small clutch or touch-up kit\b/gi,
        'a sleek black or emerald silk-blend evening shirt, tailored dark dress trousers, and a luxury dress watch'
      )
      .replace(
        /\ba white or pastel silk halter dress,\s*delicate gold jewelry,\s*and strappy resort heels\b/gi,
        'a crisp white or pastel tailored linen dress shirt, cream resort trousers, and woven leather loafers'
      )
      .replace(/\b(?:midi|cocktail|sweater|evening|slip|halter)\s+dress\b/gi, 'tailored evening jacket')
      .replace(/\bsatin blouse\b/gi, 'satin dress shirt')
      .replace(/\bsilk blouse\b/gi, 'silk dress shirt')
      .replace(/\b(?:statement|strappy|resort|evening|gold|silver|black|red|crystal|sparkly|satin|velvet|suede|high)\s+heels\b/gi, 'polished leather dress shoes')
      .replace(/\b(?:stilettos|high\s+heels)\b/gi, 'polished leather dress shoes')
      .replace(/\band heels\b/gi, 'and polished dress shoes')
      .replace(/\bheels\b/gi, 'polished leather dress shoes')
      .replace(/\bsparkling drop earrings\b/gi, 'a luxury dress watch')
      .replace(/\bdark berry lipstick\b/gi, 'sharp holiday grooming')
      .replace(/\bbold holiday makeup\b/gi, 'sharp tailored holiday styling');
  } else if (isFemale) {
    // Only convert purely masculine outfits (skip strings that already offer feminine gown/dress/jumpsuit options)
    const alreadyHasFeminineOption = /\b(?:dress|gown|jumpsuit|skirt|blouse|heels)\b/i.test(result);
    if (!alreadyHasFeminineOption) {
      result = result
        .replace(
          /\ba navy cable-knit sweater layered over a crisp Oxford shirt,\s*dark chinos\b/gi,
          'a chic navy cashmere off-the-shoulder sweater or silk holiday blouse with a satin midi skirt or tailored high-waisted evening trousers'
        )
        .replace(
          /\ba tailored velvet blazer or cashmere turtleneck in deep crimson or forest green,\s*dark tailored trousers,\s*and a luxury dress watch\b/gi,
          'a tailored crimson or forest-green velvet evening dress or chic velvet jumpsuit with gold statement jewelry and evening heels'
        )
        .replace(
          /\ba charcoal or navy suit jacket,\s*crisp white shirt,\s*silk pocket square,\s*and expensive leather dress shoes\b/gi,
          'a sleek charcoal or navy satin cocktail dress or tailored feminine evening blazer with gold jewelry and statement heels'
        )
        .replace(/\bcrisp Oxford shirt\b/gi, 'silk holiday blouse')
        .replace(/\bOxford shirt\b/gi, 'silk blouse')
        .replace(/\bcrisp white shirt\b/gi, 'crisp silk blouse')
        .replace(/\bdark chinos\b/gi, 'a satin midi skirt or tailored high-waisted evening trousers')
        .replace(/\bchinos\b/gi, 'tailored high-waisted trousers')
        .replace(/\bsuit jacket\b/gi, 'tailored evening dress or feminine velvet blazer')
        .replace(/\bdinner jacket\b/gi, 'silk evening gown or velvet cocktail dress')
        .replace(/\bsilk pocket square\b/gi, 'gold statement earrings')
        .replace(/\bpocket square\b/gi, 'statement jewelry')
        .replace(/\bexpensive leather dress shoes\b/gi, 'statement evening heels')
        .replace(/\bleather dress shoes\b/gi, 'statement heels or chic evening flats')
        .replace(/\bdress shoes\b/gi, 'statement heels')
        .replace(/\bluxury dress watch\b/gi, 'gold statement jewelry and evening heels');
    }
  }
  return result;
}

/**
 * Extracts a single, deterministic canonical costume (Option 1 + Signature Color + Mandatory Accessories)
 * for AI portrait and clue scene generation so a character wears the EXACT same outfit & color
 * in every single photo throughout the mystery (never alternating between Option 1, Option 2, and Option 3).
 *When upperBodyOnly is true (Stage 1 waist-up character portraits), strips footwear and lower-leg garment terms
 * so the image generator never zooms out to a full-body shot to show shoes or trousers.
 */
export function extractCanonicalSingleAiOutfit(
  rawOutfit: string,
  guestGender?: string | null,
  options?: {
    upperBodyOnly?: boolean;
    signatureColor?: string | null;
  }
): string {
  if (!rawOutfit) return '';

  // 1. Preserve any trailing mandatory prop note like "(paired with your matching silver snowflake hairpin)"
  const trailingPropMatch = rawOutfit.match(/\(([^)]*(?:hairpin|brooch|watch|glasses|earrings|necklace)[^)]*)\)/i);
  const trailingProp = trailingPropMatch
    ? trailingPropMatch[1].replace(/\byour\b/gi, 'their').trim()
    : '';

  // 2. If the outfit string lists "Option 1 — ...; Option 2 — ...", lock strictly to Option 1
  let singleOption = rawOutfit;
  const opt1Match = rawOutfit.match(/Option\s*1\s*(?:—|–|-|:)\s*([^;.]+)/i);
  if (opt1Match && opt1Match[1]) {
    singleOption = opt1Match[1].trim();
  } else {
    // Strip any prefix label like "Sharp holiday host attire:" before splitting options
    const afterColon = rawOutfit.includes(':') ? rawOutfit.split(':').slice(1).join(':').trim() : rawOutfit;
    singleOption = afterColon.split(/;\s*Option\s*2/i)[0].trim();
  }

  // 3. Adapt for guest gender (Male <-> Female)
  let adapted = adaptOutfitForGuestGender(singleOption, guestGender);

  // 4. Collapse "A or B" garment alternatives to the first canonical choice so AI never flips between two styles
  adapted = adapted
    .replace(/\b(off-the-shoulder sweater)\s+or\s+silk\s+(?:holiday\s+)?blouse\b/gi, '$1')
    .replace(/\b(silk midi dress)\s+or\s+velvet\s+jumpsuit\b/gi, '$1')
    .replace(/\b(sweater dress)\s+or\s+satin\s+blouse\b/gi, '$1')
    .replace(/\b(gold sequin)\s+or\s+scarlet\s+(cocktail dress)\b/gi, '$1 $2')
    .replace(/\b(velvet evening dress)\s+or\s+chic\s+velvet\s+jumpsuit\b/gi, '$1')
    .replace(/\b(satin cocktail dress)\s+or\s+tailored\s+feminine\s+evening\s+blazer\b/gi, '$1')
    .replace(/\b(satin midi skirt)\s+or\s+tailored\s+high-waisted\s+(?:evening\s+)?trousers\b/gi, '$1');

  // 5. Re-attach mandatory prop/hairpin if it wasn't inside Option 1
  if (trailingProp && !adapted.toLowerCase().includes(trailingProp.toLowerCase().slice(0, 12))) {
    adapted = `${adapted} (${trailingProp})`;
  }

  // 6. For Stage 1 Waist-Up Portraits, strip footwear & lower-body triggers that cause full-body zoom-outs
  if (options?.upperBodyOnly) {
    adapted = adapted
      .replace(/,?\s*\b(?:with|and)\s+(?:statement|strappy|resort|evening|polished\s+leather|expensive\s+leather|woven\s+leather)?\s*(?:heels|stilettos|dress\s+shoes|loafers|shoes|boots|flats)\b/gi, '')
      .replace(/,?\s*\b(?:with|and)\s+(?:a\s+satin\s+midi\s+skirt|tailored\s+high-waisted\s+(?:evening\s+)?trousers|dark\s+chinos|dark\s+tailored\s+trousers|dark\s+dress\s+trousers|cream\s+resort\s+trousers)\b/gi, '')
      .trim();
  }

  const sigColor = (options?.signatureColor || '').trim();
  if (sigColor && !adapted.toLowerCase().includes(sigColor.toLowerCase())) {
    adapted = `[Signature Color: ${sigColor}] ${adapted}`;
  } else if (sigColor) {
    adapted = `[Signature Color: ${sigColor}] ${adapted}`;
  }

  return adapted.replace(/\s+/g, ' ').trim();
}

/**
 * Adapts self-referential gendered nouns in character outlines, act summaries, and bios
 * when a guest of the opposite gender is cast (e.g. "younger neighbour brother" <-> "younger neighbour sister").
 */
export function adaptBioForGuestGender(
  text: string,
  guestGender?: string | null
): string {
  if (!text) return '';
  const g = String(guestGender || '').toLowerCase().trim();
  const isFemale = g === 'female' || g === 'f' || g === 'woman' || g === 'feminine';
  const isMale = g === 'male' || g === 'm' || g === 'man' || g === 'masculine';

  let result = text;
  if (isFemale) {
    result = result
      .replace(/\byounger neighbour brother\b/gi, 'younger neighbour sister')
      .replace(/\byounger neighbor brother\b/gi, 'younger neighbor sister')
      .replace(/\bneighbour brother\b/gi, 'neighbour sister')
      .replace(/\bneighbor brother\b/gi, 'neighbor sister')
      .replace(/\b(little|younger|older|big)\s+brother\b/gi, '$1 sister')
      .replace(/\blike a brother\b/gi, 'like a sister')
      .replace(/\bfrat brother\b/gi, 'sorority sister')
      .replace(/\bbest man\b/gi, 'maid of honor')
      .replace(/\bgroomsman\b/gi, 'bridesmaid')
      .replace(/\bgolden boy\b/gi, 'golden girl');
  } else if (isMale) {
    result = result
      .replace(/\byounger neighbour sister\b/gi, 'younger neighbour brother')
      .replace(/\byounger neighbor sister\b/gi, 'younger neighbor brother')
      .replace(/\bneighbour sister\b/gi, 'neighbour brother')
      .replace(/\bneighbor sister\b/gi, 'neighbor brother')
      .replace(/\b(little|younger|older|big)\s+sister\b/gi, '$1 brother')
      .replace(/\blike a sister\b/gi, 'like a brother')
      .replace(/\bsorority sister\b/gi, 'frat brother')
      .replace(/\bmaid of honor\b/gi, 'best man')
      .replace(/\bbridesmaid\b/gi, 'groomsman')
      .replace(/\bgolden girl\b/gi, 'golden boy');
  }
  return result;
}

/**
 * Adapts outfit reference image URLs so that a female guest cast in a male-default or adaptable role
 * always sees feminine outfit reference photos, and a male guest always sees masculine outfit reference photos.
 */
export function adaptOutfitReferenceImagesForGuestGender(
  images: string[],
  guestGender?: string | null
): string[] {
  if (!Array.isArray(images) || images.length === 0) return [];
  const g = String(guestGender || '').toLowerCase().trim();
  const isFemale = g === 'female' || g === 'f' || g === 'woman' || g === 'feminine';
  const isMale = g === 'male' || g === 'm' || g === 'man' || g === 'masculine';

  // Auto-expand single Christmas Nightmare outfit image (/outfits/christmas/<role>-1.jpg) to all 3 looks
  let normalizedImages = [...images];
  const firstImg = String(normalizedImages[0] || '').trim();
  const xmasSingleMatch = firstImg.match(/^(\/outfits\/christmas\/(husband|wife|sister|mistress|coworker|bestie))-\d+\.jpg$/i);
  if (xmasSingleMatch && normalizedImages.length < 3) {
    const basePrefix = xmasSingleMatch[1];
    normalizedImages = [`${basePrefix}-1.jpg`, `${basePrefix}-2.jpg`, `${basePrefix}-3.jpg`];
  }

  if (!isFemale && !isMale) {
    return normalizedImages;
  }

  // 1. Check for Love On The Rocks dual-gender roles (/outfits/lotr/<role>-(m|f)-<1..3>.jpg)
  const lotrDualMatch = firstImg.match(/^(\/outfits\/lotr\/[a-z-]+)-(?:m|f)-\d+\.jpg$/i);
  if (lotrDualMatch) {
    const prefix = lotrDualMatch[1];
    const genderCode = isFemale ? 'f' : 'm';
    return [`${prefix}-${genderCode}-1.jpg`, `${prefix}-${genderCode}-2.jpg`, `${prefix}-${genderCode}-3.jpg`];
  }

  // 2. Check for Love On The Rocks female-default roles when a male guest is cast
  if (isMale && /^\/outfits\/lotr\/the-(?:star|sister|glam-artist|runner-up)-\d+\.jpg$/i.test(firstImg)) {
    if (firstImg.includes('the-star-')) {
      return ['/outfits/lotr/the-host-m-1.jpg', '/outfits/lotr/the-host-m-2.jpg', '/outfits/lotr/the-host-m-3.jpg'];
    }
    if (firstImg.includes('the-sister-')) {
      return ['/outfits/lotr/the-ex-m-1.jpg', '/outfits/lotr/the-ex-m-2.jpg', '/outfits/lotr/the-ex-m-3.jpg'];
    }
    if (firstImg.includes('the-glam-artist-')) {
      return ['/outfits/lotr/the-producer-plant-m-1.jpg', '/outfits/lotr/the-producer-plant-m-2.jpg', '/outfits/lotr/the-producer-plant-m-3.jpg'];
    }
    if (firstImg.includes('the-runner-up-')) {
      return ['/outfits/lotr/the-superfan-m-1.jpg', '/outfits/lotr/the-superfan-m-2.jpg', '/outfits/lotr/the-superfan-m-3.jpg'];
    }
  }

  // 3. Map Christmas Nightmare & individual images across all 3 looks (-1, -2, -3)
  const christmasMaleToFemaleRole: Record<string, string> = {
    bestie: 'sister',
    husband: 'wife',
    coworker: 'mistress',
  };
  const christmasFemaleToMaleRole: Record<string, string> = {
    wife: 'husband',
    sister: 'bestie',
    mistress: 'coworker',
  };

  return normalizedImages.map(img => {
    const clean = String(img || '').trim();
    const xmasMatch = clean.match(/^\/outfits\/christmas\/(husband|wife|sister|mistress|coworker|bestie)-(\d+)\.jpg$/i);
    if (xmasMatch) {
      const roleKey = xmasMatch[1].toLowerCase();
      const num = xmasMatch[2];
      if (isFemale && christmasMaleToFemaleRole[roleKey]) {
        return `/outfits/christmas/${christmasMaleToFemaleRole[roleKey]}-${num}.jpg`;
      }
      if (isMale && christmasFemaleToMaleRole[roleKey]) {
        return `/outfits/christmas/${christmasFemaleToMaleRole[roleKey]}-${num}.jpg`;
      }
      return clean;
    }
    if (isFemale) {
      return clean.replace(/^(\/outfits\/lotr\/[a-z-]+)-m-(\d+\.jpg)$/i, '$1-f-$2');
    }
    if (isMale) {
      return clean.replace(/^(\/outfits\/lotr\/[a-z-]+)-f-(\d+\.jpg)$/i, '$1-m-$2');
    }
    return clean;
  });
}

export function getCharacterRoleTitle(char: any): string {
  if (!char) return 'The Suspect';
  const baseTitle = getBaseCharacterRoleTitle(char);
  const profile = char.profile_data || {};
  if (profile.keep_original_role_gender === true) {
    return baseTitle;
  }
  const guestGender =
    char?.assignedFriend?.gender || profile.gender || char?.gender || null;
  return adaptRoleTitleForGuestGender(baseTitle, guestGender);
}

/**
 * Returns the character's optional honorific/prefix (e.g. "Captain", "Dr."),
 * ignoring legacy role tags like "Victim" or "Suspect" that were stored in slot 2.
 */
export function getCharacterPrefix(char: any): string {
  if (!char) return '';
  const parts = (char.name || '').split('|');
  const rawPrefix = (parts[2] || '').trim();
  if (!rawPrefix || IGNORED_PREFIX_LABELS.has(rawPrefix.toLowerCase())) {
    return '';
  }
  return rawPrefix;
}

/**
 * Splits a full guest name (e.g. "Sarah Jenkins") into firstName, lastName, and fullName.
 */
export function splitGuestNameParts(rawName?: string | null): {
  firstName: string;
  lastName: string;
  fullName: string;
} {
  const cleaned = String(rawName || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return { firstName: '', lastName: '', fullName: '' };
  }
  const parts = cleaned.split(' ');
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: '', fullName: parts[0] };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
    fullName: cleaned,
  };
}

/**
 * Extracts structured first name, last name, and full name for an assigned guest on a character.
 */
export function getCharacterNameParts(char: any): {
  firstName: string;
  lastName: string;
  fullName: string;
  hasRealGuest: boolean;
} {
  if (!char) {
    return { firstName: '', lastName: '', fullName: 'The Suspect', hasRealGuest: false };
  }
  const profile = char.profile_data || {};
  const roleTitle = getCharacterRoleTitle(char);
  const rawGuestName =
    profile.guest_name !== undefined
      ? String(profile.guest_name || '').trim()
      : String(profile.name || '').trim();

  if (!rawGuestName || rawGuestName.toLowerCase() === roleTitle.toLowerCase()) {
    return {
      firstName: roleTitle,
      lastName: '',
      fullName: roleTitle,
      hasRealGuest: false,
    };
  }

  const parsed = splitGuestNameParts(rawGuestName);
  const explicitFirst = String(profile.first_name || '').trim();
  const explicitLast = String(profile.last_name || '').trim();
  const combinedExplicit = [explicitFirst, explicitLast].filter(Boolean).join(' ').trim();
  const explicitMatchesRaw =
    Boolean(combinedExplicit) &&
    combinedExplicit.toLowerCase() === parsed.fullName.toLowerCase();

  const firstName =
    (explicitMatchesRaw ? explicitFirst : parsed.firstName) || parsed.firstName || rawGuestName;
  const lastName = explicitMatchesRaw ? explicitLast : parsed.lastName;
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || parsed.fullName || rawGuestName;

  return {
    firstName,
    lastName,
    fullName,
    hasRealGuest: true,
  };
}

/**
 * Returns true if a real guest/friend from the user's roster is assigned to this character.
 */
export function hasAssignedGuest(char: any): boolean {
  const profile = char?.profile_data || {};
  if (profile.guest_name === '') return false;
  const roleTitle = getCharacterRoleTitle(char).toLowerCase();
  const guestName = String(profile.guest_name || profile.name || '').trim();
  if (guestName && guestName.toLowerCase() !== roleTitle) {
    return true;
  }
  return Boolean(profile.guest_id);
}

/**
 * Returns the name to display for a character across the UI and clues:
 * - If a friend/guest is tagged to the character, returns that friend's full name (e.g. "Sarah Jenkins").
 * - Supports format: 'full' (default), 'first', 'last', or 'disambiguated' (First Name unless 2+ guests share that first name).
 * - If no friend is tagged yet, returns the character's Role / Title (e.g. "The Star", "The Sister") - NEVER a fake name.
 */
export function getCharacterDisplayName(
  char: any,
  options?: {
    includePrefix?: boolean;
    format?: 'full' | 'first' | 'last' | 'disambiguated';
    allCharacters?: any[];
  }
): string {
  if (!char) return 'The Suspect';
  const roleTitle = getCharacterRoleTitle(char);
  const prefix = options?.includePrefix ? getCharacterPrefix(char) : '';
  const parts = getCharacterNameParts(char);

  if (parts.hasRealGuest) {
    const fmt = options?.format || 'full';
    let chosen = parts.fullName;

    if (fmt === 'first') {
      chosen = parts.firstName || parts.fullName;
    } else if (fmt === 'last') {
      chosen = parts.lastName || parts.firstName || parts.fullName;
    } else if (fmt === 'disambiguated' && Array.isArray(options?.allCharacters)) {
      const sameFirstCount = options!.allCharacters.filter((other) => {
        const otherParts = getCharacterNameParts(other);
        return (
          otherParts.hasRealGuest &&
          otherParts.firstName.toLowerCase() === parts.firstName.toLowerCase()
        );
      }).length;
      chosen = sameFirstCount > 1 ? parts.fullName : parts.firstName || parts.fullName;
    }

    return prefix ? `${prefix} ${chosen}` : chosen;
  }

  return prefix ? `${prefix} ${roleTitle}` : roleTitle;
}

/**
 * Returns the uppercase initial(s) for a character based on the assigned guest's name.
 * If allCharacters is provided and two guests share the same first initial (e.g. Sarah Jenkins & Sophie Patel),
 * automatically disambiguates using both initials ("S.J." vs "S.P.") when a last name is present.
 */
export function getCharacterInitial(char: any, allCharacters?: any[]): string {
  if (!char) return '?';
  const parts = getCharacterNameParts(char);
  if (parts.hasRealGuest && parts.firstName) {
    const firstAlpha = parts.firstName.match(/\p{L}/u);
    if (firstAlpha) {
      const fInit = firstAlpha[0].toUpperCase();
      if (parts.lastName && Array.isArray(allCharacters) && allCharacters.length > 1) {
        const sameInitCount = allCharacters.filter((other) => {
          const op = getCharacterNameParts(other);
          const m = op.firstName?.match(/\p{L}/u);
          return op.hasRealGuest && m && m[0].toUpperCase() === fInit;
        }).length;
        if (sameInitCount > 1) {
          const lastAlpha = parts.lastName.match(/\p{L}/u);
          if (lastAlpha) {
            return `${fInit}.${lastAlpha[0].toUpperCase()}.`;
          }
        }
      }
      return fInit;
    }
  }
  const roleTitle = getCharacterRoleTitle(char).replace(/^The\s+/i, '').trim();
  const roleAlpha = roleTitle.match(/\p{L}/u);
  return roleAlpha ? roleAlpha[0].toUpperCase() : '?';
}

/**
 * Returns dynamic pronouns for a character based on the assigned guest's gender.
 * Defaults to he/him/his/he's when male or unassigned adaptable, and switches to she/her/her/she's when female.
 */
export function getCharacterPronouns(char: any): {
  he: string;
  him: string;
  his: string;
  hes: string;
} {
  const profile = char?.profile_data || {};
  const rawGender = String(
    char?.assignedFriend?.gender || profile.gender || char?.gender || ''
  )
    .toLowerCase()
    .trim();
  const isFemale =
    rawGender === 'female' ||
    rawGender === 'feminine' ||
    rawGender === 'f' ||
    rawGender === 'woman' ||
    rawGender.includes('she');

  if (isFemale) {
    return { he: 'she', him: 'her', his: 'her', hes: "she's" };
  }
  return { he: 'he', him: 'him', his: 'his', hes: "he's" };
}

export function extractSkinColorFromAvatarUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/[&?]skinColor=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function getFriendlySkinColor(hex: string | null): string {
  if (!hex) return '';
  const cleanHex = hex.replace('#', '').toLowerCase();
  const mapping: Record<string, string> = {
    ffe0bd: 'porcelain skin tone',
    ffcd94: 'fair skin tone',
    eac086: 'light skin tone',
    d08b5b: 'olive skin tone',
    ae5d29: 'light brown skin tone',
    '8d5524': 'medium brown skin tone',
    '614335': 'dark brown skin tone',
    '3b2219': 'deep dark skin tone',
  };
  return mapping[cleanHex] || '';
}

export function extractUrlParam(url: string | null | undefined, param: string): string | null {
  if (!url) return null;
  const regex = new RegExp(`[&?]${param}=([^&]+)`);
  const match = url.match(regex);
  return match ? decodeURIComponent(match[1]) : null;
}

export function getGuestPhysicalDescription(profileData: any, gender: string | null): string {
  if (!profileData) return '';

  const rawEyeColor = profileData.eye_color || profileData.eyeColor || '';
  const eyeColor = rawEyeColor.toLowerCase().includes('hazel')
    ? 'natural hazel (warm light brown and olive green) eyes'
    : rawEyeColor
    ? `${rawEyeColor.toLowerCase()} eyes`
    : '';

  const url = profileData.avatar_url || profileData.avatarUrl || '';
  const hairHex = extractHairColorFromAvatarUrl(url);
  const hairColor = getFriendlyHairColor(hairHex);
  const hairLength = extractHairLengthFromAvatarUrl(url);
  const hairTexture = extractHairTextureFromAvatarUrl(url);
  const hairStyleCut = (extractUrlParam(url, 'hairStyle') || profileData.hairStyle || '').trim();
  const faceShape = (extractUrlParam(url, 'faceShape') || profileData.faceShape || '').trim();
  const likenessNotes = (extractUrlParam(url, 'likenessNotes') || profileData.likenessNotes || '').trim();
  const topParam = extractUrlParam(url, 'top');

  const skinHex = extractSkinColorFromAvatarUrl(url);
  const skinColor = getFriendlySkinColor(skinHex);
  const ethnicity = (profileData.ethnicity || '').trim();
  const height = (profileData.height || '').trim();
  const build = (extractUrlParam(url, 'build') || profileData.build || '').trim();
  const rawAge = (extractUrlParam(url, 'age') || profileData.age || '').trim().toLowerCase();
  const rawFacialHair = (
    extractUrlParam(url, 'facialHairStyle') ||
    extractUrlParam(url, 'facialHair') ||
    ''
  ).trim();
  const rawAccessories = (extractUrlParam(url, 'accessories') || '').trim();
  const rawDistinctive = (extractUrlParam(url, 'distinctiveFeatures') || '').trim();

  const currentGender = profileData.gender || gender || '';
  const lowerGender = currentGender.toLowerCase();
  const isMasculine =
    lowerGender.includes('masc') || lowerGender === 'male' || lowerGender === 'm';

  const parts: string[] = [];

  if (currentGender) {
    parts.push(lowerGender);
  }
  if (rawAge === 'old' || rawAge === 'mature') {
    parts.push('around 55 years old (mature adult)');
  } else if (rawAge === 'middle_aged' || rawAge === 'adult') {
    parts.push('around 38 years old');
  } else {
    parts.push('around 25 years old');
  }
  if (height && height.toLowerCase() !== 'unspecified') {
    parts.push(`${height.toLowerCase()} height`);
  }
  if (build && build.toLowerCase() !== 'unspecified' && build.toLowerCase() !== 'none') {
    parts.push(`${build.toLowerCase()} build`);
  }
  if (ethnicity && ethnicity.toLowerCase() !== 'unspecified') {
    parts.push(ethnicity);
  }
  if (skinColor) {
    parts.push(skinColor);
  }
  if (faceShape) {
    parts.push(`${faceShape.toLowerCase()} facial bone structure`);
  }

  // Hair style, length, texture & color
  if (hairColor) {
    const styleSuffix =
      hairStyleCut && hairStyleCut !== 'Natural / Classic'
        ? ` styled as a ${hairStyleCut.toLowerCase()}`
        : '';
    if (hairLength && hairLength !== 'Bald') {
      if (['Hijab', 'Turban', 'Beanie', 'Baseball Cap'].includes(hairLength)) {
        parts.push(`${hairColor.toLowerCase()} hair under a ${hairLength.toLowerCase()}`);
      } else if (hairLength === 'Buzz / Crew Cut') {
        parts.push(`ultra-short clipper buzz cut ${hairColor.toLowerCase()} hair`);
      } else {
        const textureStr = hairTexture ? ` ${hairTexture.toLowerCase()}` : ' straight';
        const isCurly =
          textureStr.includes('curly') ||
          textureStr.includes('loose curls') ||
          textureStr.includes('coily');
        if (isMasculine && hairLength === 'Medium') {
          parts.push(
            isCurly
              ? `men's medium-length voluminous curly haircut (thick, defined 3.5-inch ${hairColor.toLowerCase()} curls on top and over the upper forehead, cropped above the collar${styleSuffix})`
              : `men's medium-length barbershop haircut (cropped above the ears and collar,${textureStr} texture ${hairColor.toLowerCase()} hair${styleSuffix}, strictly not long hair)`
          );
        } else if (isMasculine && hairLength === 'Short') {
          parts.push(
            isCurly
              ? `men's thick curly crop haircut (voluminous, defined 2.5 to 3.5 inch ${hairColor.toLowerCase()} curls on top falling slightly onto the upper forehead with neat tapered sides${styleSuffix}, strictly not a flat buzzcut)`
              : `men's short barbershop haircut (neat tapered sides, styled${textureStr} texture ${hairColor.toLowerCase()} hair on top${styleSuffix})`
          );
        } else if (isMasculine && hairLength === 'Shoulder-Length') {
          parts.push(
            `men's shoulder-length,${textureStr} texture ${hairColor.toLowerCase()} hair${styleSuffix}`
          );
        } else if (!isMasculine && hairLength === 'Very Long') {
          parts.push(
            `very long${textureStr} texture ${hairColor.toLowerCase()} hair cascading well past the shoulders and chest${styleSuffix} (strictly long hair worn down — never a bob)`
          );
        } else if (!isMasculine && hairLength === 'Long') {
          parts.push(
            `long${textureStr} texture ${hairColor.toLowerCase()} hair falling well past the shoulders and collarbones down to the chest${styleSuffix} (strictly long hair worn down past the shoulders — never a short bob)`
          );
        } else if (!isMasculine && hairLength === 'Shoulder-Length') {
          parts.push(
            `shoulder-length / collarbone-grazing${textureStr} texture ${hairColor.toLowerCase()} hair${styleSuffix}`
          );
        } else if (!isMasculine && hairLength === 'Medium') {
          parts.push(
            `medium chin-to-neck length${textureStr} texture ${hairColor.toLowerCase()} bob haircut above the shoulders${styleSuffix}`
          );
        } else {
          parts.push(
            `${hairLength.toLowerCase()} length,${textureStr} texture ${hairColor.toLowerCase()} hair${styleSuffix}`
          );
        }
      }
    } else if (hairLength === 'Bald' || topParam === 'none' || topParam === 'noHair') {
      parts.push('bald / no hair');
    } else if (topParam) {
      const cleanTop = topParam
        .replace(/([A-Z])/g, ' $1')
        .toLowerCase()
        .replace(/[0-9]/g, '')
        .trim();
      parts.push(`${cleanTop} ${hairColor.toLowerCase()} hair${styleSuffix}`);
    } else {
      parts.push(`${hairColor.toLowerCase()} hair${styleSuffix}`);
    }
  } else if (hairLength === 'Bald' || topParam === 'none' || topParam === 'noHair') {
    parts.push('bald / no hair');
  }

  if (eyeColor) {
    parts.push(eyeColor);
  }

  const facialHairProb = extractUrlParam(url, 'facialHairProbability');
  if (rawFacialHair && rawFacialHair.toLowerCase() !== 'none' && facialHairProb !== '0') {
    const cleanFacialHair =
      rawFacialHair === 'stubbleLight'
        ? 'light 5 o’clock shadow stubble'
        : rawFacialHair === 'goatee'
          ? 'trimmed goatee'
          : rawFacialHair
              .replace(/([A-Z])/g, ' $1')
              .toLowerCase()
              .replace(/[0-9]/g, '')
              .trim();
    parts.push(`${cleanFacialHair} facial hair`);
  } else if (isMasculine) {
    parts.push('strictly clean-shaven face (no beard, no facial hair)');
  }

  const accProb = extractUrlParam(url, 'accessoriesProbability');
  if (rawAccessories && rawAccessories.toLowerCase() !== 'none' && accProb !== '0') {
    const cleanAcc =
      rawAccessories === 'prescription01' || rawAccessories === 'prescription02'
        ? 'prescription glasses'
        : rawAccessories === 'kurt'
        ? 'thick retro glasses'
        : rawAccessories
            .replace(/([A-Z])/g, ' $1')
            .toLowerCase()
            .replace(/[0-9]/g, '')
            .trim();
    parts.push(`wearing ${cleanAcc}`);
  } else {
    parts.push('no glasses');
  }

  if (rawDistinctive && rawDistinctive.toLowerCase() !== 'none') {
    parts.push(`distinctive features: ${rawDistinctive.toLowerCase()}`);
  }

  if (likenessNotes) {
    parts.push(`specific likeness details: ${likenessNotes}`);
  }

  return parts.join(', ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toHandleSlug(name: string): string {
  const firstPart = (name || '')
    .replace(/^the\s+/i, '')
    .trim()
    .split(/\s+/)[0] || 'star';
  return firstPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'star';
}

function buildAiReplacementForCharacter(
  char: any,
  displayName: string,
  charToRefIdMap?: Map<string, number>
): string {
  const profile = char.profile_data || {};
  const genderStr =
    char?.assignedFriend?.gender || profile.gender || char.gender || '';
  const desc = getGuestPhysicalDescription(profile, genderStr);

  let outfit = profile.outfit_advice || '';
  if (!outfit) {
    const pres =
      (genderStr || '').toLowerCase().includes('female') ||
      (genderStr || '').toLowerCase() === 'f'
        ? profile.presentation_female
        : profile.presentation_male;
    if (pres) {
      outfit = pres.outfit_advice || '';
    }
  }
  outfit = extractCanonicalSingleAiOutfit(outfit, genderStr, {
    upperBodyOnly: false,
    signatureColor: profile.color || null,
  });

  let mergedDesc = desc;
  if (outfit) {
    mergedDesc = desc ? `${desc}, wearing their locked signature outfit: ${outfit}` : `wearing their locked signature outfit: ${outfit}`;
  }

  const rawBase = (char.name || '').split('|')[0]?.trim();
  const roleTitle = getCharacterRoleTitle(char);
  const baseRoleTitle = getBaseCharacterRoleTitle(char);
  const refId =
    (rawBase && charToRefIdMap?.get(rawBase)) ||
    (roleTitle && charToRefIdMap?.get(roleTitle)) ||
    (baseRoleTitle && charToRefIdMap?.get(baseRoleTitle));

  if (refId !== undefined) {
    // Keep the inline token inside the scene action sentence concise so Gemini clearly tracks WHO is doing WHICH action,
    // while the CHARACTER VISUAL CONSISTENCY LOCK manifest below defines their full physical traits & outfit once.
    return `${displayName} [subject ${refId} matching Reference Image #${refId}]`;
  }

  return mergedDesc ? `${displayName} (${mergedDesc})` : displayName;
}

export function hydrateTextWithCharacters(
  text: string,
  characters: any[],
  mode: 'print' | 'ai' | 'role',
  charToRefIdMap?: Map<string, number>
): string {
  if (!text) return '';
  let hydrated = text;

  const charList = Array.isArray(characters) ? characters : [];
  if (charList.length === 0) {
    return hydrated.replace(/\{\{([A-Za-z0-9\s'._&-]+)\}\}/g, (_, rawToken) => {
      const token = String(rawToken).trim();
      if (/_initial$/i.test(token)) {
        const base = token.replace(/_initial$/i, '').replace(/^The\s+/i, '').trim();
        return base ? base.charAt(0).toUpperCase() : '?';
      }
      if (/_hes$/.test(token)) return "he's";
      if (/_Hes$/.test(token)) return "He's";
      if (/_he$/.test(token)) return 'he';
      if (/_He$/.test(token)) return 'He';
      if (/_him$/.test(token)) return 'him';
      if (/_Him$/.test(token)) return 'Him';
      if (/_his$/.test(token)) return 'his';
      if (/_His$/.test(token)) return 'His';
      if (/_sibling$/i.test(token)) return 'brother';
      if (/_spouse$/i.test(token)) return 'husband';
      if (/_inlaw$/i.test(token)) return 'brother-in-law';
      if (/_himself$/i.test(token)) return 'himself';
      return token;
    });
  }

  // Normalize legacy bracketed initials and hardcoded initial phrases before token replacement
  hydrated = hydrated
    .replace(/^\[Earlier incoming messages:[^\]]*\]\r?\n?/gim, '')
    .replace(/\bJ\s*\[\s*(\{\{[^}]+\}\}|Jeremy)\s*\]\s*:/gi, '$1:')
    .replace(/\bD\s*\[\s*(\{\{[^}]+\}\}|Dane)\s*\]\s*:/gi, '$1:')
    .replace(/\bR\s*\[\s*(\{\{[^}]+\}\}|Rikki)\s*\]\s*:/gi, '$1:')
    .replace(/\bDa-\s*\[\s*(\{\{[^}]+\}\}|Dane)\s*\]/gi, '$1')
    .replace(/\bLittle Heartless G\b/g, 'Little Heartless {{The Star_Initial}}')
    .replace(/(\.{3}\s*)S(\s+would be fully exposed)/g, '$1{{The Sister_Initial}}$2')
    .replace(/\byou know G would hate it\b/g, 'you know {{The Star_Initial}} would hate it')
    .replace(/\bcould u G\b/g, 'could u {{The Star_Initial}}')
    .replace(/\bTry Get G to talk\b/g, 'Try Get {{The Star_Initial}} to talk')
    .replace(/\bA spiralling\.\s*re:\s*G\s*&\s*C\b/g, '{{The Runner-Up_Initial}} spiralling. re: {{The Star_Initial}} & {{The Host_Initial}}')
    .replace(/\bC and G were in closet\b/g, '{{The Host_Initial}} and {{The Star_Initial}} were in closet')
    .replace(/\bM still hovering\b/g, '{{The Superfan_Initial}} still hovering')
    .replace(/\bPretty sure D used it\b/g, 'Pretty sure {{The Ex_Initial}} used it')
    .replace(/\bmuttering stuff about C\b/g, 'muttering stuff about {{The Host_Initial}}')
    .replace(/(Just don't put it on me\.\r?\n-\s*)R("?)/g, '$1{{The Hair & Makeup Artist_Initial}}$2')
    .replace(/(Wish me luck\r?\n-\s*)G("?)/g, '$1{{The Star_Initial}}$2');

  // Map all aliases (roleTitle, legacy baseName, nicknames) -> substitution value
  const tokenMap = new Map<string, string>();
  const subsequentTokenMap = new Map<string, string>();
  const tokenToCharKey = new Map<string, string>();
  const wordAliasMap = new Map<string, string>();
  const handleMap = new Map<string, string>();

  // Count first-name and full-name frequencies across assigned guests to auto-disambiguate duplicates
  const firstNameCounts = new Map<string, number>();
  const fullNameCounts = new Map<string, number>();
  charList.forEach((c) => {
    const np = getCharacterNameParts(c);
    if (np.hasRealGuest && np.firstName) {
      const fk = np.firstName.toLowerCase();
      firstNameCounts.set(fk, (firstNameCounts.get(fk) || 0) + 1);
    }
    if (np.hasRealGuest && np.fullName) {
      const flk = np.fullName.toLowerCase();
      fullNameCounts.set(flk, (fullNameCounts.get(flk) || 0) + 1);
    }
  });

  charList.forEach((char, charIdx) => {
    const charKey = String(char.id || char.name || charIdx);
    const parts = (char.name || '').split('|');
    const rawBase = (parts[0] || '').trim();
    const roleTitle = getCharacterRoleTitle(char);
    const baseRoleTitle = getBaseCharacterRoleTitle(char);
    const roleTitleWithoutThe = roleTitle.replace(/^The\s+/i, '').trim();
    const roleAlpha = roleTitleWithoutThe.match(/[A-Za-z]/);
    const roleInitial = roleAlpha ? roleAlpha[0].toUpperCase() : '?';

    const nameParts = getCharacterNameParts(char);
    const isDuplicateFirst =
      nameParts.hasRealGuest &&
      (firstNameCounts.get(nameParts.firstName.toLowerCase()) || 0) > 1;
    const isDuplicateFull =
      nameParts.hasRealGuest &&
      (fullNameCounts.get(nameParts.fullName.toLowerCase()) || 0) > 1;

    const fullDisplayName =
      mode === 'role'
        ? roleTitle
        : isDuplicateFull
        ? `${getCharacterDisplayName(char, { format: 'full' })} (${roleTitleWithoutThe})`
        : getCharacterDisplayName(char, { format: 'full' });

    const firstDisplayName =
      mode === 'role'
        ? roleTitle
        : isDuplicateFirst
        ? fullDisplayName
        : getCharacterDisplayName(char, { format: 'first' });

    const lastDisplayName =
      mode === 'role'
        ? roleTitle
        : getCharacterDisplayName(char, { format: 'last' });

    const charInitial =
      mode === 'role' ? roleInitial : getCharacterInitial(char, charList);
    const pronouns = getCharacterPronouns(char);
    const guestName = String(char.profile_data?.guest_name || char.profile_data?.name || '').trim();

    const firstMentionSubstitution =
      mode === 'ai'
        ? buildAiReplacementForCharacter(char, fullDisplayName, charToRefIdMap)
        : fullDisplayName;

    const subsequentMentionSubstitution =
      mode === 'ai'
        ? firstMentionSubstitution
        : firstDisplayName;

    const candidateKeys = new Set<string>();
    const fullRoleTitlesForChar = new Set<string>();
    if (roleTitle) {
      candidateKeys.add(roleTitle);
      fullRoleTitlesForChar.add(roleTitle);
    }
    if (roleTitleWithoutThe && roleTitleWithoutThe.length > 2) {
      candidateKeys.add(roleTitleWithoutThe);
    }
    if (baseRoleTitle) {
      candidateKeys.add(baseRoleTitle);
      fullRoleTitlesForChar.add(baseRoleTitle);
      const baseWithoutThe = baseRoleTitle.replace(/^the\s+/i, '').trim();
      if (baseWithoutThe.length > 2) {
        candidateKeys.add(baseWithoutThe);
      }
    }
    if (rawBase) {
      candidateKeys.add(rawBase);
      const extraNicknames = LEGACY_NICKNAMES_BY_BASE[rawBase.toLowerCase()] || [];
      extraNicknames.forEach((nick) => candidateKeys.add(nick));
    }
    if (guestName && guestName.length >= 2) {
      candidateKeys.add(guestName);
    }
    if (nameParts.hasRealGuest && nameParts.firstName.length >= 2 && !isDuplicateFirst) {
      candidateKeys.add(nameParts.firstName);
    }
    const originalRoleTitle = String(
      char.originalRoleTitle || char.profile_data?.original_role_title || ''
    ).trim();
    if (originalRoleTitle) {
      candidateKeys.add(originalRoleTitle);
      fullRoleTitlesForChar.add(originalRoleTitle);
      const origWithoutThe = originalRoleTitle.replace(/^the\s+/i, '').trim();
      if (origWithoutThe.length > 2) {
        candidateKeys.add(origWithoutThe);
      }
    }

    // Match if the character's role title matches any of our known DOA roles
    Object.entries(LEGACY_PLACEHOLDER_TO_ROLE).forEach(([legacyKey, mappedRole]) => {
      if (mappedRole.toLowerCase() === roleTitle.toLowerCase()) {
        candidateKeys.add(legacyKey);
        fullRoleTitlesForChar.add(mappedRole);
        const extraNicks = LEGACY_NICKNAMES_BY_BASE[legacyKey] || [];
        extraNicks.forEach((nick) => candidateKeys.add(nick));
      }
    });
    Object.entries(LEGACY_ROLES_BY_BASE).forEach(([baseKey, roleList]) => {
      if (roleList.some((r) => r.toLowerCase() === roleTitle.toLowerCase())) {
        candidateKeys.add(baseKey);
        roleList.forEach((r) => {
          candidateKeys.add(r);
          fullRoleTitlesForChar.add(r);
        });
        const extraNicks = LEGACY_NICKNAMES_BY_BASE[baseKey] || [];
        extraNicks.forEach((nick) => candidateKeys.add(nick));
      }
    });

    candidateKeys.forEach((key) => {
      const lower = key.toLowerCase();
      const isFemaleChar = pronouns.he === 'she';
      tokenMap.set(lower, firstMentionSubstitution);
      subsequentTokenMap.set(lower, subsequentMentionSubstitution);
      tokenToCharKey.set(lower, charKey);

      tokenMap.set(`${lower}_full`, fullDisplayName);
      tokenMap.set(`${lower}_fullname`, fullDisplayName);
      tokenMap.set(`${lower}_first`, firstDisplayName);
      tokenMap.set(`${lower}_firstname`, firstDisplayName);
      tokenMap.set(`${lower}_last`, lastDisplayName);
      tokenMap.set(`${lower}_lastname`, lastDisplayName);
      tokenMap.set(`${lower}_surname`, lastDisplayName);

      tokenMap.set(`${lower}_initial`, charInitial);
      tokenMap.set(`${lower} initial`, charInitial);
      tokenMap.set(`${lower}_he`, pronouns.he);
      tokenMap.set(`${lower}_him`, pronouns.him);
      tokenMap.set(`${lower}_his`, pronouns.his);
      tokenMap.set(`${lower}_hes`, pronouns.hes);
      tokenMap.set(`${lower}_sibling`, isFemaleChar ? 'sister' : 'brother');
      tokenMap.set(`${lower}_spouse`, isFemaleChar ? 'wife' : 'husband');
      tokenMap.set(`${lower}_inlaw`, isFemaleChar ? 'sister-in-law' : 'brother-in-law');
      tokenMap.set(`${lower}_himself`, isFemaleChar ? 'herself' : 'himself');
      handleMap.set(lower, toHandleSlug(fullDisplayName));

      // Register single-word or legacy placeholder names for unwrapped word-boundary replacement
      const isLegacyName =
        Boolean(LEGACY_PLACEHOLDER_TO_ROLE[lower]) ||
        Object.values(LEGACY_NICKNAMES_BY_BASE).some((arr) =>
          arr.some((n) => n.toLowerCase() === lower)
        ) ||
        (rawBase &&
          lower === rawBase.toLowerCase() &&
          lower !== roleTitle.toLowerCase());

      if (isLegacyName) {
        wordAliasMap.set(lower, firstDisplayName);
      }
    });

    if (mode === 'role') {
      // In 'role' mode, replace any assigned guest name or alternate role title with the canonical roleTitle
      if (guestName && guestName.length >= 2 && guestName.toLowerCase() !== roleTitle.toLowerCase()) {
        wordAliasMap.set(guestName.toLowerCase(), roleTitle);
      }
      if (
        nameParts.hasRealGuest &&
        nameParts.firstName.length >= 2 &&
        !isDuplicateFirst &&
        nameParts.firstName.toLowerCase() !== roleTitle.toLowerCase()
      ) {
        wordAliasMap.set(nameParts.firstName.toLowerCase(), roleTitle);
      }
      fullRoleTitlesForChar.forEach((rt) => {
        if (rt.toLowerCase().startsWith('the ')) {
          wordAliasMap.set(rt.toLowerCase(), roleTitle);
        }
      });
    } else if (mode === 'print') {
      // In 'print' mode (Customer Reveal, Print Outs, Playroom), replace unwrapped Role Titles ("The Star", "The Superfan", etc.) with the customer's guest name
      fullRoleTitlesForChar.forEach((rt) => {
        if (rt.toLowerCase().startsWith('the ')) {
          wordAliasMap.set(rt.toLowerCase(), fullDisplayName);
        }
      });
    }
  });

  // Generic role tokens ({{VICTIM}}, {{KILLER}}, {{ASSISTANT}})
  const victim = charList.find((c) => c.is_victim);
  const killer = charList.find((c) => c.plot_role === 'killer');
  const assistant = charList.find((c) => c.plot_role === 'assistant');

  const getRoleInitial = (c: any) => {
    const rt = getCharacterRoleTitle(c).replace(/^The\s+/i, '').trim();
    const alpha = rt.match(/[A-Za-z]/);
    return alpha ? alpha[0].toUpperCase() : '?';
  };

  const registerGenericRoleAliases = (c: any, aliases: string[], idxKey: string) => {
    const np = getCharacterNameParts(c);
    const isDupFirst =
      np.hasRealGuest && (firstNameCounts.get(np.firstName.toLowerCase()) || 0) > 1;
    const fullDisp =
      mode === 'role'
        ? getCharacterRoleTitle(c)
        : getCharacterDisplayName(c, { format: 'full' });
    const firstDisp =
      mode === 'role'
        ? getCharacterRoleTitle(c)
        : isDupFirst
        ? fullDisp
        : getCharacterDisplayName(c, { format: 'first' });
    const lastDisp =
      mode === 'role'
        ? getCharacterRoleTitle(c)
        : getCharacterDisplayName(c, { format: 'last' });
    const subFirst =
      mode === 'ai'
        ? buildAiReplacementForCharacter(c, fullDisp, charToRefIdMap)
        : fullDisp;
    const subNext = mode === 'ai' ? subFirst : firstDisp;
    const init =
      mode === 'role' ? getRoleInitial(c) : getCharacterInitial(c, charList);
    const cKey = String(c.id || c.name || idxKey);

    const genericPronouns = getCharacterPronouns(c);
    const isFemaleGeneric = genericPronouns.he === 'she';

    for (const al of aliases) {
      tokenMap.set(al, subFirst);
      subsequentTokenMap.set(al, subNext);
      tokenToCharKey.set(al, cKey);
      tokenMap.set(`${al}_full`, fullDisp);
      tokenMap.set(`${al}_fullname`, fullDisp);
      tokenMap.set(`${al}_first`, firstDisp);
      tokenMap.set(`${al}_firstname`, firstDisp);
      tokenMap.set(`${al}_last`, lastDisp);
      tokenMap.set(`${al}_lastname`, lastDisp);
      tokenMap.set(`${al}_surname`, lastDisp);
      tokenMap.set(`${al}_initial`, init);
      tokenMap.set(`${al}_he`, genericPronouns.he);
      tokenMap.set(`${al}_him`, genericPronouns.him);
      tokenMap.set(`${al}_his`, genericPronouns.his);
      tokenMap.set(`${al}_hes`, genericPronouns.hes);
      tokenMap.set(`${al}_sibling`, isFemaleGeneric ? 'sister' : 'brother');
      tokenMap.set(`${al}_spouse`, isFemaleGeneric ? 'wife' : 'husband');
      tokenMap.set(`${al}_inlaw`, isFemaleGeneric ? 'sister-in-law' : 'brother-in-law');
      tokenMap.set(`${al}_himself`, isFemaleGeneric ? 'herself' : 'himself');
      handleMap.set(al, toHandleSlug(fullDisp));
    }
  };

  if (victim) {
    registerGenericRoleAliases(victim, ['victim', 'the victim'], 'victim');
  }
  if (killer) {
    registerGenericRoleAliases(killer, ['killer', 'the killer'], 'killer');
  }
  if (assistant) {
    registerGenericRoleAliases(assistant, ['assistant', 'the accomplice'], 'assistant');
  }

  // 1. Hydrate @handles and emails that embed a character token or legacy name (e.g. @gabby4ever_edits, @{{Gabby}}4ever_edits, jeremy.p@lotv.tv)
  hydrated = hydrated.replace(
    /@\{\{\s*([^}]+?)\s*\}\}4ever_edits/gi,
    (_, key) => {
      const slug = handleMap.get(String(key).trim().toLowerCase()) || 'star';
      return `@${slug}4ever_edits`;
    }
  );
  if (handleMap.has('gabby')) {
    hydrated = hydrated.replace(
      /@(?:gabby|star)4ever_edits/gi,
      `@${handleMap.get('gabby')}4ever_edits`
    );
  }
  if (handleMap.has('jeremy')) {
    hydrated = hydrated.replace(
      /\bjeremy\.p@lotv\.tv\b/gi,
      `${handleMap.get('jeremy')}@lotv.tv`
    );
  }

  // 2. Hydrate all explicit {{Token}} occurrences:
  // In narrative prose ('print' mode), the 1st mention of a character uses their Full Name ("Sarah Jenkins"),
  // and 2nd+ mentions in the same prose block use their First Name ("Sarah") unless two guests share a first name.
  // In Chat / SMS threads and Audio transcripts (where lines use `{{Role}}:` speaker prefixes or `Sender: {{Role}}` headers),
  // keep every mention consistent as Full Name so chat bubble alignment, participant counts, and voice speakers never split!
  const isDialogueOrChatBlock =
    /(?:^|\r?\n)\s*(?:[\[\(][^\]\)]+[\]\)]\s*)?\{\{[^}]+\}\}(?:\s*[\[\(][^\]\)]+[\]\)])?\s*:/m.test(
      hydrated
    ) ||
    /(?:^|\r?\n)\s*(?:sender|recipient|from|to|contact|participants?|speakers?)\s*:\s*\{\{[^}]+\}\}/im.test(
      hydrated
    );
  const mentionedCharKeys = new Set<string>();
  const resolveExplicitTokens = (input: string, usePlainNameForNested = false) =>
    input.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (fullMatch, inner) => {
      const cleanInner = String(inner).trim();
      const lower = cleanInner.toLowerCase();
      if (tokenMap.has(lower)) {
        let val = tokenMap.get(lower)!;
        const cKey = tokenToCharKey.get(lower);
        if (
          mode === 'print' &&
          !isDialogueOrChatBlock &&
          cKey &&
          subsequentTokenMap.has(lower)
        ) {
          if (mentionedCharKeys.has(cKey)) {
            val = subsequentTokenMap.get(lower)!;
          } else {
            mentionedCharKeys.add(cKey);
          }
        }
        if (/_(?:He|Him|His|Hes|Sibling|Spouse|Inlaw|Himself)$/.test(cleanInner) && val.length > 0) {
          return val.charAt(0).toUpperCase() + val.slice(1);
        }
        if (usePlainNameForNested) {
          return val.split(' (')[0] || val;
        }
        return val;
      }
      return cleanInner;
    });

  hydrated = resolveExplicitTokens(hydrated, false);
  if (hydrated.includes('{{')) {
    hydrated = resolveExplicitTokens(hydrated, true);
  }

  // 3. In 'print' or 'role' mode, also replace unwrapped aliases in a single pass
  if ((mode === 'print' || mode === 'role') && wordAliasMap.size > 0) {
    const sortedAliases = Array.from(wordAliasMap.keys()).sort(
      (a, b) => b.length - a.length
    );
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])(${sortedAliases.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
      'giu'
    );
    hydrated = hydrated.replace(pattern, (matchedWord) => {
      const replacement = wordAliasMap.get(matchedWord.toLowerCase());
      return replacement || matchedWord;
    });
  }

  return stripEmDashes(hydrated);
}

/**
 * Removes AI-style em dashes (\u2014) and spaced en dashes (\u2013), replacing them with natural
 * commas for parenthetical/sentence clauses or standard hyphens for headers/labels.
 */
export function stripEmDashes(text: string | null | undefined): string {
  if (!text) return '';
  if (!text.includes('\u2014') && !text.includes(' \u2013 ') && !text.includes('&mdash;')) {
    return text;
  }

  let cleaned = text.replace(/&mdash;/g, '-');

  // 1. Paired em-dashes within a single line where the continuation starts with a lowercase letter
  cleaned = cleaned.replace(
    /([a-zA-Z0-9\}"”'\)\]])\s*\u2014\s*([^\n\u2014]{2,120}?)\s*\u2014\s*([a-z])/g,
    '$1, $2, $3'
  );

  // 2. Unspaced em-dash between words where right side is lowercase
  cleaned = cleaned.replace(/([a-zA-Z0-9"”'\)\]])\u2014([a-z])/g, '$1, $2');

  // 3. Spaced em-dash or en-dash after a clause (2+ words before it) followed by a lowercase word
  cleaned = cleaned.replace(
    /(\b\w+\s+[\w"”'\}\)\]]+)\s+[\u2014\u2013]\s+([a-z])/g,
    '$1, $2'
  );

  // 4. Remaining em-dashes and spaced en-dashes -> standard hyphen
  cleaned = cleaned.replace(/\s*\u2014\s*/g, (m) => (m.includes(' ') ? ' - ' : '-'));
  cleaned = cleaned.replace(/ \u2013 /g, ' - ');

  return cleaned;
}

/**
 * Converts any character role titles, legacy placeholder names, or assigned guest names
 * in a text string into canonical `{{Role Title}}` tokens for storage in the database.
 */
export function tokenizeTextWithCharacterRoles(
  text: string | null | undefined,
  characters: any[]
): string {
  if (!text) return '';
  const charList = Array.isArray(characters) ? characters : [];
  if (charList.length === 0) return stripEmDashes(text);

  // Build alias-to-roleTitle map so suffix tokens like {{Dane_Initial}} become {{The Ex_Initial}}
  // Always use the canonical base role title so gender-flexed casts never corrupt canonical DB tokens.
  const aliasToRole = new Map<string, string>();
  charList.forEach((char) => {
    const roleTitle = getBaseCharacterRoleTitle(char);
    if (!roleTitle) return;
    getCharacterCandidateKeys(char, charList).forEach((k) => {
      aliasToRole.set(k.toLowerCase(), roleTitle);
    });
  });

  // Protect suffix tokens (e.g. {{The Ex_Initial}}, {{Dane_Initial}}, {{Gabby_his}}, {{The Wife_last}}) before hydration
  const savedSuffixTokens: string[] = [];
  const protectedText = stripEmDashes(text).replace(
    /\{\{\s*([^}]+?)(?:_|\s+)(Initial|he|him|his|hes|sibling|spouse|inlaw|himself|first|firstname|last|lastname|surname|full|fullname)\s*\}\}/gi,
    (_, rawBase, suffix) => {
      const cleanBase = String(rawBase).trim();
      const canonicalRole = aliasToRole.get(cleanBase.toLowerCase()) || cleanBase;
      const idx = savedSuffixTokens.length;
      savedSuffixTokens.push(`{{${canonicalRole}_${suffix}}}`);
      return `___SUFFIX_TOKEN_${idx}___`;
    }
  );

  // 1. Normalize all tokens, legacy names, and guest names into unwrapped canonical Role Titles
  let normalized = hydrateTextWithCharacters(protectedText, charList, 'role');

  // 2. Wrap canonical Role Titles into {{Role Title}} tokens (longest role titles first)
  const roleMap = new Map<string, string>();
  charList.forEach((char) => {
    const roleTitle = getBaseCharacterRoleTitle(char);
    const adaptedTitle = getCharacterRoleTitle(char);
    if (roleTitle) {
      roleMap.set(roleTitle.toLowerCase(), roleTitle);
    }
    if (adaptedTitle) {
      roleMap.set(adaptedTitle.toLowerCase(), roleTitle || adaptedTitle);
    }
  });

  if (roleMap.size > 0) {
    const sortedRoles = Array.from(roleMap.keys()).sort((a, b) => b.length - a.length);
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])(${sortedRoles.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
      'giu'
    );
    normalized = normalized.replace(pattern, (matched) => {
      const canonical = roleMap.get(matched.toLowerCase()) || matched;
      return `{{${canonical}}}`;
    });
  }

  // 3. Restore protected suffix tokens
  normalized = normalized.replace(/___SUFFIX_TOKEN_(\d+)___/g, (_, idxStr) => {
    const idx = Number(idxStr);
    return savedSuffixTokens[idx] || '';
  });

  return stripEmDashes(normalized);
}

/**
 * Returns all candidate aliases for a character (roleTitle, roleTitle without 'The ',
 * assigned guest full name, unique first name, legacy base name, and legacy nicknames).
 * Never adds bare shared surnames (so married couples or siblings with the same last name never collide)
 * or bare duplicate first names (so two guests named Sarah never match each other's single first name).
 */
export function getCharacterCandidateKeys(char: any, allCharacters?: any[]): string[] {
  if (!char) return [];
  const parts = (char.name || '').split('|');
  const rawBase = (parts[0] || '').trim();
  const roleTitle = getCharacterRoleTitle(char);
  const baseRoleTitle = getBaseCharacterRoleTitle(char);
  const roleTitleWithoutThe = roleTitle.replace(/^The\s+/i, '').trim();
  const baseRoleWithoutThe = baseRoleTitle.replace(/^The\s+/i, '').trim();
  const nameParts = getCharacterNameParts(char);

  const isDuplicateFirst =
    nameParts.hasRealGuest &&
    Array.isArray(allCharacters) &&
    allCharacters.filter((other) => {
      const op = getCharacterNameParts(other);
      return (
        op.hasRealGuest &&
        op.firstName.toLowerCase() === nameParts.firstName.toLowerCase()
      );
    }).length > 1;

  const keys = new Set<string>();
  if (roleTitle) keys.add(roleTitle);
  if (baseRoleTitle) keys.add(baseRoleTitle);
  if (roleTitleWithoutThe && roleTitleWithoutThe.length >= 3) {
    keys.add(roleTitleWithoutThe);
  }
  if (baseRoleWithoutThe && baseRoleWithoutThe.length >= 3) {
    keys.add(baseRoleWithoutThe);
  }
  if (rawBase && rawBase.length >= 2) {
    keys.add(rawBase);
    const extraNicknames = LEGACY_NICKNAMES_BY_BASE[rawBase.toLowerCase()] || [];
    extraNicknames.forEach((nick) => keys.add(nick));
  }
  if (nameParts.hasRealGuest) {
    if (nameParts.fullName.length >= 2) keys.add(nameParts.fullName);
    if (!isDuplicateFirst && nameParts.firstName.length >= 2) {
      keys.add(nameParts.firstName);
    }
  }

  Object.entries(LEGACY_PLACEHOLDER_TO_ROLE).forEach(([legacyKey, mappedRole]) => {
    if (mappedRole.toLowerCase() === roleTitle.toLowerCase()) {
      keys.add(legacyKey);
      const extraNicks = LEGACY_NICKNAMES_BY_BASE[legacyKey] || [];
      extraNicks.forEach((nick) => keys.add(nick));
    }
  });
  Object.entries(LEGACY_ROLES_BY_BASE).forEach(([baseKey, roleList]) => {
    if (roleList.some((r) => r.toLowerCase() === roleTitle.toLowerCase())) {
      keys.add(baseKey);
      const extraNicks = LEGACY_NICKNAMES_BY_BASE[baseKey] || [];
      extraNicks.forEach((nick) => keys.add(nick));
    }
  });

  // Sort longest first so multi-word roles like "The Producer Plant" match before "The Producer"
  return Array.from(keys).sort((a, b) => b.length - a.length);
}

/**
 * Finds all characters referenced inside a given text string (prompt, title, or description),
 * supporting {{Role Title}}, {{VICTIM}}, {{KILLER}}, {{ASSISTANT}}, unwrapped role titles,
 * assigned guest names, and legacy placeholder names.
 */
export function findInvolvedCharactersInText(text: string, characters: any[]): any[] {
  if (!text || !Array.isArray(characters) || characters.length === 0) return [];
  const found: any[] = [];
  const seenIds = new Set<string>();

  const addChar = (c: any) => {
    if (!c) return;
    const key = c.id || c.name;
    if (!seenIds.has(key)) {
      seenIds.add(key);
      found.push(c);
    }
  };

  // 1. Check explicit {{VICTIM}}, {{KILLER}}, {{ASSISTANT}} tokens
  if (/\{\{\s*(?:the\s+)?victim\s*(?:_[a-zA-Z]+)?\s*\}\}/i.test(text)) {
    const victim = characters.find((c) => c.is_victim || c.plot_role === 'victim');
    if (victim) addChar(victim);
  }
  if (/\{\{\s*(?:the\s+)?killer\s*(?:_[a-zA-Z]+)?\s*\}\}/i.test(text)) {
    const killer = characters.find((c) => c.plot_role === 'killer');
    if (killer) addChar(killer);
  }
  if (/\{\{\s*(?:the\s+)?(?:assistant|accomplice)\s*(?:_[a-zA-Z]+)?\s*\}\}/i.test(text)) {
    const assistant = characters.find((c) => c.plot_role === 'assistant');
    if (assistant) addChar(assistant);
  }

  // 2. Check explicit {{...}} tokens and multi-word full names / role titles first,
  // masking matched multi-word full names so a single-word first name (e.g. "Taylor" from "Taylor Smith")
  // never falsely matches another guest's surname (e.g. "Alex Taylor").
  let remainingTextForSingleWordCheck = text;
  for (const char of characters) {
    const np = getCharacterNameParts(char);
    if (np.hasRealGuest && np.fullName.includes(' ')) {
      const escapedFull = escapeRegExp(np.fullName);
      const fullWordRegex = new RegExp(`(?<![\\p{L}\\p{N}])(${escapedFull})(?![\\p{L}\\p{N}])`, 'giu');
      if (fullWordRegex.test(remainingTextForSingleWordCheck)) {
        addChar(char);
        remainingTextForSingleWordCheck = remainingTextForSingleWordCheck.replace(
          fullWordRegex,
          ' ___MATCHED_GUEST___ '
        );
      }
    }
  }

  // 3. Check all character aliases (inside {{...}} on original text, and word-bounded on masked text)
  for (const char of characters) {
    const aliases = getCharacterCandidateKeys(char, characters);
    for (const alias of aliases) {
      const escaped = escapeRegExp(alias);
      const tokenRegex = new RegExp(`\\{\\{\\s*${escaped}(?:_[a-zA-Z]+)?\\s*\\}\\}`, 'iu');
      const wordRegex = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
      if (tokenRegex.test(text) || wordRegex.test(remainingTextForSingleWordCheck)) {
        addChar(char);
        break;
      }
    }
  }

  return found;
}

export function replacePlaceholderNamesWithRoles(
  text: string | null | undefined,
  characters: any[]
): string {
  if (!text) return '';
  let result = text;
  const charList = Array.isArray(characters) ? characters : [];

  const firstNameCounts = new Map<string, number>();
  charList.forEach((c: any) => {
    const np = getCharacterNameParts(c);
    if (np.hasRealGuest && np.firstName) {
      const fk = np.firstName.toLowerCase();
      firstNameCounts.set(fk, (firstNameCounts.get(fk) || 0) + 1);
    }
  });

  // Pass 1: Replace legacy base tokens/names and multi-word full guest names across ALL characters first
  charList.forEach((char: any) => {
    const parts = (char.name || '').split('|');
    const baseName = (parts[0] || '').trim();
    const roleTitle = getCharacterRoleTitle(char);
    const nameParts = getCharacterNameParts(char);

    if (baseName) {
      const tokenRegex = new RegExp(`\\{\\{\\s*${escapeRegExp(baseName)}\\s*\\}\\}`, 'giu');
      result = result.replace(tokenRegex, roleTitle);

      const wordRegex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(baseName)}(?![\\p{L}\\p{N}])`, 'gu');
      result = result.replace(wordRegex, roleTitle);
    }

    if (nameParts.hasRealGuest && nameParts.fullName.toLowerCase() !== roleTitle.toLowerCase()) {
      const fullRegex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(nameParts.fullName)}(?![\\p{L}\\p{N}])`, 'giu');
      result = result.replace(fullRegex, roleTitle);
    }
  });

  // Pass 2: Replace unique single-word first names across ALL characters
  charList.forEach((char: any) => {
    const roleTitle = getCharacterRoleTitle(char);
    const nameParts = getCharacterNameParts(char);
    const isDuplicateFirst =
      nameParts.hasRealGuest &&
      (firstNameCounts.get(nameParts.firstName.toLowerCase()) || 0) > 1;

    if (
      nameParts.hasRealGuest &&
      !isDuplicateFirst &&
      nameParts.firstName.length >= 2 &&
      nameParts.firstName.toLowerCase() !== roleTitle.toLowerCase()
    ) {
      const firstRegex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(nameParts.firstName)}(?![\\p{L}\\p{N}])`, 'giu');
      result = result.replace(firstRegex, roleTitle);
    }
  });

  result = result.replace(/\{\{([^}]+)\}\}/g, '$1');
  return stripEmDashes(result);
}


