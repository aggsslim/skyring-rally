# skyring-rally

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/aggsslim/skyring-rally/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/aggsslim/skyring-rally/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

SkyRing Rally is an original flight game for the desktop browser: take off from a dawn airstrip, fly a small prop plane through eight glowing rings over an alpine valley, mind your fuel — every ring tops it up — and land on the destination runway before the clock runs out. Banked turns steer the plane, throttle and pitch trade speed for altitude, and a hard touchdown or a mountainside ends the sortie. Keyboard (arrows + W/S) and mouse both work; everything is drawn with canvas shapes and synthesised with Web Audio, so the game plays fully offline from static files.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

- ↑ / ↓ — pitch (climb / descend)
- ← / → — bank and turn
- W / S (or Shift / Ctrl) — throttle up / down
- Mouse — steer by position; hold click to boost
- R — restart · P — pause · M — mute · Enter — start

## Layout

- `game/` — the playable game as static files (`index.html` + `src/` modules, no libraries, no network requests)
- `screenshots/` — real captures of the game running in a browser
- `main.ts` — the Node 22 entry program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `test-flight.mjs` — headless logic tests (take-off, rings, fuel, crash, landing)
- `play-test.mjs` — live browser play test over CDP (loads, flies, checks for errors and network requests)
- `take-shots.mjs` — captures the four screenshots from the staged `?shot=` scenes

---

<sub>Entered on [make.fun](https://make.fun/?ref=aggsslim&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
