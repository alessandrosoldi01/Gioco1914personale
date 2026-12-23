# Phase 1: choose your nation

The user decided to choose the nation at the start: **Germany, Italy, France or the United Kingdom**. This replaces the Italy-only scenario of the brief. Goal unchanged: the user plays for a week and wants to reopen it.

Campaign from August 1914 to July 1915, twelve monthly turns. Twelve instead of six, so that Italy has time to negotiate, enter the war and fight.

## Four different games
| Nation | Opening | Core dilemma |
|---|---|---|
| Germany | Attacks through Belgium | How much to send west, how much to hold Russia in the east; the blockade bites |
| France | Invaded | Hold Paris and the industrial north, or counter-attack in Lorraine |
| United Kingdom | Small professional army | Few men to land in Belgium or save; fleet, money and blockade |
| Italy | Neutral | When to enter, with whom, for what price; then the Alps and the Isonzo |

Same engine and rules for all four. The other three are played by the computer, with the same information limits as the player.

Austria-Hungary, Belgium, Russia and Serbia are computer only. The eastern and Serbian fronts are simplified in this phase: strength sent there and pressure received, without a detailed map of regions.

## A world that develops by itself
The user's stated goal: the game evolves on its own and changes with the choices made.

1. **No script.** Every nation acts each turn on its own goals, fears and memory. History is the starting point, not the track: a different August leads to a different 1915.
2. **Opponents that learn from the player.** Each commander keeps counts of what the player does (where, when, which doctrine, how reserves are used) and shifts its choices to counter it. Older habits fade. This is learning during play, on the phone.
3. **Opponents trained beforehand.** The weights behind their decisions are found by playing thousands of campaigns between computers and keeping what works. Training runs in the cloud environment, the game ships only the resulting numbers.
4. **Memory between campaigns**, optional and erasable: a new game can start with opponents who already know the player's style.

Limits, so that the pillars hold:
- Learned state is part of the save: same save, same orders, same result.
- Opponents learn only from what they could see. No hidden bonuses.
- Every adaptation can be explained in one sentence ("They expect an attack on the Isonzo: you struck there three times").
- Learning is bounded, so that no opponent becomes unbeatable or erratic.

## Turn
Morning report, decisions, confirmation, resolution. 2 to 5 minutes.

## Scope
- About 40 regions: Belgium, northern and eastern France, western Germany, northern Italy, the Austrian border lands.
- One battle engine with a playable scene (60-90 seconds, skippable, 3-second "outcome only" mode) on three grounds: plain, hills, mountain.
- Battles take the name of the place: Liege, Marne, Ypres, Artois, Isonzo. They happen where the game leads, not by script.
- Fine ground for the western front, made like the Isonzo one. Downloaded on request.
- Doctrines: frontal assault, defence in depth, creeping barrage, mountain warfare.
- Economy: gold, steel, coal, grain, shells, men; civil morale and army cohesion; blockade as a single decision.
- Negotiation: Italy with both blocs, and both blocs courting Italy.
- 12 weapons, three per playable nation, each verified on two sources.
- Not included: the other nations of the brief, research, detailed naval war, colonies.

## Steps
| # | Result to try | Model |
|---|---|---|
| 1 | Rules: `docs/COMBAT.md`, engine with tests, simulator of thousands of battles, first training of the opponents. Nothing to see on the phone | Opus |
| 2 | **First playable game**: nation choice, regions, armies, orders, turn, enemy, save and resume. Plain outcome cards instead of the battle scene | Sonnet, enemy on Opus |
| 3 | Battle scene: artillery, waves, smoke, craters, camera, reserves between phases | Opus for the technique, Sonnet for the rest |
| 4 | Economy, railways and supplies visible on the map | Sonnet |
| 5 | Negotiation around Italy | Sonnet |
| 6 | 12 weapons with drawn plates | Sonnet |
| 7 | Sound, played tutorial, final interface, strict review | Sonnet, review on Opus |

Every step is one pull request and ends with something to try, except step 1.

## Risks
- **Bigger than the brief's Phase 1.** Four nations mean four openings to balance. The simulator must show that none wins too often or never.
- **Italy could be dull while neutral.** Its neutral turns need real decisions: offers, spying, rearming, public opinion.
- **Fun is unproven.** Step 2 comes before the spectacle on purpose: if the choices are dull without explosions, fix the rules first.
- **Battle scene on the phone.** Same 30 fps floor; a fixed particle budget, lowered automatically.
- **History.** Army strengths, commanders and weapons need two sources. Wikipedia limits automated reading from the cloud environment, so checks are slower.
