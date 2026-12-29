# Gridz maths & geometry

How the numbers in the panel become a perspective grid, and back. Written from the code (`com.guillaumekuc.gridz/Host/hostScript.jsx`, `Client/js/model.js`), for maintenance and for the UXP / Krita / standalone ports.

| Doc | Covers |
|---|---|
| [01 · Camera and FoV](01-camera-and-fov.md) | canvas unit, radius R, FoV axis, focal length |
| [02 · Vanishing points](02-vanishing-points.md) | rx, ry, rz → the four VPs; points at infinity; the station-point construction |
| [03 · Rays and clipping](03-rays-and-clipping.md) | equal turns in space around each axis, the lines joining two VPs, clipping to the canvas, the fixed VP set |
| [04 · Inverse problems](04-inverse-problems.md) | Grab, perspective match, reading a grid back from its path; Gridz camera vs a real camera |
| [05 · Curvilinear perspective](05-curvilinear-perspective.md) | beyond Gridz today: the view sphere, r = R·g(θ) from straight (k = 1) to stereographic (½) and fisheye (0), five/six VPs, compass rules, porting notes |
| [06 · Drag grab](06-grab-drag.md) | mouse delta → rx, ry: the horizon frame, turntable (the panel's), exact follow, arcball |
| [07 · Camera model](07-camera-model.md) | what changed from the artist model and why; the orthocentre logic; 3, 2 and 1 VP match and Grab, with worked examples |
| [legacy/](legacy/) | 02 and 04 as they were under the artist model (not used since 2026-11-30) |

**Interactive** (open in a browser, no install, same formulas ported to [`gridz-math.js`](interactive/gridz-math.js)):

- [Grid explorer](interactive/grid-explorer.html) (legacy artist model): sliders for FoV, rx, ry, rz; drag f and the VPs as in Grab mode; shows R and the eye points.
- [Perspective match](interactive/perspective-match.html) (legacy artist model): drag guide lines, watch f, FoV and angles being recovered.
- [Drag grab](interactive/grab-drag.html): press the Drag button and move: the delta along and across the horizon turns ry and rx (turntable or exact follow, locks, rz).
- [Curved grid](interactive/curved-grid.html): the same camera with a curvature dial k (linear → stereographic → fisheye), drag to turn the camera; formulas in [`curved-math.js`](interactive/curved-math.js).

**GeoGebra models**, one geometric problem each (rays and clipping left out; 02–07 draw the legacy artist model; 08–12 walk through doc 05 step by step): all on [one page](geogebra/index.html), or open the `.ggb` in GeoGebra Classic. Generated from [`constructions.js`](geogebra/constructions.js) by [`build.js`](geogebra/build.js).

| Model | Shows |
|---|---|
| [01-fov-and-radius](geogebra/01-fov-and-radius.ggb) | FoV and canvasUnit → R, side view |
| [02-vanishing-pair](geogebra/02-vanishing-pair.ggb) | ry → lVP, rVP via the folded eye; dl·dr = −R² |
| [03-four-vps](geogebra/03-four-vps.ggb) | rx, ry, rz, f → the four VPs on two rotated axes |
| [04-grab](geogebra/04-grab.ggb) | drag one VP with R fixed; the partner jumps |
| [05-perspective-match](geogebra/05-perspective-match.ggb) | three VPs → f (foot), R (Thales), FoV, angles |
| [06-fov-circle-by-hand](geogebra/06-fov-circle-by-hand.ggb) | drawing by hand: 90° FoV delimiter, VP1 along a fixed horizontal horizon → VP2 at the inverse distance (k and 1/k on the segments), hideable handle for vanishing lines |
| [07-fov-circle-by-hand-3vp](geogebra/07-fov-circle-by-hand-3vp.ggb) | drawing by hand, full version (camera model): horizon centre P free (pitch m, tilt), VP3 at 1/m beyond f, VP1/VP2 an inverse pair about P with radius R/cos rx, f the orthocentre (triangle and altitudes, hideable), handle for VP1–VP3 vanishing lines, rx, ry, rz in the info box |
| [08-sphere-to-page](geogebra/08-sphere-to-page.ggb) | curvilinear 1: one direction θ → r on the page, linear / stereographic / equidistant / any k (doc 05) |
| [09-g-curves](geogebra/09-g-curves.ggb) | curvilinear 2: the g(θ) curves, same slope at f |
| [10-vp-and-anti-vp](geogebra/10-vp-and-anti-vp.ggb) | curvilinear 3: VP and anti-VP per projection (product (2R)², sum πR) |
| [11-stereographic-compass](geogebra/11-stereographic-compass.ggb) | curvilinear 4: one family of circles by compass, anti-VP by inversion in the 2R ring |
| [12-stereographic-grid](geogebra/12-stereographic-grid.ggb) | curvilinear 5: the full stereographic grid with rx, ry, rz, horizon bending with rx |

## The model in five lines

1. Work in document pixels, origin top-left, **y down**. Angles in degrees in the panel, radians in the maths.
2. **R = canvasUnit / tan(FoV/2)** is the eye's distance to the picture plane, in px.
3. The scene's three axes, turned by **rx**, **ry** and **rz** in front of a fixed camera (f, R), project to lVP, tVP, rVP; f is their orthocentre.
4. Each pair is two directions at right angles in 3D: **(Vi − f)·(Vj − f) = −R²** for every pair; level (rx = 0) that is **rVP = R·tan(ry)**, **lVP = −R·cot(ry)** from f. rx moves the horizon off f by **R·tan(rx)** ([07](07-camera-model.md)).
5. Three VPs are drawn, always tVP, lVP, rVP (bVP never), each as a fan of lines, or as parallels when it is at infinity.

## Quirks found while documenting

Fixed in the plugin and in `gridz-math.js` (details in each doc):

- **Focal length** now uses the film-frame side of the FoV axis (36 mm `h`, 24 mm `v`, 43.27 mm `k`); it always used the diagonal. → [01](01-camera-and-fov.md#focal-length)
- **A VP inside the canvas** drew every line twice (fan over 360°); now 180°. → [03](03-rays-and-clipping.md#ray-count)
- **Points at infinity** were found by exact float equality on radians, so near-90° angles after a Grab gave a huge finite VP; now a 0.01° tolerance. Grab also rounds the panel degrees for every VP. → [02](02-vanishing-points.md#points-at-infinity)
- **rx ± 180° jump** after a Grab: the new angle now stays the one closest to the previous value. → [04](04-inverse-problems.md#grab)

Not a bug, by design:

- **Gridz's camera is a physical camera**: f is the principal point (the orthocentre of the three VPs), rx tilts the scene in front of it and moves the horizon off f by R·tan rx. → [02](02-vanishing-points.md#camera-model), [04](04-inverse-problems.md#gridz-camera-vs-a-real-camera)
