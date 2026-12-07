# Greybox Pickers

A three.js + cannon-es greybox prototype of a reality-TV-style "picking" sim: drive out to farms and
junkyards, dig through barns full of physics junk, haggle with the owners, and flip your finds in town.
Later on you get a partner, a pickup truck, and finally your own shop with a manager who runs it.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open the URL Vite prints. `npm run build` makes a static build in `dist/`.

## Controls

| Key | Action |
| --- | --- |
| WASD + mouse | Move / look (click to capture the mouse, or hold right-click) |
| E | Interact: doors, people, enter/exit vehicle, pick up / drop |
| Left click | Throw what you're holding, or shove whatever you're looking at |
| B | Make an offer on the find you're looking at |
| F | Flashlight (indoors) |
| Shift / Space | Sprint / jump; boost / handbrake when driving |
| M / I / K / J / H | Map (fast travel) / Inventory / Skills / Journal / Help |
| F9 | Dev cheat: +$5,000 and +1 level (for testing progression) |

## The loop

1. **Drive** out of town to an unlocked location (or fast travel from the map, which costs gas).
2. **Search** buildings. Finds sparkle when they're within your Picker's Eye range, even through piles.
   Dig them out from under junk and tarps, pry open crates (needs a pry bar), throw stuff around.
3. **Haggle**: look at a find to see its estimated value (Appraisal narrows it), then press B and make an offer.
   Lowballing burns the owner's patience and your relationship.
4. **Sell** in town. Each shop buys different categories at different rates, and demand shifts daily.
   The Hangout rumor tells you which shop is paying a premium today.
5. **Sleep** at home to end the day: you pay living costs and gas, locations restock every 3 days.

## Progression (early to endgame)

- **Levels / skills**: XP comes from profit, new catalog discoveries, purchases and milestones. Each level gives
  one point for Picker's Eye, Appraisal, Haggling, Strength or Charm.
- **Relationships**: chat, bring coffee, and buy fairly from each owner. That unlocks their other buildings
  and gets you tips on new locations.
- **Pickers' Hangout**: Dusty Dave (rumors, salvage-yard tip), Marge (drive-in tip, haggling lesson),
  Frankie (partnership at Lv 6 with $5k), Old Pete (warehouse tip).
- **Partnership**: two-person lifts for huge finds (jukeboxes, gas pumps, motorcycles...), unlocks the
  Colonel's Compound and the **pickup truck** at Bud's.
- **Own shop** (Lv 8, partner, $15k): stock display slots, set your markup, and customers buy overnight.
  Hire a **manager** to restock the displays and sell all your surplus to the other stores automatically.
- **Picker Legend**: own a shop with a manager, unlock every location and reach a $100k net worth.

Progress saves to localStorage automatically. Reset it from the Journal (J).

## Code map

- `src/data.js`: all content and tuning: finds, junk, shops, locations and buildings, upgrades, milestones.
- `src/state.js`: save state, economy maths (appraisal, asking prices, haggling, shop offers), XP, the day cycle, and own-shop simulation.
- `src/overworld.js`: town, roads, locations, the on-foot walker and the arcade car.
- `src/interior.js`: procedural building interiors with cannon-es physics: digging, grabbing, throwing, crates and offers.
- `src/ui.js`: the HUD and all menu panels (shops, haggle, hangout, dealer, own shop, map, journal).
- `src/meshes.js`: greybox mesh, label and sign helpers.
