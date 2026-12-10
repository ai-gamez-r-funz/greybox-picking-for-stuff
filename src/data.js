// All static game content: finds, shops, locations, NPCs, upgrades, milestones.
// Tweak numbers here to rebalance the prototype.

export const CATEGORIES = {
  toys:      { name: 'Toys',        color: 0xd9534f },
  signs:     { name: 'Signs',       color: 0xf0ad4e },
  auto:      { name: 'Automobilia', color: 0x5bc0de },
  furniture: { name: 'Furniture',   color: 0x8d6e63 },
  tools:     { name: 'Tools',       color: 0x9e9e9e },
  music:     { name: 'Music',       color: 0xab47bc },
  militaria: { name: 'Militaria',   color: 0x6b8e23 },
};

export const RARITY = [
  null,
  { name: 'Common',    color: '#cfcfcf' },
  { name: 'Uncommon',  color: '#7fd67f' },
  { name: 'Rare',      color: '#6fb2ff' },
  { name: 'Epic',      color: '#d08cff' },
  { name: 'Legendary', color: '#ffb84d' },
];

export const CONDITIONS = [
  { name: 'Poor',      mult: 0.4,  w: 25 },
  { name: 'Fair',      mult: 0.75, w: 35 },
  { name: 'Good',      mult: 1.0,  w: 28 },
  { name: 'Excellent', mult: 1.4,  w: 10 },
  { name: 'Mint',      mult: 2.0,  w: 2 },
];

// Shape parts: t = box | cyl | sph, s = size ([w,h,d] for box, [r,h] for cyl, [r] for sph),
// p = offset of the part's centre from the object's base centre, c = colour (optional).
const B = (w, h, d, x = 0, y = 0, z = 0, c) => ({ t: 'box', s: [w, h, d], p: [x, y + h / 2, z], c });
const C = (r, h, x = 0, y = 0, z = 0, c, rx = 0) => ({ t: 'cyl', s: [r, h], p: [x, y + h / 2, z], c, rx });
const S = (r, x = 0, y = 0, z = 0, c) => ({ t: 'sph', s: [r], p: [x, y + r, z], c });

