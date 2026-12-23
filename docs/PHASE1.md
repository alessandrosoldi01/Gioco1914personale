# Phase 1: ten perfect minutes

Italy against Austria-Hungary, six turns, April to September 1915. Goal: the user plays for a week and wants to reopen it.

## The player's story
1. **April.** Italy is neutral. Two envoys, two offers: the Entente promises land for war, Vienna offers less for peace. Haggle, sign or wait. Waiting has a price.
2. **May to September.** Command three or four armies between the Stelvio and the sea: attack, hold, fortify, prepare. Feed them with steel, shells, grain and men.
3. **End of September.** Outcome from ground taken, losses, treasury and morale, with the reasons. Staying neutral is a real ending too, not an early exit.

Each turn: morning report, decisions, confirmation, resolution.

## Scope
- About 14 regions from the Trentino to Trieste, with terrain, rail, forts and population.
- One full battle scene, playable in 60-90 seconds, skippable at any time, with a 3-second "outcome only" mode.
- Doctrines: frontal assault, defence in depth, creeping barrage, mountain warfare.
- Economy: gold, steel, coal, grain, shells, men; civil morale and army cohesion.
- 12 vehicles and weapons, each verified on two sources.
- Not included: other nations, research tree, naval war, historical events beyond the six turns.

## Steps
| # | Result to try | Model |
|---|---|---|
| 1 | Rules: `docs/COMBAT.md`, engine with tests, simulator of thousands of battles. Nothing to see on the phone | Opus |
| 2 | **First playable game**: regions, armies, orders, turn, enemy, save and resume. Plain outcome cards instead of the battle scene | Sonnet, enemy on Opus |
| 3 | Battle scene: artillery, waves, smoke, craters, camera, reserves between phases | Opus for the technique, Sonnet for the rest |
| 4 | Economy, railways and supplies visible on the map | Sonnet |
| 5 | The secret negotiation | Sonnet |
| 6 | 12 weapons with drawn plates | Sonnet |
| 7 | Sound, played tutorial, final interface, strict review | Sonnet, review on Opus |

Every step is one pull request and ends with something to try, except step 1.

## Risks
- **Fun is unproven.** Step 2 comes before the spectacle on purpose: if the choices are dull without explosions, fix the rules first.
- **Battle scene on the phone.** Same 30 fps floor; a fixed particle budget, lowered automatically.
- **History.** Army strengths, commanders and weapons need two sources. Wikipedia limits automated reading from the cloud environment, so checks are slower.
