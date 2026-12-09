# Gridz UXP: architecture

The UXP plugin is a **fork** of the CEP panel 2.0 (`com.guillaumekuc.gridz/`):
same functions, same answers, async where UXP is. CEP stays at 2.0, fixes only.
The maths (`core/`) is shared.

```
com.guillaumekuc.gridz-uxp/
  manifest.json      v5, Photoshop 23.3+, panel 207×260 min, 3 commands, flyout menu
  index.html         the CEP page, Settings rebuilt in flex rows (UXP has no CSS grid)
  css/
    stylesheet.css   the CEP styles
    layout.css       the flexbox layout over them (fixed columns c1–c6, 198 px)
    themes.css       Photoshop's 4 themes by prefers-color-scheme (was themeManager.js)
  js/
    host.js          replaces CSInterface: host calls, events, document switch,
                     Photoshop events, flyout menu, commands, confirm dialog
    model.js …       the CEP panel scripts, evalHost strings → host().call(name, ...args)
  host/
    bridge.js        queues panel calls, one core.executeAsModal each
    gridz.js         the facade (fork of Host/gridz.jsx), async
    photoshop.js     the UXP adapter (fork of Host/photoshop.jsx)
    gridImage.js     the grid's rays as RGBA pixels, for the image layer
    curvedGrid.js    curved grids: drawn (handles, lens, Béziers) and read back
    events.js        the 5 host events (varArray, canvasArray, gridExists, docId, grabExit)
    core.js          built from core/ by `npm run build` (never edit)
```

## CEP → UXP, what changed

| CEP | UXP |
| --- | --- |
| `evalScript('Gridz.update()', cb)` | `host().call('update').then(cb)`, queued, one modal scope per call |
| `CSXSEvent` to the panel | in-process emitter, same names and data (one JS context) |
| `document.suspendHistory(name, 'script')` | `executionContext.hostControl.suspendHistory` / `resumeHistory` |
| history state set by assignment | `select` historyState by id (batchPlay) |
| `executeAction` / `executeActionGet` | `action.batchPlay`, synchronous |
| `PhotoshopRegisterEvent` + JSON callback, `documentAfterActivate` | document watcher (below) |
| [Gridz] menu scripts | plugin commands (Plugins > Gridz), bindable to shortcuts |
| flyout menu XML | `menuItems` in the manifest, `invokeMenu` in host.js |
| `document.cookie` per document | `localStorage`, same `docId[key]` names |
| `confirm()` | `<dialog>` with `uxpShowModal` |
| theme from `getSkinInfo()` | `prefers-color-scheme` and `--uxp-host-*` CSS variables |
| `PlayerDebugMode` + `.debug` | UXP Developer Mode, `npm run uxp:load` (below) |
| `<button>` styled by the CSS | `<div class="btn">`: UXP draws `<button>` as its own widget (`js/buttons.js` adds `disabled`) |
| icon font (`@font-face`) | inline SVG from `icons/svg` (`js/icons.js`, `npm run build`): UXP loads no web fonts |

UXP 6.5 layout traps, measured in Photoshop 24.2 (`css/layout.css`): inputs and
buttons carry an 8px margin of their own; a native text field under 24px clips
its text; hidden (`visibility`) tooltips are `display: none` until hovered; a
flex child is placed as if its parent had no border (the Drag ring uses
padding); rows do not stretch without `width: 100%`.

UXP 6.5 input and event traps, measured in Photoshop 24.2:

- `<input>` is a native text field: it sits above every HTML element whatever
  the `z-index` (tooltips went behind it), draws a rectangular frame of its own
  and takes the mouse (a drag selects text: no scrub). Each number input is
  shown as a `div.numField` that scrubs; a click swaps the input in to type
  (`js/numInput.js`).
- `<select>` too: the Persp. Match tooltips went behind the dropdowns, and
  flipping them under their button only moved some behind the other one.
  Each is shown as a `div.dropField` with a menu of divs; the select keeps
  the value and fires `change` (`js/dropdown.js`).
- Only `focus` and `blur` fire, never `focusin` or `focusout`.
- The CSS border triangle draws as a square: tooltip arrows are inline SVG
  (`js/tooltip.js`), laid 1px over the tooltip's edge (placed right at it,
  rounding left a 1px gap). `calc()` and CSS variables in `transform` work.
