# Contributing

The Word Palace has one rule: **everything is made of words, and each thing is made of its own word.** A tree is made of "leaf" and "tree", a swing of "swing". Beyond that, surprise us.

You don't need to write code to help. Correcting a word in your own language is one of the most useful things you can do.

## Correct a word

Open an issue with the "Word correction" form, or change it yourself:

1. Find the word in `src/data/words.json`. Each thing lists its word by language code, such as `"bn": ["ভালোবাসা", "bhalobasha"]`. The second part is optional and shows how to read it in Latin letters.
2. Run `npm run bake` to redraw the word texture.
3. Commit `words.json`, `src/assets/atlas.webp` and `src/assets/atlas.json` together.

## Run the village

You need [Node.js](https://nodejs.org/) 20.19 or newer, or 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. Add `?still` to skip the opening, and `?stats` to see the frame rate.

## Add a thing

Here is a whole example: a little pile of stones made of "stone".

**1. Make it.** Add this at the end of `src/world/fun.ts`. The middle of the thing is at 0, 0, 0, and sizes are in metres:

```ts
export function cairn(b: Builder, P: Pools) {
  for (const [y, r] of [[0.28, 0.3], [0.74, 0.21], [1.07, 0.14]]) b.at(0, y, 0, 0, 1, () => ball(b, P.stone, r, () => hex('#cfc4ba')));
}
```

**2. Place it.** In `src/world/worker.ts`, add `cairn` to the names imported from `./fun`. Then add this just above the last `return` in `build()`:

```ts
b.chunk('cairn', {}, () => on(-7, 22.5, 0, 1, () => cairn(b, P)));
solids.push({ x: -7, z: 22.5, yaw: 0, hw: 0.4, hd: 0.4 });
```

`on(x, z, turn, size, …)` stands it on the ground. East is +x and south is +z. `solids` keeps people and animals from walking through it.

**3. Show it (optional).** Add a view to `src/places.ts` to give it a place in the menu.

### Tools for building

| Use | For |
| --- | --- |
| `b.row` | One line of words along a path |
| `b.tube` | Stems, rails and branches |
| `b.plane`, `b.surface` | Flat and curved sheets |
| `b.lathe` | Anything round, like a vase or a dome |
| `sculpt` in `sdf.ts` | Soft bodies, like people and animals |

`src/world/things.ts` and `src/world/fun.ts` are full of examples.

### Making it move

Give the chunk `{ kind: 'actor' }` and place it with `act(...)`. Playground and football movements are in `src/engine/play.ts`, and animals are in `src/engine/life.ts`.

## Please keep in mind

- **Add new things at the end of `build()`**, above the last `return`. The whole village grows from one sequence of random numbers, so adding something in the middle would move everything after it.
- **Add new words at the end of `words.json`.** The village can hold 4,096 different words, and 3,366 are used. The word texture is also nearly full: `npm run bake` prints its size and warns you if it gets too tall for older phones. If that happens, mention it in your pull request.
- **Keep it light.** The village should stay at 60 frames per second on an ordinary laptop. Most things need fewer than 500 words.
- **Keep it peaceful.** Soft colours, gentle movement, and something anyone of any age or country can enjoy.

## Send it

1. Run `npm run build`. It checks the types and builds the site.
2. Look at your thing by day and at night (`?t=0.42` and `?t=0.95`).
3. Open a pull request with a picture of it.

By contributing, you agree to share your code under the [MIT License](LICENSE) and your words under [CC BY-SA 4.0](src/data/LICENSE.md). Only send words, sounds and code that are your own or free to share under those licenses, and add their source to [CREDITS.md](CREDITS.md).
