# Gridz for Photoshop, CEP panel

The original Gridz panel, for Photoshop versions without UXP plugins. Fixes only: new features go to the [UXP panel](../com.guillaumekuc.gridz-uxp/MIGRATION_NOTES.md). Project overview: [Gridz](../README.md). Changes since 1.0: [CHANGELOG.md](CHANGELOG.md).

## Install

1. Copy this folder to the CEP extensions folder:
   - Windows: `%APPDATA%\Adobe\CEP\extensions\`
   - macOS: `~/Library/Application Support/Adobe/CEP/extensions/`
2. From this repo the extension is unsigned: allow it. On Windows, in `HKEY_CURRENT_USER\Software\Adobe\CSXS.11`, add a string `PlayerDebugMode` with the value `1` (the number after `CSXS.` depends on the Photoshop version).
3. Restart Photoshop, then Window > Extensions > Gridz.

## Use

- **Settings:** center of vision, field of vision or focal length and its axis, rotations, subdivisions (32 to 192 lines per vanishing point). Type a value or drag the field sideways; double-click a label to reset it; lock a row to keep it. **Generate** draws the grid, then every change redraws it.
- **Drag grab** (round button): sideways turns Y, up and down turns X, Shift is finer; the ring around it rolls Z.
- **Persp. Match:** two guides per vanishing point, for 1, 2 or 3 of them. Drag their ends onto edges of the image with Direct Selection. A row reads "⚠ Invalid" when its pair gives no point. **Preview** shows the solved grid, ✓ draws it and keeps the guides for next time, ✕ deletes them.
- **Center of vision** in Persp. Match: the orthocenter (the only choice with 3 vanishing points), the canvas midpoint, or a point you drag.
- **Print** copies the grid to a layer, in one `Perspective [cvx, cvy, fov, axis]` group per camera.
- **Shortcuts:** the `[Gridz]` scripts in `Host/` can be bound to keys (grab, print, visibility).

## How it works

```
Client/                 the panel (HTML, CSS, JS), one global: GridzPanel
  js/controller.js      entry point, wiring
  js/model.js           values, host calls, cookies
  js/UI.js              tabs, switches, locks, flyout
  js/numInput.js        typed and scrubbed values
  js/dragGrab.js        the round button and its ring
  js/themeManager.js    Photoshop's four themes
  js/CSInterface.js     Adobe's CEP library
CSXS/manifest.xml       Photoshop versions, panel size, icons
Host/                   ExtendScript, one global: Gridz
  gridz.jsx             the facade: what the panel can call (listed at the end of the file)
  photoshop.jsx         the Photoshop adapter: paths, tools, events, print layer
  hostScript.jsx        built from the two above and ../core (never edit)
  [Gridz] *.jsx         scripts for shortcuts
```

- The panel calls the host with `evalScript('Gridz.update()')`; the host answers with `CSXSEvent`s: `varArray`, `canvasArray`, `gridExists`, `docId`, `grabExit`.
- The grid is a path, `Gridz`: one-point sub paths first (center of vision and vanishing points), then one two-point sub path per line. The values are read back from it, so they are saved with the document. A vanishing point at infinity is stored as a direction, a Bézier handle at the center of vision.
- Locks and visibility are kept in cookies, per document.
- **History:** a scrub leaves one "Gridz: redraw" step, a match one "Gridz: match" step. A step of the user's on top is never reverted.
- **Crop, canvas size, image size, rotation:** the values follow the new frame and the grid is redrawn; printed groups are renamed to match. The path edited by hand is not followed.
- The maths: [`docs/`](../docs/README.md).

## Development

Setup, build and `npm run check`: [Gridz, Development](../README.md#development).

- Photoshop loads only `Host/hostScript.jsx`: run `npm run build` after an edit in `Host/` or `core/`.
- A new value: input in `index.html` → `storeVars()` and `sendVars()` in `model.js` → `receiveVars()` in `Host/gridz.jsx` → the maths in `core/`, with a unit test → `fetchFromPath()` if it reads back.
- Debugging: `isDebugging` (console), `isAlerting` (alerts) and `isInspectButtonShown` in `controller.js`, `GridzPanel.settings`.
- `npm run test:photoshop`: every golden scenario replayed on real documents in Photoshop 2023 over COM, plus documents saved by Gridz 1.x; report in `test/photoshop/out/report.json`. Photoshop must be free (a modal dialog blocks COM). `-- --images` also saves each grid as `test/photoshop/out/images/<scenario>.png`.
- `npm run test:panel`: the panel itself over CEP remote debugging, screenshots in `test/panel/out/`. Needs `PlayerDebugMode` 1, a dev-only `com.guillaumekuc.gridz/.debug` (port 8088, git-ignored, never released) and the panel open in Photoshop.

## Limits

- Documents are set to 72 dpi when Gridz opens them (pixels unchanged).
- Photoshop shows one path at a time: the guides or the preview, not both. It gives no event when an anchor is dragged, so the panel looks every 400 ms.
- No curved grids.
