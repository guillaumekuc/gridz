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
| `PhotoshopRegisterEvent` + JSON callback | `action.addNotificationListener(names)` |
| `documentAfterActivate` | `select/open/close/make` notifications, active document id compared |
| [Gridz] menu scripts | plugin commands (Plugins > Gridz), bindable to shortcuts |
| flyout menu XML | `menuItems` in the manifest, `invokeMenu` in host.js |
| `document.cookie` per document | `localStorage`, same `docId[key]` names |
| `confirm()` | `<dialog>` with `uxpShowModal` |
| theme from `getSkinInfo()` | `prefers-color-scheme` and `--uxp-host-*` CSS variables |
| `PlayerDebugMode` + `.debug` | UXP Developer Tool |

## Tests

- `npm test` runs the golden checks against **both** hosts (`test/golden/run.js`,
  `runUxp.js`): the 72 scenarios, drafts, crop and rotation, undo, scrub history,
  guides, live fold and density, one `expected.json`. The UXP host runs on a stub
  of `require('photoshop')` (`test/golden/uxpStub.js`).
- `npm run test:panel-uxp`: the panel, bridge and host together in headless
  Chrome at 207 px (`test/panel-uxp/smoke.js`). Chrome, not Photoshop's UXP
  renderer: UXP's own CSS limits show only in Photoshop.

## Loading it in Photoshop

1. Install the **UXP Developer Tool** (Creative Cloud app > Apps > Developer tools).
2. Photoshop open, UXP Developer Tool > Add Plugin > `com.guillaumekuc.gridz-uxp/manifest.json`.
3. Load. The panel is under Plugins > Gridz. Debug opens its DevTools (console errors).

## Not in the port yet

- The grid as an Imaging API layer and curvature: wait for Photoshop 24.4+
  (`imaging` module); 24.2 only has `imaging_beta`.
- Spectrum widgets: the CEP look for now.

## Unverified until the live check

APIs written from the docs, never run in Photoshop: `batchPlay` tool get/select
and history select, `hostControl.suspendHistory` with a history revert first,
`createLayerGroup` / `layer.move` in Print, `app.preferences.unitsAndRulers`
(skipped when absent), `uxpShowModal`, the icon font in UXP, tooltips'
`::after` arrows and CSS variables in UXP's renderer, plugin `id` (a Developer
Console id is needed for the marketplace).
