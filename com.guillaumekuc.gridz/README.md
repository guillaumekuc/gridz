# Gridz - Perspective Grid Extension for Adobe Photoshop/Illustrator

## Overview

**Gridz** is an Adobe CEP (Common Extensibility Platform) extension that creates a comprehensive perspective grid system for Adobe Photoshop and Illustrator. It allows artists and designers to generate perspective grids covering all possible angles for any given center of vision and field of view (FoV), making it easier to draw objects in any orientation with accurate perspective.

**Version:** 1.0  
**Author:** Guillaume Kuc  
**Contact:** guillaume@guillaumekuc.com

Changes since 1.0: [CHANGELOG.md](CHANGELOG.md).

## Table of Contents

- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [How It Works](#how-it-works)
- [Key Features](#key-features)
- [File Descriptions](#file-descriptions)
- [Installation & Setup](#installation--setup)
- [Usage Guide](#usage-guide)
- [Technical Details](#technical-details)
- [Development](#development)

## Architecture

Gridz is built as an **Adobe CEP Extension** using a client-server architecture:

- **Client Side (Panel UI):** HTML/CSS/JavaScript running in a CEP panel
- **Host Side (Scripting):** ExtendScript (JSX) that communicates with Adobe Photoshop/Illustrator
- **Communication:** CSInterface API for bidirectional communication between client and host

### Communication Flow

```
User Input (Panel) → JavaScript (Client) → CSInterface → ExtendScript (Host) → Adobe Application
                                                                    ↓
Adobe Application → ExtendScript → CSXSEvent → JavaScript → UI Update
```

## Project Structure

```
gridz/                          # repo
├── core/                       # the maths: no Photoshop calls, ES3, tested in Node
│   ├── geometry.js             # camera <-> vanishing points, both ways
│   ├── rays.js                 # grid lines: fan from a point, or parallel (Strategy)
│   └── solve.js                # Perspective Match and Grab
├── com.guillaumekuc.gridz/     # the CEP extension (this folder)
│   ├── Client/                 # panel UI
│   │   ├── css/                # base styles + four Photoshop themes
│   │   ├── js/
│   │   │   ├── CSInterface.js  # Adobe's CEP library
│   │   │   ├── themeManager.js # GridzPanel.theme
│   │   │   ├── numInput.js     # GridzPanel.numInput: typed and scrubbed values
│   │   │   ├── UI.js           # GridzPanel.ui: tabs, switches, locks, flyout
│   │   │   ├── model.js        # GridzPanel.model / .state: values, host calls, cookies
│   │   │   └── controller.js   # entry point: wiring
│   │   └── index.html
│   ├── CSXS/manifest.xml
│   └── Host/
│       ├── gridz.jsx           # Gridz facade: the panel's entry points, camera state
│       ├── photoshop.jsx       # adapter: paths, tools, events, print layer
│       ├── hostScript.jsx      # BUILT from the two above + core/ (npm run build)
│       └── [Gridz] *.jsx       # menu scripts for shortcuts
├── build/buildHost.js
├── test/golden/                # host recorded against the original, Photoshop stubbed
├── test/photoshop/             # the golden scenarios replayed in a live Photoshop 2023 (COM)
└── test/core/                  # unit tests of core/
```

## How It Works

### 1. **Grid Generation Process**

The extension generates perspective grids using mathematical calculations based on:

- **Center of Vision (f.x, f.y):** The camera's principal point (the horizon passes through it at rx 0)
- **Field of View (FoV):** The viewing angle (can be specified in degrees or converted from focal length)
- **Rotations (r.x, r.y, r.z):** 3D rotation angles around X, Y, and Z axes
- **Vanishing Points:** three vanishing points (Left, Right, Top) calculated from the above parameters; the fourth (Bottom) is never drawn

### 2. **Three Methods of Grid Creation**

#### Method 1: Manual Settings (Settings Tab)
- User inputs center of vision coordinates, FoV, and rotation values
- Grid is generated using `construct()` function
- Real-time updates as values change

#### Method 2: Perspective Match (Persp. Match Tab)
- **Guides** are the only input: opening the tab shows them (seeded from the grid, or kept from last time) in one "guides 3VP [Gridz]" path (or 2VP, 1VP), two lines per vanishing point, Left, Right, Vertical (VP 1, VP 2, VP 3) in that order, dragged with Direct Selection
- **Number of vanishing points** 1, 2 or 3: rows past it hidden, the pairs already there kept; each row shows ✓ or a red "⚠ Invalid" (its lines are lost or parallel: no point) and resets its pair; the status line below says why ("⚠ Invalid · …"), also when the points fit no camera together; no tips there, the tooltips hold them
- **Center of vision**: Orthocenter (the only choice with 3 VPs: a set center would over-determine the camera), Midpoint (canvas center, the default for 1 and 2) or Manual (1 or 2: a lone point added to the guides path, dragged with Direct Selection like the guides)
- Each guide move re-solves the grid (polled every 400 ms) into a "preview [Gridz]" path and the fields; **Preview** shows that path, then **Guides** the guides again
- **Preview** on its own line, then **Validate** (✓) and **Cancel** (✕) side by side: Validate draws the grid, keeps the guides (hidden) for later edits, deletes the preview (greyed out until the guides solve); Cancel deletes guides and preview and goes back to Settings

#### Method 3: Grab Mode
- **Drag grab** (round button, under test; the old Grab button is hidden meanwhile): press it and drag; sideways turns Y, up and down turns X (along and across the horizon when rz is set), Shift finer, locked fields kept; drafts while dragging, one history step at release. The ring around it rolls: drag around it and rz turns with the mouse. Maths: `docs/06-grab-drag.md`
- User clicks "Grab" button to enter grab mode
- Grid displays only vanishing point handles
- User moves one point at a time with pen tool
- Extension recalculates and updates grid after each move

### 3. **Ray Tracing Algorithm**

The grid is created by emitting rays from vanishing points:

- **Finite Vanishing Points:** Rays emitted in all directions from the point
- **Infinite Vanishing Points:** Parallel lines drawn at calculated angles
- **Subdivisions:** Settings field (internally the density), 32 to 192 rays per vanishing point (even, capped for speed), 64 by default, typed or scrubbed like the other fields, previewed while scrubbing, lockable, kept between sessions

### 4. **Data Persistence**

- Grid parameters are stored in the document's path item
- Panel UI state (locks, visibility) is saved in browser cookies per document
- Settings persist when switching between documents
- History: previews and commits. A scrub leaves one "Gridz: redraw" step (each draft replaces the previous one while it is the newest history state, the release replaces the last draft); Live then Match leaves one "Gridz: match" step: Match replaces everything since Live started (previews and guide drags). Picking a tool other than a path or view tool turns Live off (a brush stroke may follow), and Match then only replaces the last preview. A step of the user's on top is never reverted.
- Crop, canvas size, image size, image rotation (and their undo/redo): the panel's center of vision and FoV follow the new frame, rotations stay (rz turns with an image rotation), the grid is redrawn to the new canvas and printed grids' "Perspective [cvx, cvy, fov, axis]" groups (center of vision in centered %, as the panel shows it) are renamed to match (one history step, "Gridz: follow new frame"). Only the center of vision is read from the moved path (Photoshop turns the ±Infinity points of paths from older versions into NaN when it moves a path; Gridz now stores a vanishing point at infinity as a direction, a bezier handle at the center of vision). Editing the Gridz path by hand is not followed.

## Key Features

### Core Functionality

1. **Flexible Grid Generation**
   - Adjustable center of vision (X, Y coordinates with pixel or percentage support)
   - Field of View control (degrees or radians) with focal length conversion
   - 3-axis rotation (X, Y, Z) for any orientation
   - Fixed three vanishing point set (Left, Right, Top)

2. **Multiple Input Methods**
   - Manual parameter entry
   - Perspective matching from user-drawn guides
   - Interactive grab mode for point manipulation

3. **Advanced Controls**
   - Lock buttons to disable specific inputs
   - FoV axis selection (horizontal, vertical, or diagonal)
   - Subdivisions field (32-192 rays, 64 by default) and its lock

4. **Utilities**
   - Print grid to new layer (with opacity and auto-naming)
   - Toggle grid visibility
   - Delete grid
   - Cancel a perspective match (guides and preview deleted)

5. **Theme Support**
   - Automatic theme detection (darkest, dark, light, lightest)
   - Matches Adobe application theme
   - Dynamic theme switching

## File Descriptions

### Client-Side Files

#### `index.html`
Main panel structure with two tabs:
- **Settings Tab:** Manual grid parameter inputs
- **Persp. Match Tab:** Vanishing point input interface

#### `js/controller.js`
Main application controller that:
- Initializes the extension
- Sets up event listeners
- Coordinates between UI and model
- Handles document switching

#### `js/model.js`
Data model and business logic:
- Variable storage (center of vision, FoV, rotations, canvas dimensions)
- Unit conversions (degrees ↔ radians)
- Variable synchronization with host
- Cookie management for UI state
- Grid state management (whenGrid/whenNoGrid)

#### `js/UI.js`
UI event handlers:
- Tab navigation
- Button interactions (locks, switches, triggers)
- Input field behaviors
- Tooltip management
- Flyout menu handling

#### `js/numInput.js`
Custom numeric input component with:
- Drag-to-scrub functionality
- Unit support (px, %, °, rad, mm)
- Min/max validation
- Infinite wrap mode for rotations
- Keyboard input with validation

#### `js/themeManager.js`
Theme management:
- Detects Adobe application theme
- Applies appropriate CSS stylesheet
- Listens for theme changes
- Injects host colors into CSS

#### `js/CSInterface.js`
Adobe CEP communication library (standard Adobe library for CEP extensions).

### Host-Side Files

#### `Host/gridz.jsx` (built into `Host/hostScript.jsx`)
The one host global, `Gridz`, called by the panel through `evalScript('Gridz.update()')`:
- Grid: `receiveVars(vars)`, `setFovAxis(axis)`, `setRayCount(n)`, `getCanvas()`, `construct()`, `update()`, `fetchFromPath()`, `deleteGrid()`, `gridCheck()`
- Perspective Match: `showGuides(count, centerMode)`, `setMatchCenter(centerMode)` (adds or removes the manual center point), `resetGuide(index)`, `matchPreview(centerMode)`, `showMatchPath('preview'|'guides')`, `perspectiveMatch(centerMode)`, `hideGuides()`, `cancelMatch()`, `liveStart()`, `liveStop()` (the history fold); centerMode `'orthocenter'`, `'canvas'` or `'manual'`; previews and Match answer `"states|message|camera|note"`
- Grab: `grabInit()`, `grab()`
- Tools: `storeTool()`, `selectTool(name)`, `restoreTool()`, `forgetTool()`
- Other: `printGrid()`, `hideGrid()`, `revealGrid()`, `setResolution()`, `sendDocId()`

#### `Host/photoshop.jsx`
Adapter to the Photoshop DOM: points and segments in, `PathPointInfo`/`SubPathInfo`, Action Manager descriptors and `CSXSEvent`s out.

#### `core/*.js`
Plain functions on `Gridz.geometry`, `Gridz.rays`, `Gridz.solve`. Maths: `docs/`.

#### `Host/[Gridz] *.jsx`
Shortcut scripts that can be bound to keyboard shortcuts:
- **Grab.jsx:** Triggers grab mode remotely
- **Grid to new layer.jsx:** Prints grid to layer
- **Toggle grid visibility.jsx:** Toggles grid visibility

### Configuration

#### `CSXS/manifest.xml`
CEP extension manifest defining:
- Extension ID: `com.guillaumekuc.gridz`
- Host applications: Photoshop 14+ (PHXS, PHSP)
- Panel dimensions and constraints
- Icon paths
- Main HTML and script paths

## Installation & Setup

### For End Users

1. Copy the extension folder to Adobe CEP extensions directory:
   - **Windows:** `C:\Users\[Username]\AppData\Roaming\Adobe\CEP\extensions\`
   - **macOS:** `~/Library/Application Support/Adobe/CEP/extensions/`

2. Enable unsigned extensions (if needed):
   - Edit registry (Windows) or plist (macOS) to allow unsigned extensions

      ```
   - If you are in the midst of development and are not using HTML Extension Builder for debug workflows and want to bypass the need to sign your extensions, you can bypass the check for extension signatures by editing the CSXS preference properties file, located at:
      Win: regedit > HKEY_CURRENT_USER/Software/Adobe/CSXS.10, then add a new entry PlayerDebugMode of type "string" with the value of "1".
   - Or use CEP extension manager
   ```

3. Restart Adobe Photoshop/Illustrator

4. Access via: `Window > Extensions > Gridz`

### For Developers

1. **Prerequisites:**
   - Adobe Photoshop CC 2014+ or Illustrator CC 2014+
   - Text editor with JavaScript/ExtendScript support
   - CEP debugging tools (optional)

2. **Development Setup:**
   - Place extension in CEP extensions folder
   - Enable debug mode in `controller.js`: `GridzPanel.settings.isDebugging = true`

3. **Testing:**
   - `npm run check` (see Code Organization)
   - Use Adobe CEP Developer Tools for debugging
   - Check browser console for client-side errors
   - Check ExtendScript Toolkit for host-side errors

## Usage Guide

### Basic Workflow

1. **Open Gridz Panel:** `Window > Extensions > Gridz`

2. **Create Grid (Settings Tab):**
   - Adjust center of vision X, Y (default: center of canvas)
   - Set FoV (default: 90°) or focal length
   - Set rotations if needed (default: 0°)
   - Click "Generate"

3. **Adjust Grid:**
   - Modify any parameter and grid updates automatically
   - Use lock buttons to prevent accidental changes
   - Rotate vanishing points with the rotate button

4. **Use Grid:**
   - Grid appears as a path item named "Gridz"
   - Use pen tool to draw along grid lines
   - Toggle visibility to hide/show grid
   - Print to layer for reference

### Perspective Match Workflow

1. Switch to "Persp. Match" tab
2. The guides appear, Direct Selection active: two lines per vanishing point (Left, Right, Vertical); pick 1, 2 or 3 vanishing points and the center of vision
3. Drag the line ends onto edges of the photo; a row reads "⚠ Invalid" when its pair gives no point, **Preview** shows the solved grid
4. Click Validate (✓) to generate grid; the same guides come back next time. **Cancel** deletes them

### Grab Mode Workflow

1. Generate a grid first
2. Click "Grab" button
3. Panel locks, grid shows only vanishing point handles
4. Use pen tool to move one point
5. Click "Grab" again to update grid
6. Repeat as needed

### Keyboard Shortcuts (Optional)

Bind the shortcut scripts in `Host/` folder to keyboard shortcuts:
- **Grab:** Toggle grab mode
- **Print:** Print grid to layer
- **Visibility:** Toggle grid visibility

## Technical Details

### Mathematical Concepts

**Center of Vision (f):**
- Origin of the perspective system
- The principal point: the horizon goes through it only at rx 0 (rx moves it by R·tan rx)

**Field of View (FoV):**
- Conversion formula: `fLength = sensor / (2 * tan(fov.rad/2))`, sensor = canvas extent on the FoV axis × 43.27 mm / canvas diagonal
- 35 mm equivalent: the canvas diagonal maps to the full-frame (36 × 24 mm) diagonal, so one grid has one focal length on every axis
- Can be measured against horizontal (h), vertical (v), or diagonal (k) axis

**Radius Calculation:**
- `radius.canvasUnit = 1 / tan(fov.rad/2)`
- Converts to pixels based on canvas dimensions

**Vanishing Point Calculation:**
- Distance from the center of vision: `VP.d.radiusUnit = tan(rotation - π/2)`
- Coordinates: `VP.x = f.x + VP.d * cos(r.z) * radius`
- Handles infinite vanishing points (parallel lines)

**Ray Tracing:**
- For finite VPs: Rays emitted at calculated angles
- For infinite VPs: Parallel lines at calculated slope
- Intersection with canvas borders determines line endpoints

### Coordinate Systems

1. **Canvas Coordinates:** Pixel coordinates in document
2. **Rotated Coordinates:** After Z-axis rotation (r.z)
3. **Radius Units:** Normalized distance from center of vision

### Data Flow

```
User Input → UI Event → Controller → Model (storeVars) 
    → sendVars (CSInterface.evalScript) 
    → Host Script (receive vars) 
    → calculatePointCoordinates() 
    → rayTracing() 
    → construct() 
    → Path Item Created
    → CSXSEvent (gridExists) 
    → Client (whenGrid) 
    → UI Update
```

### Path Item Structure

The grid is stored as a single path item with multiple sub-paths:
- SubPath 0: Center of vision (single point)
- SubPath 1: Left vanishing point (single point)
- SubPath 2: Top vanishing point (single point)
- SubPath 3: Right vanishing point (single point)
- SubPath 4: Bottom vanishing point (single point)
- SubPath 5+: Ray segments (2-point lines)

### Event System

**Client → Host:**
- `evalScript()`: Execute ExtendScript functions
- Passes variables as JavaScript strings

**Host → Client:**
- CSXSEvent objects:
  - `gridExists`: Boolean indicating if grid exists
  - `canvasArray`: Canvas dimensions [width, height]
  - `varArray`: Grid parameters array
  - `docId`: Document ID for cookie management
  - `grabExit`: Grab mode exit signal

## Development

### Debugging

In `controller.js`, `GridzPanel.settings`: `isDebugging` (console), `isAlerting` (alert popups), `isInspectButtonShown`.

### Code Organization

- `pnpm install` (the lockfile is `pnpm-lock.yaml`; `npm install` fails on it), then `npm run check`: host build is current, golden + unit tests, type check, style check (Coding QC rules, `eslint.config.js` and `style/`). `npm run hooks` once per checkout: the check runs before every merge into `main`.
- Type check (`npm run check:types`, `tsconfig.json`): TypeScript reads the JavaScript as it is (`checkJs`, `noEmit`), nothing is compiled or shipped. It covers `core/`, the UXP `host/` and panel `js/`; the CEP `.jsx` files are left out. Shared shapes (camera, points, canvas, host calls) are in `types/gridz.d.ts`, used from JSDoc; a misspelled `callHost('…')` or a wrong argument count fails the check. JSDoc in `core/` is only comments, so it stays ES3.
- Edit `Host/gridz.jsx`, `Host/photoshop.jsx` or `core/`, then `npm run build`: Photoshop loads only `Host/hostScript.jsx`.
- `npm run test:photoshop`: every golden scenario replayed on real documents in Photoshop 2023 over COM (`test/photoshop/photoshop.ps1`), plus three documents whose Gridz path has the fifth point (bVP) Gridz 1.x saved, paths and alerts compared with the stub's; report in `test/photoshop/out/report.json`. Photoshop must be free (a modal dialog blocks COM). `npm test` runs the same harness against the stub, so it stays working without Photoshop. `-- --images`: each grid also printed and saved as `test/photoshop/out/images/<scenario>.png`.
- `npm run test:panel`: the panel itself over CEP remote debugging (new document, Generate clicked, fields read, grid path checked, screenshots in `test/panel/out/`). Needs `PlayerDebugMode` 1, a dev-only `com.guillaumekuc.gridz/.debug` (port 8088, git-ignored, never released) and the panel open in Photoshop.
- One global per side: `Gridz` (host), `GridzPanel` (panel).
- Patterns: Facade (`Gridz`), Adapter (`Gridz.photoshop`), Strategy (ray tracing per vanishing point; typed-value parsing per input), Observer (CSXS events, Photoshop theme changes).

### Extending Functionality

New parameter: input in `index.html` → `storeVars()`/`sendVars()` in `model.js` → `receiveVars()` in `Host/gridz.jsx` → the maths in `core/` (with a unit test) → `fetchFromPath()` if it reads back.

### Known Limitations

- Requires 72 DPI resolution (auto-set on init)
- Subdivisions capped at 180 rays per vanishing point
- Camera model: the center of vision is the principal point, rx tilts the scene and moves the horizon off it (docs/02); perspective match with 3 vanishing points puts it at their orthocentre
- Photoshop shows one path at a time: the guides and the preview are two paths, one shown at a time (Preview / Guides), and Photoshop gives no event for an anchor drag (the panel polls every 400 ms)
- Grab mode only allows moving one point at a time

## License & Credits

**Author:** Guillaume Kuc  
**Contact:** guillaume@guillaumekuc.com

This extension uses:
- Adobe CEP (Common Extensibility Platform)
- CSInterface.js (Adobe Systems Incorporated)

## Support

For questions or issues, contact: guillaume@guillaumekuc.com

---

**Note:** This README provides a comprehensive overview for developers. For user documentation, refer to the tooltips within the extension panel.






