# Status

Phase 0, feasibility: accepted by the user ("figo"). Target phone: iPhone 13. Phase 1 plan in `docs/PHASE1.md`, waiting for the user's ok.

| Step | State |
|---|---|
| 1. Foundations, tests, publishing workflow | done, site online |
| 2. First phone test: globe, relief, descent to the Isonzo | done: 59 fps average, 54 lowest on the phone |
| 3. Map data | done for August, Europe and the Isonzo |
| 4. Globe finish: clouds, sea reflection, atmosphere, place names | done, seen by the user |
| 5. Descent finish: closer detail, villages, no visible loading | done, seen by the user |
| 6. Blue pencil arrow on the terrain | done, seen by the user |
| 7. Offline: service worker, map download with progress and resume | done, confirmed on the phone |
| 8. Final review | done, below |

Still open: frame rate on the phone with clouds, names and arrow; whether the black strip under the panel is gone.

## Review of Phase 0
| Aspect | Score | Missing |
|---|---|---|
| Map | 8 | fine ground exists only on the Isonzo; August only |
| Graphics | 8 | forest texture repeats when very close |
| Clarity | 7 | the panel still shows measuring data, to be replaced by the game |
| Depth, pace, sound | not rated | there is no game yet |

## Requirements added by the user
- All the major battles of the war must be in the game. Their places are on the map from now on (`battles` in `data/places.json`).
- Practical gameplay matters more than polish of details.
- The game must develop by itself and change with the player's choices, with opponents that learn. See `docs/PHASE1.md`.
