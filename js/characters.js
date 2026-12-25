/**
 * ===================================================================
 *  ROSTER CONFIGURATION - 4 DISTINCT 3D CHARACTERS
 * ===================================================================
 *  1. Detective Bot ("Inspector Clue")
 *  2. Cyber Mage ("Chrono Wizard")
 *  3. Compass Scout ("The Navigator")
 *  4. Magma Golem ("Pyre Titan")
 */

window.CHARACTERS = [
  {
    id: "detective",
    name: "Inspector Clue",
    nickname: "Detective Bot",
    tagline: "Every crime scene solved, every combo calculated.",
    avatar: "assets/avatars/detective_head.png",
    fullImage: "assets/avatars/detective.png",
    modelPath: "assets/models/detective.glb",
    themeColor: "#00d2d3",
    body: {
      type: "detective",
      primary: "#2e86de",      // Teal robot metal
      secondary: "#dcdde1",    // Khaki trench coat
      hat: "#8395a7",          // Fedora
      glow: "#10ac84"          // LED eye screen
    },
    quotes: {
      intro: "Scanning target... elementary, my dear friend!",
      super: "CASE CLOSED: ULTIMATE DEDUCTION BEAM!",
      win: "Guilty of underestimating me!",
      roast: "You left more clues than a rookie burglar."
    },
    superMove: {
      id: "detective_mega_blaster",
      name: "ANIME MEGA BLASTER",
      shout: "CASE CLOSED! EAT FULL-POWER MEGA BLAST!!",
      auraColor: "#ff47a3",
      damage: 88,
      type: "mega_blaster",
      category: "energy_beam",
      width: 1.45,
      range: 22,
      duration: 1.05,
      speed: 22,
      blockable: true,
      reaction: "mega_blast",
      impactLabel: "BLASTED AWAY!",
      cinematic: { charge: 1.2, flight: 1.05, recovery: 0.78, zoom: 1.18 }
    }
  },
  {
    id: "wizard",
    name: "Cyber Mage",
    nickname: "Chrono Wizard",
    tagline: "Master of search algorithms and digital sorcery.",
    avatar: "assets/avatars/wizard_head.png",
    fullImage: "assets/avatars/wizard.png",
    modelPath: "assets/models/wizard.glb",
    themeColor: "#3742fa",
    body: {
      type: "wizard",
      primary: "#1e3799",      // Blue starry velvet robe
      secondary: "#ffffff",    // Flowing white beard
      hat: "#0c2461",          // Wizard hat
      glow: "#00f2fe"          // Cyber visor glow
    },
    quotes: {
      intro: "Querying the arcane databases... Let's duel!",
      super: "404 DEFENSE NOT FOUND: COSMIC OVERRIDE!",
      win: "Spell compiled with zero errors.",
      roast: "Your technique was deprecated in the 90s."
    },
    superMove: {
      id: "wizard_cyber_popup",
      name: "404 POP-UP DOOMSDAY",
      shout: "ACCEPT 9,999 COOKIES OR REBOOT NOW!!",
      auraColor: "#00f2fe",
      damage: 84,
      type: "cyber_popup",
      category: "projectile",
      width: 1.45,
      range: 20,
      duration: 1.1,
      speed: 17,
      blockable: true,
      reaction: "cyber_glitch",
      impactLabel: "404 SKILL ISSUE!",
      cinematic: { charge: 1.15, flight: 1.05, recovery: 0.72, zoom: 1.12 }
    }
  },
  {
    id: "explorer",
    name: "Compass Scout",
    nickname: "The Navigator",
    tagline: "Never lost in the wild, never misses a roundhouse.",
    avatar: "assets/avatars/explorer_head.png",
    fullImage: "assets/avatars/explorer.png",
    modelPath: "assets/models/explorer.glb",
    themeColor: "#ffa502",
    body: {
      type: "explorer",
      primary: "#c8d6e5",      // Compass casing
      secondary: "#e67e22",    // Safari utility vest
      hat: "#f39c12",          // Safari sun hat
      glow: "#00d2d3"          // Glowing compass needle
    },
    quotes: {
      intro: "Heading true North — straight into battle!",
      super: "TRUE NORTH STRIKE: 360° STORM!",
      win: "Just another uncharted territory conquered!",
      roast: "You need a compass just to find your guard."
    },
    superMove: {
      id: "compass_gps_drop",
      name: "GPS PIN: YOUR FACE",
      shout: "RECALCULATING... TURN INTO THIS CRATER!!",
      auraColor: "#ffa502",
      damage: 84,
      blockDamage: 26,
      range: 14,
      type: "gps_drop",
      category: "air_drop",
      blockable: true,
      reaction: "gps_bounce",
      impactLabel: "YOU HAVE ARRIVED!",
      cinematic: { charge: 1.1, flight: 0.85, recovery: 0.78, zoom: 1.12 }
    }
  },
  {
    id: "golem",
    name: "Pyre Titan",
    nickname: "Magma Golem",
    tagline: "Forged in tectonic lava, unyielding as obsidian stone.",
    avatar: "assets/avatars/golem_head.png",
    fullImage: "assets/avatars/golem.png",
    modelPath: "assets/models/golem.glb",
    themeColor: "#ff4757",
    body: {
      type: "golem",
      primary: "#2f3640",      // Obsidian rock armor
      secondary: "#ff4757",    // Molten magma seams
      hat: "#eb2f06",          // Core
      glow: "#ffa502"          // Molten eye slit
    },
    quotes: {
      intro: "Core temperature rising! Feel the volcanic heat!",
      super: "TECTONIC CATACLYSM: MOLTEN SHIELD SLAM!",
      win: "Solid as rock, burning as fire!",
      roast: "Turned to ash before you could even ignite."
    },
    superMove: {
      id: "golem_spicy_slam",
      name: "EXTRA MIRCHI BELLY-SLAM",
      shout: "TOO MUCH GARAM MASALA! TANDOORI ERUPTION!!",
      auraColor: "#ff4757",
      damage: 86,
      blockDamage: 28,
      range: 11,
      type: "spicy_slam",
      category: "ground_eruption",
      blockable: true,
      reaction: "spicy_launch",
      impactLabel: "TOO SPICY!!",
      cinematic: { charge: 1.15, flight: 0.88, recovery: 0.82, zoom: 1.12 }
    }
  },
  {
    id: "goku",
    name: "Goku",
    nickname: "Saiyan Warrior",
    tagline: "A focused stance, a growing sphere, one decisive beam.",
    avatar: "assets/avatars/goku.svg",
    modelPath: "assets/models/goku.glb?v=4.7",
    themeColor: "#258fff",
    combat: { speed: 5.2, jumpForce: 9.6 },
    body: { type: "goku", primary: "#ef7f22", secondary: "#2368d8", hat: "#1b1718", glow: "#55cfff" },
    quotes: { intro: "Ready? Let's make this a good match!", super: "KA... ME... HA... ME... HAAA!", win: "That was a great fight!", roast: "You left yourself open." },
    superMove: {
      id: "goku_kamehameha", name: "KAMEHAMEHA", shout: "KA... ME... HA... ME... HAAA!",
      type: "kamehameha", category: "energy_beam", auraColor: "#278cff", damage: 78,
      width: 1.35, range: 20, duration: 1.12, speed: 18, blockable: true, reaction: "solar_launch", impactLabel: "KAMEHAMEHA!",
      cinematic: { charge: 1.28, flight: 1.12, recovery: 0.82, zoom: 1.12 }
    }
  },
  {
    id: "itachi",
    name: "Itachi Uchiha",
    nickname: "The Silent Flame",
    tagline: "A quiet stare, then flames that refuse to die.",
    avatar: "assets/avatars/itachi.svg",
    modelPath: "assets/models/itachi.glb?v=1.1",
    themeColor: "#54243c",
    combat: { speed: 5.0, jumpForce: 9.1 },
    body: { type: "itachi", primary: "#17171d", secondary: "#292833", hat: "#383841", glow: "#b64259" },
    quotes: { intro: "Let's end this quickly.", super: "Amaterasu.", win: "It is already over.", roast: "You should have looked away." },
    superMove: {
      id: "itachi_amaterasu", name: "AMATERASU", shout: "AMATERASU.",
      type: "amaterasu", category: "damage_over_time", auraColor: "#d91b42", damage: 24,
      blockDamage: 8, tickDamage: 6, tickInterval: 0.55, duration: 3.6, range: 14.0, blockable: true,
      cinematic: { charge: 1.12, flight: 0.85, recovery: 0.85, zoom: 1.16 }
    }
  },
  {
    id: "candymal",
    name: "Candy MAL",
    nickname: "Sugar Rush Tank",
    tagline: "105 kg powerhouse with The Thundering Belly Rebound (I), Cannonball Belly-Slam (Fwd+K / K+K), and Umang Vati fury.",
    avatar: "assets/avatars/candymal.svg?v=1.5",
    modelPath: "assets/models/candymal.glb?v=1.6",
    themeColor: "#32496d",
    combat: { speed: 4.8, jumpForce: 8.8 },
    body: { type: "candymal", primary: "#283447", secondary: "#576049", hat: "#1e1714", glow: "#38d96c" },
    quotes: { intro: "Wait till you taste the Sugar Rush!", super: "UMANG VATI KHA LIYA BHAI!! 🌿😵‍💫", win: "Hic... sab gol gol ghum raha hai!", roast: "One Umang Vati and you still couldn't stand?" },
    superMove: {
      id: "candymal_umang_goli", name: "UMANG VATI OVERDRIVE", shout: "UMANG VATI KHA LIYA BHAI!! 🌿😵‍💫",
      type: "umang_goli", category: "drunken_frenzy", auraColor: "#38d96c", damage: 15,
      blockDamage: 5, frenzyDuration: 13.0, reaction: "drunk_tumble", impactLabel: "HIC!! BHANG PUNCH!",
      cinematic: { charge: 4.45, flight: 0.38, recovery: 0.30, zoom: 1.18 }
    }
  },
  {
    id: "fuzan",
    name: "FUZAN MISTISUJI",
    nickname: "The Imposter Brahmin",
    tagline: "170 cm indigo panjabi brawler hiding curly-haired agility behind a deceptive sacred mantra.",
    avatar: "assets/avatars/fuzan.svg?v=1.1",
    modelPath: "assets/models/fuzan.glb?v=1.4",
    brahminModelPath: "assets/models/fuzan_brahmin.glb?v=1.2",
    themeColor: "#3b82f6",
    combat: { speed: 5.5, jumpForce: 9.5 },
    body: { type: "fuzan", primary: "#243963", secondary: "#344662", hat: "#201814", glow: "#ff9f1a" },
    quotes: { intro: "Pranam... ready to meet the Imposter Brahmin?", super: "IMPOSTER BRAHMIN!! 🚬🙏", win: "Levitating high, hangers swinging — ultimate Aashirbaad!", roast: "Fell straight for the Padmasana disguise!" },
    superMove: {
      id: "fuzan_imposter_brahmin", name: "IMPOSTER BRAHMIN", shout: "RYOIKI TENKAI!! IMPOSTER BRAHMIN!! 🤞🚬",
      type: "imposter_brahmin", category: "stealth_ritual", auraColor: "#38e8ff", damage: 84,
      blockDamage: 25, range: 14.0, reaction: "brahmin_expose", impactLabel: "IMPOSTER BRAHMIN!! 🚬🔥",
      cinematic: { charge: 2.25, flight: 1.95, recovery: 0.65, zoom: 1.12 }
    }
  },
  {
    id: "ubham",
    name: "Screenshot Ubham",
    nickname: "Valorant Skin Collector",
    tagline: "160 cm Kokushibo-dripped Valorant skin whale who spins the Skin Roulette, morphs into pulled skins & fires themed finishers.",
    avatar: "assets/avatars/ubham.svg?v=1.1",
    modelPath: "assets/models/ubham.glb?v=1.3",
    themeColor: "#9333ea",
    combat: { speed: 5.7, jumpForce: 9.7 },
    body: { type: "ubham", primary: "#74399e", secondary: "#1e1e26", hat: "#18181f", glow: "#c084fc" },
    quotes: {
      intro: "Hold still — wait till you see the skin bundle I just bought!",
      super: "THE SKIN ROULETTE!! WHAT AM I PULLING?! 🎯🔫",
      win: "Caught in 4K AND skin-diffed! GGs!",
      roast: "Imagine fighting in default skin against my whole inventory!"
    },
    superMove: {
      id: "ubham_skin_roulette",
      name: "THE SKIN ROULETTE!!",
      shout: "SPINNING THE VALORANT SKIN WHEEL!! 🎯🔫",
      type: "skin_roulette",
      category: "skin_roulette",
      auraColor: "#a855f7",
      damage: 86,
      blockDamage: 26,
      range: 14.5,
      reaction: "roulette_blast",
      impactLabel: "SKIN DIFF!! 🔫💜",
      cinematic: { charge: 2.35, flight: 1.15, recovery: 0.72, zoom: 1.15 }
    }
  },
  {
    id: "shilion",
    name: "Shi Lion",
    nickname: "Short-Tempered Activa Menace",
    tagline: "165 cm short-tempered heavyweight who loses his cool, calls out his Activa scooty with a Diet Coke can, turns rivals into a black dog & crashes straight into them.",
    avatar: "assets/avatars/shilion.svg?v=1.2",
    modelPath: "assets/models/shilion.glb?v=1.7",
    themeColor: "#566346",
    combat: { speed: 5.15, jumpForce: 9.2 },
    body: { type: "shilion", primary: "#566346", secondary: "#43464b", hat: "#1f2024", glow: "#ef4444" },
    quotes: {
      intro: "Oye! Don't test my temper — my Activa is parked right outside!",
      super: "THAT'S IT!! ACTIVA + DIET COKE RAGE!! 🛵🥤🐕",
      win: "Got flattened while barking like a stray black dog! Never mess with my Diet Coke!",
      roast: "All that talk and you still got run over by a 125cc Activa!"
    },
    superMove: {
      id: "shilion_activa_crash",
      name: "ACTIVA DIET COKE CRASH!!",
      shout: "AB MERI ACTIVA AUR DIET COKE DEKH!! 🛵🥤💥",
      type: "activa_crash",
      category: "vehicle_crash",
      auraColor: "#ef4444",
      damage: 86,
      blockDamage: 25,
      range: 16.0,
      reaction: "activa_dog_crash",
      impactLabel: "DOG CRASHED!! 🛵💥🐕",
      cinematic: { charge: 3.45, flight: 2.95, recovery: 0.85, zoom: 1.15 }
    }
  },
  {
    id: "raph",
    name: "Fatta Master Raph",
    nickname: "Protein Paglu Gym Bro",
    tagline: "174 cm medium-athletic gym bro swinging between shy introvert and protein-paglu extrovert; on defeat, unlocks Stage 2 as Kabir Singh enters dramatically with Bekhayali & Love Sign Sky Nuke!",
    avatar: "assets/avatars/raph.svg?v=1.0",
    modelPath: "assets/models/raph.glb?v=1.1",
    themeColor: "#e2e8f0",
    combat: { speed: 5.75, jumpForce: 9.8 },
    body: { type: "raph", primary: "#181a1f", secondary: "#2c3038", hat: "#1d1815", glow: "#f8fafc" },
    quotes: {
      intro: "Uhh hi... WAIT NO — DID YOU TAKE YOUR 2 SCOOPS WHEY TODAY?! 💪🥤",
      super: "PROTEIN OVERLOAD!! FETTA CLOUD & FATTA RAIN!! ☁️🥛💥",
      win: "Sorry if I got too loud... WAIT NO — GAINS NEVER SLEEP!! 💪🔥",
      roast: "Skipped leg day AND zero protein?! Drenched in Fatta Rain!!"
    },
    superMove: {
      id: "raph_fetta_cloud",
      name: "FETTA CLOUD STORM!!",
      shout: "AAJA MERI FETTA CLOUD!! MAKE IT RAIN WHITE!! ☁️🥛🌧️",
      type: "fetta_cloud",
      category: "weather_storm",
      auraColor: "#f8fafc",
      damage: 84,
      blockDamage: 24,
      range: 15.5,
      reaction: "fetta_soak",
      impactLabel: "FATTA RAIN SOAKED!! ☁️🥛💥",
      cinematic: { charge: 2.95, flight: 6.50, recovery: 0.75, zoom: 1.14 }
    }
  },
  {
    id: "mala",
    name: "Mala the Mayur King",
    nickname: "Ultimate Boss 🦚",
    isBoss: true,
    bossStats: { maxHealth: 320, damageMult: 1.24, meterMult: 1.28 },
    tagline: "180 cm Ultimate Boss! Whistles for small bird swarms mid-fight with strutting peacock comedy; in his Ult two Mayurs emerge behind him, morphing him into a Human-Peacock Hybrid throwing razor peacock feathers!",
    avatar: "assets/avatars/mala.svg?v=1.1",
    modelPath: "assets/models/mala.glb?v=1.3",
    themeColor: "#0d9488",
    combat: { speed: 6.1, jumpForce: 10.2 },
    body: { type: "mala", primary: "#0284c7", secondary: "#0f766e", hat: "#fbbf24", glow: "#0ea5e9" },
    quotes: {
      intro: "KRAA-KAAA!! BOW BEFORE MALA THE MAYUR KING!! 🦚👑",
      super: "DO MAYUR SHAKTI!! HUMAN-PEACOCK HYBRID RAZOR FEATHERS!! 🦚⚡",
      win: "*SQUAWK-STRUT!* NOBODY BEATS MY ROYAL PLUMAGE!! 🦚💃🏆",
      roast: "Got pecked by tiny birds AND sliced by Mayur feathers?! Try harder!"
    },
    superMove: {
      id: "mala_mayur_hybrid",
      name: "TWO-PEACOCK HYBRID STORM!!",
      shout: "AAJA MERE DO MAYUR!! MAYUR HYBRID FEATHER BARRAGE!! 🦚🪶⚡",
      type: "mayur_hybrid",
      category: "bird_hybrid",
      auraColor: "#0ea5e9",
      damage: 18,
      blockDamage: 5,
      range: 16.5,
      reaction: "mayur_feather_slice",
      impactLabel: "MAYUR FEATHER SLASH!! 🦚🗡️",
      cinematic: { charge: 2.65, flight: 1.65, recovery: 0.90, zoom: 1.15 }
    }
  }
];

