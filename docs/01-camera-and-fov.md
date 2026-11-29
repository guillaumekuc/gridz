# 01 · Camera and FoV

GeoGebra: [01-fov-and-radius](geogebra/01-fov-and-radius.ggb) ([preview](geogebra/01-fov-and-radius.png)).

Gridz models a pinhole camera looking at the canvas. Everything is scaled by one length, **R**, the distance from the eye to the picture plane, in pixels.

## Canvas unit

`calculateCanvasUnit()` (`hostScript.jsx:606`, duplicated in `model.js:219`) picks the half-extent the FoV is measured across:

| FoV axis | canvasUnit |
|---|---|
| `h` | $w/2$ |
| `v` | $h/2$ |
| `k` (diagonal) | $\mathrm{round}\left(\tfrac12\sqrt{w^2+h^2}\right)$ |

The document is first set to 72 dpi without resampling (`hostScript.jsx:2`), so px and points agree.

## Radius R

`calculatePointCoordinates()` (`hostScript.jsx:621`):

$$R = \frac{\text{canvasUnit}}{\tan(\text{FoV}/2)}$$

Read it as a right triangle: eye, centre of view, edge of the FoV axis. Half the FoV is the angle at the eye, canvasUnit the opposite side, R the adjacent side. In the code R lives in `radiusUnit` / `radius.px`; `radius.canvasUnit` is $1/\tan(\text{FoV}/2)$, i.e. R in canvas units.

FoV → 0 gives R → ∞ (orthographic: every VP flies away, all families become parallels). FoV → 180° gives R → 0 (VPs collapse onto f).

## Switching the FoV axis

`fovAxisHandler()` (`model.js:210`), when the FoV lock is on, keeps **R fixed** and recomputes the FoV for the new axis:

$$\text{FoV}' = 2\arctan\frac{\text{canvasUnit}'}{R}$$

So the grid does not move; only the number shown changes. With the lock off, FoV stays and the grid is rebuilt (R changes).

## Focal length

`fovToF()` / `fToFov()` (`model.js`) give the **35 mm equivalent**: the canvas is mapped to a sensor with its own aspect whose diagonal is the full-frame one, $\sqrt{36^2+24^2} \approx 43.27$ mm. The extent $k$ along the FoV axis (`filmFrameFor()`) is the canvas extent on that axis scaled by $43.27 / \text{canvas diagonal}$:

$$f_{mm} = \frac{k}{2\tan(\text{FoV}/2)} \qquad \text{FoV} = 2\arctan\frac{k}{2 f_{mm}}$$

Since $k / (2\tan(\text{FoV}/2)) = 43.27 \cdot R / \text{canvas diagonal}$, the focal length depends on R only: switching the axis keeps R and the focal length; only the FoV number changes (1920 × 1080 at 90° across: 19 mm on `h`, `v` and `k`).

**Fixed (was a quirk):** $k$ used to be 36 mm across and 24 mm up whatever the canvas aspect, so on a canvas that is not 3:2 each axis implied a different sensor and one grid showed a different focal length per axis (18 / 21 / 19 mm on 1920 × 1080). Before that, $k$ was the diagonal whatever the axis.

FoV 0 is shown as focal length ∞.
