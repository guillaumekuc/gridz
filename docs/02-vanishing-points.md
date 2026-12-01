# 02 · Vanishing points

From the panel values (f, FoV, rx, ry, rz) to the four vanishing points. Code: `calculatePointCoordinates()`, `hostScript.jsx:621`. Try it: [grid explorer](interactive/grid-explorer.html). GeoGebra: [02-vanishing-pair](geogebra/02-vanishing-pair.ggb), [03-four-vps](geogebra/03-four-vps.ggb), [06-fov-circle-by-hand](geogebra/06-fov-circle-by-hand.ggb), [07-fov-circle-by-hand-3vp](geogebra/07-fov-circle-by-hand-3vp.ggb).

## Camera model

The camera is fixed: f is its principal point (where the line of sight meets the picture), R its focal distance in pixels ($R = \text{canvasUnit}/\tan(\text{FoV}/2)$). rx, ry, rz turn the **scene's three axes** in front of it: ry about the vertical, then rx about the camera's horizontal axis, and rz turns the image about f. Code: `vanishingPoints()`, `core/geometry.js`.

In the camera frame (x right, y down, z forward), the three axes are

$$\mathbf a_l = (-\cos r_y,\ \sin r_y \sin r_x,\ \sin r_y \cos r_x) \quad \mathbf a_t = (0,\ -\cos r_x,\ \sin r_x) \quad \mathbf a_r = (\sin r_y,\ \cos r_y \sin r_x,\ \cos r_y \cos r_x)$$

and each vanishes at $f + R\,(a_x/a_z,\ a_y/a_z)$, turned by rz about f. A direction with $a_z = 0$ is parallel to the picture: its VP is at infinity, kept as a direction.

## Where the points land (rz = 0)

| VP | position from f | at f when | at infinity when |
|---|---|---|---|
| rVP | $\left(\dfrac{R\tan r_y}{\cos r_x},\ R\tan r_x\right)$ | $r_y = 0$, $r_x = 0$ | $r_y = \pm 90°$ or $r_x = \pm 90°$ |
| lVP | $\left(\dfrac{-R}{\tan r_y \cos r_x},\ R\tan r_x\right)$ | $r_y = \pm 90°$, $r_x = 0$ | $r_y = 0, \pm180°$ or $r_x = \pm 90°$ |
| tVP | $\left(0,\ \dfrac{-R}{\tan r_x}\right)$ | $r_x = \pm 90°$ | $r_x = 0, \pm180°$ |

So rx does three things at once, as tilting a real camera does: the **horizon** (lVP–rVP) leaves f by $R\tan r_x$, tVP goes to the other side at $R/\tan r_x$, and the side points spread by $1/\cos r_x$. At rx = 0 the horizon goes through f and the verticals are parallel (a level camera). rx and rx + 180° (likewise ry) give the same grid.

