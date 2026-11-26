# Gridz maths & geometry

How the numbers in the panel become a perspective grid, and back. Written from the code (`com.guillaumekuc.gridz/Host/hostScript.jsx`, `Client/js/model.js`), for maintenance and for the UXP / Krita / standalone ports.

| Doc | Covers |
|---|---|
| [01 · Camera and FoV](01-camera-and-fov.md) | canvas unit, radius R, FoV axis, focal length |
| [02 · Vanishing points](02-vanishing-points.md) | rx, ry, rz → the four VPs; points at infinity; the station-point construction |
| [03 · Rays and clipping](03-rays-and-clipping.md) | fans, parallel families, clipping to the canvas, VP cycles |
| [04 · Inverse problems](04-inverse-problems.md) | Grab, perspective match, reading a grid back from its path; Gridz camera vs a real camera |

**Interactive** (open in a browser, no install, same formulas ported to [`gridz-math.js`](interactive/gridz-math.js)):

- [Grid explorer](interactive/grid-explorer.html): sliders for FoV, rx, ry, rz; drag f and the VPs as in Grab mode; shows R and the eye points.
- [Perspective match](interactive/perspective-match.html): drag guide lines, watch f, FoV and angles being recovered.

## The model in five lines

1. Work in document pixels, origin top-left, **y down**. Angles in degrees in the panel, radians in the maths.
2. **R = canvasUnit / tan(FoV/2)** is the eye's distance to the picture plane, in px.
3. Two perpendicular screen axes cross at the focus point **f**: the horizon axis at angle **rz** (lVP, rVP) and the vertical axis (tVP, bVP).
4. Each pair is two directions at right angles in 3D: **rVP = R·tan(ry)**, **lVP = −R·cot(ry)** from f, so **dl·dr = −R²**. Same for bVP/tVP with rx.
5. Three of the four VPs are drawn (the "VP cycle"), each as a fan of lines, or as parallels when it is at infinity.

## Known quirks (found while documenting)

Details and line numbers in each doc.

- **Focal length always uses the 36×24 mm diagonal** (43.27 mm), whatever the FoV axis. A focal length matches the photo's lens only when the FoV axis is the diagonal (`k`). → [01](01-camera-and-fov.md#focal-length)
- **A VP inside the canvas draws every line twice**: its fan spans 360° but each ray is drawn as a full line across the canvas. → [03](03-rays-and-clipping.md#fan-from-a-finite-vp)
- **Points at infinity are found by exact float equality** on radians (`r.y.rad == Math.PI/2`). Fine for integer degrees typed in the panel; after a Grab the raw radians are used, so a near-90° angle gives a huge finite VP instead of parallels. → [02](02-vanishing-points.md#points-at-infinity)
- **rx and rx ± 180° give the same grid**; Grab returns rx in (0°, 180°) from tVP and (−90°, 90°) from bVP, so the panel value can jump by 180° with no visible change. → [04](04-inverse-problems.md#grab)
- **Gridz's camera is not a physical camera** once three VPs are finite: f sits on the horizon, not at the orthocentre of the VP triangle. The grid itself is a valid three-point perspective; the reported FoV and f are not those of a real lens. → [04](04-inverse-problems.md#gridz-camera-vs-a-real-camera)