- Tooltips: one layer, the last element of `<body>`, shows the hovered
  holder's text (`js/tooltip.js`): drawn inside their holders, they went
  behind later elements (the Persp. Match status line) whatever the
  `z-index`. The holder classes only say which side: placed there, else on
  the opposite side, else the other two, the first that crosses no panel
  edge (picked over the host's `title` and a status-line footer, tried
  side by side).
- An inline element's background is painted on its first line only: a
  wrapped alert is a block (`.matchAlert`).
- Never give `*` a background: every span and text box then paints the
  panel's color over its parent's (a darkened button showed its text on
  the old color). Only `html, body` take it.
- `getComputedStyle` keeps every `cursor` value: which ones UXP draws shows
  only with the mouse (`grab` does).
- An element shown a moment ago measures as an empty box at 0, 0: measure on
  a timer (`js/tooltip.js` measures after its show delay).
- `classList` does not spread (`Array.from` gives empty names): use `className`.
- Synthetic `MouseEvent`s carry no `clientX` or `button`.

## Tests

- `npm test` runs the golden checks against **both** hosts (`test/golden/run.js`,
  `runUxp.js`): the 72 scenarios, drafts, crop and rotation, undo, scrub history,
  guides, live fold and density, one `expected.json`. The UXP host runs on a stub
  of `require('photoshop')` (`test/golden/uxpStub.js`). Curved grids, UXP and Krita:
  `test/golden/curved.js` (drawn with a lens, read back),
  `test/golden/imageDraftUxp.js` (drafts over the image layer) and
  `test/core/curves.test.js` (against `docs/interactive/curved-math.js`).
- `npm run test:panel-uxp`: the panel, bridge and host together in headless
  Chrome at 207 px (`test/panel-uxp/smoke.js`). Chrome, not Photoshop's UXP
  renderer: UXP's own CSS limits show only in Photoshop.
- `npm run test:photoshop-uxp`: live, in Photoshop (`test/photoshop-uxp/run.js`).
  Loads the plugin folder, fails on any exception while loading or if
  `GridzPanel.host` is unset, then unloads. Caught the UXP 6 panel entrypoint
  rule that the Chrome smoke test missed.

## Loading it in Photoshop

