# 01 · Camera and FoV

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

`fovToF()` / `fToFov()` (`model.js:179`, `:195`) use the 35 mm film frame, 36 × 24 mm, diagonal $k = \sqrt{36^2+24^2} \approx 43.27$ mm:

$$f_{mm} = \frac{k}{2\tan(\text{FoV}/2)} \qquad \text{FoV} = 2\arctan\frac{k}{2 f_{mm}}$$

**Quirk:** $k$ is the diagonal whatever the FoV axis. A real lens of $f_{mm}$ on full frame has a horizontal FoV of $2\arctan(36/2f_{mm})$, not the formula above. So the focal length agrees with the photo's lens only with FoV axis `k` (and a canvas cropped like full frame). A fix: use 36 for `h`, 24 for `v`, 43.27 for `k`.

FoV 0 is shown as focal length ∞.
