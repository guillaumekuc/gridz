# 06 · Drag grab: mouse movement to grid rotation

The second Grab button (**Drag**, round) is pressed and dragged: the mouse movement turns the grid, previewed live, committed at release. This doc is the reverse calculation, from a mouse delta to new rx and ry. Try it: [drag grab](interactive/grab-drag.html).

Notation as in [02](02-vanishing-points.md): f the center of vision, R the focal distance in px, y down. The camera model puts the points, in the **horizon frame** (x′ along the horizon, y′ across it, downward, origin f), at

$$h = R\tan r_x \qquad rVP = \left(\frac{R\tan r_y}{\cos r_x},\ h\right) \qquad lVP = \left(-\frac{R\cot r_y}{\cos r_x},\ h\right) \qquad tVP = (0,\ -R\cot r_x)$$

and rz turns that frame on the canvas: horizon direction $u = (\cos r_z, \sin r_z)$, across $n = (-\sin r_z, \cos r_z)$. So **rx moves the horizon across itself, ry slides lVP and rVP along it**: two independent controls, one per mouse axis, once the delta is read in the horizon frame.

## 1. The delta in the horizon frame

The mouse moves by $d = (d_x, d_y)$ screen px since the press. Rotated back by −rz (the step every inverse problem uses, [04](04-inverse-problems.md)):

$$d_u = d\cdot u = d_x\cos r_z + d_y\sin r_z \qquad d_n = d\cdot n = -d_x\sin r_z + d_y\cos r_z$$

On a rolled grid, dragging along the tilted horizon only changes ry, dragging across it only rx.

## 2. Turntable (what the button does)

A constant angle per pixel, $k$ (0.25°/px, ×0.2 with Shift):

$$r_y = r_{y0} + k\,d_u \qquad r_x = r_{x0} + k\,d_n \qquad r_z \text{ unchanged}$$

Signs: the drawn grid follows the mouse. Drag right → ry grows → lVP and rVP slide right; drag down → rx grows → the horizon moves down ($h = R\tan r_x$). This is Blender's turntable orbit: its order (turn about the vertical, then tilt about the camera's horizontal axis) is the camera model's own (ry, then rx), so nothing else drifts; rz never changes.

Why constant: the button lives in the panel, and the panel does not know the Photoshop zoom, so a screen pixel has no fixed size on the canvas. Near f a turn of $\delta$ moves points by about $R\delta$ canvas px, so one value of $k$ feels the same on every grid.

Locked fields stay: with rx locked, only $d_u$ counts.

## 3. Exact follow (not used, for later)

To make the horizon point under the cursor stay under it, the mouse delta must be in canvas px: $s$ = canvas px per screen px (100 / zoom %). Then, from the positions above:

$$h' = h_0 + s\,d_n \;\Rightarrow\; r_x = \arctan(h'/R)$$
$$a' = a_0 + s\,d_u \;\Rightarrow\; r_y = \arctan(a'\cos r_x / R)$$

with $a_0$ the rVP's place along the horizon at the press (or lVP, $r_y = \arctan(-R / (a'\cos r_x)) $, whichever is nearer the cursor). The rate is no longer constant: $\partial a / \partial r_y = R / (\cos r_x \cos^2 r_y)$, so a VP far away moves a lot for a small turn and the drag slows down there, and it cannot cross infinity (rVP past the edge flips side). In the demo, "Exact follow" shows it, with $s = 1$.

## 4. Arcball (not used)

A trackball turns the content about the screen axis perpendicular to the drag, by an angle proportional to its length; the result is decomposed back into rx, ry, rz (Euler angles in the model's order). A diagonal drag then also rolls the image (rz), and a closed loop of the mouse does not come back to the start. Turntable keeps the horizon level unless rz is typed.

## In the panel

Press **Drag**, move, release. While dragging, each move sets rx and ry in the fields and sends a draft redraw (16 rays, coalesced, as when scrubbing a field); the release sends the full redraw, which replaces the drafts in one "Gridz: redraw" history step ([scrub history](04-inverse-problems.md)). The panel window keeps receiving the mouse while the button is held, even outside it (Chromium captures the mouse on press, as for scrubbing).

**Roll ring.** The round Drag button sits inside a ring. Press the ring and go around it: rz turns by the angle the mouse turns around the ring's center, 1° per degree (×0.2 with Shift), summed move by move so a full turn around the ring is a full roll. Screen y points down, so going clockwise turns rz + and the horizon turns clockwise with the mouse. rx and ry never change; a locked rz ignores the ring. Drafts and the release work as above.

The old Grab (pen) button is hidden while the Drag button and its ring are tested.

Code: `Client/js/dragGrab.js` (`GridzPanel.dragGrab.rotationAfterDrag`, the formulas of section 2; `angleStep` and `rollAfterDrag` for the ring), wired in `controller.js`.