// size: cargo units (1 small, 2 medium, 4 large, 8 huge = two-person job + pickup only)
export const FINDS = [
  // ---- Toys
  { id: 'tin_robot', name: 'Tin Wind-Up Robot', cat: 'toys', base: 120, size: 1, mass: 1, rarity: 2,
    parts: [B(.22, .3, .16), B(.16, .14, .14, 0, .3, 0, 0xbbbbbb), B(.06, .22, .06, -.14, .06, 0), B(.06, .22, .06, .14, .06, 0)] },
  { id: 'cast_bank', name: 'Cast Iron Bank', cat: 'toys', base: 90, size: 1, mass: 2.5, rarity: 1,
    parts: [B(.26, .2, .16), S(.08, 0, .2, 0)] },
  { id: 'lunchbox', name: 'Metal Lunchbox', cat: 'toys', base: 60, size: 1, mass: 1, rarity: 1,
    parts: [B(.3, .22, .12), B(.12, .04, .03, 0, .22, 0, 0x333333)] },
  { id: 'toy_train', name: 'Tinplate Train Set', cat: 'toys', base: 450, size: 2, mass: 3, rarity: 3,
    parts: [B(.7, .2, .4, 0, 0, 0, 0x6d4c41), B(.3, .14, .12, -.12, .2, 0), C(.04, .1, -.2, .34, 0)] },
  { id: 'rocking_horse', name: 'Rocking Horse', cat: 'toys', base: 300, size: 4, mass: 10, rarity: 2,
    parts: [B(1.0, .08, .3), B(.7, .3, .2, 0, .35, 0), B(.18, .35, .18, .38, .6, 0)] },
  { id: 'pedal_car', name: 'Pedal Car', cat: 'toys', base: 650, size: 4, mass: 12, rarity: 3,
    parts: [B(1.0, .35, .5, 0, .12, 0), C(.12, .06, -.32, 0, .27, 0x222222, 1), C(.12, .06, .32, 0, .27, 0x222222, 1), C(.12, .06, -.32, 0, -.27, 0x222222, 1), C(.12, .06, .32, 0, -.27, 0x222222, 1)] },
  { id: 'space_figure', name: 'Boxed Space Figure', cat: 'toys', base: 900, size: 1, mass: .5, rarity: 4,
    parts: [B(.2, .32, .07)] },
  { id: 'carousel_horse', name: 'Carousel Horse', cat: 'toys', base: 4500, size: 8, mass: 45, rarity: 5,
    parts: [B(.25, .2, .25, 0, 0, 0, 0x444444), C(.03, 2.0, 0, 0, 0, 0xddcc55), B(1.3, .5, .35, 0, .8, 0), B(.3, .55, .3, .6, 1.2, 0)] },

  // ---- Signs
  { id: 'oil_sign', name: 'Tin Motor Oil Sign', cat: 'signs', base: 150, size: 2, mass: 3, rarity: 1,
    parts: [B(.9, .6, .03)] },
  { id: 'thermometer', name: 'Soda Thermometer Sign', cat: 'signs', base: 250, size: 2, mass: 2, rarity: 2,
    parts: [B(.25, 1.0, .04)] },
  { id: 'barber_pole', name: 'Barber Pole', cat: 'signs', base: 400, size: 2, mass: 8, rarity: 2,
    parts: [C(.12, 1.0, 0, 0, 0, 0xffffff), S(.13, 0, 1.0, 0, 0xdddddd)] },
  { id: 'gas_globe', name: 'Gas Pump Globe', cat: 'signs', base: 700, size: 1, mass: 2, rarity: 3,
    parts: [S(.22, 0, 0, 0, 0xffffff), C(.1, .06, 0, 0, 0)] },
  { id: 'porcelain_sign', name: 'Porcelain Gas Sign', cat: 'signs', base: 900, size: 4, mass: 9, rarity: 3,
    parts: [C(.65, .04, 0, .65, 0, null, 1)] },
  { id: 'neon_sign', name: 'Neon Diner Sign', cat: 'signs', base: 2200, size: 4, mass: 15, rarity: 4,
    parts: [B(1.4, .6, .15, 0, 0, 0, 0x333333), B(1.2, .1, .05, 0, .25, .1, 0xff4fa0)] },
  { id: 'marquee', name: 'Theater Marquee', cat: 'signs', base: 6000, size: 8, mass: 55, rarity: 5,
    parts: [B(2.4, 1.0, .4), B(2.2, .15, .1, 0, .8, .22, 0xffee88), B(2.2, .15, .1, 0, .15, .22, 0xffee88)] },

  // ---- Automobilia
  { id: 'hubcap', name: 'Chrome Hubcap', cat: 'auto', base: 25, size: 1, mass: 2, rarity: 1,
    parts: [C(.22, .05, 0, 0, 0, 0xdddddd)] },
  { id: 'plates', name: 'License Plate Bundle', cat: 'auto', base: 40, size: 1, mass: 2, rarity: 1,
    parts: [B(.32, .08, .16)] },
  { id: 'headlamp', name: 'Vintage Headlamp', cat: 'auto', base: 80, size: 1, mass: 3, rarity: 1,
    parts: [C(.15, .2, 0, .15, 0, null, 1), B(.06, .15, .06)] },
  { id: 'oil_cans', name: 'Oil Can Set', cat: 'auto', base: 120, size: 1, mass: 3, rarity: 2,
    parts: [C(.07, .2, -.12), C(.07, .2, 0), C(.07, .2, .12)] },
  { id: 'hood_ornament', name: 'Hood Ornament', cat: 'auto', base: 350, size: 1, mass: 1, rarity: 3,
    parts: [B(.08, .06, .2, 0, 0, 0, 0x333333), B(.04, .15, .2, 0, .06, 0, 0xeeeeee)] },
  { id: 'race_helmet', name: 'Racing Helmet', cat: 'auto', base: 500, size: 1, mass: 1.5, rarity: 3,
    parts: [S(.17)] },
  { id: 'gas_pump', name: 'Visible Gas Pump', cat: 'auto', base: 3500, size: 8, mass: 80, rarity: 4,
    parts: [B(.6, 1.6, .5), C(.25, .6, 0, 1.6, 0, 0xeeeeee), S(.22, 0, 2.2, 0, 0xffffff)] },
  { id: 'motorcycle', name: 'Barn-Find Motorcycle', cat: 'auto', base: 8000, size: 8, mass: 120, rarity: 5,
    parts: [C(.33, .1, -.7, 0, 0, 0x222222, 1), C(.33, .1, .7, 0, 0, 0x222222, 1), B(1.4, .35, .3, 0, .45, 0), B(.3, .3, .3, 0, .2, 0, 0x555555), B(.1, .1, .7, .7, .9, 0, 0x999999)] },

  // ---- Furniture
  { id: 'milk_stool', name: 'Milking Stool', cat: 'furniture', base: 30, size: 1, mass: 3, rarity: 1,
    parts: [C(.18, .05, 0, .3, 0), C(.03, .3, -.1, 0, 0), C(.03, .3, .1, 0, 0), C(.03, .3, 0, 0, .1)] },
  { id: 'ladder_chair', name: 'Ladderback Chair', cat: 'furniture', base: 70, size: 2, mass: 5, rarity: 1,
    parts: [B(.45, .05, .45, 0, .45, 0), B(.45, .55, .05, 0, .5, -.2), B(.05, .45, .05, -.2, 0, .2), B(.05, .45, .05, .2, 0, .2), B(.05, .45, .05, -.2, 0, -.2), B(.05, .45, .05, .2, 0, -.2)] },
  { id: 'school_desk', name: 'School Desk', cat: 'furniture', base: 120, size: 2, mass: 12, rarity: 1,
    parts: [B(.6, .05, .45, 0, .7, 0), B(.6, .7, .05, 0, 0, .2, 0x444444), B(.6, .7, .05, 0, 0, -.2, 0x444444)] },
  { id: 'steamer_trunk', name: 'Steamer Trunk', cat: 'furniture', base: 250, size: 4, mass: 20, rarity: 2,
    parts: [B(1.0, .6, .55), B(1.02, .05, .57, 0, .3, 0, 0x5d4037)] },
  { id: 'hoosier', name: 'Hoosier Cabinet', cat: 'furniture', base: 800, size: 4, mass: 45, rarity: 3,
    parts: [B(1.1, .9, .6), B(1.1, .08, .65, 0, .9, 0, 0xdddddd), B(1.1, .9, .35, 0, .98, -.12)] },
  { id: 'tiffany_lamp', name: 'Tiffany-Style Lamp', cat: 'furniture', base: 1200, size: 2, mass: 6, rarity: 4,
    parts: [C(.15, .04), C(.03, .55, 0, .04, 0, 0x444444), C(.3, .22, 0, .55, 0, 0x2e9e6e)] },
  { id: 'barber_chair', name: 'Barber Chair', cat: 'furniture', base: 1800, size: 8, mass: 70, rarity: 4,
    parts: [C(.3, .4, 0, 0, 0, 0xcccccc), B(.6, .2, .6, 0, .4, 0, 0x8b0000), B(.6, .8, .15, 0, .6, -.28, 0x8b0000)] },

  // ---- Tools
  { id: 'hand_plane', name: 'Wood Hand Plane', cat: 'tools', base: 45, size: 1, mass: 2, rarity: 1,
    parts: [B(.3, .1, .08), B(.06, .1, .06, .08, .1, 0)] },
  { id: 'hand_drill', name: 'Hand Crank Drill', cat: 'tools', base: 50, size: 1, mass: 2, rarity: 1,
    parts: [C(.03, .4), C(.08, .03, 0, .25, 0)] },
  { id: 'wrench_roll', name: 'Wrench Roll', cat: 'tools', base: 60, size: 1, mass: 4, rarity: 1,
    parts: [C(.08, .45, 0, .08, 0, null, 1)] },
  { id: 'rr_lantern', name: 'Railroad Lantern', cat: 'tools', base: 180, size: 1, mass: 2, rarity: 2,
    parts: [C(.1, .25, 0, 0, 0, 0xcc3333), B(.02, .1, .2, 0, .25, 0, 0x333333)] },
  { id: 'anvil', name: 'Blacksmith Anvil', cat: 'tools', base: 300, size: 2, mass: 60, rarity: 2,
    parts: [B(.25, .25, .25, 0, 0, 0, 0x333333), B(.6, .18, .22, 0, .25, 0, 0x333333)] },
  { id: 'store_scale', name: 'General Store Scale', cat: 'tools', base: 400, size: 2, mass: 15, rarity: 2,
    parts: [B(.5, .2, .3), C(.15, .3, 0, .2, 0, 0xdddddd, 1)] },
  { id: 'tool_chest', name: 'Machinist Tool Chest', cat: 'tools', base: 600, size: 2, mass: 18, rarity: 3,
    parts: [B(.6, .4, .3), B(.6, .04, .02, 0, .1, .16, 0x222222), B(.6, .04, .02, 0, .22, .16, 0x222222)] },

  // ---- Music
  { id: 'record_crate', name: 'Record Crate', cat: 'music', base: 80, size: 2, mass: 6, rarity: 1,
    parts: [B(.4, .35, .35, 0, 0, 0, 0x8d6e63), B(.36, .32, .3, 0, .05, 0, 0x111111)] },
  { id: 'marching_drum', name: 'Marching Drum', cat: 'music', base: 160, size: 2, mass: 4, rarity: 2,
    parts: [C(.3, .35)] },
  { id: 'tube_radio', name: 'Tube Radio', cat: 'music', base: 220, size: 2, mass: 8, rarity: 2,
    parts: [B(.5, .35, .25), C(.12, .03, 0, .1, .13, 0xddddaa, 1)] },
  { id: 'gramophone', name: 'Gramophone', cat: 'music', base: 700, size: 2, mass: 7, rarity: 3,
    parts: [B(.4, .2, .4), C(.03, .3, 0, .2, 0), C(.25, .12, 0, .45, .1, 0xc9a227, 1)] },
  { id: 'old_guitar', name: 'Old Archtop Guitar', cat: 'music', base: 1500, size: 2, mass: 3, rarity: 4,
    parts: [B(.4, .5, .1), B(.07, .6, .05, 0, .5, 0, 0x5d4037)] },
  { id: 'jukebox', name: 'Jukebox', cat: 'music', base: 7000, size: 8, mass: 90, rarity: 5,
    parts: [B(1.0, 1.2, .6), C(.5, .6, 0, .9, 0, 0xffcc66, 1)] },

  // ---- Militaria
  { id: 'steel_helmet', name: 'Steel Helmet', cat: 'militaria', base: 150, size: 1, mass: 1.5, rarity: 2,
    parts: [S(.16, 0, 0, 0, 0x556b2f)] },
  { id: 'footlocker', name: 'Footlocker', cat: 'militaria', base: 220, size: 2, mass: 15, rarity: 2,
    parts: [B(.8, .35, .4)] },
  { id: 'field_phone', name: 'Field Telephone', cat: 'militaria', base: 350, size: 1, mass: 4, rarity: 3,
    parts: [B(.3, .2, .2), C(.03, .25, 0, .2, 0, 0x222222, 1)] },
  { id: 'jeep_grille', name: 'Jeep Grille', cat: 'militaria', base: 900, size: 4, mass: 25, rarity: 3,
    parts: [B(1.2, .9, .1), B(.2, .2, .12, -.4, .55, 0, 0xffffdd), B(.2, .2, .12, .4, .55, 0, 0xffffdd)] },
  { id: 'propeller', name: 'Wooden Propeller', cat: 'militaria', base: 5000, size: 8, mass: 30, rarity: 5,
    parts: [B(2.6, .25, .12, 0, 0, 0, 0x8d6e63), C(.12, .2, 0, 0, 0, 0x555555, 1)] },
];
export const FIND_BY_ID = Object.fromEntries(FINDS.map(f => [f.id, f]));

