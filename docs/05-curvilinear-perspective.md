# 05 · Curvilinear perspective

From Gridz's straight grid to a curved one that still turns with rx, ry, rz. Starts from [02](02-vanishing-points.md) (VPs at R·tan) and changes one step. Try it: [curved grid](interactive/curved-grid.html) (formulas in [`curved-math.js`](interactive/curved-math.js)). In the UXP plugin (Curvature field); see [Porting to Gridz](#porting-to-gridz).

## Step by step in GeoGebra

One model per step, each building on the previous one (all on [one page](geogebra/index.html), or open the `.ggb` in GeoGebra Classic):

| Step | Model | Shows |
|---|---|---|
| 1 | [08-sphere-to-page](geogebra/08-sphere-to-page.ggb) | side view: one direction θ, three ways to put it on the page (ray from the eye, ray from the back of the sphere, arc unrolled) → r = R·g(θ) |
| 2 | [09-g-curves](geogebra/09-g-curves.ggb) | the three g curves and any k: same slope at f, different edges |
| 3 | [10-vp-and-anti-vp](geogebra/10-vp-and-anti-vp.ggb) | a line's two ends: never both (linear), product (2R)² (stereographic), sum πR (equidistant) |
| 4 | [11-stereographic-compass](geogebra/11-stereographic-compass.ggb) | one family drawn with a compass: anti-VP by inversion, centres on the bisector, opposite points on the 2R ring |
| 5 | [12-stereographic-grid](geogebra/12-stereographic-grid.ggb) | the full rotatable grid with rx, ry, rz: three pencils of circles, the horizon bending with rx |

Then the [curved grid](interactive/curved-grid.html) page for any k.

## Where we are: tan

Every number in 02 comes from one rule: a 3D direction at angle θ from the line of sight vanishes at distance **R·tan θ** from f, in the direction it leans (its azimuth φ around f). rVP = R·tan(ry) is that rule with θ = ry.

`tan` has two limits, both visible in the [grid explorer](interactive/grid-explorer.html):

- θ → 90° sends the VP to infinity: FoV is always under 180°.
- Equal steps in angle get longer and longer steps on the page (tan grows faster and faster): wide FoVs stretch the edges.

## The view sphere

Put the eye at the centre of a sphere of radius R. Every direction is a point on it; the camera (rx, ry, rz) only turns the sphere. A picture is any way of flattening the sphere onto the page around f.

A 3D line, seen from the eye, sweeps a **half great circle**: from its VP (the direction it runs to) to the opposite point, its **anti-VP** (where it comes from, behind or beside you). Parallel lines share both ends. In 3D the plane through the eye and the line cuts the sphere along that circle.

Linear perspective flattens by central projection onto the tangent plane at f: the plane of each great circle cuts the picture plane in a straight line. That is the only reason lines stay straight, and it is also why anything at 90° or more cannot be shown.

## Changing one step: r = R·g(θ)

Steps 1 and 2: [08](geogebra/08-sphere-to-page.ggb), [09](geogebra/09-g-curves.ggb). Keep the azimuth φ and the camera, change only the distance from f:

$$\text{point} = f + R\,g(\theta)\,(\cos\varphi, \sin\varphi) \qquad g_k(\theta) = \frac{\tan(k\theta)}{k}$$

| k | g(θ) | name | lines become | max FoV | 90° directions at | VP and anti-VP |
|---|---|---|---|---|---|---|
| 1 | tan θ | linear (gnomonic) | straight lines | 180° | ∞ | anti-VP never visible |
| ½ | 2 tan(θ/2) | stereographic | **exact circles** | 360° | ring of radius **2R** | product = (2R)² |
| → 0 | θ | equidistant fisheye | curves: near circles inside the 90° ring, not beyond | 360° | ring of radius πR/2 | sum = πR |

Two other classic fisheyes, outside this family: equisolid 2R·sin(θ/2) (most real fisheye lenses) and orthographic R·sin θ (a hemisphere seen from far away).

All of them start with slope R at f (g(θ) ≈ θ for small θ): **the middle of the picture is the same for every k**, only the edges bend. One slider k blends straight into curved continuously, which a drawer can treat as a "curvature" dial. R is still set by the FoV: R = canvasUnit / g(FoV/2), which gives Gridz's R = canvasUnit / tan(FoV/2) at k = 1.

## What the camera keeps doing

Nothing in the rotation changes, so the grid stays dynamic. In `curved-math.js` the box's three axes start as r = (sin ry, 0, cos ry), l = (−cos ry, 0, sin ry), t = up; the camera tilts up by rx and rolls by rz; each axis is then flattened with g. At k = 1 and rx = 0 this gives exactly Gridz's lVP, rVP (checked against `gridz-math.js`), and tVP at R·cot(rx) above f for any rx.

This is a real camera: with rx ≠ 0 the horizon (lVP–rVP) moves off f, by R·tan(rx) at k = 1. Gridz used to keep it through f (the artist model, [legacy 04](legacy/04-inverse-problems-artist-model.md)); a curved grid has no sensible version of that shortcut, because the bending is centred on f. Since the camera model ([07](07-camera-model.md)) Gridz does the same.

