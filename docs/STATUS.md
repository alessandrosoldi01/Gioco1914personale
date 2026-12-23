# Status

**Phase 1, step 1 of 7 done: rules, engine, opponents.** Plan in `docs/PHASE1.md`, rules in `docs/COMBAT.md`. Phase 0 is closed. Target phone: iPhone 13.

## Now
- `engine/` plays whole campaigns without graphics. Entry points: `newCampaign`, `playTurn` (stops at each choice of the player), `resumeTurn`, `computerOrders`, `estimate`, `forecast`, `explainAdaptation`, `score`.
- Nothing of it is visible in the app yet.

## Next: step 2, the first playable game
Nation choice, regions on the map, armies, orders, turn, outcome cards, save and resume. Run the engine in a worker. Texts for causes, verdicts and adaptations go in `data/text.it.json`: the engine returns only codes.

## Known limits
- Germany rarely keeps Brussels when computers play (about 3%), and Lemberg is the only eastern city that changes hands often. Look at it again after real games.
- With computers in command France, Britain, Russia and Serbia win 2 to 8% of the campaigns. A person should do better: to be confirmed by playing.
- Creeping barrage is the best doctrine in 63% of random battles on open ground, limited by shells.
- Starting strengths are not verified yet, see `docs/PLACEHOLDERS.md`.
- Still open from Phase 0: frame rate on the phone with clouds and names; the black strip under the panel.

## Requirements added by the user
- All the major battles of the war must be in the game. Their places are on the map from now on (`battles` in `data/places.json`).
- Practical gameplay matters more than polish of details.
- The game must develop by itself and change with the player's choices, with opponents that learn. See `docs/PHASE1.md`.
