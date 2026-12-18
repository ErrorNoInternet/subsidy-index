# Subsidy Index

Static site showing how many tasks each AI subscription buys, by model and effort level. No build step and no dependencies beyond the bundled d3.

## Run

```sh
python3 -m http.server 8000
```

Opening `index.html` directly does not work, because the page fetches `data/tasks.json`.

## Layout

- `index.html`: markup and text.
- `css/theme.css`: colors and fonts, light and dark. `css/style.css`: everything else.
- `js/dash.js`: loads the data. `dash.draw(name, fn)` draws every `[data-draw=name]` element.
- `js/app.js`: filters, tables and popovers. State shared between scripts lives in `window.tpm`.
- `js/answer.js`: headline and lowest score. `js/skyline.js`: steps above the slider. `js/scatter.js`: main chart. `js/rail.js`: plan list. `js/ranking.js`: every setup.
- `js/windows.js`: model details. `js/select.js`: menus. `js/tip.js`: tooltip. `js/motion.js`: animation. `js/haptics.js`: vibration. `js/share.js`: links and image export.
- `scripts/build_data.py`: plan limits and the cost model. Writes `data/tasks.json`.
- `scripts/render_preview.py`: renders `preview.png`, the link preview. Needs Chromium.

## Change data

Edit the constants in `scripts/build_data.py`, never `data/tasks.json`, then run:

```sh
scripts/build_data.py --refresh
scripts/render_preview.py
```

- New model: add a row to `MODELS` for each plan that sells it, with a note on where the limit comes from. Start the note with `estimate:` if nobody measured or published it. Add its Agent Arena score to `ARENA_LEADERBOARD`, and its figures to the wokey, mypriors and ModelDial tables where they have one.
- New plan: also add it to `planOrder` and `brandColors` in `js/app.js`, and its weekly cap to `MAX_WEEK_SHARE`. Add it to `VENDOR_PLANS` if the vendor publishes limits per model.
- Leave out temporary boosts and discounts.

## Style

- No code comments. Match the nearest similar code.
- Format and lint Python with `ruff format` and `ruff check`.
- Check changes in light and dark, at phone width, and with reduced motion.
- Commit messages: `feat: add <model>`, `fix: ...`, `data: ...`.