// Clutter: physics junk to dig through. Not for sale.
export const JUNK = [
  { id: 'box', name: 'Cardboard Box', mass: 2, parts: [B(.6, .45, .45, 0, 0, 0, 0xb8936a)] },
  { id: 'box_big', name: 'Big Box', mass: 4, parts: [B(.9, .6, .7, 0, 0, 0, 0xa98560)] },
  { id: 'crate', name: 'Empty Crate', mass: 8, parts: [B(.7, .55, .7, 0, 0, 0, 0x8a6a3a)] },
  { id: 'tire', name: 'Old Tire', mass: 9, parts: [C(.36, .22, 0, 0, 0, 0x222222)] },
  { id: 'bucket', name: 'Rusty Bucket', mass: 1.5, parts: [C(.16, .3, 0, 0, 0, 0x777766)] },
  { id: 'paint', name: 'Paint Can', mass: 2, parts: [C(.1, .2, 0, 0, 0, 0x9999aa)] },
  { id: 'plank', name: 'Plank', mass: 3, parts: [B(1.8, .06, .2, 0, 0, 0, 0x9c7b4f)] },
  { id: 'barrel', name: 'Barrel', mass: 18, parts: [C(.3, .9, 0, 0, 0, 0x5f6f7f)] },
  { id: 'sack', name: 'Feed Sack', mass: 12, parts: [B(.6, .25, .4, 0, 0, 0, 0xd8cfa8)] },
  { id: 'hay', name: 'Hay Bale', mass: 20, parts: [B(1.0, .45, .5, 0, 0, 0, 0xd9c36a)] },
  { id: 'pallet', name: 'Pallet', mass: 10, parts: [B(1.2, .14, 1.0, 0, 0, 0, 0xa08050)] },
  { id: 'chair_broken', name: 'Broken Chair', mass: 4, parts: [B(.45, .45, .45, 0, 0, 0, 0x6d5d4d)] },
  { id: 'tarp', name: 'Tarp', mass: 3, parts: [B(1.7, .04, 1.4, 0, 0, 0, 0x3f5f7f)] },
];
export const JUNK_BY_ID = Object.fromEntries(JUNK.map(j => [j.id, j]));

