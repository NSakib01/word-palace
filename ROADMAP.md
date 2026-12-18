# Progress and next steps

Last updated: 18 December 2026

## Where things stand

- **Version 1 is finished.** It is tagged `v1-perfect` in git: the palace, village, people, animals, living sky, weather, walking, tapping words and lighting up a language. To look at it again: `git checkout v1-perfect`.
- **The words for the next part are ready.** "man", "friend", "playground", "swing", "slide", "ball", "seesaw", "sand" and "kite" are in `src/data/words.json` and baked into the word texture.
- **The village itself has not changed since version 1.** Nothing uses the new words yet. All 93,858 placed words were compared with version 1 and are identical.

## Next: the man, the kids and the playground

### 1. The man
- [ ] Made of "man". He stands on the village square and waves hello, with his dog beside him.
- [ ] His forearm really waves, with a pause between waves.
- [ ] Add "Man" to the menu, after "Woman".

### 2. The playground
Between the palace road and the rose garden. Each thing is its own word.
- [ ] Ground of "sand", a low fence in soft rainbow colours, and a path from the rose-garden road.
- [ ] An entrance arch that says "playground" in many languages.
- [ ] Swings, a slide with a ladder, a seesaw, a sandcastle, a ball and a kite on a string.
- [ ] Add "Playground" to the menu.

### 3. Kids playing with their friends
Some are made of "child", and their friends are made of "friend".
- [ ] Two on the swings, two on the seesaw, two throwing a ball, two chasing each other and two building the sandcastle.
- [ ] One going down the slide, walking round and climbing up again, and one flying the kite.
- [ ] Add "Kids" to the menu.

### 4. Finish
- [ ] Check everything by day, at night, in rain and snow, and on a phone-sized screen.
- [ ] Make sure it still runs at 60 frames per second.
- [ ] Rebuild the finished site.

## Later
- [ ] Put the site online.
- [ ] Try it on a real phone.
- [ ] Ask native speakers to check the words.

## Notes for whoever builds it

**Keep the village exactly as it is.** The layout comes from one seeded random sequence in `src/world/worker.ts`, so an extra `R()` call in the middle moves everything after it.
- Add new things after the ribbons are made, at the end of `build()`, with their own `rng(...)`.
- Adding concepts is safe: a `Pool` uses no random numbers until it is first used. Append new concepts to the end of `words.json`, so that existing word ids stay the same. Ids have 12 bits, so the limit is 4,096 words; 3,033 are used.
- To clear trees, grass and flowers from the playground, generate them as before and then drop them by resetting `b.n`. Chunks with `lod` below 1 are shuffled with one random number per word, so use up one `R()` for each dropped word.
- `offRoad()` must keep using only the first four roads. Give the new path its own check.

**Planned positions** (x, z in metres; +z is south)

| Thing | Position |
| --- | --- |
| Man | (-2.9, 13.2) on the square, facing the visitor |
| Playground | centre (18.5, -15), radius 7 |
| Entrance | (20.5, -8.1), turned 0.28 |
| Swings | 2.2 west and 3.3 north of the centre |
| Slide | 2.5 east and 3.3 north, coming down towards the south |
| Seesaw | 3.4 west and 1.2 south |
| Ball game | between (1.6, 2.4) and (4.2, 2.0) from the centre |
| Sandcastle | 1.4 west and 4.2 south |
| Chasing path | a circle of radius 6.1, inside the fence |

**Where the code goes**
- `src/world/beings.ts`: `child()` needs sitting, kneeling and legs-out poses. Its default pose must stay the same, because the family uses it.
- `src/engine/life.ts`: new movements for swinging, rocking, sliding, catching, chasing and the kite. Keep animals out of the playground.
- `src/engine/shaders.ts`: a waving movement, walking legs and arms that scale to a child's size, and a "sand" ground.
- `src/engine/renderer.ts`: add "sand" to the list of ground ribbons.
- `src/places.ts`: the three new menu places. The menu buttons need slightly less padding to fit.
