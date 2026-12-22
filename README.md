# Curbside

A motor-court puzzle for the phone. Cars are boxed into a lot; tap one to pull it out (it only drives the way its nose points, and only if the lane is clear). It parks at the curb, and riders board cars of their own color, front of the line first. Five curb spots (four on the hardest lots): fill them all with cars nobody in front needs and the lot jams.

- 70 lots, each checked solvable by a solver and played start to finish in automated tests
- Lots 41-70 have a four-spot curb; dusk lots (51-60) show only the next 8 riders, night lots (61-70) the next 6
- Small cars seat 4, wagons seat 6; later lots hide some cars under tarps until their lane clears
- Undo, hint and restart; stars for clean runs; progress saved on the device
- Works offline once added to the Home Screen

## Files

- `index.html`, `sw.js`, `manifest.webmanifest`, icons: the app (served by GitHub Pages from the repo root)
- `dev/src`: game rules and solver (`core.js`), levels (`levels.js`), page source (`app.html`)
- `dev/tools`: `gen.js` makes the levels, `build.py` builds `index.html`, `make_icons.py` draws the icons
- `dev/src/opener.html`: the short launch opener (`opener.mp4`, `opener.jpg`)
- `dev/vendor`: open-source helpers inlined into the page, see Credits
- `dev/test`: `solve.js` checks every level, `ui.js` plays every level through the page in jsdom

```
cd dev && npm install && npm run build && npm test
```

## Credits

- [canvas-confetti](https://github.com/catdad/canvas-confetti) by Kiril Vatev, ISC license (`dev/vendor/LICENSE-canvas-confetti`): the burst when a lot is cleared
- [ios-haptics](https://github.com/tijnjh/ios-haptics) by tijn, MIT license (`dev/vendor/LICENSE-ios-haptics`): tap feel on iPhone (iOS 18 and later)
