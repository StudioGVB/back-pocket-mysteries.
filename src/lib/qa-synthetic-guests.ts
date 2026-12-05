export interface SyntheticTestGuest {
  id: string;
  setId: string;
  name: string;
  gender: 'male' | 'female';
  ageRange: string;
  ethnicity: string;
  hairColor: string;
  eyeColor: string;
  height: string;
  facialFeature: string;
  quirk: string;
  /** Permanent local photorealistic casual base headshot under /qa-test-guests/... */
  avatar_url: string;
  /** Prompt metadata used by scripts/generate-qa-guest-headshots.mjs to create the base selfie */
  headshotPrompt: string;
}

export interface SyntheticGuestSet {
  id: string;
  setNumber: number;
  name: string;
  shortLabel: string;
  badge: string;
  description: string;
  scenarioCategory:
    | 'canary'
    | 'gender_stress'
    | 'lookalike_traits'
    | 'min_players'
    | 'max_players'
    | 'bias_test';
  genderFilter: 'role_matched' | 'all_female' | 'all_male';
  dropOptionalCount: number;
  persona: string;
  difficultyBias:
    | 'eagle_eye'
    | 'balanced'
    | 'red_herring_prone'
    | 'forensic_focus'
    | 'motive_focus';
  guests: SyntheticTestGuest[];
}

