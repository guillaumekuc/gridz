# 07 · Camera model

How the calculations changed when Gridz moved from the artist model to the camera model (2026-11-30, `feature/camera-model`, merged `57b993f`), with worked examples. Code: `core/geometry.js` (`vanishingPoints`, `cameraFromGrid`), `core/solve.js` (`orthocentre`, `matchCamera`, `matchTwoPoints`, `matchOnePoint`, `grab`). Details per feature stay in [02](02-vanishing-points.md) and [04](04-inverse-problems.md); the old maths are in [legacy](legacy/).

Notation: px, y down, f the center of vision, R the focal distance in px ($R = \text{canvasUnit}/\tan(\text{FoV}/2)$). Every example uses a 1600 × 1200 canvas, FoV 90° on the horizontal axis (canvasUnit 800, so **R = 800**), f at the canvas center (800, 600), rz = 0. The numbers come from the core itself.

## What changed

| | artist model (before) | camera model (now) |
|---|---|---|
| what f is | where two screen axes cross; lVP, rVP on one, tVP on the other | the camera's principal point (where the line of sight meets the picture) |
| what rx does | slides tVP along its own axis; the horizon stays on f | tilts the scene in front of the camera: the horizon leaves f by $R\tan r_x$, tVP comes to the other side |
| the pair rule | $d_l d_r = -R^2$ and $d_t d_b = -R^2$, distances along each axis | $(V_i - f)\cdot(V_j - f) = -R^2$ for **every** pair of the three VPs |
| f from 3 VPs | foot of the altitude from tVP on the horizon | **orthocentre** of the triangle lVP, tVP, rVP |
| 2-VP match | assumed level ($r_x = 0$), f slid onto the horizon | f is the center of vision you give; the horizon's height gives the tilt |
| 1-VP match | the VP becomes f | the camera stays; the VP gives rx and ry |

**Why.** The two models draw the same grid through the same three VPs, but read a different camera from it. The artist model put f on the horizon, so a photo shot looking up or down came back with the wrong center of vision and a narrower FoV than its lens had, and the panel's rx did not behave like tilting a real camera (the horizon never moved). The camera model is the one fSpy, Blender and a real lens follow: f and FoV are the lens's own.

## Forward: rx, ry, rz → the three VPs

The scene's axes, turned by ry about the vertical, then rx about the camera's horizontal axis (camera frame: x right, y down, z forward):

$$\mathbf a_l = (-\cos r_y,\ \sin r_y \sin r_x,\ \sin r_y \cos r_x) \quad \mathbf a_t = (0,\ -\cos r_x,\ \sin r_x) \quad \mathbf a_r = (\sin r_y,\ \cos r_y \sin r_x,\ \cos r_y \cos r_x)$$

Each one vanishes at $f + R\,(a_x/a_z,\ a_y/a_z)$, then turned by rz about f.

**Example 1** (rx = 20°, ry = 35°):

| VP | from f | on the canvas |
|---|---|---|
| rVP | $(R\tan 35°/\cos 20°,\ R\tan 20°) = (596,\ 291)$ | (1396, 891) |
| lVP | $(-R/(\tan 35° \cos 20°),\ R\tan 20°) = (-1216,\ 291)$ | (−416, 891) |
| tVP | $(0,\ -R/\tan 20°) = (0,\ -2198)$ | (800, −1598) |

The horizon is 291 px below f ($R\tan 20°$), tVP far above. In the artist model the same panel values put the horizon *on* f (y = 600).

## The orthocentre logic

The three scene axes are perpendicular to each other. Lift each VP into 3D as the ray from the eye, $(V - f,\ R)$: it points along its axis, so for any pair

$$(V_i - f,\ R)\cdot(V_j - f,\ R) = 0 \iff (V_i - f)\cdot(V_j - f) = -R^2$$

Write it for (l, r) and (l, t) and subtract: $(V_l - f)\cdot(V_r - V_t) = 0$, so f is on the line through lVP perpendicular to tVP–rVP, the **altitude** from lVP. Same for every vertex: f is where the three altitudes meet, the **orthocentre**. Then $R^2$ is any pair's product.

Consequences:

- **f is inside the triangle** for any real camera, so the triangle is **acute**. Obtuse or right: no camera sees it, the match is refused ("cannot come from one camera"; the panel says Invalid).
- **f does not depend on the frame**: cropping moves the canvas, not the orthocentre.
- With 3 VPs the center of vision is fixed: a Midpoint or Manual center would over-determine the camera, so Persp. Match only offers Orthocenter at 3.

**Example 2** (3 VPs back to the camera). Take the three points of example 1.

