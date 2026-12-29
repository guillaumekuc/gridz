# 03 · Rays and clipping

How a VP becomes the subpaths of the "Gridz" path item. Code: `construct()` (`hostScript.jsx:464`), `rayTracing()` (`:866`), `paralellRaysTracing()` (`:689`).

## The path item

`construct()` writes one path item, `Gridz`, whose first four subpaths are single points: f, lVP, tVP, rVP, in that order. Grab and `fetchFromPath()` read them back by index, so **this order is a file format**: keep it in any port. Then come the rays of the three VP families. Paths made before 2026-11-27 have a fifth point, bVP, before the rays: the first four indices are the same, so they still read.

## Fixed VP set

Three VPs are drawn, always the same: tVP, lVP, rVP (a three-point perspective; one- and two-point are its special cases). The fourth, bVP, is never drawn, written to the path or grabbable. Earlier versions had a rotate button cycling which three of the four were drawn (top, right, bottom, left); it was removed on 2026-11-27.

## Spacing: equal turns in space

Since 2026-12-29 (`core/rays.js`). Every line is a **plane through the eye that holds one of the scene's axes**, cut by the page. The planes of one axis meet at its VP; when the VP is at infinity the same planes draw parallels, with no special case.

Around axis $a$, with $b$ and $c$ the two other axes, plane $\varphi$ holds $a$ and $\cos\varphi\, b + \sin\varphi\, c$. The planes are at $\varphi = k \cdot 90° / m$, $m$ a whole number, so $\varphi = 0°$ (the line through the VPs of $a$ and $b$) and $\varphi = 90°$ (through those of $a$ and $c$) are always among them: **the three lines joining two VPs, the horizon first, are always drawn**.

| Family ($a$) | 0° ($b$) | 90° ($c$) |
|---|---|---|
| top | left | right |
| left | right (the horizon) | top |
| right | top | left |

Each joining line belongs to two families: the 90° one is skipped (`isDrawnByAnother`), or it would show stronger than the others.

Before, rays were spread at equal angles **on the page**, between the canvas corners: the three fans were unrelated and a ray fell on the horizon by luck.

## Ray count

`rayCount` (Subdivisions, 32 to 192, $n$ below) is a target, since the lines are fixed in the scene and the view decides how many show.

- A VP on the canvas: half a turn of full lines, $m = \mathrm{round}(n/4)$, so about $n/2$ lines.
- Off the canvas, or at infinity: the canvas sees an angle $E$ around the axis (from its corners, `spanOf`). The step is halved $\mathrm{round}(\log_2(180°/E))$ times (`quarterSteps`), which keeps the family between 0.7 and 1.4 times $n/2$. Halving keeps the lines already there, so they do not slide when the count changes while turning the camera.

Curved grids take the same planes ([05](05-curvilinear-perspective.md#porting-to-gridz)), so moving Curvature off 0 % does not make the lines jump.

## Plane to page

In page axes with f as origin and the eye at distance R, the plane of normal $N = a \times (\cos\varphi\, b + \sin\varphi\, c)$ cuts the page along $N_x x + N_y y + N_z R = 0$ (`lineAt`).

The handles in the path are VPs rounded to whole pixels; the lines meet at the exact point, up to 0.7 px away. Persp. Match guides are seeded on the lines, so they use the exact point (`fanThrough`).

## Clipping to the canvas

Liang–Barsky (`clipToCanvas`): the line as point + t·direction, t narrowed by each pair of borders. Lines that miss the canvas or only touch a corner are dropped.

## Printing

`printGrid()` / `pathToShape()` stroke the path at 0.5 px on a new layer at 30 % opacity (`PRINT_STROKE_WIDTH`, `PRINT_LAYER_OPACITY`). No geometry there.
