# 02 · Vanishing points (legacy: artist model)

> **Legacy: not what Gridz computes anymore.** This is the *artist model* Gridz used until 2026-11-30: lVP and rVP on one line through f, tVP and bVP on the perpendicular through f, each pair $d_1 d_2 = -R^2$. Since the camera model (`feature/camera-model`, merged `57b993f`), f is the camera's principal point and the **orthocentre** of the three VPs, and rx tilts the scene, so the horizon leaves f by $R\tan r_x$. Why it changed: the artist model put f on the horizon (the foot of the altitude from tVP), so a pitched photo read back with the wrong center of vision and a narrower FoV than its lens, and rx did not move the horizon as tilting a real camera does. Current maths: [07 · Camera model](../07-camera-model.md), [02](../02-vanishing-points.md), [04](../04-inverse-problems.md). Kept for the history and the hand-drawing constructions.

From the panel values (f, FoV, rx, ry, rz) to the four vanishing points. Code: `calculatePointCoordinates()`, `hostScript.jsx:621`. Try it: [grid explorer](../interactive/grid-explorer.html). GeoGebra: [02-vanishing-pair](../geogebra/02-vanishing-pair.ggb), [03-four-vps](../geogebra/03-four-vps.ggb), [06-fov-circle-by-hand](../geogebra/06-fov-circle-by-hand.ggb), [07-fov-circle-by-hand-3vp](../geogebra/07-fov-circle-by-hand-3vp.ggb).

## Two axes through f

The center of vision f is where both screen axes cross. Unit vectors (y down):

- horizon axis, angle rz: $\mathbf u = (\cos r_z, \sin r_z)$, holds **lVP** and **rVP**
- vertical axis: $\mathbf v = (-\sin r_z, \cos r_z)$, holds **tVP** and **bVP**

Each VP is $f$ plus a signed distance $d$ (in units of R) along its axis:

$$\text{lVP}, \text{rVP} = f + d\,R\,\mathbf u \qquad \text{tVP}, \text{bVP} = f + d\,R\,\mathbf v$$

## Distances

| VP | $d$ (radius units) | at f when | at infinity when |
|---|---|---|---|
| rVP | $\tan r_y$ | $r_y = 0$ | $r_y = \pm 90°$ |
| lVP | $\tan(r_y - 90°) = -\cot r_y$ | $r_y = \pm 90°$ | $r_y = 0, \pm180°$ |
| bVP | $\tan r_x$ | $r_x = 0$ | $r_x = \pm 90°$ |
| tVP | $\tan(r_x - 90°) = -\cot r_x$ | $r_x = \pm 90°$ | $r_x = 0, \pm180°$ |

Since $\tan r \cdot (-\cot r) = -1$:

$$d_l\,d_r = -R^2 \qquad d_t\,d_b = -R^2$$

The two VPs of a pair are always on opposite sides of f, and their distances multiply to R².

`tan` has period 180°, so rx and rx + 180° (likewise ry) give the same grid. With rx > 90° the "top" VP lies below f.

## Why tan: the station-point construction

Fold the eye down into the picture plane: put **E** at distance R from f, perpendicular to the horizon. A 3D direction turned by angle $r_y$ away from the line of sight vanishes where a line from E at angle $r_y$ meets the horizon: at distance $R\tan r_y$ from f. The perpendicular horizontal direction is at $r_y - 90°$: $R\tan(r_y-90°)$, on the other side. The angle lVP–E–rVP is 90°: two horizontal directions at right angles in 3D. This is the classic two-point perspective construction; the explorer draws it (orange, "show construction"). E′ does the same for the vertical pair.

$d_l d_r = -R^2$ is then the altitude theorem in the right triangle lVP–E–rVP: the altitude from the right angle (length R) is the geometric mean of the two segments it cuts.

So rz rolls the camera, ry turns the horizontal pair, rx turns the vertical pair. Each pair is a two-point perspective of its own; FoV scales both.

## Drawing by hand: the 90° FoV delimiter

