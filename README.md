# The Word Palace

![The village at sunset: a palace with blue domes, small houses, a fountain and flowering trees, all built from words](docs/village.jpg)

**Visit the village: [word-palace.pages.dev](https://word-palace.pages.dev/)**

A living 3D village where everything is made of words, and each thing is made of its own word. Roses are "love", houses are "home", the palace is "word", the river is "water", the couple is "we". Children play with friends made of "friend", and a game of "football" never ends. There are about 104,000 words in 124 languages.

It is a fun project, and you are welcome to add to it. [CONTRIBUTING.md](CONTRIBUTING.md) shows how, starting with correcting a word in your own language.

## Run it

1. Install [Node.js](https://nodejs.org/), version 20.19 or newer, or 22.12 or newer.
2. Download the project and go into its folder:

   ```bash
   git clone https://github.com/NSakib01/word-palace.git
   ```

   ```bash
   cd word-palace
   ```

3. Install what it needs. You only do this once:

   ```bash
   npm install
   ```

4. Start the village:

   ```bash
   npm run dev
   ```

Open the address it prints, usually http://localhost:5173/. Press Ctrl+C in the terminal to stop it.

`npm run build` writes the finished site to `dist/`. It is plain static files, so any web host can serve it.

## Explore

- Drag to look around, scroll or pinch to move closer, double-tap a word to fly to it.
- Tap any word to see what it means and which languages share it. If your device has a voice for that language, it says the word.
- Choose **Walk** to stroll through the village with W A S D, the arrow keys or the on-screen stick. Hold Shift to run.
- While walking, right-click once to hold the mouse and look around by moving it. Right-click again, or press Esc, to let it go.
- Music starts softly with your first click or key. **Mute music** or the M key turns it off, and the volume is under **Sky and language**.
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

## Find your way around the code

| Folder | What is inside |
| --- | --- |
| `src/world/` | How each thing is built from words, and the village layout |
| `src/engine/` | Rendering, sky and weather, camera, music, and how animals and people move |
| `src/places.ts` | The places in the menu and their camera positions |
| `tools/bake/` | Turns `words.json` into the word texture |

## What comes next

See [ROADMAP.md](ROADMAP.md) for progress and the plan. The finished first version is tagged `v1-perfect`.

## Credits

Full credits are in [CREDITS.md](CREDITS.md).

- **Words:** [Wiktionary](https://en.wiktionary.org/) contributors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with corrections made by hand. They have not been checked by native speakers of every language, so corrections are welcome.
- **Music:** "Daisy Bell" by Harry Dacre, 1892, in the public domain, in an arrangement made for this village.
- **Lettering:** the [Noto](https://notofonts.github.io/) fonts, under the SIL Open Font License.

**Core idea:** Quite a while ago, I saw an Instagram reel of a rose made out of the word "love", and it inspired me to make this Word Palace. If you created that reel, please [tell me here](https://github.com/NSakib01/word-palace/issues) and I'll add your name to the credits.

## License

The code is under the [MIT License](LICENSE). The words, and the texture made from them, are under [CC BY-SA 4.0](src/data/LICENSE.md). The menu font is under the [SIL Open Font License](src/assets/ui-font-license.txt).
