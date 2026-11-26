# 02 · Vanishing points

From the panel values (f, FoV, rx, ry, rz) to the four vanishing points. Code: `calculatePointCoordinates()`, `hostScript.jsx:621`. Try it: [grid explorer](interactive/grid-explorer.html).

## Two axes through f

The focus point f is where both screen axes cross. Unit vectors (y down):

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

## Points at infinity

`construct()` (`hostScript.jsx:538–566`) swaps the fan for parallel lines when a VP is at infinity:

| family | parallels when | line angle |
|---|---|---|
| lVP | $r_y \in \{0, \pm180°\}$ | $r_z$ |
| rVP | $r_y = \pm 90°$ | $r_z$ |
| tVP | $r_x \in \{0, \pm180°\}$ | $r_z + 90°$ |
| bVP | $r_x = \pm 90°$ | $r_z + 90°$ |

**Quirk:** these tests compare radians with `==` (`r.y.rad == Math.PI/2`). Panel input is integer degrees converted exactly, so it works there. After a Grab, `construct()` runs on the raw radians from `atan`, so 89.9999° slips past the test and gives a VP ~10¹⁵ px away, drawn as a fan of nearly parallel lines. Visually close, numerically fragile. Grab also sends unrounded degrees to the panel for lVP and tVP (`hostScript.jsx:1889`, `:1936`) but rounded ones for rVP and bVP. A tolerance in the test would fix both.

When $d$ is ±∞ and a coordinate multiplies it by 0 (e.g. $\sin 0$), JavaScript gives NaN; the code then falls back to f's coordinate (`if (isNaN(...)) lVP.x.px = f.x.px`). The VP path point is stored at ±Infinity otherwise.

## One-point and two-point as special cases

- **One-point**: $r_y = 0$, $r_x = 90°$ → rVP and tVP at f, lVP and bVP at infinity: a fan from f plus horizontal and vertical parallels (depending on the VP cycle shown).
- **Two-point**: $r_x = 90°$ (tVP at f, bVP at infinity) or $r_x = 0$ (tVP at infinity, verticals parallel), any $r_y$.
- **Three-point**: both pairs finite, e.g. $r_y = 35°$, $r_x = 60°$.
