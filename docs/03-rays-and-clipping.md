# 03 · Rays and clipping

How a VP becomes the subpaths of the "Gridz" path item. Code: `construct()` (`hostScript.jsx:464`), `rayTracing()` (`:866`), `paralellRaysTracing()` (`:689`).

## The path item

`construct()` writes one path item, `Gridz`, whose first four subpaths are single points: f, lVP, tVP, rVP, in that order. Grab and `fetchFromPath()` read them back by index, so **this order is a file format**: keep it in any port. Then come the rays of the three VP families. Paths made before 2026-11-27 have a fifth point, bVP, before the rays: the first four indices are the same, so they still read.

## Fixed VP set

Three VPs are drawn, always the same: tVP, lVP, rVP (a three-point perspective; one- and two-point are its special cases). The fourth, bVP, is never drawn, written to the path or grabbable. Earlier versions had a rotate button cycling which three of the four were drawn (top, right, bottom, left); it was removed on 2026-11-27.

## Ray count

`maxNumberOfRays` is 32, 48, 72 or 108 (density buttons, `UI.js:318–372`). A VP inside the canvas gets that many, a VP outside or at infinity half as many. Loops run `i = n … 0`, so there are n + 1 lines.

## Fan from a finite VP

`rayTracing(x, y)`:

**VP inside the canvas.** Angles 0°, 5°, … 175° (for 72): n/2 steps over 180°, the 180° ray skipped. Each angle gives a full line across the canvas (see clipping), so the line at $a$ and the one at $a + 180°$ are the same. **Fixed (was a quirk):** the fan used to span 360° with n steps, drawing every line twice (73 subpaths for 36 distinct lines).

**VP outside the canvas.** Only the angles that hit the canvas matter. For each corner $c$, the slope angle $\arctan\frac{y - c_y}{x - c_x}$; rays sweep from the smallest to the largest. `atan` returns (−90°, 90°), i.e. a line's direction modulo 180°. That breaks when the VP is straight above or below the canvas (the corner angles straddle ±90°), so the code adds 180° to the two corners on one side:

- VP above ($0 < x < w$, $y < 0$): add 180° to top-left and bottom-left
- VP below ($0 < x < w$, $y > h$): add 180° to top-right and bottom-right

The step is $(\max - \min)/(n/2)$: rays are **evenly spaced in angle at the VP**, not in distance on the canvas. That is the right choice for perspective: equal angles at the VP read as an even-looking fan.

## Parallels for a VP at infinity

`paralellRaysTracing(angle)`: lines $y = m x + b$ with $m = \tan(\text{angle})$, offsets $b$ evenly spaced between the lines through two opposite corners:

- $m \ge 0$: from $b = -m w$ (through the top-right corner) to $b = h$ (through bottom-left)
- $m < 0$: from $b = 0$ to $b = h - m w$

Vertical lines ($m = \pm\infty$) are spaced evenly in x from 0 to w. Spacing in b (intercept) rather than perpendicular distance is equivalent: both are evenly spaced, only the step differs by $\cos(\text{angle})$.

## Clipping to the canvas

Both functions clip each line to the canvas rectangle the same way: intersect the **infinite line** with the four border lines (left $x = 0$, top $y = 0$, right $x = w$, bottom $y = h$), keep a crossing only if it lies on the border segment, take the first valid one in the order top, right, bottom, left, and the second in the reverse order, so the two ends differ. Lines that miss the canvas are dropped (`rays.splice(i,1)`).

Edge cases handled in code: near-horizontal and near-vertical lines skip the division ($|\tan| < 10^{-4}$, `NEAR_ZERO_EPSILON`). A line through a corner can yield the same point twice (zero-length subpath); harmless in Photoshop.

The interactive pages use a Liang–Barsky clip ([`gridz-math.js`](interactive/gridz-math.js) `clipLine`), which gives the same segments in fewer lines: a good candidate for the ports.

## Printing

`printGrid()` / `pathToShape()` stroke the path at 0.5 px on a new layer at 30 % opacity (`PRINT_STROKE_WIDTH`, `PRINT_LAYER_OPACITY`). No geometry there.