// Town shops: category -> buy rate (fraction of true value).
export const SHOPS = [
  { id: 'toys', name: "Tin & Tinsel Toys", owner: 'Patty', rates: { toys: 0.75, music: 0.4 }, pos: [-48, -32], color: 0xd9534f },
  { id: 'antiques', name: 'Main St. Antiques', owner: 'Harold', rates: { furniture: 0.75, signs: 0.5, toys: 0.45, tools: 0.45, music: 0.45, militaria: 0.4, auto: 0.35 }, pos: [-24, -32], color: 0x8d6e63 },
  { id: 'gearhead', name: 'Gearhead Garage', owner: 'Mac', rates: { auto: 0.75, tools: 0.65, signs: 0.45 }, pos: [24, -32], color: 0x5bc0de },
  { id: 'vinyl', name: 'Vinyl Vault', owner: 'Jazz', rates: { music: 0.78 }, pos: [-48, 32], color: 0xab47bc },
  { id: 'neon', name: 'Neon & Tin Signworks', owner: 'Lou', rates: { signs: 0.78, auto: 0.4 }, pos: [-24, 32], color: 0xf0ad4e },
  { id: 'surplus', name: 'Old Glory Surplus', owner: 'Sarge', rates: { militaria: 0.78, tools: 0.5 }, pos: [24, 32], color: 0x6b8e23 },
];
export const SHOP_BY_ID = Object.fromEntries(SHOPS.map(s => [s.id, s]));