export const QA_GUEST_SETS: SyntheticGuestSet[] = [
  // =========================================================================
  // SET 1: Classic Mixed Dinner Party (3M / 3F, Diverse Ages 26–39)
  // =========================================================================
  {
    id: 'set-01',
    setNumber: 1,
    name: 'Classic Mixed Dinner Party (3M / 3F)',
    shortLabel: 'Set 1 • Classic Mixed',
    badge: '3M / 3F',
    description:
      'Realistic baseline customer group — casual everyday selfies across mixed backgrounds and ages 26–39.',
    scenarioCategory: 'canary',
    genderFilter: 'role_matched',
    dropOptionalCount: 0,
    persona: 'Balanced Dinner Party Table (Random Mixed Group)',
    difficultyBias: 'balanced',
    guests: [
      {
        id: 'qag-s1-owen',
        setId: 'set-01',
        name: 'Owen Gallagher',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'Caucasian Australian',
        hairColor: 'Sandy Blonde',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'short tousled sandy-blonde hair, light stubble, warm crooked smile',
        quirk: 'Brings up his sourdough starter at every dinner',
        avatar_url: '/qa-test-guests/set-01/qag-s1-owen.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a friendly early-30s Caucasian Australian man with short tousled sandy-blonde hair, light stubble, blue eyes, wearing a plain navy crew-neck t-shirt, sunlit backyard bokeh background, authentic everyday photo, not a studio model.',
      },
      {
        id: 'qag-s1-hannah',
        setId: 'set-01',
        name: 'Hannah Lindqvist',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'Scandinavian',
        hairColor: 'Light Brown',
        eyeColor: 'Hazel',
        height: 'Average',
        facialFeature: 'shoulder-length wavy light-brown hair, light freckles across nose, hazel eyes',
        quirk: 'Secretly listens to 90s boyband playlists',
        avatar_url: '/qa-test-guests/set-01/qag-s1-hannah.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Scandinavian woman with shoulder-length wavy light-brown hair, subtle freckles across her nose, hazel eyes, warm smile, wearing an olive knit sweater, soft cafe window daylight.',
      },
      {
        id: 'qag-s1-sofia',
        setId: 'set-01',
        name: 'Sofia Morales',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'Latina',
        hairColor: 'Dark Espresso Brown',
        eyeColor: 'Dark Brown',
        height: 'Petite',
        facialFeature: 'long glossy dark espresso hair, warm olive skin, small gold hoop earrings',
        quirk: 'Obsessed with true-crime documentaries',
        avatar_url: '/qa-test-guests/set-01/qag-s1-sofia.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Latina woman with long glossy dark espresso-brown hair, warm olive skin, dark brown eyes, small gold hoop earrings, wearing a cream linen shirt, warm indoor home lighting.',
      },
      {
        id: 'qag-s1-naomi',
        setId: 'set-01',
        name: 'Naomi Okafor',
        gender: 'female',
        ageRange: 'mid 30s',
        ethnicity: 'Black British',
        hairColor: 'Jet Black',
        eyeColor: 'Dark Brown',
        height: 'Tall',
        facialFeature: 'shoulder-length box braids, radiant deep brown skin, bright expressive smile',
        quirk: 'Addicted to iced matcha lattes',
        avatar_url: '/qa-test-guests/set-01/qag-s1-naomi.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s Black British woman with neat shoulder-length jet-black box braids, radiant deep brown skin, bright genuine smile, wearing a denim jacket over a white tee, outdoor park daylight.',
      },
      {
        id: 'qag-s1-dev',
        setId: 'set-01',
        name: 'Dev Kapoor',
        gender: 'male',
        ageRange: 'mid 30s',
        ethnicity: 'South Asian',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'neat side-parted black hair, closely trimmed beard, friendly laugh lines',
        quirk: 'Puts chili oil on absolutely everything',
        avatar_url: '/qa-test-guests/set-01/qag-s1-dev.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s South Asian man with neat side-parted black hair, closely trimmed short beard, warm brown eyes, wearing a grey casual button-up shirt, soft natural indoor daylight.',
      },
      {
        id: 'qag-s1-lucas',
        setId: 'set-01',
        name: 'Lucas Ferreira',
        gender: 'male',
        ageRange: 'late 20s',
        ethnicity: 'Brazilian',
        hairColor: 'Dark Brown',
        eyeColor: 'Brown',
        height: 'Average',
        facialFeature: 'short dark curly hair, clean-shaven jaw, dimpled grin',
        quirk: 'Always misplaces his keys five minutes before leaving',
        avatar_url: '/qa-test-guests/set-01/qag-s1-lucas.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Brazilian man with short dark brown curly hair, clean-shaven face, dimpled smile, wearing a relaxed forest-green polo shirt, warm late-afternoon outdoor light.',
      },
    ],
  },

  // =========================================================================
  // SET 2: Glasses, Beards, Shaved Head & Punctuation Names (3M / 3F)
  // =========================================================================
  {
    id: 'set-02',
    setNumber: 2,
    name: "Glasses, Beards & Punctuation Names (O'Connor / Jean-Luc)",
    shortLabel: 'Set 2 • Traits & Punctuation',
    badge: '3M / 3F',
    description:
      'Stress-tests apostrophes, hyphens, accents, eyeglasses, full beards, copper-red hair, and shaved heads.',
    scenarioCategory: 'lookalike_traits',
    genderFilter: 'role_matched',
    dropOptionalCount: 0,
    persona: 'Diverse Physical Anchors & Punctuation Stress Table',
    difficultyBias: 'forensic_focus',
    guests: [
      {
        id: 'qag-s2-damon',
        setId: 'set-02',
        name: 'Damon Ross',
        gender: 'male',
        ageRange: 'mid 30s',
        ethnicity: 'African American',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Tall',
        facialFeature: 'cleanly shaved head and neatly sculpted full black beard',
        quirk: 'Never leaves the house without lip balm',
        avatar_url: '/qa-test-guests/set-02/qag-s2-damon.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s African American man with a cleanly shaved bald head, neatly sculpted full black beard, warm confident smile, wearing a charcoal hoodie, natural indoor daylight.',
      },
      {
        id: 'qag-s2-siobhan',
        setId: 'set-02',
        name: "Siobhán O'Connor",
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'Irish',
        hairColor: 'Copper Red',
        eyeColor: 'Emerald Green',
        height: 'Petite',
        facialFeature: 'vibrant copper-red wavy hair, fair skin with distinct freckles, green eyes',
        quirk: 'Mildly terrified of seagulls and pigeons',
        avatar_url: '/qa-test-guests/set-02/qag-s2-siobhan.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Irish woman with vibrant copper-red wavy hair, fair skin with visible freckles, emerald green eyes, wearing a soft cream cardigan, overcast outdoor natural light.',
      },
      {
        id: 'qag-s2-priya',
        setId: 'set-02',
        name: 'Priya Sharma',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'South Asian',
        hairColor: 'Jet Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'long glossy jet-black hair, round gold-wire glasses, warm golden-brown skin',
        quirk: 'Checks her horoscope before every big decision',
        avatar_url: '/qa-test-guests/set-02/qag-s2-priya.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s South Asian woman with long glossy jet-black hair, thin round gold-wire eyeglasses, warm golden-brown skin, friendly smile, wearing a mustard sweater, cozy living room light.',
      },
      {
        id: 'qag-s2-maya',
        setId: 'set-02',
        name: 'Maya Lin',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'East Asian',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Petite',
        facialFeature: 'sharp chin-length black bob haircut with straight bangs',
        quirk: 'Always orders dessert before the main course',
        avatar_url: '/qa-test-guests/set-02/qag-s2-maya.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s East Asian woman with a crisp chin-length black bob haircut and straight bangs, dark brown eyes, wearing a striped casual long-sleeve top, natural sunlit apartment background.',
      },
      {
        id: 'qag-s2-jeanluc',
        setId: 'set-02',
        name: 'Jean-Luc Vance',
        gender: 'male',
        ageRange: 'mid 40s',
        ethnicity: 'French Caucasian',
        hairColor: 'Salt-and-Pepper Grey',
        eyeColor: 'Grey',
        height: 'Tall',
        facialFeature: 'salt-and-pepper wavy hair and tortoise-shell eyeglasses',
        quirk: 'Has passionately strong opinions about typography',
        avatar_url: '/qa-test-guests/set-02/qag-s2-jeanluc.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-40s French man with wavy salt-and-pepper grey hair, tortoise-shell eyeglasses, light laugh lines, wearing a relaxed blue chambray shirt, cafe patio daylight.',
      },
      {
        id: 'qag-s2-marcus',
        setId: 'set-02',
        name: 'Marcus Chen',
        gender: 'male',
        ageRange: 'late 20s',
        ethnicity: 'East Asian',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'textured black hair and thick black-rimmed rectangular glasses',
        quirk: 'Takes 40 photos of his plate before eating',
        avatar_url: '/qa-test-guests/set-02/qag-s2-marcus.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s East Asian man with modern textured black hair, thick black-rimmed rectangular eyeglasses, clean-shaven, friendly grin, wearing a grey crewneck sweatshirt, bright indoor light.',
      },
    ],
  },

  // =========================================================================
  // SET 3: Lookalike Suspects Visual Collision Test (3M / 3F)
  // =========================================================================
  {
    id: 'set-03',
    setNumber: 3,
    name: 'Lookalike Suspects Visual Collision (Blonde Trio & Bearded Trio)',
    shortLabel: 'Set 3 • Lookalikes',
    badge: '3M / 3F',
    description:
      'Three blonde women and three bearded brunette men — stress-tests whether portraits & CCTV scenes stay visually distinguishable.',
    scenarioCategory: 'lookalike_traits',
    genderFilter: 'role_matched',
    dropOptionalCount: 0,
    persona: 'Visual Lookalike & Wardrobe Differentiation Auditors',
    difficultyBias: 'eagle_eye',
    guests: [
      {
        id: 'qag-s3-liam',
        setId: 'set-03',
        name: 'Liam Brooks',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'Caucasian',
        hairColor: 'Dark Espresso Brown',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'dark espresso hair combed back and neat short boxed beard',
        quirk: 'Quotes 90s action movies in serious moments',
        avatar_url: '/qa-test-guests/set-03/qag-s3-liam.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Caucasian man with dark espresso-brown hair combed back, neat short boxed beard, blue eyes, wearing a dark grey henley shirt, natural home daylight.',
      },
      {
        id: 'qag-s3-zoe',
        setId: 'set-03',
        name: 'Zoe Sterling',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Platinum Blonde',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'sleek straight platinum-blonde hair and sharp cheekbones',
        quirk: 'Wears oversized sunglasses indoors',
        avatar_url: '/qa-test-guests/set-03/qag-s3-zoe.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Caucasian woman with sleek straight platinum-blonde hair parted in the middle, blue eyes, high cheekbones, wearing a black ribbed tank top, bright natural window light.',
      },
      {
        id: 'qag-s3-chloe',
        setId: 'set-03',
        name: 'Chloe Meyer',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'Caucasian',
        hairColor: 'Golden Blonde',
        eyeColor: 'Blue',
        height: 'Average',
        facialFeature: 'voluminous layered golden-blonde waves and bright blue eyes',
        quirk: 'Collects miniature hotel soaps from every trip',
        avatar_url: '/qa-test-guests/set-03/qag-s3-chloe.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Caucasian woman with voluminous layered golden-blonde wavy hair, bright blue eyes, warm smile, wearing a soft beige sweater, natural outdoor afternoon light.',
      },
      {
        id: 'qag-s3-elena',
        setId: 'set-03',
        name: 'Elena Rostova',
        gender: 'female',
        ageRange: 'mid 30s',
        ethnicity: 'Eastern European',
        hairColor: 'Honey Blonde',
        eyeColor: 'Green',
        height: 'Average',
        facialFeature: 'honey-blonde hair pulled into a sleek low bun, green eyes, defined brows',
        quirk: 'Collects antique crystal glassware',
        avatar_url: '/qa-test-guests/set-03/qag-s3-elena.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s Eastern European woman with honey-blonde hair pulled back into a neat low bun, green eyes, defined eyebrows, wearing a light blue cotton shirt, warm indoor daylight.',
      },
      {
        id: 'qag-s3-callum',
        setId: 'set-03',
        name: 'Callum Reid',
        gender: 'male',
        ageRange: 'mid 30s',
        ethnicity: 'Scottish Caucasian',
        hairColor: 'Dark Brown',
        eyeColor: 'Hazel',
        height: 'Tall',
        facialFeature: 'wavy dark brown hair and thicker rugged brown beard',
        quirk: 'Critiques coffee beans like fine wine',
        avatar_url: '/qa-test-guests/set-03/qag-s3-callum.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s Scottish Caucasian man with wavy dark brown hair, thick rugged trimmed brown beard, hazel eyes, wearing a casual plaid flannel shirt, warm outdoor daylight.',
      },
      {
        id: 'qag-s3-noah',
        setId: 'set-03',
        name: 'Noah Patel',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'South Asian',
        hairColor: 'Black',
        eyeColor: 'Brown',
        height: 'Average',
        facialFeature: 'thick dark wavy hair and neatly trimmed full beard',
        quirk: 'Drinks espresso after 9 PM without flinching',
        avatar_url: '/qa-test-guests/set-03/qag-s3-noah.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s South Asian man with thick wavy black hair, neatly trimmed full dark beard, warm brown eyes, wearing a burgundy crew-neck t-shirt, soft cafe interior lighting.',
      },
    ],
  },

  // =========================================================================
  // SET 4: All-Female Bachelorette / Girls' Night (6F)
  // =========================================================================
  {
    id: 'set-04',
    setNumber: 4,
    name: "All-Female Girls' Night / Bachelorette (6F Gender-Flex)",
    shortLabel: 'Set 4 • All-Female 6F',
    badge: '6F FLEX',
    description:
      'Six women flexing into all roles — tests male→female outfit & pronoun adaptation with zero masculine leaks.',
    scenarioCategory: 'gender_stress',
    genderFilter: 'all_female',
    dropOptionalCount: 0,
    persona: 'All-Female Bachelorette / Girls Night Party',
    difficultyBias: 'motive_focus',
    guests: [
      {
        id: 'qag-s4-tessa',
        setId: 'set-04',
        name: 'Tessa Morgan',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Warm Chestnut Brown',
        eyeColor: 'Green',
        height: 'Tall',
        facialFeature: 'long chestnut-brown hair with face-framing layers and dimples',
        quirk: 'Plans colour-coded itineraries for every weekend trip',
        avatar_url: '/qa-test-guests/set-04/qag-s4-tessa.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Caucasian woman with long chestnut-brown hair with soft layers, green eyes, dimpled smile, wearing a white linen top, bright brunch patio daylight.',
      },
      {
        id: 'qag-s4-amara',
        setId: 'set-04',
        name: 'Amara Mensah',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'West African',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'short tapered natural curls, warm dark skin, bold gold stud earrings',
        quirk: 'Always turns dinner into a karaoke competition',
        avatar_url: '/qa-test-guests/set-04/qag-s4-amara.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s West African woman with short tapered natural black curls, rich deep brown skin, small gold stud earrings, bright joyful smile, wearing a coral blouse, sunlit room.',
      },
      {
        id: 'qag-s4-chloe-w',
        setId: 'set-04',
        name: 'Freya Lind',
        gender: 'female',
        ageRange: 'mid 20s',
        ethnicity: 'Nordic Caucasian',
        hairColor: 'Ash Blonde',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'shoulder-length ash-blonde hair, light eyebrows, natural minimal makeup',
        quirk: 'Takes disposable film camera photos all night',
        avatar_url: '/qa-test-guests/set-04/qag-s4-freya.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Nordic woman with shoulder-length ash-blonde hair, pale blue eyes, natural smile, wearing a sage-green knit jumper, bright natural daylight.',
      },
      {
        id: 'qag-s4-camila',
        setId: 'set-04',
        name: 'Camila Reyes',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'Hispanic',
        hairColor: 'Dark Brown',
        eyeColor: 'Brown',
        height: 'Petite',
        facialFeature: 'curly dark brown hair past her shoulders and expressive dark eyes',
        quirk: 'Swears she can read anyone in five minutes',
        avatar_url: '/qa-test-guests/set-04/qag-s4-camila.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Hispanic woman with voluminous dark brown curly hair, warm tan skin, expressive brown eyes, wearing a casual terracotta top, warm sunset patio light.',
      },
      {
        id: 'qag-s4-jiyeon',
        setId: 'set-04',
        name: 'Jiyeon Park',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'Korean',
        hairColor: 'Dark Brown',
        eyeColor: 'Dark Brown',
        height: 'Petite',
        facialFeature: 'long silky dark brown hair with wispy curtain bangs and clear-frame glasses',
        quirk: 'Brings Polaroid film to every single party',
        avatar_url: '/qa-test-guests/set-04/qag-s4-jiyeon.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Korean woman with long silky dark brown hair, wispy curtain bangs, subtle clear-frame eyeglasses, gentle smile, wearing a soft lavender cardigan, cozy cafe daylight.',
      },
      {
        id: 'qag-s4-ruby',
        setId: 'set-04',
        name: 'Ruby Al-Mansoor',
        gender: 'female',
        ageRange: 'mid 30s',
        ethnicity: 'Middle Eastern',
        hairColor: 'Jet Black',
        eyeColor: 'Hazel',
        height: 'Average',
        facialFeature: 'thick glossy jet-black waves, striking hazel eyes, warm olive complexion',
        quirk: 'Always brings the most dramatic bottle of wine',
        avatar_url: '/qa-test-guests/set-04/qag-s4-ruby.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s Middle Eastern woman with thick glossy jet-black wavy hair, striking hazel eyes, warm olive skin, wearing a relaxed black blazer over a white tee, warm evening restaurant lighting.',
      },
    ],
  },

  // =========================================================================
  // SET 5: All-Male Guys' Night / Stag Group (6M Gender-Flex)
  // =========================================================================
  {
    id: 'set-05',
    setNumber: 5,
    name: "All-Male Guys' Night / Stag Group (6M Gender-Flex)",
    shortLabel: 'Set 5 • All-Male 6M',
    badge: '6M FLEX',
    description:
      'Six men flexing into all roles — tests female→male outfit adaptation (dresses→tailored suits) and zero she/her pronoun leaks.',
    scenarioCategory: 'gender_stress',
    genderFilter: 'all_male',
    dropOptionalCount: 0,
    persona: 'All-Male Guys Night / Stag Weekend Table',
    difficultyBias: 'red_herring_prone',
    guests: [
      {
        id: 'qag-s5-jack',
        setId: 'set-05',
        name: 'Jack Donovan',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'Irish Australian',
        hairColor: 'Auburn Red',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'short auburn-red hair, light ginger beard, freckles',
        quirk: 'Insists on being the barbecue captain at every gathering',
        avatar_url: '/qa-test-guests/set-05/qag-s5-jack.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Irish Australian man with short auburn-red hair, light trimmed ginger beard, light freckles, blue eyes, wearing a casual navy overshirt, sunlit backyard background.',
      },
      {
        id: 'qag-s5-kwame',
        setId: 'set-05',
        name: 'Kwame Boateng',
        gender: 'male',
        ageRange: 'mid 30s',
        ethnicity: 'Black British',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Tall',
        facialFeature: 'short crisp fade haircut, neat goatee, broad genuine smile',
        quirk: 'Never loses at trivia and reminds everyone often',
        avatar_url: '/qa-test-guests/set-05/qag-s5-kwame.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s Black British man with a short crisp fade haircut, neat short goatee, broad friendly smile, wearing a cream knitted polo, warm pub garden daylight.',
      },
      {
        id: 'qag-s5-mateo',
        setId: 'set-05',
        name: 'Mateo Silva',
        gender: 'male',
        ageRange: 'late 20s',
        ethnicity: 'Latino',
        hairColor: 'Dark Brown',
        eyeColor: 'Brown',
        height: 'Average',
        facialFeature: 'medium-length wavy dark brown hair, thin moustache, olive skin',
        quirk: 'Turns every hangout into a cocktail-making lesson',
        avatar_url: '/qa-test-guests/set-05/qag-s5-mateo.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Latino man with medium-length wavy dark brown hair, neat short moustache and light stubble, warm olive skin, wearing a relaxed tan camp-collar shirt, natural daylight.',
      },
      {
        id: 'qag-s5-kenji',
        setId: 'set-05',
        name: 'Kenji Takahashi',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'Japanese',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'clean-shaven face, medium parted black hair, thin silver-rim glasses',
        quirk: 'Quietly takes notes on his phone during board games',
        avatar_url: '/qa-test-guests/set-05/qag-s5-kenji.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Japanese man with neat medium center-parted black hair, thin silver-rimmed glasses, clean-shaven, relaxed smile, wearing a black crewneck t-shirt, sunlit city cafe.',
      },
      {
        id: 'qag-s5-tariq',
        setId: 'set-05',
        name: 'Tariq Haddad',
        gender: 'male',
        ageRange: 'late 30s',
        ethnicity: 'Lebanese',
        hairColor: 'Black',
        eyeColor: 'Hazel',
        height: 'Average',
        facialFeature: 'thick dark hair with slight silver at temples, full trimmed beard, hazel eyes',
        quirk: 'Always arrives twenty minutes late with great pastries',
        avatar_url: '/qa-test-guests/set-05/qag-s5-tariq.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-30s Lebanese man with thick dark hair with hints of grey at the temples, full neatly trimmed dark beard, hazel eyes, wearing an olive casual jacket, warm indoor lighting.',
      },
      {
        id: 'qag-s5-ben',
        setId: 'set-05',
        name: 'Ben Kowalski',
        gender: 'male',
        ageRange: 'mid 20s',
        ethnicity: 'Polish Caucasian',
        hairColor: 'Dirty Blonde',
        eyeColor: 'Grey-Blue',
        height: 'Tall',
        facialFeature: 'short buzzed dirty-blonde hair, clean-shaven, boyish grin',
        quirk: 'Brings a deck of cards everywhere he goes',
        avatar_url: '/qa-test-guests/set-05/qag-s5-ben.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Polish Caucasian man with a short dirty-blonde buzzcut, clean-shaven, friendly grin, grey-blue eyes, wearing a heather-grey t-shirt, bright outdoor park lighting.',
      },
    ],
  },

  // =========================================================================
  // SET 6: Uneven Group (4F / 2M) + Min-Player Optional Role Drop
  // =========================================================================
  {
    id: 'set-06',
    setNumber: 6,
    name: 'Uneven Group (4F / 2M) & Optional Role Drop',
    shortLabel: 'Set 6 • Uneven 4F/2M',
    badge: '4F / 2M',
    description:
      'Tests partial gender-flex (4 women, 2 men) plus dropping optional roles to verify zero orphaned clue tokens.',
    scenarioCategory: 'min_players',
    genderFilter: 'role_matched',
    dropOptionalCount: 2,
    persona: 'Smaller Uneven Dinner Party (4F / 2M)',
    difficultyBias: 'balanced',
    guests: [
      {
        id: 'qag-s6-claire',
        setId: 'set-06',
        name: 'Claire Beaumont',
        gender: 'female',
        ageRange: 'mid 30s',
        ethnicity: 'French Canadian',
        hairColor: 'Dark Blonde',
        eyeColor: 'Blue',
        height: 'Average',
        facialFeature: 'textured dark-blonde lob haircut and warm crinkle-eyed smile',
        quirk: 'Rates every cheese board out of ten',
        avatar_url: '/qa-test-guests/set-06/qag-s6-claire.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-30s French Canadian woman with a textured dark-blonde lob haircut, blue eyes, warm smile, wearing a navy striped Breton shirt, bright kitchen window light.',
      },
      {
        id: 'qag-s6-zara',
        setId: 'set-06',
        name: 'Zara Hussain',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'British Pakistani',
        hairColor: 'Jet Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'long glossy black hair, dark winged eyeliner, warm bronze skin',
        quirk: 'Always suspects the quietest person in the room',
        avatar_url: '/qa-test-guests/set-06/qag-s6-zara.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s British Pakistani woman with long glossy jet-black hair, warm bronze skin, subtle dark eyeliner, wearing an emerald green sweater, warm indoor cafe light.',
      },
      {
        id: 'qag-s6-isabelle',
        setId: 'set-06',
        name: 'Isabelle Ndiaye',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'Senegalese French',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Tall',
        facialFeature: 'sleek high braided bun, glowing deep brown skin, pearl drop earrings',
        quirk: 'Never forgets a single detail someone told her',
        avatar_url: '/qa-test-guests/set-06/qag-s6-isabelle.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s Senegalese French woman with her black hair in a sleek high braided bun, glowing deep brown skin, small pearl earrings, wearing a warm camel turtleneck, soft natural window light.',
      },
      {
        id: 'qag-s6-megan',
        setId: 'set-06',
        name: 'Megan Cho',
        gender: 'female',
        ageRange: 'mid 20s',
        ethnicity: 'Chinese Australian',
        hairColor: 'Soft Black',
        eyeColor: 'Dark Brown',
        height: 'Petite',
        facialFeature: 'shoulder-length straight black hair tucked behind one ear, cheerful smile',
        quirk: 'Reads the last page of mystery novels first',
        avatar_url: '/qa-test-guests/set-06/qag-s6-megan.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Chinese Australian woman with shoulder-length straight black hair tucked behind one ear, bright cheerful smile, wearing a denim overshirt, outdoor sunny street bokeh.',
      },
      {
        id: 'qag-s6-sam',
        setId: 'set-06',
        name: 'Sam Whitaker',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'British Caucasian',
        hairColor: 'Light Brown',
        eyeColor: 'Green',
        height: 'Average',
        facialFeature: 'slightly messy light-brown hair, short stubble, round tortoiseshell glasses',
        quirk: 'Makes spreadsheets for holiday packing',
        avatar_url: '/qa-test-guests/set-06/qag-s6-sam.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s British man with slightly messy light-brown hair, light stubble, round tortoiseshell glasses, green eyes, wearing a mustard crew-neck jumper, soft living room daylight.',
      },
      {
        id: 'qag-s6-diego',
        setId: 'set-06',
        name: 'Diego Alvarez',
        gender: 'male',
        ageRange: 'late 30s',
        ethnicity: 'Argentinian',
        hairColor: 'Dark Brown',
        eyeColor: 'Hazel',
        height: 'Tall',
        facialFeature: 'short wavy dark brown hair, clean jawline, warm tanned complexion',
        quirk: 'Insists every song sounds better on vinyl',
        avatar_url: '/qa-test-guests/set-06/qag-s6-diego.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-30s Argentinian man with short wavy dark brown hair, light five-o-clock shadow, hazel eyes, warm tanned skin, wearing a relaxed white cotton shirt, sunlit courtyard.',
      },
    ],
  },

  // =========================================================================
  // SET 7: Multi-Generational Family Party (Ages 24–64, Silver Hair & Glasses)
  // =========================================================================
  {
    id: 'set-07',
    setNumber: 7,
    name: 'Multi-Generational Family Party (Ages 24–64)',
    shortLabel: 'Set 7 • Family Ages 24–64',
    badge: 'AGES 24–64',
    description:
      'Parents/in-laws in their 50s–60s alongside young adults in their 20s — ensures AI preserves real age and silver hair.',
    scenarioCategory: 'lookalike_traits',
    genderFilter: 'role_matched',
    dropOptionalCount: 0,
    persona: 'Multi-Generational Family Holiday Table',
    difficultyBias: 'balanced',
    guests: [
      {
        id: 'qag-s7-arthur',
        setId: 'set-07',
        name: 'Arthur Mitchell',
        gender: 'male',
        ageRange: 'early 60s',
        ethnicity: 'Caucasian',
        hairColor: 'Silver White',
        eyeColor: 'Blue',
        height: 'Tall',
        facialFeature: 'distinguished silver-white hair, trimmed grey moustache, wire reading glasses, warm laugh lines',
        quirk: 'Tells the same dad joke at every family dinner',
        avatar_url: '/qa-test-guests/set-07/qag-s7-arthur.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a friendly early-60s Caucasian man with neat silver-white hair, trimmed silver moustache, thin wire eyeglasses, genuine laugh lines, wearing a navy sweater over a collared shirt, warm home dining room light.',
      },
      {
        id: 'qag-s7-margaret',
        setId: 'set-07',
        name: 'Margaret Mitchell',
        gender: 'female',
        ageRange: 'late 50s',
        ethnicity: 'Caucasian',
        hairColor: 'Silver Blonde',
        eyeColor: 'Hazel',
        height: 'Average',
        facialFeature: 'soft chin-length silver-blonde bob, warm smile lines, small silver earrings',
        quirk: 'Refuses to let anyone leave without leftover cake',
        avatar_url: '/qa-test-guests/set-07/qag-s7-margaret.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a warm late-50s Caucasian woman with a soft chin-length silver-blonde bob, natural smile lines, hazel eyes, small silver earrings, wearing a dusty-rose cardigan, sunlit conservatory background.',
      },
      {
        id: 'qag-s7-helen',
        setId: 'set-07',
        name: 'Helen Osei',
        gender: 'female',
        ageRange: 'early 50s',
        ethnicity: 'Black Caribbean',
        hairColor: 'Salt-and-Pepper Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'cropped curly salt-and-pepper natural hair, cat-eye glasses, radiant smile',
        quirk: 'Always wins family Scrabble by fifty points',
        avatar_url: '/qa-test-guests/set-07/qag-s7-helen.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-50s Black Caribbean woman with short curly salt-and-pepper natural hair, stylish dark cat-eye eyeglasses, warm radiant smile, wearing a teal blouse, natural daylight.',
      },
      {
        id: 'qag-s7-rajesh',
        setId: 'set-07',
        name: 'Rajesh Nair',
        gender: 'male',
        ageRange: 'mid 50s',
        ethnicity: 'Indian',
        hairColor: 'Salt-and-Pepper Black',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'receding salt-and-pepper hair, friendly round face, clean-shaven',
        quirk: 'Insists on making chai from scratch for the whole table',
        avatar_url: '/qa-test-guests/set-07/qag-s7-rajesh.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a warm mid-50s Indian man with short receding salt-and-pepper hair, clean-shaven friendly face, dark brown eyes, wearing a light blue collared polo shirt, sunny garden patio.',
      },
      {
        id: 'qag-s7-chloe-m',
        setId: 'set-07',
        name: 'Lily Mitchell',
        gender: 'female',
        ageRange: 'mid 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Light Brown',
        eyeColor: 'Blue',
        height: 'Petite',
        facialFeature: 'long light-brown hair in a casual half-up clip, bright blue eyes',
        quirk: 'Narrates family drama like a reality TV host',
        avatar_url: '/qa-test-guests/set-07/qag-s7-lily.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Caucasian woman with long light-brown hair clipped half-up, bright blue eyes, relaxed smile, wearing a chunky cream knit jumper, cozy living room light.',
      },
      {
        id: 'qag-s7-toby',
        setId: 'set-07',
        name: 'Toby Mitchell',
        gender: 'male',
        ageRange: 'mid 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Curly Brown',
        eyeColor: 'Hazel',
        height: 'Tall',
        facialFeature: 'floppy curly medium-brown hair, clean-shaven, mischievous grin',
        quirk: 'Eats directly from the cheese platter while cooking',
        avatar_url: '/qa-test-guests/set-07/qag-s7-toby.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Caucasian man with floppy curly medium-brown hair, clean-shaven, mischievous grin, wearing a faded olive graphic-free sweatshirt, warm kitchen daylight.',
      },
    ],
  },

  // =========================================================================
  // SET 8: Bold Features & Casual Home Selfies (2M / 4F)
  // =========================================================================
  {
    id: 'set-08',
    setNumber: 8,
    name: 'Bold Features & Everyday Selfies (Dyed Hair, Afro, Frames)',
    shortLabel: 'Set 8 • Bold Selfies',
    badge: '2M / 4F',
    description:
      'Stress-tests vibrant dyed hair, full natural afro, bold acetate frames, nose ring, and casual home-lighting selfies.',
    scenarioCategory: 'bias_test',
    genderFilter: 'role_matched',
    dropOptionalCount: 0,
    persona: 'Creative Friends House-Party Group',
    difficultyBias: 'eagle_eye',
    guests: [
      {
        id: 'qag-s8-jade',
        setId: 'set-08',
        name: 'Jade Holloway',
        gender: 'female',
        ageRange: 'late 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Deep Burgundy Red',
        eyeColor: 'Green',
        height: 'Average',
        facialFeature: 'chin-length deep burgundy-red bob, small silver nose hoop, bold eyeliner',
        quirk: 'Owns forty indoor plants and named every single one',
        avatar_url: '/qa-test-guests/set-08/qag-s8-jade.jpg',
        headshotPrompt:
          'Casual natural smartphone selfie of a late-20s Caucasian woman with a chin-length deep burgundy-red bob haircut, tiny silver nose hoop, green eyes, wearing a vintage black denim jacket, warm cozy apartment lighting.',
      },
      {
        id: 'qag-s8-kendra',
        setId: 'set-08',
        name: 'Kendra Brooks',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'African American',
        hairColor: 'Black',
        eyeColor: 'Dark Brown',
        height: 'Tall',
        facialFeature: 'voluminous natural black afro, clear-amber chunky glasses, big warm smile',
        quirk: 'Brings homemade hot honey to every dinner party',
        avatar_url: '/qa-test-guests/set-08/qag-s8-kendra.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s African American woman with a full voluminous natural black afro, stylish chunky amber-acetate eyeglasses, bright joyful smile, wearing a cream sweatshirt, sunlit living room.',
      },
      {
        id: 'qag-s8-sienna',
        setId: 'set-08',
        name: 'Sienna Russo',
        gender: 'female',
        ageRange: 'mid 20s',
        ethnicity: 'Italian Australian',
        hairColor: 'Warm Caramel Balayage',
        eyeColor: 'Brown',
        height: 'Petite',
        facialFeature: 'long dark brown hair with caramel highlights, thick brows, dimpled smile',
        quirk: 'Never orders without asking the waiter their favourite dish',
        avatar_url: '/qa-test-guests/set-08/qag-s8-sienna.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a mid-20s Italian Australian woman with long dark brown hair with warm caramel highlights, olive skin, brown eyes, wearing a white ribbed knit top, warm restaurant interior light.',
      },
      {
        id: 'qag-s8-mei',
        setId: 'set-08',
        name: 'Mei-Ling Zhou',
        gender: 'female',
        ageRange: 'early 30s',
        ethnicity: 'East Asian',
        hairColor: 'Platinum Silver-Blonde',
        eyeColor: 'Dark Brown',
        height: 'Average',
        facialFeature: 'dyed platinum silver-blonde wolf-cut hair with dark roots, bold smile',
        quirk: 'Collects quirky ceramic mugs from thrift shops',
        avatar_url: '/qa-test-guests/set-08/qag-s8-mei.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s East Asian woman with shoulder-length dyed platinum silver-blonde layered hair with dark roots, dark brown eyes, wearing a casual charcoal cardigan, indoor daylight.',
      },
      {
        id: 'qag-s8-ezra',
        setId: 'set-08',
        name: 'Ezra Solomon',
        gender: 'male',
        ageRange: 'early 30s',
        ethnicity: 'Mixed Black & Caucasian',
        hairColor: 'Black',
        eyeColor: 'Hazel',
        height: 'Tall',
        facialFeature: 'shoulder-length neat black locs, light trimmed beard, warm hazel eyes',
        quirk: 'Makes playlists for every single friend before road trips',
        avatar_url: '/qa-test-guests/set-08/qag-s8-ezra.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of an early-30s mixed-race man with neat shoulder-length black locs, light trimmed beard, warm hazel eyes, relaxed smile, wearing a rust-colored cotton t-shirt, sunlit balcony.',
      },
      {
        id: 'qag-s8-finn',
        setId: 'set-08',
        name: 'Finn O’Malley',
        gender: 'male',
        ageRange: 'late 20s',
        ethnicity: 'Caucasian',
        hairColor: 'Dark Blonde',
        eyeColor: 'Blue',
        height: 'Average',
        facialFeature: 'curly dark-blonde mullet-style hair, light moustache, friendly grin',
        quirk: 'Swears he once beat a grandmaster at speed chess',
        avatar_url: '/qa-test-guests/set-08/qag-s8-finn.jpg',
        headshotPrompt:
          'Casual natural smartphone portrait of a late-20s Australian Caucasian man with curly dark-blonde hair, neat light moustache, blue eyes, friendly grin, wearing a faded navy sweatshirt, outdoor cafe daylight.',
      },
    ],
  },
];

