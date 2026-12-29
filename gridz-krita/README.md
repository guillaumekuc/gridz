# Gridz for Krita

Perspective grids with 1, 2 or 3 vanishing points, straight or curved, in a docker. Same maths and same answers as the Photoshop panels: Krita runs `core/` and the CEP facade (`com.guillaumekuc.gridz/Host/gridz.jsx`) unchanged, with the UXP panel's curvature as a layer over it.

Krita 5.2+ (tested on 5.3.2, Windows). Linux and macOS untested, no platform code.

## Install

1. Copy `gridz.desktop` and the `gridz/` folder into Krita's `pykrita` folder (Settings > Manage Resources > Open Resource Folder, then `pykrita/`; on Windows `%APPDATA%\krita\pykrita\`).
2. Settings > Configure Krita > Python Plugin Manager: tick **Gridz**, restart Krita.
3. Settings > Dockers > **Gridz**.

Shortcuts: Settings > Configure Krita > Keyboard Shortcuts, search "Gridz" (Show/Hide grid, Print grid).

## Use

- **Settings**, laid out and worded like the UXP panel: center of vision (centered %, or type `px`), field of vision or focal length (35 mm equivalent) and its axis (W/H/D), curvature, rotations X/Y/Z, subdivisions. Drag a field sideways to scrub, click it to type, double-click a label to reset it (a group label resets its rows), lock a row. Generate draws the grid.
- **Curvature** 0–100 %: 0 % straight lines, 50 % circles (stereographic), 100 % fisheye. From 50 % the field of vision goes past 180° (up to 359°); the focal length keeps the same focal distance.
- **Drag grab**: press the hand and drag (sideways turns Y, up and down X); drag around the ring to roll (Z). Shift: finer.
- Icons as in the Photoshop panel: the button beside FoV picks the axis (width, height, diagonal), a padlock per row. **Print** (printer) copies the grid to a faint layer `Gridz N [rx,ry,rz]` in a `Perspective [cvx, cvy, fov, axis]` group. **Hide/Show**, **Delete**.
- **Persp. Match**: guide pairs for 1, 2 or 3 vanishing points; drag their ends with the **Edit Shapes** tool (Gridz switches to it and back). The preview follows each move; ✓ draws the grid, ✕ cancels. On a curved grid the guides follow it at Curvature 0 % and the matched grid comes out straight (a note says so).
- Crop, canvas size, image size and image rotation: the grid and the values follow.

## How it works

```
gridz-krita/
  gridz.desktop      Krita plugin entry
  gridz/
    __init__.py      registers the plugin (plugin.py)
    plugin.py        docker factory, the two actions
    panel.py         the docker (js/model.js and index.html of the panel, in Qt)
    widgets.py       scrub fields (grouped ones touch), Drag grab ring
    icons.py         the UXP panel's SVG icons (icons.json, built) in the theme's colour
    engine.py        QJSEngine running host.js; call(name, *args) -> (answer, events)
    native.py        Krita's side, `kritaNative` in JS: paths as layers, px <-> pt, Print
    paths.py         Gridz point lists <-> SVG
    curvature.py     the Curvature field's maths (js/curvature.js of the UXP panel)
    raster.py        the rays painted with QPainter, for the grid's paint layer
    host.js          built by `npm run build` (never edit)
    Manual.html      the user manual, shown in Krita's Python Plugin Manager
  src/
    app.js           `app` and `alert`, the ExtendScript globals the facade reads
    krita.js         the Krita adapter, in the place of Host/photoshop.jsx
    curved.js        curved grids over the facade (built after it into host.js)
```

- Each Gridz path (`Gridz`, `guides NVP [Gridz]`, `preview [Gridz]`, `grab [Gridz]`) is a vector layer of its own in a `Gridz` group, replaced whole on each redraw: Krita crashes removing a shape once the image was cropped, never a layer. One path is shown at a time, as in Photoshop.
- The grid's rays and the Persp. Match preview are pixels, as the UXP image layer: a locked paint layer `Gridz grid` (`preview [Gridz] grid`) painted with QPainter and repainted in place, while the `Gridz` vector layer keeps only the four handles (read back, frame follow, Grab). Krita takes seconds to rasterize hundreds of vector rays on a large canvas (3.3 s per draft, 12 s per full grid on 3000×2000 at 300 dpi); pixels take 0.1–0.3 s. Print copies the paint layer, faint and locked.
- Curved grids (`src/curved.js`): the CEP facade has no curvature (CEP stays 2.0) and keeps the straight grid of the same focal distance R, the camera UXP's Persp. Match uses. `curved.js` turns the panel's field of view and curvature into it (`receiveVars`), turns each `varArray` and `reframe`'s camera back, and draws the grid path as the curved handles, a lens and the Bézier curves of `core/curves.js` from the camera the facade drew with; read back, the handles become the straight ones at R. The lens is two one-node sub paths after the handles, their handles R and k·R long, so crop, resize and rotation move it with the grid. Grab's path shows the curved handles. Persp. Match comes out straight.
- Coordinates cross in pixels; Krita keeps points, so they are scaled by the document's resolution (the document is never resized to 72 dpi).
- A handle at infinity is a one-node sub path with an outgoing control point, the direction (the Photoshop bezier handle).
- Frame follow: Krita has no signal for crop, resize or rotation. The docker polls the canvas size; the turn and scale come from the grid shape's absolute transform, where Krita bakes them.
- History: scripted layer and shape edits stay out of Krita's undo stack (checked headless: the document stays unmodified), so a redraw is never a history step; Ctrl+Z on the grid is still to check in the window.

## Tests

- `npm test` runs the golden checks on the Krita host too (`test/golden/runKrita.js`): host.js on a stub of `kritaNative`, same `expected.json` as CEP and UXP. The history checks are skipped (no history steps here). `test/golden/curved.js`: curved grids on the UXP and Krita hosts (lens, read back, Grab, Persp. Match).
- `npm run test:krita`: the plugin in headless Krita (`kritarunner`, no window), on real documents at 72, 150 and 300 dpi. 42 grids against `expected.json`, crop and rotation followed, Match, Print, and the docker driven like a user, a curved grid included (220° at 60 %, read back, crop). `KRITA_RUNNER` points to `kritarunner` elsewhere than the Windows install.
  - Headless `rotateImage` often hangs, with or without Gridz: that stage is retried up to 5 times.

## Not checked yet (needs Krita's window)

- Dragging guide nodes with Edit Shapes, and switching back to the user's tool and layer.
- Ctrl+Z after editing guide nodes by hand, then Match: the guides layer is replaced, and Krita's undo may still point to the old shapes.
- The tool currently active, read from the toolbox buttons (no API).
- Drafts repainting while scrubbing; the docker's look in Krita's themes.

## Not in the port

- Krita's own perspective assistants (brush snapping): later, no Python API.
- The pen Grab (hidden in the CEP panel too).
- The UXP flyout (More Products, version) and its Inspect button.