// Each location: tier drives rarity, cats drive category weights, greed drives asking prices.
// unlockAt on buildings = relationship needed with the owner.
export const LOCATIONS = [
  { id: 'miller', persona: 'easygoing', name: 'Miller Farm', owner: 'Old Man Miller', tier: 1, greed: 0.55, pos: [-480, -220],
    cats: { tools: 3, auto: 2, furniture: 2, toys: 1.5, signs: 1, music: 0.5 },
    unlock: { start: true },
    buildings: [
      { id: 'miller_barn', name: 'Main Barn', w: 18, d: 14, h: 6, style: 'barn', finds: 4, clutter: 1.0, unlockAt: 0 },
      { id: 'miller_shed', name: 'Tool Shed', w: 9, d: 7, h: 3.5, style: 'shed', finds: 3, clutter: 1.2, unlockAt: 12, cats: { tools: 4, auto: 1 } },
      { id: 'miller_hayloft', name: 'Old Hay Barn', w: 16, d: 12, h: 6, style: 'barn', finds: 5, clutter: 1.3, unlockAt: 35, tierBonus: 1 },
    ],
    tips: [{ rel: 25, unlocks: 'hargrove', text: "Say, you ought to visit Mrs. Hargrove up the north road. Her late husband never threw out a single thing." }],
  },
  { id: 'salvage', persona: 'horsetrader', name: "Rusty's Salvage", owner: 'Rusty', tier: 2, greed: 0.6, pos: [520, -260],
    cats: { auto: 4, signs: 2, tools: 2.5, toys: 1 },
    unlock: { hint: 'Ask Dusty Dave at the Pickers Hangout.' },
    buildings: [
      { id: 'salvage_quonset', name: 'Quonset Hut', w: 16, d: 12, h: 5.5, style: 'garage', finds: 4, clutter: 1.1, unlockAt: 0 },
      { id: 'salvage_parts', name: 'Parts Shed', w: 10, d: 8, h: 4, style: 'shed', finds: 4, clutter: 1.3, unlockAt: 15, cats: { auto: 5, tools: 2 } },
      { id: 'salvage_backlot', name: 'Back Lot Garage', w: 18, d: 14, h: 6, style: 'garage', finds: 6, clutter: 1.2, unlockAt: 45, tierBonus: 1 },
    ],
    tips: [{ rel: 30, unlocks: 'drivein', text: "Vern out at the old Starlite Drive-In is finally clearing house. Tell him Rusty sent ya." }],
  },
  { id: 'hargrove', persona: 'sentimental', name: 'Hargrove Estate', owner: 'Mrs. Hargrove', tier: 2, greed: 0.68, pos: [-400, 500],
    cats: { furniture: 4, toys: 2.5, music: 2.5, signs: 1 },
    unlock: { hint: 'Old Man Miller might know someone (build your relationship).' },
    buildings: [
      { id: 'hargrove_carriage', name: 'Carriage House', w: 14, d: 10, h: 5, style: 'house', finds: 4, clutter: 1.0, unlockAt: 0 },
      { id: 'hargrove_garden', name: 'Garden Shed', w: 8, d: 7, h: 3.5, style: 'shed', finds: 3, clutter: 1.2, unlockAt: 15, cats: { toys: 3, tools: 2 } },
      { id: 'hargrove_stables', name: 'Stables', w: 20, d: 12, h: 5.5, style: 'barn', finds: 6, clutter: 1.2, unlockAt: 45, tierBonus: 1 },
    ],
    tips: [],
  },
  { id: 'drivein', persona: 'chatty', name: 'Starlite Drive-In', owner: 'Vern', tier: 3, greed: 0.65, pos: [420, 540],
    cats: { signs: 4, music: 3, auto: 2, toys: 2 },
    unlock: { hint: 'Marge at the Hangout knows it (Lv 4) - or get friendly with Rusty.' },
    buildings: [
      { id: 'drivein_concession', name: 'Concession Stand', w: 14, d: 10, h: 4, style: 'house', finds: 5, clutter: 1.0, unlockAt: 0 },
      { id: 'drivein_booth', name: 'Projection Booth', w: 8, d: 8, h: 4, style: 'shed', finds: 4, clutter: 1.1, unlockAt: 20, cats: { music: 4, signs: 2 } },
      { id: 'drivein_storage', name: 'Storage Barn', w: 18, d: 14, h: 6, style: 'barn', finds: 7, clutter: 1.3, unlockAt: 45, tierBonus: 1 },
    ],
    tips: [],
  },
  { id: 'compound', persona: 'stubborn', name: "Colonel's Compound", owner: 'The Colonel', tier: 4, greed: 0.7, pos: [0, -780],
    cats: { militaria: 5, auto: 2.5, tools: 2, signs: 1.5 },
    unlock: { hint: 'A partner picker might have the connection...' },
    buildings: [
      { id: 'compound_workshop', name: 'Workshop', w: 14, d: 10, h: 4.5, style: 'garage', finds: 5, clutter: 1.0, unlockAt: 0 },
      { id: 'compound_hangar', name: 'Quonset Hangar', w: 22, d: 16, h: 7, style: 'garage', finds: 7, clutter: 1.2, unlockAt: 25 },
      { id: 'compound_bunker', name: 'Bunker', w: 12, d: 12, h: 3.5, style: 'bunker', finds: 6, clutter: 1.4, unlockAt: 55, tierBonus: 1 },
    ],
    tips: [{ rel: 40, unlocks: 'warehouse', text: "Vandermeer's warehouse. Lifetime of collecting, and his heirs want it gone. You've earned the address, soldier." }],
  },
  { id: 'warehouse', persona: 'shrewd', name: "Collector's Warehouse", owner: 'Mr. Vandermeer', tier: 5, greed: 0.75, pos: [820, 160],
    cats: { toys: 2, signs: 2, auto: 2, furniture: 2, tools: 1, music: 2, militaria: 1.5 },
    unlock: { hint: 'The Colonel - or Old Pete at the Hangout - knows the way.' },
    buildings: [
      { id: 'warehouse_floor', name: 'Warehouse Floor', w: 26, d: 18, h: 7, style: 'warehouse', finds: 8, clutter: 1.1, unlockAt: 0 },
      { id: 'warehouse_mezz', name: 'Mezzanine', w: 16, d: 10, h: 4, style: 'house', finds: 6, clutter: 1.2, unlockAt: 25 },
      { id: 'warehouse_vault', name: 'The Vault', w: 10, d: 10, h: 4, style: 'bunker', finds: 5, clutter: 0.8, unlockAt: 60, tierBonus: 1 },
    ],
    tips: [],
  },
];
export const LOCATION_BY_ID = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));
export const BUILDING_BY_ID = {};
for (const l of LOCATIONS) for (const b of l.buildings) BUILDING_BY_ID[b.id] = { ...b, loc: l.id };

// Rarity weights per tier (index = rarity 1..5)
export const TIER_RARITY = [
  null,
  [0, 60, 30, 9, 1, 0],
  [0, 40, 35, 18, 6, 1],
  [0, 25, 35, 25, 12, 3],
  [0, 15, 30, 30, 18, 7],
  [0, 5, 20, 35, 25, 15],
  [0, 2, 12, 34, 30, 22],
];

export const SKILLS = {
  eye:      { name: 'Picker\'s Eye', desc: 'More finds per building, better rarity, wider sparkle radius.' },
  appraise: { name: 'Appraisal',     desc: 'Narrower value estimates. Lv3 reveals condition, Lv7 reveals rarity.' },
  haggle:   { name: 'Haggling',      desc: 'Owners accept lower offers; shops pay more.' },
  strength: { name: 'Strength',      desc: 'Lift heavier things and throw them further.' },
  charm:    { name: 'Charm',         desc: 'Build relationships faster.' },
  restore:  { name: 'Restoration',   desc: 'Better odds (and fewer botches) at the home workbench.' },
};
export const SKILL_MAX = 10;

