# Gridz — CEP → UXP Migration Notes

These notes were written after a full read of the CEP codebase, a bug-fix pass,
and a clarity refactor. They exist so that the next session can pick up the
migration without re-deriving context from scratch.

---

## 1. What this plugin actually does (for orientation)

Gridz is a Photoshop panel that generates perspective grids as path items.
The user sets a center of vision, FOV, rotation (X/Y/Z), and the plugin
calculates vanishing points and emits rays from each VP to the canvas edges.
The result is a single named path item ("Gridz") containing 100–220 subpaths.

Three interaction modes:
- **Generate/Update** — user tweaks values in the panel, grid rebuilds
- **Grab** — user enters pen-tool mode, moves a VP anchor point directly on canvas
- **Perspective Match** — user draws 3 guide path items, plugin reverse-engineers the grid

---

## 2. CEP architecture (what exists now)

```
com.guillaumekuc.gridz/
  Client/                  ← Panel UI (HTML/CSS/JS), runs in embedded Chromium
    js/
      controller.js        ← Entry point, wires all events
      model.js             ← State, all evalScript calls, async init chain
      UI.js                ← Event handler setup, GridzUI.init()
      numInput.js          ← Drag-to-scrub numeric input widget
      themeManager.js      ← Detects PS theme, loads matching CSS
      CSInterface.js       ← Adobe CEP bridge library (28KB, delete in UXP)
  Host/
    hostScript.jsx         ← ExtendScript: all Photoshop API calls + math
  CSXS/
    manifest.xml           ← CEP extension manifest
```

**The fundamental CEP constraint:** panel and host run in separate processes.
Every Photoshop operation crosses an IPC bridge via `csInterface.evalScript(string)`.
This is why the codebase has the sendVars/receiveVars dance and the CSXSEvent
system. In UXP, all of that goes away.

---

## 3. What UXP changes structurally

| CEP | UXP |
|-----|-----|
| Panel in separate Chromium process | Panel runs inside PS process |
| `csInterface.evalScript('fn()')` to call host | Direct JS function call |
| CSXSEvent + addEventListener for host→panel | Return value / Promise / direct call |
| ExtendScript (ES3, JSX) for host code | Modern JS (ES6+), same runtime as panel |
| `manifest.xml` | `manifest.json` (different schema) |
| `CSInterface.js` library required | Not needed, delete it |
| `executeAction` / `ActionDescriptor` | `batchPlay` (same underlying system) |
| `app.preferences.rulerUnits = Units.PIXELS` | `app.preferences.rulerUnits = constants.Units.PIXELS` |

---

## 4. UXP path API — confirmed working (important correction)

**The path API is complete as of Photoshop 23.3 (April 2022).**
An earlier assessment in this session incorrectly said it wasn't there.
`batchPlay` is NOT needed for path creation.

The UXP API mirrors ExtendScript almost exactly:

```js
// ExtendScript (current hostScript.jsx)
var pt = new PathPointInfo();
pt.kind = PointKind.CORNERPOINT;
pt.anchor = [x, y];
pt.leftDirection = [x, y];
pt.rightDirection = [x, y];

var sub = new SubPathInfo();
sub.closed = false;
sub.operation = ShapeOperation.SHAPEADD;
sub.entireSubPath = [pt];

app.activeDocument.pathItems.add('Gridz', [sub1, sub2, ...]);

// UXP equivalent
const { app, constants } = require('photoshop');

const pt = new PathPointInfo();
pt.kind = constants.PointKind.CORNERPOINT;    // ← different: constants.PointKind not PointKind
pt.anchor = [x, y];
pt.leftDirection = [x, y];
pt.rightDirection = [x, y];

const sub = new SubPathInfo();
sub.closed = false;
sub.operation = constants.ShapeOperation.SHAPEADD;  // ← same pattern
sub.entireSubPath = [pt];

// Must be inside executeAsModal:
await app.activeDocument.pathItems.add('Gridz', [sub1, sub2, ...]);
```

**Known gotchas from developer forums (June 2024 thread):**
1. Must wrap ALL document writes in `executeAsModal()` — forgetting this is the #1 failure mode
2. Use `constants.PointKind` not a global `PointKind` — wrong import is the #2 failure mode
3. `SubPathItem` and `PathPoint` objects are READ-ONLY after creation — but Gridz already
   deletes and recreates the path on every update, so this limitation doesn't affect us
