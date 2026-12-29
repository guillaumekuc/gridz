# Changelog: Gridz CEP panel

Changes to the Photoshop CEP panel (`com.guillaumekuc.gridz`, host script and `core/`) since Gridz 1.0, the version sold on [Gumroad](https://guillaumekuc.gumroad.com/l/gridz). Newest first within each section. Commits in `Git/gridz`.

## Unreleased: 2.0.0 (2026-05-13 to 2026-12-01)

### Camera model
- **The center of vision is the camera's principal point** (`7b94922`): rx tilts the scene in front of the camera, so the horizon leaves the center of vision by R·tan rx, like tilting a real camera. With 3 vanishing points the center of vision is their orthocentre. The grid drawn for a photo is the same; the camera read from it (center of vision, field of vision) is now the lens's own. Maths: `docs/07-camera-model.md`.
- Grids read back from a document, Grab and Persp. Match all follow the camera model.
- **Lines spaced by equal turns in space** around each axis, no longer at equal angles on the page: the lines joining two vanishing points, the horizon first, are always drawn. Subdivisions is a target: the step halves to stay near it. Grids already in a document open as before, their lines move at the next redraw. Maths: `docs/03-rays-and-clipping.md`.

### Persp. Match tab
- **Number of vanishing points** and **Center of vision** each on one line: text left, dropdown right; the status line is left-aligned and its ⚠ Invalid part shows in the alert colours.
- **Narrow panel fits**: one column with an 8px gutter each side (at most 250px wide), each label left and its dropdown right, labels wrap before anything overflows; both dropdowns share one width and the reset buttons line up under them; the status line wraps inside the column.
- The status line shows only problems and notices, **no tips**: the tooltips already hold them.
- **New guides lie on the grid** there is: each line on one of its rays, drawn from the grid's own camera (no default turn while its points are finite); with 1 vanishing point the pair meets at the grid's left point, so Validate gives the grid back unchanged.
- Number of vanishing points and center of vision chosen in **dropdown menus**, no longer buttons side by side.
- Vanishing points named **Left, Right, Vertical**; no colour marks; titles left-aligned (`7349e34`, `b59622e`).
- **Preview** on its own line, then **Validate** (✓, was Match) and **Cancel** (✕) side by side (`b59622e`).
- A vanishing point row only says whether its guides give a point: ✓ or **⚠ Invalid**; the status line explains ("⚠ Invalid · …"), also when the points fit no camera together, and Validate stays greyed out until the guides solve (`7349e34`, `b59622e`).
- Center of vision choice: **Orthocenter** (the only one with 3 vanishing points), **Midpoint** (canvas center, default for 1 and 2) or **Manual** (a point added to the guides, dragged with Direct Selection) (`8e9ebb6`).
- **Guides are the only input**: opening the tab shows them (seeded from the grid, or kept from last time) with Direct Selection active; Cancel deletes them and goes back to Settings. Pen-drawn lVP/tVP/rVP paths removed (`b7e2b21`, `64d0b6b`).
- **1, 2 or 3 vanishing points**: changing the count keeps the pairs already placed; each row has a reset (↺) for its pair (`b7e2b21`, `aab0a1f`, `a8727d5`).
- **Live preview** in its own "preview [Gridz]" path, re-solved after each guide move; Preview / Guides switches between the two (`b7e2b21`, `b87873f`).
- History: the previews and guide drags since the tab opened fold into one "Gridz: match" step; picking a non-path tool ends the fold (`7d4666f`).

### Settings tab
- **Subdivisions** is a number field again, typed or scrubbed like the others (even, 32 to 192), 64 by default instead of 72.
- Density renamed **Subdivisions** in the panel (label and lock tooltip).
- **Density** is a lockable slider in Settings, 24 to 180 rays per vanishing point (even), previewed while sliding, kept between sessions; the density menu entries are gone (`ef68eb0`, `75e8eee`).
- **Drag grab** (round button in the theme's colours, under test): press and drag; sideways turns Y, up and down turns X, Shift finer, locked fields kept, live drafts, one history step at release (`a8df51a`). The **ring** around it rolls: drag around it, rz turns with the mouse (`c84185b`). The old Grab button is hidden meanwhile (`0d5a8e4`). Maths: `docs/06-grab-drag.md`.
- Rotation **X, Y, Z** labels say what they turn in a tooltip: Pitch, Yaw, Roll (`42a0e0c`).
- **Live grid while scrubbing** a value: a 16-ray draft follows the drag, the full grid comes back at release; redraws are coalesced, the last value is never dropped (`48602d7`, `60b7647`). Drafts now show while the mouse keeps moving, not only when it pauses (`dc97747`).
- **One history step per scrub** (`0032077`, `266767c`).
- **Double-click a label** to reset its fields; locked fields are kept (`79ac51d`).
- **Center of vision in centered %**: 0 at the center, ±100 at the borders, Y up is +; px can still be typed (`77a9571`, `a5e572e`).
- **Focal length as 35 mm equivalent**, the same on every field-of-vision axis; the axis button keeps the grid and shows the values for that axis (`f770bd4`, `812b5ef`). Before, it used the film-frame side of the axis (`65ad715`), and at first the diagonal whatever the axis.
- "Focus point" renamed **Center of Vision**; "Field of Vision" written in full; one label with a bracket for X/Y and for Rotation X/Y/Z (`816fb4f`, `d2380c6`, `0f240cc`).
- Grab reads **Done** while grabbing, its tooltip says what to move (`e47fc03`).
- Tooltips reworded (shorter, no path jargon) and kept inside the panel (`7d93bc6`, `beb2fb4`).

### Grid and document
- **Follows crop, canvas size, image size and rotation**: the center of vision and field of vision update silently, rotations are kept, the grid is redrawn on the new canvas (`ba4adb0`, `31fb983`, `9b185ce`, `30c1339`).
- **Printed grids go in a "Perspective [cvx, cvy, fov, axis]" group**, one per camera, reused when it exists, renamed after a reframe; the center of vision is written in centered % (`85dcb36`, `04ae51d`).
- Three vanishing points only (top, left, right): the bottom point and the VP cycle buttons are removed (`3eaef83`, `198f6b8`).
- Generate replaces an existing grid; values changed before Generate draw nothing (`ae5e163`, `57c3d74`).

### Fixed
- **Undo of a redraw** (Ctrl+Z, or a history state clicked) brings the previous values back in the panel, not only the previous grid: the host reads the grid path back.
- **Photoshop froze** when a Gridz path was stroked (Enter with a painting tool): a point at infinity is now stored as a direction, not a ±Infinity point (`cb9dee6`).
- Enter in a panel field no longer reaches Photoshop (`df24e91`).
- Slow Print (layers walked once, not once per number) and needless redraws after a resolution-only Image Size (`ca9aba7`, `d71cc52`).
- Angles that could loop forever when infinite or huge (`eb6bd68`).
- Generate drew no grid (canvas size read in ruler units) (`0bb3744`); dead Generate button: the panel called a missing `getExtensionID`, so no button was wired (`8189ace`, `547e568`).
- Host booleans read as 1 and 0 (start at 0,0, stuck Grab) (`f21ce94`).
- rx read back as NaN with the top and right points at infinity; rx jumping by 180° after a Grab (`f76ce80`, `82f8d79`).
- A vanishing point inside the canvas drew every line twice; near-90° angles after a Grab gave a vanishing point ~10¹⁵ px away (`82f8d79`).
- First pass on the 1.0 code: `setResolution()` condition always false, leaked loop variables, unguarded path removal, stuck update flag, anonymous listener in Generate (`816e6d6`, `ee18025`, `ab008a9`, `ee51c20`, `77bbdaa`, `f25eba6`).

### Under the hood
- Geometry moved to `core/` (unit-tested), host `Gridz` facade over a Photoshop adapter, panel under one `GridzPanel` global; the host script is built from the sources (`npm run build`) (`ef14b5b`, `b741261`).
- `npm run check`: build check, golden scenarios, Photoshop stub replay, core unit tests and eslint, run before each merge; `npm run test:photoshop` replays the scenarios in Photoshop, `npm run test:panel` drives the panel (`5672591`, `4cc8e6f`).
- Maths documentation in `docs/` (written maths, interactive pages, GeoGebra models).
