# Status

**Phase 1, step 3 of 7 done: the battle scene.** Plan in `docs/PHASE1.md`, rules in `docs/COMBAT.md`. Phase 0 is closed. Target phone: iPhone 13.

## Now
- The four nations can be played for twelve months, with autosave and offline play.
- Battles run as one continuous 3D scene seen from above: men in national uniforms, trenches, wire, guns, machine guns, armoured cars or tanks, biplanes, craters. Reserves, pressure and retreat can be ordered while it runs.
- The report shows the player's battles again, defensive ones included.
- Armies on the map are groups of figures with their flag.
- Checked in headless Chromium. Not checked on the iPhone, frame rate above all.

## Next: step 4, economy and railways on the map
Only after the user has judged the battles.

## Known limits
- Markers of nearby armies overlap at the opening zoom.
- Export and import of saves, and numbers that explain themselves when tapped, are in the brief and not done.
- Germany rarely keeps Brussels when computers play (about 3%), and Lemberg is the only eastern city that changes hands often. Look at it again after real games.
- With computers in command France, Britain, Russia and Serbia win 2 to 8% of the campaigns. A person should do better: to be confirmed by playing.
- Creeping barrage is the best doctrine in 63% of random battles on open ground, limited by shells.
- Starting strengths are not verified yet, see `docs/PLACEHOLDERS.md`.
- Still open from Phase 0: frame rate on the phone with clouds and names; the black strip under the panel.

## Requirements added by the user
- Battles in the manner of Defilade (a modern RTS on PC): seen from above, continuous, small soldiers in trenches with period uniforms, planes and tanks. Send the attack and watch the outcome.
- All the major battles of the war must be in the game. Their places are on the map from now on (`battles` in `data/places.json`).
- Practical gameplay matters more than polish of details.
- The game must develop by itself and change with the player's choices, with opponents that learn. See `docs/PHASE1.md`.