// Owner personalities drive how they haggle.
// patience: offers before they refuse · floorAdj: shifts the lowest acceptable offer · move: how far a counter moves toward you
// bundleDisc: extra discount on multi-item deals · bluff: chance a walk-away bluff works · tellAcc: how honest their tells are
export const PERSONAS = {
  easygoing:   { name: 'Easygoing',    desc: 'Patient and fair. Moves a lot on price.', patience: 4, floorAdj: -0.03, move: 0.6, bundleDisc: 0.02, bluff: 0.55, tellAcc: 0.75, askMul: 1.0 },
  horsetrader: { name: 'Horse-trader', desc: 'Loves a package deal, rarely falls for a bluff.', patience: 3, floorAdj: 0.02, move: 0.45, bundleDisc: 0.09, bluff: 0.2, tellAcc: 0.55, askMul: 1.05 },
  sentimental: { name: 'Sentimental',  desc: 'Attached to furniture and toys - prices them high. Relationship matters a lot.', patience: 3, floorAdj: 0, move: 0.5, bundleDisc: 0.03, bluff: 0.45, tellAcc: 0.7, askMul: 1.0, attached: ['furniture', 'toys'] },
  chatty:      { name: 'Chatty',       desc: 'Talks too much - their tells are almost always honest.', patience: 4, floorAdj: 0, move: 0.5, bundleDisc: 0.04, bluff: 0.5, tellAcc: 0.95, askMul: 1.0 },
  stubborn:    { name: 'Stubborn',     desc: 'Little patience, small moves. Lowballs cost double, but a firm fair offer lands.', patience: 2, floorAdj: 0.04, move: 0.3, bundleDisc: 0.03, bluff: 0.15, tellAcc: 0.6, askMul: 0.95, firm: true },
  shrewd:      { name: 'Shrewd',       desc: 'Knows what things are worth. The way in is a big bundle.', patience: 3, floorAdj: 0.03, move: 0.4, bundleDisc: 0.1, bluff: 0.3, tellAcc: 0.5, askMul: 1.1 },
};

// What owners mutter about the price. Keyed by how the ask compares to true value.
export const TELLS = {
  cheap:  ['"Eh, it\'s just been collecting dust."', '"Wife wants it gone, honestly."', '"Don\'t even know what that is. Make me an offer."', '"Been tripping over that for years."'],
  fair:   ['"That\'s about what it\'s worth, I reckon."', '"Seen a few like that go around this price."', '"Fair\'s fair."'],
  pricey: ['"Oh, that\'s a real nice piece. I know what it\'s worth."', '"Fella from the city offered me plenty for that."', '"I looked it up on the computer."', '"That one\'s special."'],
};

// Collectors who post on the wanted board.
export const COLLECTORS = ['Gus the Gearhead', 'Aunt Dottie', 'Professor Lim', 'Rhonda from Reno', 'The Twins', 'Big Earl', 'Mrs. Okafor', 'A guy named Tad'];

// Home workbench restoration jobs.
export const RESTORE_JOBS = {
  clean: { name: 'Clean & tune-up', steps: 1, costMul: 0.08, minCost: 10, days: 1, base: 0.75, botch: 0 },
  full:  { name: 'Full restoration', steps: 2, costMul: 0.25, minCost: 40, days: 2, base: 0.5, botch: 0.35 },
};
// Collectors of these prefer original paint: fully restored pieces lose some value.
export const PURIST_CATS = ['signs', 'militaria'];
export const PURIST_MULT = 0.8;

