# Curbside

A motor-court puzzle for the phone. Cars are boxed into a lot; tap one to pull it out (it only drives the way its nose points, and only if the lane is clear). It parks at the curb, and riders board cars of their own color, front of the line first. Five curb spots: fill them all with cars nobody in front needs and the lot jams.

- 30 lots, each checked solvable by a solver and played start to finish in automated tests
- Small cars seat 4, wagons seat 6; later lots hide some cars under tarps until their lane clears
- Undo, hint and restart; stars for clean runs; progress saved on the device
- Works offline once added to the Home Screen

## Files

- `index.html`, `sw.js`, `manifest.webmanifest`, icons: the app (served by GitHub Pages from the repo root)
- `dev/src`: game rules and solver (`core.js`), levels (`levels.js`), page source (`app.html`)
- `dev/tools`: `gen.js` makes the levels, `build.py` builds `index.html`, `make_icons.py` draws the icons
- `dev/test`: `solve.js` checks every level, `ui.js` plays every level through the page in jsdom

```
cd dev && npm install && npm run build && npm test
```