4. Plain JS objects with the correct property names also work as substitutes for
   `PathPointInfo` / `SubPathInfo` formal instances (confirmed by community)

**Official docs:**
- https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/pathitems/
- https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/pathpointinfo/
- https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/subpathinfo/

---

## 5. executeAsModal — the key UXP pattern

Every operation that modifies the Photoshop document must be wrapped.
This is the UXP equivalent of ExtendScript running synchronously on PS's main thread.

```js
const { core } = require('photoshop');

await core.executeAsModal(async (executionContext) => {
    // all pathItems.add(), pathItems.remove(), layer ops, etc. go here
    await app.activeDocument.pathItems.add('Gridz', subpaths);
}, { commandName: 'Update Gridz Grid' });  // commandName appears in PS History panel
```

`commandName` is important — it's what shows up in the Undo history.
Use descriptive names: `'Generate Gridz Grid'`, `'Update Gridz Grid'`, `'Print Gridz Grid'`.

---

## 6. File-by-file migration plan

### 6a. Math code — COPY VERBATIM

The following functions in `hostScript.jsx` are pure math with zero PS API calls.
Copy them directly into the UXP plugin with no changes:

- `rad(deg)` / `deg(rad)` — line 631–638
- `calculateCanvasUnit()` — line 640–655
- `calculatePointCoordinates()` — line 656–736 (minus the removed circle block)
- `rayTracing(x, y)` — line 940–1117
- `paralellRaysTracing(radAngle)` — line 762–938
- The `perspectiveMatch` calculation block (one fixed VP set since 2026-11-27, was four cycle blocks)
  (the VP intersection math; only the path-reading/writing parts need rewriting)

This is roughly 40% of `hostScript.jsx` by line count.

### 6b. `hostScript.jsx` → split into `host/gridMath.js` + `host/psApi.js`

Recommended UXP structure:
```
src/
  host/
    gridMath.js     ← pure math (copied verbatim from above)
    psApi.js        ← all Photoshop API calls (rewritten)
  panel/
    model.js        ← simplified (no evalScript, no CSXSEvent)
    UI.js           ← mostly unchanged
    controller.js   ← simplified
    numInput.js     ← unchanged
    themeManager.js ← minor changes (see §6e)
```

### 6c. `hostScript.jsx` PS API calls — rewrite guide

**`construct()` — the most important function**

Current structure (JSX):
```js
function construct() {
    var startRulerUnits = app.preferences.rulerUnits;
    app.preferences.rulerUnits = Units.PIXELS;
    calculatePointCoordinates();
    // ... build PathPointInfo / SubPathInfo arrays ...
    var raysPathItem = app.activeDocument.pathItems.add(pathName, VPRays);
    app.preferences.rulerUnits = startRulerUnits;
}
```

UXP version:
```js
async function construct() {
    await core.executeAsModal(async () => {
        const savedUnits = app.preferences.rulerUnits;
        app.preferences.rulerUnits = constants.Units.PIXELS;
        calculatePointCoordinates();
        // ... build PathPointInfo / SubPathInfo arrays (same logic) ...
        await app.activeDocument.pathItems.add(pathName, VPRays);
        app.preferences.rulerUnits = savedUnits;
    }, { commandName: 'Build Gridz Grid' });
}
```

**`update()` — trivial change**
```js
async function update() {
    await core.executeAsModal(async () => {
        try {
            await app.activeDocument.pathItems.getByName(pathName).remove();
        } catch(e) {}
        await construct();  // construct() is now called inside the same modal
    }, { commandName: 'Update Gridz Grid' });
}
// Note: nest construct() inside update()'s executeAsModal rather than
// calling a separate one — nested executeAsModal is allowed but unnecessary.
```

**`gridCheck()`**
```js
async function gridCheck() {
    try {
        app.activeDocument.pathItems.getByName(pathName);
        return true;
    } catch(e) {
        return false;
    }
}
// In UXP: just return a value. No CSXSEvent needed.
```

**`getCanvas()`**
```js
function getCanvas() {
    return {
        w: app.activeDocument.width,
        h: app.activeDocument.height
    };
}
// No event dispatch needed — just return the value directly.
```

