# Gridz

Perspective grids for drawing, in Photoshop and Krita. Draw a box on the grid, rotate the grid, draw another box: it has a different orientation, but both are in the same space. A static grid gives you one orientation only.

The center of vision and the field of vision set the space, three rotations turn the grid inside it, with 1, 2 or 3 vanishing points.

![Dragging the hand button turns the grid in Photoshop](docs/images/drag-grab.gif)

- **Rotate it by hand:** drag to turn the grid, drag the ring to roll it, or type the values.
- **Match a photo or a drawing:** lay guides on its edges, Gridz finds the camera and draws its grid.
- **Curved perspective** (Photoshop UXP and Krita): straight grids stretch the edges of a wide view and stop before 180°. Curved ones go up to 359°, so one drawing can hold what is in front, above, below and beside you. One value goes from straight to fisheye, and the grid still rotates: boxes at any angle, in the same curved space.
- **Lens values:** field of vision or focal length (35 mm equivalent).
- **Follows the document:** crop, canvas size, image size and rotation.
- **Print** the grid to its own layer and keep several.

![A grid matched to a drawing of buildings, in Krita](docs/images/perspective-match.png)

## Versions

| Folder | For | Curved grids |
|---|---|---|
| [`com.guillaumekuc.gridz-uxp`](com.guillaumekuc.gridz-uxp/MIGRATION_NOTES.md) | Photoshop 23.3 and later (UXP) | yes |
| [`com.guillaumekuc.gridz`](com.guillaumekuc.gridz/README.md) | older Photoshop, from version 14 (CEP); fixes only | no |
| [`gridz-krita`](gridz-krita/README.md) | Krita 5.2 and later | yes |

All three share the same maths and give the same grids.

## Install

- **Photoshop, released version (1.0):** on [Gumroad](https://guillaumekuc.gumroad.com/l/gridz). What changed since: [changelog](com.guillaumekuc.gridz/CHANGELOG.md).
- **Photoshop, from this repo:** [UXP](com.guillaumekuc.gridz-uxp/MIGRATION_NOTES.md#loading-it-in-photoshop) or [CEP](com.guillaumekuc.gridz/README.md#install).
- **Krita:** [copy the plugin folder](gridz-krita/README.md#install).

## How the maths works

[`docs/`](docs/README.md): the camera model, vanishing points, perspective match and curved perspective, with interactive pages and GeoGebra models.

## Development

```
core/                         the maths, no host calls (ES3), shared by the three versions
com.guillaumekuc.gridz/       Photoshop, CEP panel
com.guillaumekuc.gridz-uxp/   Photoshop, UXP panel
gridz-krita/                  Krita docker
build/                        writes core/ and the shared host code into each version
docs/                         the maths, written and interactive
test/                         golden scenarios, unit tests, live tests per host
style/, eslint.config.js      code style rules
types/                        shared shapes, for the type check
```

```
pnpm install       # not npm install: the lockfile is pnpm's
npm run hooks      # once per checkout: runs the check before every merge into main
npm run build      # after an edit in core/, the CEP Host/ sources, gridz-krita/src/ or the UXP icons
npm run check      # build is current, tests, type check, style
```

- `npm test` needs neither Photoshop nor Krita: every version runs the same scenarios on a stub of its host, against one `expected.json`.
- Tests in the real apps: `test:photoshop` and `test:panel` (CEP), `test:photoshop-uxp` and `test:panel-uxp` (UXP, the second in headless Chrome), `test:krita`. Details in each version's page.
- The type check reads the JavaScript as it is (`checkJs`): nothing is compiled or shipped. It covers `core/` and the UXP `host/` and `js/`, not the CEP `.jsx` files. Shared shapes are in `types/gridz.d.ts`, used from JSDoc.

## Contact

Guillaume Kuc, guillaume@guillaumekuc.com
