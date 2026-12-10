# Greybox Pickers

A three.js + cannon-es greybox prototype of a reality-TV-style "picking" sim: drive out to farms and
junkyards, dig through barns full of physics junk, haggle with the owners, and flip your finds in town.
Later on you get a partner, a pickup truck, and finally your own shop with a manager who runs it.

**Play it:** https://ai-gamez-r-funz.github.io/greybox-picking-for-stuff/

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open the URL Vite prints. `npm run build` makes a static build in `dist/`.

### GitHub Pages / no build step

The repo root also runs as plain static files, so GitHub Pages ("deploy from branch", root folder) works as-is.
`index.html` uses an import map that points `three` and `cannon-es` at copies in `vendor/`, and all paths are
relative, so it works under a `/<repo>/` subpath. If you bump `three` or `cannon-es` in `package.json`, re-copy
the files into `vendor/`:

```bash
cp node_modules/three/build/three.module.js node_modules/three/build/three.core.js vendor/three/ && cp node_modules/cannon-es/dist/cannon-es.js vendor/cannon-es/
```

## Controls

| Key | Action |
| --- | --- |
| WASD + mouse | Move / look (click to capture the mouse, or hold right-click) |
| E | Interact: doors, people, enter/exit vehicle, pick up / drop |
| Left click | Throw what you're holding, or shove whatever you're looking at |
| B | Make an offer on the find you're looking at (or on your whole pile) |
| T | Add / remove a find from your bundle pile |
| F | Flashlight (indoors) |
| Shift / Space | Sprint / jump; boost / handbrake when driving |
| M | County map: fast travel, click a place to track it |
| N | Missions & waypoints: suggested things to do, track any place |
| I / K / J / O / H | Inventory / Skills / Journal / Settings / Help |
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

## Deeper systems

### Negotiation
- Every owner has a **personality**: Easygoing (Miller), Horse-trader (Rusty), Sentimental (Mrs. Hargrove),
  Chatty (Vern), Stubborn (the Colonel), Shrewd (Vandermeer). Personality sets their patience, how far each
  counter-offer moves, how big a bundle discount they give, how often a bluff works, and how honest their tells are.
