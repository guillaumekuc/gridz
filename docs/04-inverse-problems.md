# 04 · Inverse problems

Three features run the model backwards, from points on the canvas to f, FoV, rx, ry, rz:

| feature | input | code |
|---|---|---|
| Grab | one VP (or f) moved with the pen tool | `grab()`, `hostScript.jsx:1784` |
| Perspective match | three user paths (guide-line pairs or points) | `perspectiveMatch()`, `:1129` |
| Fetch from path | an existing `Gridz` path item | `fetchFromPath()`, `:365` |

All three use the same step: **rotate back by −rz around f** (the `$` variables, e.g. `l$VP`):

$$x' = \cos(-r_z)(x - f_x) - \sin(-r_z)(y - f_y) \qquad y' = \sin(-r_z)(x - f_x) + \cos(-r_z)(y - f_y)$$

After it, the horizon axis is the x′ axis and the vertical axis the y′ axis; distances can be read directly: $d_l = x'_l$, $d_r = x'_r$, $d_t = y'_t$, $d_b = y'_b$.

## Grab

`grabInit()` copies the five anchor points into a `grab [Gridz]` path and switches to the pen tool. On exit, `grab()` compares old and new anchors: exactly one may have moved ("Grab one point at a time"). FoV, and so R, stay fixed. Try it: [grid explorer](interactive/grid-explorer.html), drag any VP. GeoGebra: [04-grab](geogebra/04-grab.ggb).

- **f moved**: new f, nothing else changes; the whole grid translates.
- **lVP or rVP moved**: rx stays, so the point must stay on the horizon, $h = R\tan r_x$ from f. Rotate the new point back by the current rz, giving $(x', y')$ at distance $L$ from f. Its place along the horizon is $a = \mathrm{sign}(x')\sqrt{L^2 - h^2}$ (0 when the point is nearer than the horizon), and $r_z$ turns by the angle between $(x', y')$ and $(a, h)$. Then
  $$r_y = \arctan(a\cos r_x/R) \;(\text{rVP}) \qquad r_y = \arctan(a\cos r_x/R) + 90° \;(\text{lVP})$$
- **tVP moved**: $d = \mathrm{sign}(y')\sqrt{x'^2 + y'^2}$, $\Delta = \pm\mathrm{sign}(x')\arccos(y'/d)$ (sign flipped by the side of f, since `acos` only returns 0…180°), $r_x = \arctan(d/R) + 90°$. The horizon moves with it.

Because R is fixed and $(V_l - f)\cdot(V_r - f) = -R^2$, **the partner VP jumps**: drag lVP closer to f and rVP flies out. That is the model's constraint at work, not a bug. Users who want to move two VPs freely are asking to change FoV, which only perspective match does.

`arctan` returns (−90°, 90°), so rx from bVP lands in (−90°, 90°) and from tVP in (0°, 180°). Both describe the same grid (period 180°); `nearestHalfTurn()` picks the one closest to the previous value (within ±180°), so the panel number does not jump. **Fixed (was a quirk):** it used to jump by 180°.

## Perspective match

The user drags guide lines, two per VP, in one path `guides NVP [Gridz]` (VP 1, VP 2, VP 3 = the left, right and top families); each pair's crossing is its VP. Try it: [perspective match](interactive/perspective-match.html). GeoGebra: [05-perspective-match](geogebra/05-perspective-match.ggb).

Steps (camera model, `core/solve.js`):

1. **VPs from guides**, `linesCrossing()`: lines in slope/offset form $y = m x + b$, crossing at $x = \frac{b_2 - b_1}{m_1 - m_2}$. Vertical guides are special-cased; parallel guides return no point.
2. **f = orthocentre** of lVP, tVP, rVP (`matchCenterOfVision`): the point where $(f - t)\cdot(r - l) = 0$ and $(f - l)\cdot(r - t) = 0$. A real camera only gives acute triangles (f inside it): an obtuse or right one is refused ("cannot come from one camera").
3. **R** from any pair: $R^2 = -(V_i - f)\cdot(V_j - f)$; $\text{FoV} = 2\arctan(\text{canvasUnit}/R)$.
4. **Angles** (`cameraFromGrid`): rz along the horizon lVP–rVP (plus or minus 180° when rVP is left of f), then, rotated back: $r_x$ from tVP ($r_x = \arctan(t'_y/R) + 90°$) or from the horizon height ($\arctan(h/R)$) when that is farther (more precise in whole pixels), and $r_y$ from the farther side point, $\arctan(x'\cos r_x / R)$ (+90° for lVP).

No assumption is made with three VPs: cropping does not move f (it is found from the VPs, not the frame).

**Two vanishing points** (`matchTwoPoints`): lVP and rVP leave f unknown. f is the panel's center of vision (canvas centre by default), as fSpy and Blender's matchers do; it must see the two points at 90° or more (inside the circle on diameter [lVP, rVP]), else it is refused. Then $R^2 = -(l - f)\cdot(r - f)$, rz along the horizon, $r_x = \arctan(h/R)$ from the horizon's height $h$ above or below f (the tilt), and $r_y$ as above: tVP follows.

**One vanishing point** (`matchOnePoint`): the camera stays (f, FoV and rz from the panel); the point is lVP: its height off f gives $r_x = \arctan(y'/R)$, its place along the horizon $r_y = \arctan(x'\cos r_x/R) + 90°$. On f it is a one-point view ($r_x = 0$, $r_y = 90°$).

**Guides**: opening Persp. Match shows them, seeded from the current grid (a VP at infinity or beyond 6 canvas diagonals gets a default view: $r_y = 45°$, $r_x = 30°$ for 3 VPs, 0 for 2); changing the count keeps the pairs already there. The panel polls them every 400 ms and re-solves into a separate preview when a point moved: pixels in a locked layer `preview [Gridz] grid` (UXP with the Imaging API, Krita), else a `preview [Gridz]` path. The live grid stays hidden while the tab is open: only the guides or the preview show (in Krita both, the guides on top). Center of vision: the orthocentre with 3 VPs (the only choice: three points already fix it), else the canvas midpoint or manual, a one-point sub path after the guide pairs in the same path, dragged like them. Match replaces the history since the tab opened with one step, unless a non-path tool was picked meanwhile.

## Fetch from path

`fetchFromPath()` re-derives everything from an existing `Gridz` path (four handles: f, lVP, tVP, rVP), so the panel can sync to a document saved earlier: `cameraFromGrid()`, step 4 above with f read directly. R comes from the nearest usable pair of finite VPs (whole-pixel rounding hurts a far pair most), else from the previous FoV (two VPs at infinity). A VP at infinity is read as its direction. rz keeps the orientation nearest the previous one; with tVP on f (rx ±90°, horizon at infinity) the previous rz stays.

## Gridz camera vs a real camera

Gridz used to put lVP, rVP on one line through f and tVP on the perpendicular through f (the "artist" model): f was the foot of the altitude from tVP, not the orthocentre, so a pitched photo read with a narrower FoV ($\sqrt{R^2 + |PF|^2}$) and f on the horizon. Since the camera model (2026-11-30, branch `feature/camera-model`), f is the principal point and the orthocentre, rx tilts the scene in front of it, and the reported FoV and f are the lens's own. The grid drawn for a photo is the same as before (it goes through the same three VPs); what changed is the camera read from it and what rx does in the panel. Worked examples: [07 · Camera model](07-camera-model.md); the old version of this doc: [legacy/04](legacy/04-inverse-problems-artist-model.md).
