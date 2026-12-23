# Combat and campaign rules

All numbers live in `data/balance.json`. The code is `engine/combat.ts` (one battle) and `engine/turn.ts` (one month).

## One battle
**Odds = product of twelve factors.** Above 1 the attacker is favoured.

| Factor | Meaning |
|---|---|
| numbers | men who can really fight: each ground has a width, what exceeds it counts 30% |
| shells | shells available against shells asked by the doctrine, on both sides |
| cohesion, quality, supply | attacker compared with defender |
| terrain, winter, fort, trench | always for the defender |
| preparation | months spent preparing, up to 2 |
| doctrine | attack doctrine against defence doctrine, see below |
| habit | the defender has seen this doctrine before: up to -28% |

Three phases. Each gains `(odds - 0.5) x 41` points of ground, with a chance of plus or minus 10%. **100 points take the region.** 45 is a limited success, 15 a stalemate, less is a repulse. Between phases the attacker may continue, press on (more ground, more losses), commit the reserve, or stop.

Ground won and not completed stays for the next month (60% of it), then fades. Chance uses the saved seed: reloading changes nothing. Every result names its three strongest causes.

| Doctrine | Strong | Weak | Cost |
|---|---|---|---|
| Frontal assault | works with few shells | defence in depth | men |
| Creeping barrage | open ground, enemy in line | short of shells it is the worst | twice the shells |
| Mountain warfare | mountains | anywhere else | few |
| Defence in depth | against assault and barrage | needs 100 thousand men, gives some ground at once | ground |

## The scene
`battle/` draws what the rules decided; it never changes a result. Each phase of the rules is about 15 seconds of one continuous take: orders given meanwhile count from the next phase. Ground gained moves the front through three trench lines, losses decide how many figures fall (2.4 times the average of the army, because these are the first lines). Doctrine, trenches, forts, terrain, month and earlier fighting change the field.

## One month
1. Declarations of war, promises to Italy, blockade.
2. Marches and trains along friendly land and ports, at most three regions a month.
3. Battles, best prepared first. Neighbouring armies that are not attacking help the defence with 20% of their men; an army busy attacking defends its own region at 60%.
4. Digging, preparing, rest.
5. Industry, recruits, replacements, morale, collapse.

Trenches reach level 3, but only level 1 until October 1914 and always in the wide regions of the east (`vast`): this keeps 1914 mobile and the east open, as it was.

A nation at war that launches no offensive for a month while it still has aims loses morale.

Conquered regions thin out supply: 13% less for each one crossed.

## Opponents
- `engine/ai.ts` reads its own side exactly and the enemy only through `estimate`, a band that always contains the truth. A test changes hidden enemy data and checks that the orders stay the same.
- **Learning during play** (`engine/memory.ts`): each nation counts where it was struck and with which doctrine. The counts move its reserves, change its defence and lower the effect of repeated tactics. They fade by 25% a month. `explainAdaptation` gives the sentence to show.
- **Training** (`npm run train`): every nation tries variations of its 15 weights on the same campaigns and keeps one only if clearly better. A third of the campaigns is against untrained opponents. Every weight has limits, and memory cannot be trained away: computers rarely repeat themselves, people do.
- **Character**: each campaign shifts every weight by up to 30%, the attack threshold by 12%, from the seed. Two campaigns never have the same commanders.
- **Verdicts** compare a nation with its own situation (`bars` in the scenario), set from the results of the computers.

## Tools
- `npm run sim -- 200` plays whole campaigns between computers and reports the balance.
- `npm run sim:battles` fights 20,000 single battles.
- `npm run train -- 12 30` trains for 12 rounds, about 50 seconds each.

## What the simulator changed
- Armies ran into Thuringia: neighbours now help the defence.
- Trained computers learnt to sit still: idle months cost morale, ground won is kept, the east is open.
- Every campaign looked the same: marches are limited, trenches grow in time, commanders vary.
- Mountain warfare was always best in the mountains: reduced.
