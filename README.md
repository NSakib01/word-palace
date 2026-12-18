# The Word Palace

A living 3D village where everything is made of words, and each thing is made of its own word. Roses are "love", houses are "home", the palace is "word", the river is "water", the couple is "we". There are about 94,000 words in 124 languages.

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is plain static files, so any web host can serve it.

## Explore

- Drag to look around, scroll or pinch to move closer, double-tap a word to fly to it.
- Tap any word to see what it means and which languages share it. If your device has a voice for that language, it says the word.
- Choose **Walk** to stroll through the village with W A S D, the arrow keys or the on-screen stick.
- **Sky and language** sets the time of day and the weather, and lights up every word of one language.

Handy links while working on it:

| Add to the address | What it does |
| --- | --- |
| `?t=0.87` | Starts at a time of day, from 0 to 1 (0.5 is noon) |
| `?weather=snow` | `auto`, `clear`, `rain` or `snow` |
| `?lang=bn` | Lights up one language |
| `?still` | Skips the opening, where the words gather |
| `?stats` | Shows frame rate, draw calls and GPU time |

## Change the words

Every word lives in `src/data/words.json`. After editing it, rebuild the word texture:

```bash
npm run bake
```

Words that are not written in the Latin alphabet can carry a romanisation: `["愛", "ai"]`.

## How it stays fast

- All words, in every script, are shaped once at bake time and stored in a single distance-field texture (1.4 MB). Visitors download no fonts for the village.
- Each word is one 32-byte instance, and the GPU bends it around the surface it belongs to.
- The village is generated in a background worker. Anything off screen is skipped, and distant things draw fewer, bolder words.
- If a device struggles, the page lowers its resolution first and its level of detail second.
- It uses WebGL2 directly, with no runtime libraries.

| Folder | What is inside |
| --- | --- |
| `src/world/` | How each thing is built from words, and the village layout |
| `src/engine/` | Rendering, sky and weather, camera, animal and people movement |
| `src/places.ts` | The places in the menu and their camera positions |
| `tools/bake/` | Turns `words.json` into the word texture |

## What comes next

See [ROADMAP.md](ROADMAP.md) for progress and the plan. The finished first version is tagged `v1-perfect`.

## Credits

- Translations come from [Wiktionary](https://en.wiktionary.org/) contributors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with corrections made by hand. They have not been checked by native speakers of every language, so corrections to `words.json` are welcome.
- Lettering uses the [Noto](https://fonts.google.com/noto) fonts, under the SIL Open Font License.