The method from the [Gridz retrospective](https://guillaumekuc.github.io/blog/gridz-retrospective/), for someone drawing. Draw the Center of Vision f and a circle of radius R around it (the **90° FoV delimiter**; its points are the 45° landmarks, where a VP sits when the box is turned 45°). Put VP1 anywhere. Its partner VP2 is on the line through f, on the other side, at the inverse distance: VP1 at k radii from f puts VP2 at 1/k radii ($d_l d_r = -R^2$ in radius units). [06-fov-circle-by-hand](../geogebra/06-fov-circle-by-hand.ggb) keeps the horizon horizontal (VP1 slides along it, so only the distances change), writes k and 1/k on their segments (and in the info box, with the object rotation and R as a fraction of the canvas width C: R = C / (2 tan(FoV/2)), 0.5 C at 90°; C and R are drawn on the model) and has a handle (hidden with a checkbox) to draw the vanishing lines from both VPs to any point. Two ruler constructions:

- **Set square at the eye.** The folded eye E is on the circle, at right angles to the horizon from f. One edge of a set square through E and VP1, the other edge meets the horizon at VP2. The angle f–E–VP1 is the box's turn.
- **Compass (inversion in the circle, then a half turn).** From the inner one of VP1 and its inverse VP1′, the perpendicular to the horizon meets the circle at T; the tangent at T meets the horizon at the outer one ($|fP|\,|fP'| = R^2$). Swing VP1′ around f to the other side: VP2.

**Full version: tilt and the vertical pair.** [07-fov-circle-by-hand-3vp](../geogebra/07-fov-circle-by-hand-3vp.ggb) starts untilted (VP1–VP2 horizontal, rz = 0) with VP3 far off the page (rx = 80°) and lets VP1 move anywhere: the horizon through f follows it, so the view tilts (rz). The vertical axis is the perpendicular to the horizon at f; VP3 sits on it at m radii from f, and its pair VP4 on the other side at 1/m (same inverse rule, $d_t d_b = -R^2$). VP4 is the one to drag, since VP3 is usually far away; dragging VP1 turns the axis with the tilt but keeps both distances from f. VP4 has no vanishing line; the handle draws them from VP1, VP2 and VP3. The info box gives the three rotations: rx = atan(m), ry = atan(k), rz = the tilt.

FoV only sets the circle's size: R = canvasUnit / tan(FoV/2), so at 90° the circle touches the canvas sides.

## Points at infinity

`construct()` (`hostScript.jsx:538–566`) swaps the fan for parallel lines when a VP is at infinity:

| family | parallels when | line angle |
|---|---|---|
| lVP | $r_y \in \{0, \pm180°\}$ | $r_z$ |
| rVP | $r_y = \pm 90°$ | $r_z$ |
| tVP | $r_x \in \{0, \pm180°\}$ | $r_z + 90°$ |
| bVP | $r_x = \pm 90°$ | $r_z + 90°$ |

These tests use `isAngle(a, target)`: equal within `ANGLE_EPSILON` (0.01°). **Fixed (was a quirk):** they used to compare radians with `==`, so after a Grab (raw radians from `atan`) 89.9999° slipped past and gave a VP ~10¹⁵ px away. Grab now also rounds the degrees it sends to the panel for every VP (it used to skip lVP and tVP).

When $d$ is ±∞ and a coordinate multiplies it by 0 (e.g. $\sin 0$), JavaScript gives NaN; the code then falls back to f's coordinate (`if (isNaN(...)) lVP.x.px = f.x.px`). In the core the VP is ±Infinity otherwise. In the Gridz path it is stored as a direction, not a point (projective geometry: a point at infinity *is* a direction): a one-point subpath at f whose bezier handle (`rightDirection`) points along the vanishing direction. A ±Infinity path point froze Photoshop when stroked (Enter with a painting tool loops forever in the brush tip) and turned NaN when Photoshop moved the path. Paths from older versions (±Infinity anchors) still read.

## One-point and two-point as special cases

- **One-point**: $r_y = 0$, $r_x = 90°$ → rVP and tVP at f, lVP and bVP at infinity: a fan from f plus horizontal parallels.
- **Two-point**: $r_x = 90°$ (tVP at f, bVP at infinity) or $r_x = 0$ (tVP at infinity, verticals parallel), any $r_y$.
- **Three-point**: both pairs finite, e.g. $r_y = 35°$, $r_x = 60°$.