## Five and six VPs

Step 3: [10](geogebra/10-vp-and-anti-vp.ggb).

With k < 1 the anti-VPs can come onto the page. Three box axes × two ends = up to **six VPs**. Equidistant, FoV 180° on a square canvas, looking straight down one box axis (rx = 0, ry = 0): that axis's VP is at f, the four side ends sit on the 90° ring, the last one is behind you (θ = 180°, on the outer edge of the disc). That is the classic **five-point** fisheye grid. Turn the box (ry = 45°) and both horizontal anti-VPs come in: [six-point](interactive/curved-grid.html?k=0&fov=180&rx=0&ry=45&w=1000&h=1000&fx=500&fy=500).

## Drawing it by hand

Steps 4 and 5: [11](geogebra/11-stereographic-compass.ggb) (one family), [12](geogebra/12-stereographic-grid.ggb) (the full grid, rotatable).

The 02 rules have curved twins:

- **Linear**: two directions **90°** apart multiply to R² (the 90° FoV delimiter, model 06).
- **Stereographic**: a direction and its **opposite** multiply to (2R)², on opposite sides of f: $2R\tan\tfrac{\theta}{2}\cdot 2R\tan\tfrac{180°-\theta}{2} = 4R^2$. Same inversion as model 06 on a circle twice as big. Put a VP, get its anti-VP by inversion in the 2R circle and a half turn.
- **Equidistant**: a direction and its opposite **add** to πR.

Stereographic is the one to draw with a compass. It is the projection of the sphere from the point behind the eye, which sends every circle on the sphere to a circle on the page; a great circle goes to a circle that:

1. passes through its VP and anti-VP (both ends of the line), and
2. crosses the 2R ring at two **diametrically opposite** points (the great circle meets the 90° circle at two opposite directions).

So a family is the pencil of circles through two points VP and anti-VP: their centres lie on the perpendicular bisector of VP–anti-VP. Pick any centre on it, draw the circle through the VP: one grid line. Turn on "compass centres" in the page to see them line up. (f's power with respect to each circle is −(2R)², checked in the tests.) Lines through f stay straight.

The equidistant grid has no such shortcut. Inside the 90° ring (the front half of the sphere) its lines stay within 0.02 R of a circle through three of their points, invisible in a sketch; towards the rim (behind you) they drift off (0.16 R out to 120°, about R out to 150°). Drawing the front of an equidistant grid with circles is the usual hand approximation.

## Kim Jung Gi's look

He drew by eye, and to our knowledge left no construction to match. What the page can show is which ingredients give that feeling:

- **Wide FoV** (120°–170°) with **k between ½ and 0.8**: the centre stays almost linear, edges bow. Pure fisheye (k = 0) reads as a lens effect; k = 1 at 140° stretches instead of bending.
- **Horizon** straight only when it passes through f (rx = 0); tilt the camera and it bends into an arc, the "planet" curve of his street scenes.
- **Verticals** bow outwards away from the centre, meeting at tVP and t′ (the up and down ends).
- Moving **f** off the canvas centre (drag f) keeps the bending centred on f: the "look" is placed where the eye is, not where the page centre is.

## Porting to Gridz

Done in the UXP plugin (2026-12-03, `feature/uxp-curvature`): `core/curves.js`, `com.guillaumekuc.gridz-uxp/host/curvedGrid.js`, the Curvature field; details in its `MIGRATION_NOTES.md`. CEP stays straight. Gridz already uses the real camera ([07](07-camera-model.md)), so the horizon moves off f with rx as here. What changed, as first planned:

- **Rays become sampled curves.** One family = a pencil of planes around the axis a, each giving the half great circle cos t·a + sin t·m (t from 0 to 180°), flattened with g. The planes are the straight grid's ([03](03-rays-and-clipping.md#spacing-equal-turns-in-space)): equal angles around a, counted from the plane through a second axis, so the lines joining two VPs are always drawn. (`family()` on the interactive page spaces them the same way, from an arbitrary start.)
- **Photoshop paths**: stereographic lines are exact circles, so 4 Bézier arcs each (or ellipse subpaths); other k need a Bézier fit of the samples (a few per half circle).
- **Clipping**: break the curve where kθ reaches 90° (k > ½) or at the sphere's edge (θ = 180°), then clip to the canvas as today. Which planes reach the canvas is found by walking each half circle from the VP to the anti-VP, both included (a VP near the canvas edge has only a short stretch on that side), up to the rim, and through its point nearest f when the steps around it are off the canvas (a wide view).
- **Grab inverts g**: page distance r → θ = atan(k·r/R)/k (`unproject()`), φ from the angle around f, then rx, ry from the direction as in 04. Perspective match does not carry over (lines are no longer straight).
- **Panel**: one extra value k (or a "curvature" slider 0–100 % = 1 − k), FoV allowed above 180° when k ≤ ½.