- **Tells**: look at a find and the owner mutters something ("Wife wants it gone..." vs. "I looked it up on the
  computer"). Tells hint at whether the ask is a steal or a rip-off. Chatty owners rarely lie. Appraisal makes
  tells more reliable.
- **Bundles**: press T to add finds to your pile, then B to make one offer on the lot. Bigger piles get bigger discounts.
- **Walk away (bluff)**: head for the door and they may call you back with a better price, once per deal.
- Owners **remember** today's haggling: come back and the price and their patience are where you left them.
- Sentimental owners mark up things they're attached to, less so as your relationship grows.

### Collectors' wanted board
- Found at the Pickers' Hangout and on the wall of your own shop. Collectors post specific finds
  ("Rocking Horse") or categories ("any Rare+ Signs") and pay 1.4-2.3x value. Requests expire after a few days and new ones
  arrive overnight. They only ask for categories you can find in locations you've unlocked.
- Finds that match show **★ WANTED** when you inspect them in a barn, and a ★ in shop sell lists.
- Once you have a store manager, they deliver matching stock to collectors overnight.

### Restoration workbench
- At home, open the workbench. **Clean & tune-up** (+1 condition, safe) or **Full restoration** (+2 condition, can botch).
  Jobs finish overnight. The cost is added to the item's cost basis.
- New **Restoration** skill improves the odds and reduces botches. Bud's sells a **second workbench**.
- Purists: fully restored Signs and Militaria lose 20% of their value. Sometimes original paint wins.

### Your shop, live
- Once you own the store, walking in puts you on a **3D shop floor**: your display items sit on pedestals with
  price tags, and customers wander in, browse and bring offers to the counter.
- **Reverse haggling**: accept, counter (they'll often pay a bit more, but push too hard and they walk), or decline.
- A hired manager stands behind the counter and closes sales at the customer's opening offer. The overnight sim
  still runs while you're out picking. The back office (counter or any pedestal) manages display, markup and staff.

### The picker's code: pick it, then haggle
Off the beaten path, the only two moves you ever get are **pick something up** and **haggle for it**. Every
encounter is a small physics room full of price-tagged goods: grab one (or pile several with T) and press B.
- **Roadside diners** (Mabel's Truck Stop, The Chrome Spoon, Fort Coffee) sit on the roads out of town. The menu is
  the info: *coffee* gets the waitress gossiping about the best piece in her area (+1 Eye today), *pie* goes to the
  local owners (+relationship), the *blue plate special* gives +1 Strength/Charm, and the *local paper* lists a
  yard sale nearby. Run a waitress out of patience and you're thrown out until tomorrow.
- **The Rusty Nail** (east end of Main St): a beer buys tomorrow's hot-demand rumor, whiskey names the best find
  in the county, a jukebox quarter gives +1 Haggling for the day, and the Stranger sells a mystery box.
- **Yard sales** pop up beside the roads every day (and one more if you read the paper). Prices are all over
  the place: sometimes a steal, sometimes a rip-off.
- **Officer Dale**: hold boost on the open road and you might get pulled over. You can't leave until you pick
  something off his "evidence table" (a traffic cone, his donuts, his spare hat, or some confiscated find) and
  pay for it. He's stubborn: lowball him and it's a double fine.
- **Pickers' Hangout** is now a walk-in diner: tips, the haggling lesson and Frankie's partnership contract are
  things on the tables that you pick up and haggle for. Bud's upgrades are haggled too.
- Gossip goes into the **Gossip notebook** in your Journal (J), and the day's buffs show on the HUD.

### Hangout tabletop games
Both are played with your own collection (the categories you've bought most), and both end with a pick + haggle:
- **Swap Meet Shuffle** (Dusty's table, match-3): 18 moves on a 7x7 board of category pieces. Points buy credit
  off a prize from your best categories; big scores move the prize up a rarity tier.
- **Tinker Table** (merge): dig pieces from the junk crate and merge matching pairs up each category's chain
  (Chrome Hubcap → ... → Gas Pump Globe). When you're done, keep one piece and haggle Marge for it.
- First game of each is free every day; two more cost $40 each.

### Getting around
- **Minimap** (bottom right, while outdoors): north-up, zooms out when you drive. Shows roads, shops (outlined
  in gold when they buy something you're carrying), locations, diners, today's yard sales and your target.
- **Compass pointer** (top centre) plus a tall yellow beacon in the world point at whatever you're tracking.
- **Missions (N)**: suggested next steps with a Track button each: your next goal, where to sell each load of
  cargo (best price today), wanted-board deliveries, gossip tips you heard at the diner or bar, new locations,
  yard sales and finished restorations. Or track any place directly from the list or the map.
- **Shop tags**: shops in town float a "Buys 3 of yours · ~$420" tag (orange if it's today's hot shop), and
  each shop has a one-click **Sell everything they want** button with the total.
- **Finds-left counter** in barns, and finds you've already spotted keep a dim marker after you walk away.
- **End-of-day summary** when you sleep: net cash, sold/bought, best flip, distance, new catalog finds, detours.
- **Settings (O)**: look sensitivity, invert Y, minimap size/off, spotted-find markers, finds counter, touch controls on/off.
- **Touch controls** (on by default, for phones, tablets and accessibility): left stick to move/drive, drag
  anywhere to look, Use/Offer/Pile/Throw/Jump/Run/Light buttons and a menu row. Hide them with the **Hide ✕**
  button (or in Settings) for a clearer screen on PC; the 🎮 button brings them back. Keyboard and mouse always work.
- With nothing tracked, the pointer follows your next goal (toggle in the Missions panel). Arriving at a
  tracked place clears it.

## Progression (early to endgame)

- **Levels / skills**: XP comes from profit, new catalog discoveries, purchases and milestones. Each level gives
  one point for Picker's Eye, Appraisal, Haggling, Strength or Charm.
- **Relationships**: chat, bring coffee, and buy fairly from each owner. That unlocks their other buildings
  and gets you tips on new locations.
- **Pickers' Hangout**: Dusty Dave (rumors, salvage-yard tip, Swap Meet Shuffle), Marge (drive-in tip,
  haggling lesson, Tinker Table), Frankie (partnership at Lv 6 with $5k), Old Pete (warehouse tip).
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
- `src/shopfloor.js`: the walkable own-shop floor: pedestals, customer AI, counter sales.
- `src/encounters.js`: diners, the bar, police stops, yard sales and the hangout, as pick-and-haggle physics rooms.
- `src/minigames.js`: the hangout's match-3 and merge games.
- `src/nav.js`: destinations, suggested missions, the tracked waypoint, minimap and compass pointer.
- `src/touch.js` / `src/settings.js`: on-screen touch controls and player settings (stored separately from the save).
- `src/ui.js`: the HUD and all menu panels (shops, haggle/bundles, the generic deal screen, wanted board, workbench, customer counter, dealer, own shop, map, journal).
- `src/meshes.js`: greybox mesh, label and sign helpers.