1. Altitude from tVP: lVP–rVP is horizontal, so it is the vertical x = 800. Altitude from lVP: perpendicular to tVP–rVP = (596, 2489), through (−416, 891). They meet at **f = (800, 600)**, the camera's center.
2. $R^2 = -(V_l - f)\cdot(V_r - f) = -((-1216)(596) + (291)(291)) = 640\,055$, **R = 800.0**; lVP with tVP: $-((-1216)(0) + (291)(-2198)) = 639\,618$, R = 799.8 (whole-pixel rounding). FoV $= 2\arctan(800/800) =$ **90°**.
3. rz: the horizon lVP–rVP is level, **rz = 0**. rx from the horizon height: $\arctan(291/800) =$ **20.0°**, or from tVP: $\arctan(-2198/800) + 90° = 20.0°$ (the code takes the farther one, more precise in whole pixels). ry from the farther side point, $\arctan(x'\cos r_x/R)$: rVP $\arctan(596 \cdot \cos 20° / 800) =$ **35.0°**.

The artist model on the same three points: f = foot of the altitude from tVP = (800, **891**), on the horizon; $R = \sqrt{1216 \cdot 596} = 851$, FoV **86.4°**; rx $= \arctan(-2489/851) + 90° = 18.9°$. Same grid, wrong camera: f 291 px too low, FoV 3.6° too narrow.

**Example 3** (refused). lVP (0, 600), rVP (1600, 600), tVP (800, 500): tVP is 100 px above a 1600 px horizon, the angle at tVP is far over 90°. The orthocentre lands outside, $R^2 < 0$: "These three vanishing points cannot come from one camera".

## Two VPs: the center of vision is given

Two points give one equation, $(V_l - f)\cdot(V_r - f) = -R^2$, for three unknowns (f and R). So f is the panel's center of vision (Midpoint: the canvas center; Manual: the point in the guides). It must see lVP and rVP at 90° or more, i.e. lie inside the circle on diameter [lVP, rVP] (Thales), else $R^2 \le 0$ and it is refused. Then rz along the horizon, rx from the horizon's height $h$ off f, $r_x = \arctan(h/R)$, ry as above, and **tVP follows** from the camera.

**Example 4** (lVP, rVP of example 1).

- f = (800, 600): $R^2 = 640\,055$, FoV 90°, rx = 20.0°, ry = 35.0°: the same camera, tVP back at (800, −1598).
- f = (800, 500), 100 px higher: $R^2 = -((-1216)(596) + 391^2) = 571\,855$, R = 756, FoV **93.2°**, rx $= \arctan(391/756) =$ **27.3°**, tVP moves to (800, −963). The center of vision you give changes the camera: that is why 2 VPs need it.

The artist model forced rx = 0 here and slid f onto the horizon: a pitched camera could not be read from two points.

## One VP: the camera stays

f, FoV and rz come from the panel. The point is lVP; it lies on the horizon, so its height off f gives the tilt and its place along the horizon the turn:

$$r_x = \arctan(y'/R) \qquad r_y = \arctan(x'\cos r_x/R) + 90°$$

**Example 5**: lVP dragged to (300, 700), f (800, 600), FoV 90°. $(x', y') = (-500, 100)$: rx $= \arctan(100/800) =$ **7.1°**, ry $= \arctan(-500 \cdot \cos 7.1°/800) + 90° =$ **58.2°**. rVP follows at (2100, 700), tVP at (800, −5800). On f exactly: a one-point view (rx = 0, ry = 90°). The artist model made the VP *be* f instead.

## Grab: rx stays, so a side VP stays on the horizon

A dragged lVP or rVP keeps rx, so it is read back onto the horizon ($h = R\tan r_x$ off f): at distance $L$ from f, its place along the horizon is $a = \pm\sqrt{L^2 - h^2}$, rz turns by the angle between where it is and $(a, h)$, and $r_y = \arctan(a\cos r_x/R)$ (+90° for lVP). The pair rule then moves the partner.

**Example 6**: from example 1, rVP dragged along the horizon to (1900, 891). $a = 1100$, ry $= \arctan(1100 \cdot \cos 20°/800) =$ **52.3°**, rz stays 0, and lVP jumps from (−416, 891) to (141, 891). In the artist model the same drag used $\arctan(d/R)$ with no $\cos r_x$, and the horizon was through f.

## Where the old maths still are

- [legacy/02 · Vanishing points (artist model)](legacy/02-vanishing-points-artist-model.md), [legacy/04 · Inverse problems (artist model)](legacy/04-inverse-problems-artist-model.md): the docs as they were before the change.
- The [grid explorer](interactive/grid-explorer.html), [perspective match](interactive/perspective-match.html) page (`gridz-math.js`) and GeoGebra models 02–07 still draw the artist model; each says so. The [drag grab](interactive/grab-drag.html) page uses the camera model.
