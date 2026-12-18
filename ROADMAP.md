# Progress and next steps

Last updated: 19 December 2026

## Done

- **Version 1**, tagged `v1-perfect`: the palace, village, people, animals, living sky, weather, walking, tapping words and lighting up a language. To look at it again: `git checkout v1-perfect`.
- **The man**, made of "man". He waves from the village square, with his dog beside him.
- **The playground**, with children made of "child" playing with friends made of "friend": swings, a slide, a seesaw, a ball game, a chase, a sandcastle and a kite.
- **The football ground**, where two sides of four friends play a match that never ends. They pass, shoot, save and cheer.
- **Three picnics:** a family and some friends by the river, and two people watching the football.
- **Music:** a soft "Daisy Bell", played live by the browser.
- **Mouse look while walking:** one right click holds the mouse, the next lets it go.
- **Open source:** license, credits and a contributor guide.
- **Online** at [word-palace.pages.dev](https://word-palace.pages.dev/). Every change saved to `main` goes live there by itself.

All of version 1 is still exactly where it was. Only some grass and wildflowers made room for the new places.

## Next

- [ ] Try it on a real phone.
- [ ] Ask native speakers to check the words.
- [ ] Make room for more words. The word texture is nearly full, so it needs a second page or slightly smaller letters.

## How the village is put together

- The layout comes from one sequence of random numbers in `src/world/worker.ts`. An extra random number in the middle moves everything after it, so new things go at the end of `build()`.
- The newer places are laid out in `src/world/spots.ts`. `busy()` there decides where grass and flowers make room.
- `offRoad()` uses only the first four roads, because the trees were planted around those. Newer footpaths are in `PATHS` in `spots.ts`.
- Word ids have 12 bits, so the limit is 4,096 different words. 3,366 are used. Always add new things to the end of `words.json`, so that existing ids stay the same.
- People and children move in the vertex shader (`uGait` in `src/engine/shaders.ts`): walking, hopping, wings, running, waving and reaching.