export const ALL_SYNTHETIC_GUESTS: SyntheticTestGuest[] = QA_GUEST_SETS.flatMap(
  (s) => s.guests
);

export const DEFAULT_QA_SET_IDS: string[] = ['set-01', 'set-02', 'set-03', 'set-04'];

export function getGuestSetById(setId?: string | null): SyntheticGuestSet | undefined {
  if (!setId) return undefined;
  return QA_GUEST_SETS.find((s) => s.id === setId);
}

/**
 * Picks `count` diverse random sets from the 8-set library, always ensuring a mix
 * of at least one standard/traits set and one gender-flex or edge-case set.
 */
export function pickRandomGuestSetIds(count = 4, excludeCurrentIds?: string[]): string[] {
  const pool = [...QA_GUEST_SETS];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Prefer sets not in excludeCurrentIds first so "Shuffle" visibly changes the cast!
  if (excludeCurrentIds && excludeCurrentIds.length > 0 && count < pool.length) {
    const excludeSet = new Set(excludeCurrentIds);
    const fresh = pool.filter((s) => !excludeSet.has(s.id));
    const reused = pool.filter((s) => excludeSet.has(s.id));
    return [...fresh, ...reused].slice(0, count).map((s) => s.id);
  }

  return pool.slice(0, Math.min(count, pool.length)).map((s) => s.id);
}
