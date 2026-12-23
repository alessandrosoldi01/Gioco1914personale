# Status

**Phase 1, step 2 of 7 done: the first playable game.** Plan in `docs/PHASE1.md`, rules in `docs/COMBAT.md`. Phase 0 is closed. Target phone: iPhone 13.

## Now
- New game: choose Germany, Italy, France or the United Kingdom, give orders on the map or by buttons, close the month, decide battles phase by phase or take the outcome, read the report. Twelve months, then a verdict.
- Saved after every tap, resumes in the middle of a battle, plays offline once the maps are stored.
- `ui/game/` screens, `map/board.ts` regions and armies on the map, `platform/save.ts` saves, `engine/preview.ts` forecast before an attack.
- Checked in headless Chromium: a full campaign with each nation, reload in mid-battle, offline start. Not checked on the iPhone.

## Next: step 3, the battle scene
Only after the user has played step 2 and agrees. First listen to whether the choices are fun.

## Known limits
- Markers of nearby armies overlap at the opening zoom.
- Export and import of saves, and numbers that explain themselves when tapped, are in the brief and not done.
- Germany rarely keeps Brussels when computers play (about 3%), and Lemberg is the only eastern city that changes hands often. Look at it again after real games.
- With computers in command France, Britain, Russia and Serbia win 2 to 8% of the campaigns. A person should do better: to be confirmed by playing.
- Creeping barrage is the best doctrine in 63% of random battles on open ground, limited by shells.
- Starting strengths are not verified yet, see `docs/PLACEHOLDERS.md`.
- Still open from Phase 0: frame rate on the phone with clouds and names; the black strip under the panel.

## Requirements added by the user
- All the major battles of the war must be in the game. Their places are on the map from now on (`battles` in `data/places.json`).
- Practical gameplay matters more than polish of details.
- The game must develop by itself and change with the player's choices, with opponents that learn. See `docs/PHASE1.md`.