**`setTool()` / `getTool()`**
UXP does not yet expose `app.currentTool` as a writable property for all tools.
Use batchPlay (this IS a case where batchPlay is still needed):
```js
const { action } = require('photoshop');

async function setTool(toolName) {
    if (!toolName) return;
    await action.batchPlay([{
        _obj: 'select',
        _target: [{ _ref: toolName }],
        _isCommand: true
    }], { synchronousExecution: false });
}

async function getTool() {
    const result = await action.batchPlay([{
        _obj: 'get',
        _target: [{ _property: 'tool' },
                  { _ref: 'application', _enum: 'ordinal', _value: 'targetEnum' }]
    }], { synchronousExecution: false });
    return result[0].tool._value;
}
```

**`pathToShape()` (used in printGrid)**
This uses `executeAction` action descriptors. Translate to `batchPlay`.
The descriptor structure is the same — just change:
- `executeAction(charIDToTypeID("Mk  "), desc, DialogModes.NO)` →
  `await action.batchPlay([{ _obj: 'make', ...desc }], {})`
- `charIDToTypeID("Rd  ")` → `'Rd  '` (string directly)
- `stringIDToTypeID("strokeStyle")` → `'strokeStyle'`

Adobe provides a "Copy as JavaScript" option in the Actions panel
(Window > Actions > record an action > Copy as JavaScript) which generates
the exact batchPlay descriptor for any recorded Photoshop operation.
Use this to regenerate `pathToShape()` rather than translating by hand.

**`fetchFromPath()`**
Reading anchor coordinates from an existing path works the same way in UXP:
```js
const path = app.activeDocument.pathItems.getByName(pathName);
const anchor = path.subPathItems[0].pathPoints[0].anchor;
// anchor is [x, y] — same as ExtendScript
```

### 6d. `model.js` — the IPC layer disappears

The entire async init chain exists because of CEP's IPC. In UXP it collapses:

```
CEP (current):
  initGridz() → evalScript("gridCheck()") → CSXSEvent("gridExists")
  → gridCheckHandler() → evalScript("setDocId()") → CSXSEvent("docId")
  → loadCookies() → DOM event("cookiesLoaded")
  → fetchOrDefault() → evalScript("getCanvas()") or evalScript("fetchFromPath()")
  → CSXSEvent("canvasArray") or CSXSEvent("varArray")
  → setDefaultValues() or displayVarArray()

UXP equivalent:
  async function initGridz() {
      const hasGrid = await gridCheck();         // direct call, returns bool
      loadCookies();                             // sync, cookies still work
      const canvas = getCanvas();               // direct call, returns {w, h}
      if (hasGrid) {
          const vars = await fetchFromPath();   // direct call, returns object
          displayVars(vars);
      } else {
          setDefaultValues(canvas);
      }
  }
```

All `csInterface.evalScript()` calls in `model.js` (there are ~35) become
direct `await hostFunction()` calls. No callbacks, no events, no CSXSEvent.

`sendVars()`/`receiveVars()` disappear entirely — panel and host share the
same JS runtime, so just call `construct(vars)` with the vars as an argument.

### 6e. `UI.js` — mostly unchanged

`GridzUI.init()` and all event handler setup functions carry over with
minimal changes. The only things that change:
- Remove `csInterface.evalScript()` calls inside UI functions
  (e.g. `vpMatchToButton()` calls `csInterface.evalScript('lVPMatch()')` — 
   replace with direct `await lVPMatch()`)
- `themeManager.js` needs updating: CEP's `csInterface.getHostEnvironment()`
  for theme detection → UXP's `require('uxp').shell.appearance.theme`
  or listen to `window.matchMedia('(prefers-color-scheme: dark)')`

### 6f. `numInput.js` — unchanged

Pure DOM manipulation, no Photoshop API. Copy verbatim.

### 6g. `manifest.xml` → `manifest.json`

The CEP manifest has no overlap with the UXP manifest format.
Write from scratch using the UXP manifest schema:
```json
{
  "manifestVersion": 6,
  "id": "com.guillaumekuc.gridz",
  "name": "Gridz",
  "version": "1.0.0",
  "main": "index.html",
  "host": [
    { "app": "PS", "minVersion": "23.3.0" }
  ],
  "entrypoints": [
    {
      "type": "panel",
      "id": "gridz-panel",
      "label": { "default": "Gridz" },
      "minimumSize": { "width": 207, "height": 260 },
      "preferredDockedSize": { "width": 207, "height": 400 }
    }
  ],
  "requiredPermissions": {
    "localFileSystem": "request",
    "allowCodeGenerationFromStrings": false
  }
}
```
Minimum version `23.3.0` is required for the path API.

---