export const UPGRADES = [
  { id: 'prybar',     name: 'Pry Bar',            cost: 150,  desc: 'Open nailed-shut crates (they often hide good stuff).' },
  { id: 'flashlight', name: 'Big Flashlight',     cost: 250,  desc: 'Brighter, wider flashlight for dark barns.' },
  { id: 'roofrack',   name: 'Roof Rack',          cost: 400,  desc: '+4 cargo space on the car.' },
  { id: 'lens',       name: 'Jeweler\'s Loupe',   cost: 900,  desc: '+1 effective Appraisal.' },
  { id: 'trailer',    name: 'Utility Trailer',    cost: 1800, desc: '+10 cargo space on any vehicle.' },
  { id: 'pickup',     name: 'Pickup Truck',       cost: 6000, desc: '18 cargo, hauls huge finds. Requires a partner.', needs: 'partner' },
  { id: 'dolly',      name: 'Hand Truck',         cost: 1200, desc: '+50% lifting capacity.' },
  { id: 'bench2',     name: 'Second Workbench',   cost: 1500, desc: 'Run two restoration jobs at once at home.' },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

export const VEHICLES = {
  car:    { name: 'Station Wagon', cap: 8,  maxSize: 4, speed: 34, color: 0x4a6fa5 },
  pickup: { name: 'Pickup Truck',  cap: 18, maxSize: 8, speed: 38, color: 0xa53c3c },
};

export const HANGOUT_PICKERS = [
  { id: 'dusty', name: 'Dusty Dave', blurb: 'Grizzled, chews a toothpick, has seen every barn in the county.' },
  { id: 'marge', name: 'Marge "the Magpie"', blurb: 'Sharp eyes, sharper tongue. Collects shiny things.' },
  { id: 'frankie', name: 'Frankie Two-Trucks', blurb: 'Big shoulders, bigger plans. Looking for a partner.' },
  { id: 'pete', name: 'Old Pete', blurb: 'Retired legend. Picked his first barn in 1961.' },
];

export const OWN_SHOP = {
  price: 15000, reqLevel: 8, startSlots: 6, slotUpgradeCost: 2500, slotUpgradeAmount: 4, maxSlots: 18,
  managerWage: 120, storageCap: 40,
};

export const GARAGE_CAP = 20;
// Town layout (x, z). Shops face Main Street (z = 0).
export const TOWN = { home: [-80, -32], hangout: [48, -32], dealer: [48, 32], ownShop: [-80, 32], bar: [80, 32] };
export const LIVING_COST = 15;
export const GAS_PER_KM = 6;
export const RESTOCK_DAYS = 3;

export const MILESTONES = [
  { id: 'first_buy', name: 'First Pick', desc: 'Buy your first find.' },
  { id: 'first_sale', name: 'Open for Business', desc: 'Sell a find in town.' },
  { id: 'bundle', name: 'Package Deal', desc: 'Buy a bundle of 3+ finds in one offer.' },
  { id: 'request', name: 'Special Order', desc: 'Fill a collector request on the wanted board.' },
  { id: 'restore', name: 'Elbow Grease', desc: 'Successfully restore a find.' },
  { id: 'counter_sale', name: 'Behind the Counter', desc: 'Sell to a customer in person in your shop.' },
  { id: 'big_profit', name: 'Score!', desc: 'Make $500+ profit on a single item.' },
  { id: 'loc3', name: 'Back Roads', desc: 'Unlock 3 locations.' },
  { id: 'lvl5', name: 'Seasoned Picker', desc: 'Reach level 5.' },
  { id: 'partner', name: 'Dynamic Duo', desc: 'Form a partnership.' },
  { id: 'pickup', name: 'Haul It All', desc: 'Buy the pickup truck.' },
  { id: 'legendary', name: 'Holy Grail', desc: 'Buy a Legendary find.' },
  { id: 'own_shop', name: 'Shopkeeper', desc: 'Buy your own shop.' },
  { id: 'manager', name: 'Delegation', desc: 'Hire a store manager.' },
  { id: 'all_locs', name: 'Every Barn in the County', desc: 'Unlock all locations.' },
  { id: 'legend', name: 'Picker Legend', desc: 'Own a shop with a manager, unlock everything, and reach $100,000 net worth.' },
];

// ---------- Encounters: everything off the beaten path is still just picking + haggling ----------
// "Goods" are pickable things that aren't finds: menu items, cop-car contents, minigame tokens.
// Each has a mesh (parts), a base ask, and an effect id that encounters.js applies when you buy it.
const G_ = (id, name, desc, ask, parts, color, extra = {}) => ({ id, name, desc, ask, parts, color, ...extra });
export const GOODS = {
  coffee:  G_('coffee', 'Cup of Joe', 'Bottomless, burnt, essential. The waitress spills gossip with every refill. (+1 Eye today)', 3,
    [C(.06, .1, 0, 0, 0, 0xf4f4f4), B(.02, .05, .04, .07, .03, 0, 0xf4f4f4), C(.055, .01, 0, .1, 0, 0x3a2412)], 0xf4f4f4),
  pie:     G_('pie', 'Slice of Pie', "Famous around here. Bring the rest of the pie to the area's owners and they'll warm right up.", 6,
    [B(.2, .06, .14, 0, 0, 0, 0xd9a35a), B(.2, .015, .14, 0, .06, 0, 0x9b2c2c)], 0xd9a35a),
  special: G_('special', 'Blue Plate Special', 'Meatloaf, mash and a mountain of gravy. You feel strong and friendly. (+1 Strength, +1 Charm today)', 12,
    [C(.16, .02, 0, 0, 0, 0x6a8ac8), B(.12, .05, .08, -.02, .02, 0, 0x7a4a2a), S(.04, .06, .02, .02, 0xf0e8c8)], 0x6a8ac8),
  paper:   G_('paper', 'Local Paper', 'The classifieds list a yard sale on the road near here today.', 2,
    [B(.3, .03, .22, 0, 0, 0, 0xe8e4d8), B(.26, .005, .05, 0, .03, -.06, 0x333333)], 0xe8e4d8),
  beer:    G_('beer', 'Cold One', "Pickers talk shop after a beer. You'll hear what tomorrow's hot item is.", 5,
    [C(.035, .2, 0, 0, 0, 0x6b4a1a), C(.015, .07, 0, .2, 0, 0x6b4a1a)], 0x6b4a1a),
  whiskey: G_('whiskey', 'Top-Shelf Whiskey', 'The old-timers loosen up: they name the single best piece sitting in any barn you can reach. (+1 Charm today)', 22,
    [B(.1, .22, .1, 0, 0, 0, 0xb5651d), C(.025, .08, 0, .22, 0, 0xb5651d)], 0xb5651d),
  jukebox: G_('jukebox', 'Jukebox Quarter', 'Play your song. Feeling lucky, you haggle sharper. (+1 Haggling today)', 1,
    [C(.09, .02, 0, 0, 0, 0xd0d0d0, Math.PI / 2)], 0xd0d0d0),
  mystery: G_('mystery', "Stranger's Mystery Box", 'A guy in the back booth swears there is something good inside. Could be junk...', 90,
    [B(.4, .3, .4, 0, 0, 0, 0x5a3a2a), B(.42, .04, .42, 0, .3, 0, 0x3a2418)], 0x5a3a2a),
  ticket:  G_('ticket', 'Traffic Cone', "Officer Dale's least favourite cone. Buying it squares the ticket.", 0,
    [B(.32, .04, .32, 0, 0, 0, 0xff6a00), C(.12, .4, 0, .04, 0, 0xff6a00), C(.09, .06, 0, .22, 0, 0xffffff)], 0xff6a00),
  donuts:  G_('donuts', 'Box of Donuts', "Dale's breakfast. Square the ticket and share a cruller. (+1 Charm today)", 0,
    [B(.36, .1, .26, 0, 0, 0, 0xf0d0e0), S(.05, -.08, .1, 0, 0xc88a4a), S(.05, .08, .1, 0, 0xc88a4a)], 0xf0d0e0),
  hat:     G_('hat', "Officer's Spare Hat", 'Squares the ticket, and folks sure do respect the hat. (+2 Charm today)', 0,
    [C(.16, .03, 0, 0, 0, 0x1a2a4a), C(.11, .1, 0, .03, 0, 0x1a2a4a), B(.08, .04, .01, 0, .08, .11, 0xd4af37)], 0x1a2a4a),
  token_shuffle: G_('token_shuffle', 'Swap Meet Shuffle Token', 'Dusty\'s tabletop game: match three of a kind from your own collection, win a crack at a prize.', 0,
    [C(.07, .015, 0, 0, 0, 0xd4af37, Math.PI / 2)], 0xd4af37),
  token_merge:   G_('token_merge', 'Tinker Table Token', "Marge's junk-merge table: dig odds and ends, combine pairs into better pieces, keep the best.", 0,
    [C(.07, .015, 0, 0, 0, 0x6ab0d4, Math.PI / 2)], 0x6ab0d4),
  napkin:  G_('napkin', "Dusty's Napkin Map", 'Scribbled directions to a salvage yard. Dusty wants paying for it.', 100,
    [B(.24, .01, .24, 0, 0, 0, 0xf8f8f0), B(.18, .002, .01, 0, .01, 0, 0x2a4aa0)], 0xf8f8f0),
  notebook:G_('notebook', "Marge's Little Black Book", 'Directions to a drive-in that closed in \'89 and kept everything.', 400,
    [B(.16, .03, .22, 0, 0, 0, 0x202020)], 0x202020),
  lesson:  G_('lesson', "Marge's Haggling Notes", '"Never say the first number, sugar." A permanent +1 Haggling.', 1000,
    [B(.22, .02, .28, 0, 0, 0, 0xf0e080), B(.18, .003, .2, 0, .02, 0, 0x8080a0)], 0xf0e080),
  contract:G_('contract', 'Partnership Contract', "Frankie's handshake deal, on a napkin. Two pickers can haul the big stuff - and Frankie knows a Colonel.", 2500,
    [B(.22, .01, .3, 0, 0, 0, 0xfaf6e8), B(.1, .003, .02, .04, .01, .1, 0x1a1a6a)], 0xfaf6e8),
  ledger:  G_('ledger', "Old Pete's Ledger", 'Sixty years of deals - and an address for the Vandermeer warehouse.', 3000,
    [B(.24, .06, .3, 0, 0, 0, 0x5a2020)], 0x5a2020),
};

// Roadside diners: area gossip. Placed along the road to `road` (a location id) at fraction t.
export const DINERS = [
  { id: 'mabel', name: "Mabel's Truck Stop", road: 'miller', t: 0.45, side: 1, area: ['miller', 'hargrove'], waitress: 'Mabel', persona: 'easygoing', color: 0xe8b8b8 },
  { id: 'spoon', name: 'The Chrome Spoon', road: 'salvage', t: 0.4, side: -1, area: ['salvage', 'warehouse'], waitress: 'Flo', persona: 'chatty', color: 0xc8d8e8 },
  { id: 'fort', name: 'Fort Coffee', road: 'drivein', t: 0.5, side: 1, area: ['drivein', 'compound'], waitress: 'Sgt. Rita', persona: 'stubborn', color: 0xb8c8a0 },
];
export const DINER_MENU = ['coffee', 'pie', 'special', 'paper'];
export const BAR = { id: 'bar', name: 'The Rusty Nail', bartender: 'Big Sal', persona: 'shrewd', menu: ['beer', 'whiskey', 'jukebox', 'mystery'] };

// The law. Speed on the open road and Officer Dale pulls you over. The only way out: pick something from the cruiser and pay for it.
export const POLICE = { officer: 'Officer Dale', persona: 'stubborn', fineBase: 40, finePerLevel: 12, chancePerSec: 0.06, goods: ['ticket', 'donuts', 'hat'] };

// Yard sales pop up beside the roads.
export const YARD_SELLERS = [
  { name: 'Barb', persona: 'chatty' }, { name: 'Cletus', persona: 'easygoing' }, { name: 'The Hendersons', persona: 'sentimental' },
  { name: 'Skeeter', persona: 'horsetrader' }, { name: 'Mrs. Pruitt', persona: 'stubborn' }, { name: 'A Guy Named Ray', persona: 'shrewd' },
];

// Hangout minigame hosts and prices.
export const MINIGAMES = {
  shuffle: { name: 'Swap Meet Shuffle', host: 'Dusty Dave', persona: 'easygoing', token: 'token_shuffle', extraPlay: 40, moves: 18 },
  merge:   { name: 'Tinker Table', host: 'Marge', persona: 'horsetrader', token: 'token_merge', extraPlay: 40, digs: 22 },
};
export const CAT_GLYPH = { toys: '🧸', signs: '🪧', auto: '🚗', furniture: '🪑', tools: '🔧', music: '🎸', militaria: '🎖️' };
