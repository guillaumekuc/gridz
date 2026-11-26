/* GeoGebra constructions for the Gridz docs, one isolated problem per file.
 * build.js turns each entry into <name>.ggb and <name>.png (and index.html).
 * Picture plane shown as in Photoshop: the formulas use document coordinates
 * (y down), drawn here with y flipped, so "up" on screen is "up" in Photoshop.
 * A step is either a GeoGebra command (string) or [apiMethod, ...args].
 * showIf: { checkbox: [objects shown only while it is ticked] }.
 * Rays and canvas clipping are left out on purpose: they are a late-stage problem.
 */
var BLUE = [33, 102, 172], ORANGE = [217, 95, 2], GREY = [120, 120, 120], GREEN = [27, 158, 119], RED = [200, 40, 40], PURPLE = [117, 112, 179];

function slider(name, min, max, value) {
  return [name + ' = Slider(' + min + ', ' + max + ', ' + (max - min > 20 ? 1 : 0.1) + ', 1, 160, false, true, false, false)',
    ['setValue', name, value]];
}
function label(obj, caption) {
  return [['setCaption', obj, caption], ['setLabelVisible', obj, true], ['setLabelStyle', obj, 3]];
}

module.exports = [
  {
    name: '01-fov-and-radius',
    title: 'FoV → R: the eye\'s distance to the picture plane',
    doc: '01-camera-and-fov.md',
    blurb: 'Side view. The picture plane is the horizontal segment, half-width c (canvasUnit). The eye E sits at distance R from f. Half the FoV is the angle at E. Change c or FoV: R = c / tan(FoV/2).',
    view: [-9, 9, -10, 2.5],
    steps: [].concat(
      slider('c', 1, 6, 4), slider('FoV', 10, 170, 60), [
      'R = c / tan(FoV° / 2)',
      'F = (0, 0)', 'A = (c, 0)', 'B = (-c, 0)', 'E = (0, -R)',
      'plane = Segment(B, A)', 'sight = Segment(E, F)', 'edgeA = Segment(E, A)', 'edgeB = Segment(E, B)',
      'half = Angle(A, E, F)',
      'fmm = 36 / (2 tan(FoV° / 2))',
      'info = Text("orange angle at E = FoV/2" + UnicodeToLetter(10) + "R = c / tan(FoV/2) = " + R + "\" + UnicodeToLetter(10) + "focal length (FoV axis h, 36 mm) = " + fmm + " mm")',
      ['setCaption', 'F', 'f'], ['setCaption', 'A', 'canvas edge'], ['setCaption', 'E', 'E (eye)'], ['setLabelVisible', 'half', false]],
      label('sight', 'R'), label('plane', 'picture plane'), [['setLabelVisible', 'B', false],
      ['setColor', 'plane', BLUE], ['setLineThickness', 'plane', 7],
      ['setColor', 'edgeA', ORANGE], ['setColor', 'edgeB', ORANGE], ['setColor', 'half', ORANGE],
      ['setColor', 'sight', GREY], ['setLineStyle', 'sight', 1],
      ['setFixed', 'F', true], ['setFixed', 'A', true], ['setFixed', 'B', true], ['setFixed', 'E', true]]),
    layout: { c: [20, 30], FoV: [20, 70], info: [20, 500] }
  },
  {
    name: '02-vanishing-pair',
    title: 'One angle → two vanishing points at right angles',
    doc: '02-vanishing-points.md',
    blurb: 'The eye folded down into the picture plane (station point E, R below f). A direction turned by ry from the line of sight vanishes at rVP = R·tan(ry); the direction at right angles to it vanishes at lVP = −R·cot(ry). The angle lVP–E–rVP is 90°, so dl·dr = −R² (altitude theorem; the dashed circle is Thales). Same construction for tVP/bVP with rx.',
    view: [-12, 12, -6, 3],
    steps: [].concat(
      slider('R', 1, 5, 3), slider('ry', 1, 89, 35), [
      'F = (0, 0)', 'E = (0, -R)',
      'horizon = Line(F, (1, 0))',
      'RVP = (R tan(ry°), 0)', 'LVP = (-R / tan(ry°), 0)',
      'sight = Segment(E, F)', 'toR = Segment(E, RVP)', 'toL = Segment(E, LVP)',
      'aRy = Angle(RVP, E, F)', 'right = Angle(RVP, E, LVP)',
      'thales = Circle(Midpoint(LVP, RVP), RVP)',
      'info = Text("d_r = R·tan(ry) = " + x(RVP) + "\" + UnicodeToLetter(10) + "d_l = −R·cot(ry) = " + x(LVP) + "\" + UnicodeToLetter(10) + "d_l · d_r = " + (x(LVP) x(RVP)) + " = −R²")',
      ['setCaption', 'F', 'f'], ['setCaption', 'E', 'E (folded eye)'], ['setCaption', 'RVP', 'rVP'], ['setCaption', 'LVP', 'lVP']],
      label('aRy', 'ry'), label('sight', 'R'), [
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 6],
      ['setColor', 'toR', ORANGE], ['setColor', 'toL', ORANGE], ['setColor', 'aRy', ORANGE], ['setColor', 'right', ORANGE],
      ['setColor', 'sight', GREY], ['setLineStyle', 'sight', 1],
      ['setColor', 'thales', GREY], ['setLineStyle', 'thales', 1], ['setLineThickness', 'thales', 2],
      ['setColor', 'RVP', RED], ['setColor', 'LVP', RED],
      ['setFixed', 'F', true], ['setFixed', 'E', true]]),
    layout: { R: [20, 30], ry: [20, 70], info: [20, 500] }
  },
  {
    name: '03-four-vps',
    title: 'Panel values → the four vanishing points',
    doc: '02-vanishing-points.md',
    blurb: 'Two perpendicular screen axes cross at f: the horizon at angle rz holds lVP and rVP, the vertical axis holds tVP and bVP. Each VP is f + d·R along its axis, with d from the previous file (ry for the horizontal pair, rx for the vertical pair). Drag f; ry or rx at 0° or ±90° sends a VP to infinity.',
    view: [-14, 14, -9, 9],
    steps: [].concat(
      slider('R', 1, 6, 4), slider('rx', -179, 179, 60), slider('ry', -179, 179, 35), slider('rz', -180, 180, 10), [
      'F = (0, 0)',
      'u = (cos(rz°), -sin(rz°))', 'v = (-sin(rz°), -cos(rz°))',
      'dl = -1 / tan(ry°)', 'dr = tan(ry°)', 'dt = -1 / tan(rx°)', 'db = tan(rx°)',
      'LVP = F + dl R u', 'RVP = F + dr R u', 'TVP = F + dt R v', 'BVP = F + db R v',
      'horizon = Line(F, F + u)', 'vertical = Line(F, F + v)',
      'info = Text("u = (cos rz, sin rz), v = (−sin rz, cos rz)   (y down)\" + UnicodeToLetter(10) + "lVP, rVP = f + d·R·u      tVP, bVP = f + d·R·v\" + UnicodeToLetter(10) + "d_l = " + dl + "   d_r = " + dr + "\" + UnicodeToLetter(10) + "d_t = " + dt + "   d_b = " + db)',
      ['setCaption', 'F', 'f'], ['setCaption', 'LVP', 'lVP'], ['setCaption', 'RVP', 'rVP'], ['setCaption', 'TVP', 'tVP'], ['setCaption', 'BVP', 'bVP'],
      ['setVisible', 'u', false], ['setVisible', 'v', false],
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 6],
      ['setColor', 'vertical', GREEN], ['setLineThickness', 'vertical', 6],
      ['setColor', 'LVP', RED], ['setColor', 'RVP', RED], ['setColor', 'TVP', RED], ['setColor', 'BVP', RED]]),
    layout: { R: [20, 30], rx: [20, 70], ry: [20, 110], rz: [20, 150], info: [20, 500] }
  },
  {
    name: '04-grab',
    title: 'Grab: move one VP, its partner follows',
    doc: '04-inverse-problems.md',
    blurb: 'Drag rVP. FoV, so R, stays fixed. The direction f→rVP gives rz, the distance gives ry = atan(d/R), and lVP lands at −R²/d on the other side: drag rVP closer to f and lVP flies out. That is the model\'s constraint, not a bug; moving both freely means changing FoV (perspective match).',
    view: [-14, 10, -7, 6],
    steps: [].concat(
      slider('R', 1, 5, 3), [
      'F = (0, 0)', 'RVP = (4, 1)',
      's = If(x(RVP) >= 0, 1, -1)',
      'd = s Distance(F, RVP)',
      'u = s UnitVector(Vector(F, RVP))',
      'rz = -atan2(y(u), x(u)) / °',
      'ry = atan(d / R) / °',
      'LVP = F - R^2 / d u',
      'E = F + R (y(u), -x(u))',
      'horizon = Line(F, RVP)',
      'toR = Segment(E, RVP)', 'toL = Segment(E, LVP)', 'sight = Segment(E, F)', 'right = Angle(RVP, E, LVP)',
      'info = Text("rz = " + rz + "°   ry = atan(d_r / R) = " + ry + "°\" + UnicodeToLetter(10) + "d_r = " + d + "   d_l = −R² / d_r = " + (-R^2 / d))',
      ['setCaption', 'F', 'f'], ['setCaption', 'RVP', 'rVP (drag me)'], ['setCaption', 'LVP', 'lVP'], ['setCaption', 'E', 'E']],
      label('sight', 'R'), [
      ['setVisible', 'u', false],
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 6],
      ['setColor', 'toR', ORANGE], ['setColor', 'toL', ORANGE], ['setColor', 'right', ORANGE],
      ['setColor', 'sight', GREY], ['setLineStyle', 'sight', 1],
      ['setColor', 'RVP', RED], ['setPointSize', 'RVP', 7], ['setColor', 'LVP', RED],
      ['setFixed', 'F', true]]),
    layout: { R: [20, 30], info: [20, 500] }
  },
  {
    name: '05-perspective-match',
    title: 'Perspective match: three VPs → f, R, FoV and angles',
    doc: '04-inverse-problems.md',
    blurb: 'Drag lVP, rVP, tVP (in Photoshop each can also be the crossing of two guide lines). The horizon is lVP–rVP. f is the foot of the perpendicular from tVP. The Thales circle on [lVP, rVP] meets that perpendicular at the folded eye E, and |fE| = R = √(|fl|·|fr|). Then FoV = 2·atan(c/R), and bVP lands R²/|ft| beyond f. f must fall between lVP and rVP.',
    view: [-13, 13, -10, 9],
    steps: [].concat(
      slider('c', 1, 8, 6), [
      'LVP = (-8, 1)', 'RVP = (7, 0)', 'TVP = (1, 6.5)',
      'horizon = Line(LVP, RVP)',
      'perp = PerpendicularLine(TVP, horizon)',
      'F = Intersect(horizon, perp)',
      'thales = Circle(Midpoint(LVP, RVP), LVP)',
      'E1 = Intersect(thales, perp, 1)', 'E2 = Intersect(thales, perp, 2)',
      'E = If(Distance(E1, TVP) > Distance(E2, TVP), E1, E2)',
      'R = Distance(F, E)',
      'FoV = 2 atan(c / R) / °',
      'ry = 90 - atan(Distance(F, LVP) / R) / °',
      'rx = 90 - atan(Distance(F, TVP) / R) / °',
      'BVP = F + R^2 / Distance(F, TVP) UnitVector(Vector(TVP, F))',
      'toL = Segment(E, LVP)', 'toR = Segment(E, RVP)', 'fE = Segment(F, E)', 'right = Angle(RVP, E, LVP)',
      'ok = Distance(LVP, F) + Distance(F, RVP) < Distance(LVP, RVP) + 0.0001',
      'info = Text("R = |fE| = " + R + "   (√(|fl|·|fr|) = " + sqrt(Distance(F, LVP) Distance(F, RVP)) + ")\" + UnicodeToLetter(10) + "FoV = 2·atan(c/R) = " + FoV + "°\" + UnicodeToLetter(10) + "ry = " + ry + "°   rx = " + rx + "°" + If(ok, "", "\" + UnicodeToLetter(10) + "f is outside [lVP, rVP]: no match"))',
      ['setCaption', 'F', 'f'], ['setCaption', 'LVP', 'lVP'], ['setCaption', 'RVP', 'rVP'], ['setCaption', 'TVP', 'tVP'], ['setCaption', 'BVP', 'bVP'], ['setCaption', 'E', 'E'],
      ['setVisible', 'E1', false], ['setVisible', 'E2', false]],
      label('fE', 'R'), [
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 6],
      ['setColor', 'perp', GREEN], ['setLineThickness', 'perp', 4],
      ['setColor', 'thales', GREY], ['setLineStyle', 'thales', 1], ['setLineThickness', 'thales', 2],
      ['setColor', 'toL', ORANGE], ['setColor', 'toR', ORANGE], ['setColor', 'right', ORANGE], ['setColor', 'fE', ORANGE],
      ['setColor', 'LVP', RED], ['setColor', 'RVP', RED], ['setColor', 'TVP', RED], ['setColor', 'BVP', [150, 150, 150]],
      ['setPointSize', 'LVP', 7], ['setPointSize', 'RVP', 7], ['setPointSize', 'TVP', 7]]),
    layout: { c: [20, 30], info: [20, 500] }
  },
  {
    name: '06-fov-circle-by-hand',
    title: 'Drawing by hand: the FoV circle and the inverse pair',
    doc: '02-vanishing-points.md',
    blurb: 'The mental method from the Gridz retrospective, for someone drawing: a focus point f and a circle of radius R (the FoV circle, its points are the 45° landmarks) are all you need. Drag VP1 anywhere: its partner VP2 lies on the line through f, on the other side, at the inverse distance (k of the way to the circle → 1/k past it). Two ways to find it with a ruler: (A) set square: the eye E sits on the circle, square to the horizon; the right angle at E sends VP1 to VP2. (B) compass: perpendicular to the horizon at the inner point → T on the circle, tangent at T → the outer point (inverse of VP1), swing it through f. The FoV slider sets R against the canvas: at 90° the circle touches the canvas sides.',
    view: [-12.5, 11, -7, 6.5],
    steps: [].concat(
      slider('FoV', 30, 150, 90), [
      'c = 5',
      'canvas = Polygon((-c, -2c / 3), (c, -2c / 3), (c, 2c / 3), (-c, 2c / 3))',
      'R = c / tan(FoV° / 2)',
      'F = (0, 0)',
      'fov = Circle(F, R)',
      'V1 = (2.2, 0.9)',
      'd = Distance(F, V1)',
      'k = d / R',
      'u = UnitVector(Vector(F, V1))',
      'horizon = Line(F, V1)',
      'V2 = F - R^2 / d u',
      'M1 = F + R u', 'M2 = F - R u',
      // A: set square at the eye on the circle
      'showA = Checkbox()',
      'E = F + R (y(u), -x(u))',
      'sight = Segment(E, F)', 'toV1 = Segment(E, V1)', 'toV2 = Segment(E, V2)',
      'right = Angle(V1, E, V2)', 'turn = Angle(V1, E, F)',
      // B: circle inversion, then a half turn around f
      'showB = Checkbox()',
      'V1i = F + R^2 / d u',
      'Pin = If(d < R, V1, V1i)', 'Pout = If(d < R, V1i, V1)',
      'T = Pin + sqrt(R^2 - Distance(F, Pin)^2) (-y(u), x(u))',
      'perpT = Segment(Pin, T)', 'radT = Segment(F, T)', 'tanT = Segment(T, Pout)',
      'rightT = Angle(F, T, Pout)',
      'swing = CircularArc(F, V1i, V2)',
      'info = Text("FoV = " + FoV + "°   R = c / tan(FoV/2) = " + R + "\" + UnicodeToLetter(10) + "VP1 is k = " + k + " of the way to the circle" + UnicodeToLetter(10) + "VP2 is 1/k = " + (1 / k) + " circle radii from f, other side" + UnicodeToLetter(10) + "|f VP1| · |f VP2| = " + (d Distance(F, V2)) + " = R² = " + (R^2) + UnicodeToLetter(10) + "box turned by " + (atan(k) / °) + "° from facing the viewer")',
      ['setValue', 'showA', 1], ['setValue', 'showB', 0],
      ['setCaption', 'F', 'f'], ['setCaption', 'V1', 'VP1 (drag me)'], ['setCaption', 'V2', 'VP2'], ['setCaption', 'E', 'E (eye)'],
      ['setCaption', 'V1i', 'VP1′ (inverse)'], ['setCaption', 'T', 'T'], ['setCaption', 'M1', '45°'], ['setCaption', 'M2', '45°'],
      ['setCaption', 'showA', 'A · set square at the eye'], ['setCaption', 'showB', 'B · compass: invert, then swing through f'],
      ['setLabelVisible', 'showA', true], ['setLabelVisible', 'showB', true],
      ['setVisible', 'u', false], ['setVisible', 'Pin', false], ['setVisible', 'Pout', false]],
      label('fov', 'FoV circle'), label('sight', 'R'), [
      ['setColor', 'canvas', [200, 200, 200]], ['setFilling', 'canvas', 0.04], ['setLineThickness', 'canvas', 2],
      ['setColor', 'fov', GREEN], ['setLineThickness', 'fov', 6],
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 5],
      ['setColor', 'M1', GREEN], ['setColor', 'M2', GREEN], ['setPointSize', 'M1', 4], ['setPointSize', 'M2', 4],
      ['setColor', 'toV1', ORANGE], ['setColor', 'toV2', ORANGE], ['setColor', 'right', ORANGE], ['setColor', 'turn', ORANGE], ['setColor', 'E', ORANGE],
      ['setColor', 'sight', GREY], ['setLineStyle', 'sight', 1],
      ['setColor', 'perpT', PURPLE], ['setColor', 'radT', GREY], ['setLineStyle', 'radT', 1], ['setColor', 'tanT', PURPLE], ['setColor', 'rightT', PURPLE],
      ['setColor', 'T', PURPLE], ['setColor', 'V1i', PURPLE], ['setColor', 'swing', PURPLE], ['setLineStyle', 'swing', 1],
      ['setColor', 'V1', RED], ['setPointSize', 'V1', 7], ['setColor', 'V2', RED], ['setPointSize', 'V2', 6],
      ['setFixed', 'F', true], ['setFixed', 'M1', true], ['setFixed', 'M2', true]]),
    showIf: { showA: ['E', 'sight', 'toV1', 'toV2', 'right', 'turn'], showB: ['V1i', 'T', 'perpT', 'radT', 'tanT', 'rightT', 'swing'] },
    layout: { FoV: [20, 30], showA: [20, 70], showB: [20, 100], info: [640, 520] }
  }
];