## 7. The grab mode — the hardest part

The grab mode is the most complex interaction to migrate. Current flow:
1. User clicks Grab — plugin calls `grabInit()` to store VP coordinates,
   creates a simplified path item showing only the VP handles, sets tool to pen
2. User moves a VP anchor point on canvas using pen tool
3. User clicks Grab again — plugin reads new anchor positions from path,
   calls `calculatePointCoordinates()`, rebuilds grid

The challenge in UXP: detecting when the user has moved a point on canvas.
CEP/ExtendScript doesn't need to detect this — it just reads coordinates
when the user clicks Grab again. This approach works in UXP too, so
**the grab mode interaction loop itself doesn't need to change.**

What changes:
- `grabInit()` and `grab()` need `executeAsModal` wrapping
- `getTool()`/`setTool()` use batchPlay (see §6c)
- The panel disabling/enabling (all the `.disabled` DOM manipulation) is unchanged

---

## 8. Constants — keep them, they survive migration

The named constants added in the clarity refactor survive unchanged in UXP.
`hostScript.jsx` constants (`TARGET_DPI`, `PRINT_LAYER_OPACITY`, etc.) move
into the UXP host module. `model.js` constants (`FILM_FRAME_H_MM`, etc.) stay.

---

## 9. Things that get simpler in UXP (not just "the same")

- **`updateInProgress` guard** — `executeAsModal` is a mutex by design.
  Photoshop won't run two modal operations concurrently, so the flag and
  callback pattern become unnecessary. Just call `executeAsModal` and PS
  queues/rejects concurrent calls automatically.

- **`initGridz` async chain** — collapses from 5 event-driven steps to a
  single async function (see §6d).

- **`sendVars`/`receiveVars`** — deleted entirely.

- **`CSInterface.js`** — 28KB library, deleted entirely.

- **No ExtendScript quirks** — no more ES3 scoping oddities, no `var`-only
  declarations in JSX, no `charIDToTypeID()`.

---

## 10. Effort estimate (revised, accurate)

| Phase | Task | Notes |
|-------|------|-------|
| 1 | Manifest, scaffolding, constants, numInput.js | Mechanical, one session |
| 2 | Math code migration (gridMath.js) | Copy-paste + test, one session |
| 3 | PS API layer (psApi.js) — construct, update, gridCheck, getCanvas, fetchFromPath, printGrid, deleteGrid, deleteVPs | One session, path API confirmed working |
| 4 | model.js async chain collapse + controller.js rewire | One session |
| 5 | Grab mode + perspective match + tool switching (batchPlay) | Needs interactive testing |
| 6 | themeManager UXP port + UI polish | Half session |

Realistic total: **3–4 sessions** to feature parity, assuming interactive
testing in Photoshop between phases 3–5. Not one-shottable only because
phases 5–6 require test feedback from Photoshop to validate batchPlay calls.

---

## 11. Recommended file structure for UXP version

```
com.guillaumekuc.gridz-uxp/
  manifest.json
  index.html               ← mostly same as CEP version
  css/
    stylesheet.css         ← copy from CEP
    dark.css / light.css   ← copy from CEP
  icons/                   ← copy from CEP
  js/
    controller.js          ← simplified (GridzUI.init() + direct bindings)
    model.js               ← simplified (no evalScript, no CSXSEvent)
    UI.js                  ← mostly same + GridzUI.init()
    numInput.js            ← copy verbatim from CEP
    themeManager.js        ← rewrite theme detection for UXP
  host/
    gridMath.js            ← pure math, copied verbatim from hostScript.jsx
    psApi.js               ← all executeAsModal / pathItems / batchPlay calls
```

---

## 12. Key references

- UXP Photoshop API docs: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/
- PathItems: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/pathitems/
- PathPointInfo: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/pathpointinfo/
- SubPathInfo: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/classes/subpathinfo/
- executeAsModal: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/media/executeasmodal/
- batchPlay: https://developer.adobe.com/photoshop/uxp/2022/ps_reference/media/batchplay/
- UXP manifest schema: https://developer.adobe.com/photoshop/uxp/2022/guides/uxp_guide/uxp-misc/manifest-v5/
- ExtendScript → batchPlay migration tool: https://github.com/adobe-uxp/ps-es-to-uxp
- Developer forum thread confirming pathItems.add() works (June 2024):
  https://forums.creativeclouddeveloper.com/t/create-a-new-path-in-uxp/8071
