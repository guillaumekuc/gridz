# 04 · Inverse problems (legacy: artist model)

> **Legacy: not what Gridz computes anymore.** This is the *artist model* Gridz used until 2026-11-30: lVP and rVP on one line through f, tVP and bVP on the perpendicular through f, each pair $d_1 d_2 = -R^2$. Since the camera model (`feature/camera-model`, merged `57b993f`), f is the camera's principal point and the **orthocentre** of the three VPs, and rx tilts the scene, so the horizon leaves f by $R\tan r_x$. Why it changed: the artist model put f on the horizon (the foot of the altitude from tVP), so a pitched photo read back with the wrong center of vision and a narrower FoV than its lens, and rx did not move the horizon as tilting a real camera does. Current maths: [07 · Camera model](../07-camera-model.md), [02](../02-vanishing-points.md), [04](../04-inverse-problems.md). Kept for the history and the hand-drawing constructions.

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

`grabInit()` copies the five anchor points into a `grab [Gridz]` path and switches to the pen tool. On exit, `grab()` compares old and new anchors: exactly one may have moved ("Grab one point at a time"). FoV, and so R, stay fixed. Try it: [grid explorer](../interactive/grid-explorer.html), drag any VP. GeoGebra: [04-grab](../geogebra/04-grab.ggb).

- **f moved**: new f, nothing else changes; the whole grid translates.
- **lVP or rVP moved**: rotate the new point back by the current rz, giving $(x', y')$. Signed distance $d = \mathrm{sign}(x')\sqrt{x'^2 + y'^2}$. The point now sits off the old axis by angle $\Delta = \arcsin(y'/d)$, so $r_z \leftarrow r_z + \Delta$ (wrapped to ±180°). Then
  $$r_y = \arctan(d/R) \;(\text{rVP}) \qquad r_y = \arctan(d/R) + 90° \;(\text{lVP})$$
  rx is untouched.
- **tVP or bVP moved**: same with the vertical axis: $d = \mathrm{sign}(y')\sqrt{x'^2 + y'^2}$, $\Delta = \pm\mathrm{sign}(x')\arccos(y'/d)$ (sign flipped by the side of f, since `acos` only returns 0…180°), $r_x = \arctan(d/R)$ (+90° for tVP).

Because R is fixed and $d_l d_r = -R^2$, **the partner VP jumps**: drag lVP closer to f and rVP flies out. That is the model's constraint at work, not a bug. Users who want to move two VPs freely are asking to change FoV, which only perspective match does.

`arctan` returns (−90°, 90°), so rx from bVP lands in (−90°, 90°) and from tVP in (0°, 180°). Both describe the same grid (period 180°); `nearestHalfTurn()` picks the one closest to the previous value (within ±180°), so the panel number does not jump. **Fixed (was a quirk):** it used to jump by 180°.

## Perspective match

The user draws paths named `lVP [Gridz]`, `rVP [Gridz]`, `tVP [Gridz]`. `checkValid()` accepts one subpath with one point (the VP itself) or two subpaths of two points (two guide lines). All three must be valid. Try it: [perspective match](../interactive/perspective-match.html). GeoGebra: [05-perspective-match](../geogebra/05-perspective-match.ggb).

Steps:

1. **VPs from guides**, `twoLinesCrossPoint()`: lines in slope/offset form $y = m x + b$, crossing at $x = \frac{b_2 - b_1}{m_1 - m_2}$. Vertical guides are special-cased; parallel guides return no point.
2. **Horizon** = line lVP–rVP, slope $m$. $r_z = \arctan m$, plus or minus 180° when rVP is left of f, so rz covers the full turn.
3. **f** = foot of the perpendicular from tVP to the horizon: intersection of the horizon with the line through tVP of slope $\tan(\arctan m + 90°)$. f must lie between lVP and rVP (bounding-box test), else both VPs are on the same side and cannot be a left/right pair: "Unable to match user perspective guides".
4. **R and FoV**: rotate back, then $R = \sqrt{|d_l\,d_r|}$ (the relation from [02](02-vanishing-points-artist-model.md#distances), solved for R), $\text{FoV} = 2\arctan(\text{canvasUnit}/R)$.
5. **Angles**: $r_y = \arctan(d_l/R) + 90°$, $r_x = \arctan(d_t/R) + 90°$.

Geometrically, step 4 is Thales: the circle on diameter [lVP, rVP] meets the perpendicular through f at the folded eye E, and $|fE| = R$.

**Two vanishing points** (`matchTwoPoints`): lVP and rVP give the horizon and one equation for two unknowns (where f is on it, and R). Gridz assumes a level camera ($r_x = 0$, verticals parallel) and takes f = the horizon point nearest the panel's center of vision (canvas centre by default): $f = l + t\,(r - l)$, $t = \frac{(g - l)\cdot(r - l)}{|r - l|^2}$, refused unless $0 < t < 1$. Then steps 4 and 5 as above.

**One vanishing point** (`matchOnePoint`): one-point perspective, the VP is f ($r_y = 90°$, the left family converges there, the others stay parallel); FoV and $r_z$ come from the panel.

**Guides**: the panel's Guides button seeds two lines per VP in one path `guides NVP [Gridz]` (N = 1, 2, 3; guide pairs first, left, top, right), from the current grid; a VP at infinity or beyond 6 canvas diagonals gets a default turn ($r_y = 45°$, $r_x = 30°$). Live re-reads them every 400 ms and re-solves when a point moved; Match then replaces the history since Live started with one step, unless a non-path tool was picked meanwhile (Live turns off).

## Fetch from path

`fetchFromPath()` re-derives everything from an existing `Gridz` path (five anchors), so the panel can sync to a document saved earlier. Same steps as perspective match, with f read directly:

- rz from the lVP–rVP slope (quadrant fixed by rVP's side, as above)
- $R = \sqrt{|d_l d_r|}$, falling back to $\sqrt{|d_t d_b|}$ when the horizontal pair has a VP at infinity (product 0·∞ → NaN), then to canvasUnit
- $r_y = \arctan(d_l/R) + 90°$, falling back to $\arctan(d_r/R)$; $r_x = \arctan(d_b/R)$, falling back to $\arctan(d_t/R) + 90°$

## Gridz camera vs a real camera

In a real pinhole photo with three finite VPs (three mutually perpendicular directions), the principal point (image of the line of sight) is the **orthocentre** of the VP triangle, and

$$\vec{PV_i} \cdot \vec{PV_j} = -R^2 \quad \text{for every pair } i \ne j$$

Gridz puts lVP, rVP on one line through f and tVP on the perpendicular through f. Then f is the foot of the altitude from tVP, and it is the orthocentre only if one VP is at f or at infinity. So:

- **The grid is valid.** Any acute triangle of VPs is a real three-point perspective, and Gridz draws its fans exactly through the VPs. Perspective match therefore fits a photo perfectly: the three VPs land on the guides.
- **The reported camera is not the real one.** For a pitched camera with principal point P off the horizon, Gridz finds $f$ = foot F of the altitude and $R_{Gridz} = \sqrt{|FL|\cdot|FR|} = \sqrt{R^2 + |PF|^2} > R$. FoV reads narrower than the lens, and f is on the horizon instead of at the image centre.

For two-point grids (one VP at infinity or at f) the two coincide. For a v2 that exports camera data (3D apps, Krita's assistants, a standalone tool), a true camera model is the fix: yaw/pitch/roll and focal length → rotation matrix → VPs as projections of the three axes, principal point fixed at the canvas centre (or f). The current behaviour can be kept as an "artist mode" since it lets f and the horizon move freely.