// Stage-2 Tag Partner pack (not selectable separately on Character Select — enters only when Raph is defeated)
window.TAG_PARTNERS = {
  kabir: {
    id: "kabir",
    name: "Kabir Singh",
    nickname: "The Broken Surgeon",
    isTagPartner: true,
    parentCharacterId: "raph",
    tagline: "176 cm rebel orthopedic surgeon in a white lab coat & aviators; integrated Stage-2 partner for Fatta Master Raph — hurling a giant crimson Love Sign into the sky as a nuclear drop!",
    avatar: "assets/avatars/kabir.svg?v=1.0",
    modelPath: "assets/models/kabir.glb?v=1.0",
    themeColor: "#ef4444",
    combat: { speed: 5.85, jumpForce: 9.8 },
    body: { type: "kabir", primary: "#f8fafc", secondary: "#1e222a", hat: "#151211", glow: "#ef4444" },
    quotes: {
      intro: "Don't worry brother, I am still here... we are in same path! 🩺❤️",
      super: "KISNE TOUCH KIYA USKO?! LOVE SIGN NUKE!! ❤️☢️💥",
      win: "Brotherhood + Broken Heart = Unstoppable!! 🏍️🩺🔥",
      roast: "Thought defeating Raph ended the match? Welcome to Stage 2!!"
    },
    superMove: {
      id: "kabir_love_nuke",
      name: "LOVE SIGN SKY NUKE!!",
      shout: "YE DIL LEKE JA... SKY NUKE DETONATION!! ❤️☢️💥",
      type: "love_nuke",
      category: "love_nuke",
      auraColor: "#ef4444",
      damage: 88,
      blockDamage: 26,
      range: 16.0,
      reaction: "love_nuke_blast",
      impactLabel: "DIL SE NUKE HO GAYA!! ❤️☢️💥",
      cinematic: { charge: 1.55, flight: 2.85, recovery: 0.85, zoom: 1.15 }
    }
  },
  fuzan_avatar: {
    id: "fuzan_avatar",
    name: "FUZAN AVATAR",
    nickname: "Pandora Na'vi Warrior",
    isTagPartner: true,
    parentCharacterId: "fuzan",
    tagline: "Tall cerulean Na'vi Avatar form of Fuzan wielding a chiseled Pandora stone spear, bioluminescent stripes & Eywa spear barrage!",
    avatar: "assets/avatars/fuzan_avatar.svg?v=1.0",
    modelPath: "assets/models/fuzan_avatar.glb?v=1.1",
    themeColor: "#00d4ff",
    combat: { speed: 6.1, jumpForce: 10.6 },
    body: { type: "fuzan_avatar", primary: "#0ea5e9", secondary: "#0f766e", hat: "#7c2d12", glow: "#38bdf8" },
    quotes: {
      intro: "I SEE YOU!! PANDORA AVATAR AWAKENED!! 🔵🔱",
      super: "EYWA GUIDES MY SPEAR!! PANDORA STORM!! 🔵🌿🔱",
      win: "Oel ngati kameie... Pandora stands undefeated! 🔵🌿",
      roast: "Thought defeating Fuzan ended it? Meet the Avatar!"
    },
    superMove: {
      id: "navi_eywa_spear",
      name: "EYWA PANDORA SPEAR STORM!!",
      shout: "I SEE YOU!! EYWA PANDORA SPEAR BARRAGE!! 🔵🔱💥",
      type: "navi_eywa_spear",
      category: "eywa_spear",
      auraColor: "#00e5ff",
      damage: 20,
      blockDamage: 5,
      range: 16.5,
      reaction: "navi_spear_impale",
      impactLabel: "PANDORA SPEAR IMPALE!! 🔵🔱",
      cinematic: { charge: 1.45, flight: 1.55, recovery: 0.75, zoom: 1.16 }
    }
  }
};

window.getCharacterById = function(id) {
  return window.CHARACTERS.find(c => c.id === id)
    || (window.TAG_PARTNERS && window.TAG_PARTNERS[id])
    || window.CHARACTERS[0];
};