**f is the orthocentre** of the three VPs (where the triangle's altitudes meet), and every pair seen from f satisfies

$$(V_i - f)\cdot(V_j - f) = -R^2$$

That is what lets Perspective match find f and R from the three points ([04](04-inverse-problems.md)). Why f is the orthocentre, with worked examples and what changed from the artist model: [07](07-camera-model.md); the old version of this doc: [legacy/02](legacy/02-vanishing-points-artist-model.md).

## Why tan: the station-point construction

Fold the eye down into the picture plane: put **E** at distance R from f, perpendicular to the horizon. A 3D direction turned by angle $r_y$ away from the line of sight vanishes where a line from E at angle $r_y$ meets the horizon: at distance $R\tan r_y$ from f. The perpendicular horizontal direction is at $r_y - 90°$: $R\tan(r_y-90°)$, on the other side. The angle lVP–E–rVP is 90°: two horizontal directions at right angles in 3D. This is the classic two-point perspective construction; the explorer draws it (orange, "show construction"). E′ does the same for the vertical pair.

$d_l d_r = -R^2$ is then the altitude theorem in the right triangle lVP–E–rVP: the altitude from the right angle (length R) is the geometric mean of the two segments it cuts.

This construction is the level case (rx = 0): the horizon through f. With rx, E stands at $R/\cos r_x$ from the horizon's nearest point (the horizon is $R\tan r_x$ away from f), and the same set square works along it.

## Drawing by hand: the 90° FoV delimiter

The method from the [Gridz retrospective](https://guillaumekuc.github.io/blog/gridz-retrospective/), for someone drawing. Draw the Center of Vision f and a circle of radius R around it (the **90° FoV delimiter**; its points are the 45° landmarks, where a VP sits when the box is turned 45°). Put VP1 anywhere. Its partner VP2 is on the line through f, on the other side, at the inverse distance: VP1 at k radii from f puts VP2 at 1/k radii ($d_l d_r = -R^2$ in radius units). [06-fov-circle-by-hand](geogebra/06-fov-circle-by-hand.ggb) keeps the horizon horizontal (VP1 slides along it, so only the distances change), writes k and 1/k on their segments (and in the info box, with the object rotation and R as a fraction of the canvas width C: R = C / (2 tan(FoV/2)), 0.5 C at 90°; C and R are drawn on the model) and has a handle (hidden with a checkbox) to draw the vanishing lines from both VPs to any point. Two ruler constructions:

- **Set square at the eye.** The folded eye E is on the circle, at right angles to the horizon from f. One edge of a set square through E and VP1, the other edge meets the horizon at VP2. The angle f–E–VP1 is the box's turn.
- **Compass (inversion in the circle, then a half turn).** From the inner one of VP1 and its inverse VP1′, the perpendicular to the horizon meets the circle at T; the tangent at T meets the horizon at the outer one ($|fP|\,|fP'| = R^2$). Swing VP1′ around f to the other side: VP2.

**Full version: tilt and the vertical pair** (the earlier artist model, where the horizon stayed on f whatever rx; Gridz now uses the camera model above). [07-fov-circle-by-hand-3vp](geogebra/07-fov-circle-by-hand-3vp.ggb) starts untilted (VP1–VP2 horizontal, rz = 0) with VP3 far off the page (rx = 80°) and lets VP1 move anywhere: the horizon through f follows it, so the view tilts (rz). The vertical axis is the perpendicular to the horizon at f; VP3 sits on it at m radii from f, and its pair VP4 on the other side at 1/m (same inverse rule, $d_t d_b = -R^2$). VP4 is the one to drag, since VP3 is usually far away; dragging VP1 turns the axis with the tilt but keeps both distances from f. VP4 has no vanishing line; the handle draws them from VP1, VP2 and VP3. The info box gives the three rotations: rx = atan(m), ry = atan(k), rz = the tilt.

FoV only sets the circle's size: R = canvasUnit / tan(FoV/2), so at 90° the circle touches the canvas sides.

## Points at infinity

The host draws parallel lines instead of a fan when a VP is at infinity, along the direction the core gives it (`rayStrategies()`, `Host/gridz.jsx`). At rx = 0 these are horizontal (lVP, rVP: along rz) or vertical (tVP); at rx = ±90° (looking straight down or up) lVP and rVP are both at infinity, at any angle.

A direction within `ANGLE_EPSILON` (0.01°) of the picture plane counts as at infinity. **Fixed (was a quirk):** they used to compare radians with `==`, so after a Grab (raw radians from `atan`) 89.9999° slipped past and gave a VP ~10¹⁵ px away. Grab now also rounds the degrees it sends to the panel for every VP (it used to skip lVP and tVP).

When $d$ is ±∞ and a coordinate multiplies it by 0 (e.g. $\sin 0$), JavaScript gives NaN; the code then falls back to f's coordinate (`if (isNaN(...)) lVP.x.px = f.x.px`). In the core the VP is ±Infinity otherwise. In the Gridz path it is stored as a direction, not a point (projective geometry: a point at infinity *is* a direction): a one-point subpath at f whose bezier handle (`rightDirection`) points along the vanishing direction. A ±Infinity path point froze Photoshop when stroked (Enter with a painting tool loops forever in the brush tip) and turned NaN when Photoshop moved the path. Paths from older versions (±Infinity anchors) still read.

## One-point and two-point as special cases

- **One-point**: $r_x = 0$, $r_y = 0$ → rVP at f, lVP and tVP at infinity: a fan from f plus horizontal and vertical parallels.
- **Two-point**: $r_x = 0$ (tVP at infinity, verticals parallel), any $r_y$; or $r_x = \pm90°$ (top-down view: tVP at f, lVP and rVP at infinity).
- **Three-point**: any other rx, e.g. $r_y = 35°$, $r_x = 20°$: the horizon $R\tan 20°$ below f, tVP far above.