From the command line, with [@bubblydoo/uxp-cli](https://github.com/bubblydoo/uxp-toolkit/tree/main/packages/uxp-cli)
(no UXP Developer Tool needed):

1. Developer Mode, once: Photoshop > Preferences > Plugins > Enable Developer
   Mode, **and** the file `%CommonProgramFiles%\Adobe\UXP\Developer\settings.json`
   (`C:\Program Files\Common Files\Adobe\UXP\Developer\settings.json`, admin) with
   `{"developer": true}`. Not `C:\ProgramData`. Restart Photoshop after.
   Without it: `No PS client found`.
2. `pnpm install` (the native helper's build is allowed in `pnpm-workspace.yaml`).
3. Photoshop open, then:
   - `npm run uxp:load`: loads, streams the plugin's console and exceptions to the
     terminal; Enter or Ctrl+C unloads. Run it again to reload after a change.
   - `npm run uxp:devtools`: loads and opens Chrome DevTools on it (Chrome on PATH).

The panel is under Plugins > Gridz. The UXP Developer Tool (Add Plugin >
`manifest.json`, Load) works too.

Scripting it over CDP: UXP has no default execution context, so
`Runtime.evaluate` needs the `contextId` from `executionContextCreated`.

## The grid as an image layer (UXP only)

With `require('photoshop').imaging` (Photoshop 24.4+), each grid draw
writes the rays as pixels (`host/gridImage.js`, 1px anti-aliased) straight
into a locked layer "Gridz grid" on top of the stack: the layer is the
visualizer. The "Gridz" path keeps only the controls (the four handles, a
curved grid's lens), hidden: Grab, Persp. Match, undo, document switch and
frame changes read the camera from it. Print copies the layer (a frozen
grid, no longer tied to the panel) into the camera's group, faint and
locked; without the image layer it makes a shape layer from the path.
Hide/Show and Delete act on the layer. While a value is scrubbed, each draft
rewrites only the layer's pixels: the path keeps the last full grid's
controls until the update at release redraws it (`constructDraft`,
`test/golden/imageDraftUxp.js`). Generate, Delete and Print are one
history step each. Photoshop 2026 ignores the DOM's `allLocked` setter:
locks go through the Lock All action (`applyLocking`). RGB documents only;
without `imaging` (Photoshop 24.2 here: not even `imaging_beta`, which was
prerelease-only) or in another mode, the grid is the path as before.

## Document watcher (UXP only)

Photoshop sends plugins no notification for scripted actions: a document
made, closed, rotated or a history state picked by this plugin, another one
or ExtendScript (COM) never reaches `addNotificationListener` (checked in
Photoshop 2026 with `all`: only `layersFiltered` came). So `js/host.js`
reads the active document every 300 ms (id, canvas size, active and newest
history state; ~0.5 ms a read), notifications only making it look sooner,
and every change takes the same way whatever made it:

- another document: `documentAfterDeactivate` / `documentAfterActivate`;
- a new step that changed the canvas size: `documentChanged` 'frame';
- undo, redo, a state picked: `documentChanged` 'history'.

Gridz's own calls are skipped: the document is read again once they
settle. A new step that kept the canvas size is not sent (each host call is
a modal scope; a brush stroke must not cost one), so a half turn or a
same-size crop is not followed.

A 'frame' change carries no event: the host reads the move from the grid
path's **frame reference**, the center of vision's left handle (up, 100 px
when drawn). Photoshop turns and scales it with the document: its angle is
the turn, its length the scale, the center of vision the offset; the redraw
puts it back up. A path drawn before it is read as a crop. With it, COM
drives crop, rotation, undo and document switches in tests like the user.

## Curvature (UXP only)

The Curvature field (`js/curvature.js`, 0–100 % = 1 − k) bends the grid as in
[doc 05](../docs/05-curvilinear-perspective.md): 0 % is the straight grid,
drawn by the same code as before; 50 % stereographic (circles); 100 %
equidistant fisheye. The value goes to the host with the others (`curvature`
in `receiveVars`, a 10th `varArray` value only when curved, so straight
grids report as CEP does). Its lock (`#curvatureLock`) works like the
others and is kept per document with them.

- **Curves**: `core/curves.js`. Each family is a pencil of half great circles
  around its axis (VP to anti-VP), flattened with r = R·g_k(θ),
  R = canvasUnit / g_k(FoV/2); planes spread over the angles that reach the
  canvas, like the straight fans. Sampled every 1.875°, cut where g is
  undefined or the curve wraps behind the eye, kept where it crosses the
  canvas, fitted with Hermite Béziers (within 0.35 px of the samples, ~8
  points per curve). The image layer gets them flattened, 8 lines per Bézier.
- **Path**: the four handles where the axes land with g (a direction when
  off the sphere), then a **lens** sub path, then the curves (only without
  the image layer). The lens is one
  point at the center of vision: left handle up, 100 px; right handle
  (k, FoV/π) in that length. Read in the left handle's frame, it survives a
  crop, resize or rotation. A path with no single-point fifth sub path is
  straight.
- **Read-back** (document switch, undo, frame follow): the handles are turned
  back into directions (θ = g⁻¹(r/R)), placed as a straight grid with focal
  distance one canvas unit, and `cameraFromGrid` gives the rotations; the
  FoV comes from the lens.
- **Panel**: FoV max follows k (180°/k, 359° from 50 %); focal length =
  frame / 2·g_k(FoV/2), the same focal distance; Persp. Match works on
  straight lines: on a curved grid its guides are seeded from the grid's
  camera at Curvature 0 % (same focal distance, `curvedGrid.straightFov`),
  a note says so, and Match draws the grid at 0 %; Cancel keeps it curved. The Drag grab changes rx, ry, rz only, so
  it works curved; the pen Grab is off in UXP.
- Speed: ~60 ms of maths for 64 rays in Node; the path holds ~8 points per
  curve instead of 2. Unchecked in Photoshop.

## Not in the port yet

- Spectrum widgets: the CEP look for now.

## Unverified until the live check

APIs written from the docs, never run in Photoshop: `batchPlay` tool get/select
and history select, `hostControl.suspendHistory` with a history revert first,
`createLayerGroup` / `layer.move` in Print, `app.preferences.unitsAndRulers`
(skipped when absent), `uxpShowModal`, real (not synthetic) mouse and
keyboard events on the number fields (`keypress` filter, Enter), plugin `id` (a Developer
Console id is needed for the marketplace). The whole image layer
(`createImageDataFromBuffer`, `putPixels` into a layer locked again after,
`createLayer` and `move` to the top, `allLocked`, `colorProfileName`) and its
speed: a full-canvas buffer per draw, drafts included (192 MB at 8K).
