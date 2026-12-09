/* GeoGebra constructions for the Gridz docs, one isolated problem per file.
 * build.js turns each entry into <name>.ggb and <name>.png (and index.html).
 * Picture plane shown as in Photoshop: the formulas use document coordinates
 * (y down), drawn here with y flipped, so "up" on screen is "up" in Photoshop.
 * A step is either a GeoGebra command (string) or [apiMethod, ...args].
 * showIf: { checkbox: [objects shown only while it is ticked] }.
 * Rays and canvas clipping are left out on purpose: they are a late-stage problem.
 */
var BLUE = [33, 102, 172], ORANGE = [217, 95, 2], GREY = [120, 120, 120], GREEN = [27, 158, 119], RED = [200, 40, 40], PURPLE = [117, 112, 179], BROWN = [166, 86, 40], MAGENTA = [231, 41, 138];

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
    title: 'Drawing by hand: the 90° FoV delimiter and the inverse pair',
    doc: '02-vanishing-points.md',
    blurb: 'The mental method from the Gridz retrospective, for someone drawing: a Center of Vision and a circle of radius R (the 90° FoV delimiter, its points are the 45° landmarks) are all you need. Drag VP1 along the horizon (kept horizontal: the tilt is left out, only distances along it change): its partner VP2 lies on the other side of the Center of Vision, at the inverse distance (k circle radii from the Center of Vision → 1/k radii; both written on their segments and in the info box). Drag the handle to see the vanishing lines from VP1 and VP2 meeting at any point (the checkbox hides them). The FoV slider sets R (drawn vertically) against the square page of width C: at 90° the delimiter touches all four sides.',
    view: [-12, 12, -7.5, 7.5],
    steps: [].concat(
      slider('FoV', 30, 150, 90), [
      'c = 5',
      'page = Polygon((-c, -c), (c, -c), (c, c), (-c, c))',
      'R = c / tan(FoV° / 2)',
      'F = (0, 0)',
      'fov = Circle(F, R)',
      'tF = Text("Center of Vision", F + (-3.1, -0.8))', // label below-left of f, clear of VP1's
      // VP1 slides on the fixed horizontal horizon: no tilt
      'V1 = Point(xAxis)',
      'd = Distance(F, V1)',
      'k = d / R',
      'u = UnitVector(Vector(F, V1))',
      'n = (-y(u), x(u))',
      'horizon = Line(F, V1)',
      'V2 = F - R^2 / d u',
      'M1 = F + R u', 'M2 = F - R u',
      // k and 1/k written on their segments
      'seg1 = Segment(F, V1)', 'seg2 = Segment(F, V2)',
      'tk = Text("k = " + k, Midpoint(F, V1) - 1.1 n - 0.7 u)',
      'tik = Text("1/k = " + (1 / k), F + 0.7 (V2 - F) + 0.7 n - 0.8 u)',
      // free handle: vanishing segments from both VPs to it (nothing past the VP or the handle), hidden with the checkbox
      'showH = Checkbox()', ['setValue', 'showH', 1], ['setCaption', 'showH', 'handle and vanishing lines'], ['setLabelVisible', 'showH', true], ['setLabelStyle', 'showH', 3],
      // C (canvas width) and R written on the drawing, not defined in the text
      'dimC = Segment((-c, c + 0.6), (c, c + 0.6))', 'tC = Text("C", (-0.15, c + 1.2))',
      'radR = Segment(F, F + (0, R))', 'tR = Text("R", (0.3, R / 2))',
      'H = (-1.5, -3.5)',
      'van1 = Segment(V1, H)', 'van2 = Segment(V2, H)',
      'info = Text("FoV = " + FoV + "°" + UnicodeToLetter(10) + "R = C / (2 tan(FoV/2)) = " + (R / (2 c)) + " C" + UnicodeToLetter(10) + "VP1 is k = " + k + " radii from the Center of Vision" + UnicodeToLetter(10) + "VP2 is 1/k = " + (1 / k) + " radii, other side" + UnicodeToLetter(10) + "Object rotation: " + (atan(k) / °) + "°")',
      ['setLabelVisible', 'F', false], ['setCaption', 'V1', 'VP1 (drag me)'], ['setCaption', 'V2', 'VP2'], ['setCaption', 'H', 'handle'], ['setCoords', 'V1', 2.2, 0],
      ['setCaption', 'M1', '45°'], ['setCaption', 'M2', '45°'],
      ['setVisible', 'u', false], ['setVisible', 'n', false]],
      label('fov', '90° FoV delimiter'), [
      ['setColor', 'page', [200, 200, 200]], ['setFilling', 'page', 0.04], ['setLineThickness', 'page', 2],
      ['setColor', 'fov', GREEN], ['setLineThickness', 'fov', 6],
      ['setColor', 'dimC', [120, 120, 120]], ['setLineThickness', 'dimC', 3], ['setColor', 'tC', [120, 120, 120]],
      ['setColor', 'radR', GREEN], ['setLineThickness', 'radR', 4], ['setColor', 'tR', GREEN],
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 5],
      ['setColor', 'seg1', RED], ['setLineThickness', 'seg1', 7], ['setColor', 'seg2', PURPLE], ['setLineThickness', 'seg2', 7],
      ['setColor', 'tk', RED], ['setColor', 'tik', PURPLE], ['setColor', 'tF', [77, 77, 255]],
      ['setColor', 'M1', GREEN], ['setColor', 'M2', GREEN], ['setPointSize', 'M1', 4], ['setPointSize', 'M2', 4],
      ['setColor', 'van1', ORANGE], ['setColor', 'van2', ORANGE], ['setLineThickness', 'van1', 4], ['setLineThickness', 'van2', 4],
      ['setColor', 'H', ORANGE], ['setPointSize', 'H', 6],
      ['setColor', 'V1', RED], ['setPointSize', 'V1', 7], ['setColor', 'V2', RED], ['setPointSize', 'V2', 6],
      ['setFixed', 'F', true], ['setFixed', 'M1', true], ['setFixed', 'M2', true]]),
    showIf: { showH: ['H', 'van1', 'van2'] },
    layout: { FoV: [20, 30], showH: [20, 70], info: [640, 520] }
  },
  {
    name: '07-fov-circle-by-hand-3vp',
    title: 'Drawing by hand, full version: the third vanishing point and the orthocentre',
    doc: '02-vanishing-points.md',
    blurb: 'Model 06 with the full camera: tilt, pitch and the third vanishing point, all three VPs mutually perpendicular. The Center of Vision f is the orthocentre of VP1, VP2, VP3 (the checkbox shows the triangle and its altitudes). Two inverse pairs do it by hand. (1) The horizon leaves f by m radii (pitch rx = atan(m)); VP3 sits on the perpendicular from f through the horizon centre P, on the other side, at 1/m radii. (2) Along the horizon, measured from P, the radius is no longer R but R/cos rx = √(R² + |fP|²): the compass from P to A, where the 90° FoV delimiter meets the parallel to the horizon through f (the dashed arc carries it to the 45° landmarks). VP1 at k of those radii from P puts VP2 at 1/k on the other side. Drag P (the horizon centre: its distance from f is the pitch, its direction the tilt) and VP1 along the horizon. It starts untilted on the worked example of 07-camera-model.md (FoV 90°, rx = 20° looking up, ry = 35°), VP3 above the page. The handle shows the vanishing lines from VP1, VP2 and VP3. The info box gives rx, ry = atan(k), rz = the horizon\'s tilt. The FoV slider sets R (drawn as a radius); the canvas width C is drawn above the page.',
    view: [-12.5, 12.5, -8, 8],
    steps: [].concat(
      slider('FoV', 30, 150, 90), [
      'c = 5',
      'page = Polygon((-c, -c), (c, -c), (c, c), (-c, c))',
      'R = c / tan(FoV° / 2)',
      'F = (0, 0)',
      'fov = Circle(F, R)',
      'tF = Text("Center of Vision", F + (-3.1, 0.5))',
      'tfov = Text("90° FoV delimiter", (-8.3, -4.4))',
      // P, the horizon centre (its point nearest f), is free: |fP| = R tan rx sets the pitch, its direction the tilt
      'P = (0, -1.81985)', // R tan 20° at FoV 90: doc 07's worked example, VP3 off the page
      'h = Distance(F, P)',
      'm = h / R',
      'n = If(h < 0.0001, Vector((0, -1)), UnitVector(Vector(F, P)))', // from f towards the horizon
      't = Vector((-y(n), x(n)))', // along the horizon
      'horizon = Line(P, P + t)',
      'vert = Line(F, F + n)',
      // pair 1: P and VP3, inverse about f with radius R (orthocentre: VP3 on the altitude through P)
      'V3 = If(h > 0.0001, F - R^2 / h n)',
      'M3 = F - R n', 'M4 = F + R n',
      // pair 2: VP1 and VP2, inverse about P with the horizon's radius R / cos rx
      'Rh = sqrt(R^2 + h^2)',
      'A = F + R t',
      'V1 = Point(horizon)',
      'a = Vector(P, V1) * t',
      'k = a / Rh',
      'V2 = P - Rh^2 / a t',
      'M1 = P + Rh t', 'M2 = P - Rh t',
      'radH = Segment(P, A)', 'swing = CircularArc(P, M1, A)',
      'rx = atan(m) / °', 'ry = atan(abs(k)) / °', 'rz = -atan(y(t) / x(t)) / °',
      'up = If(y(n) <= 0, "looking up", "looking down")',
      // k, 1/k from P; m, 1/m from f; written on their segments
      'seg1 = Segment(P, V1)', 'seg2 = Segment(P, V2)', 'seg3 = Segment(F, V3)', 'seg4 = Segment(F, P)',
      'tk = Text("k = " + abs(k), Midpoint(P, V1) + 0.5 n - 0.5 sgn(a) t)',
      'tik = Text("1/k = " + abs(1 / k), P - Min(0.6 abs(Rh^2 / a), 6) sgn(a) t + 0.5 n)',
      'tm = Text("m = " + m, Midpoint(F, P) + 0.3 t + 0.2 n)',
      'tim = Text("1/m = " + If(h > 0.0001, 1 / m, ∞), F - Min(0.5 R^2 / h, 4.2) n + 0.3 t)',
      // orthocentre: the triangle and the two altitudes not already drawn (the third is the vertical axis)
      'showO = Checkbox()', ['setValue', 'showO', 1], ['setCaption', 'showO', 'orthocentre: triangle and altitudes'], ['setLabelVisible', 'showO', true], ['setLabelStyle', 'showO', 3],
      'tri = Polygon(V1, V2, V3)',
      'alt1 = Segment(V1, ClosestPoint(Line(V2, V3), V1))', 'alt2 = Segment(V2, ClosestPoint(Line(V1, V3), V2))',
      // free handle: vanishing segments from VP1, VP2 and VP3, hidden with the checkbox
      'showH = Checkbox()', ['setValue', 'showH', 1], ['setCaption', 'showH', 'handle and vanishing lines'], ['setLabelVisible', 'showH', true], ['setLabelStyle', 'showH', 3],
      'dimC = Segment((-c, c + 0.6), (c, c + 0.6))', 'tC = Text("C", (-0.15, c + 1.2))',
      'radR = Segment(F, F + R (-sqrt(0.5), sqrt(0.5)))', 'tR = Text("R", F + R / 2 (-sqrt(0.5), sqrt(0.5)) + (-0.6, -0.4))',
      'H = (-2.5, -3)',
      'van1 = Segment(V1, H)', 'van2 = Segment(V2, H)', 'van3 = Segment(V3, H)',
      'info = Text("FoV = " + FoV + "°" + UnicodeToLetter(10) + "R = C / (2 tan(FoV/2)) = " + (R / (2 c)) + " C" + UnicodeToLetter(10) + "Rotation x: rx = atan(m) = " + rx + "° (" + up + ")" + UnicodeToLetter(10) + "Rotation y: ry = atan(k) = " + ry + "°" + UnicodeToLetter(10) + "Rotation z: rz = tilt = " + rz + "°" + UnicodeToLetter(10) + "Horizon radius R / cos rx = " + (Rh / R) + " R" + UnicodeToLetter(10) + "f = orthocentre of VP1, VP2, VP3")',
      ['setLabelVisible', 'F', false], ['setCaption', 'V1', 'VP1 (drag me)'], ['setCaption', 'V2', 'VP2'], ['setCaption', 'V3', 'VP3'], ['setCaption', 'P', 'P (drag me)'], ['setCaption', 'H', 'handle'],
      ['setCoords', 'V1', 3.72565, -1.81985], // R tan 35° / cos 20°: ry = 35°
      ['setCaption', 'M1', '45°'], ['setCaption', 'M2', '45°'], ['setCaption', 'M3', '45°'], ['setCaption', 'M4', '45°'], ['setCaption', 'A', 'A'],
      ['setVisible', 'n', false], ['setVisible', 't', false], ['setVisible', 'up', false]],
      [['setColor', 'tfov', GREEN]], [
      ['setColor', 'page', [200, 200, 200]], ['setFilling', 'page', 0.04], ['setLineThickness', 'page', 2],
      ['setColor', 'fov', GREEN], ['setLineThickness', 'fov', 6],
      ['setColor', 'dimC', [120, 120, 120]], ['setLineThickness', 'dimC', 3], ['setColor', 'tC', [120, 120, 120]],
      ['setColor', 'radR', GREEN], ['setLineThickness', 'radR', 4], ['setColor', 'tR', GREEN],
      ['setColor', 'radH', GREEN], ['setLineStyle', 'radH', 1], ['setLineThickness', 'radH', 3],
      ['setColor', 'swing', GREEN], ['setLineStyle', 'swing', 1], ['setLineThickness', 'swing', 3],
      ['setColor', 'A', GREEN], ['setPointSize', 'A', 4],
      ['setColor', 'horizon', BLUE], ['setLineThickness', 'horizon', 5],
      ['setColor', 'vert', GREY], ['setLineThickness', 'vert', 4],
      ['setColor', 'seg1', RED], ['setLineThickness', 'seg1', 7], ['setColor', 'seg2', PURPLE], ['setLineThickness', 'seg2', 7],
      ['setColor', 'seg3', BROWN], ['setLineThickness', 'seg3', 7], ['setColor', 'seg4', MAGENTA], ['setLineThickness', 'seg4', 7],
      ['setColor', 'tk', RED], ['setColor', 'tik', PURPLE], ['setColor', 'tm', MAGENTA], ['setColor', 'tim', BROWN], ['setColor', 'tF', [77, 77, 255]],
      ['setColor', 'tri', GREY], ['setFilling', 'tri', 0.05], ['setLineThickness', 'tri', 2],
      ['setColor', 'alt1', GREY], ['setLineStyle', 'alt1', 1], ['setLineThickness', 'alt1', 3],
      ['setColor', 'alt2', GREY], ['setLineStyle', 'alt2', 1], ['setLineThickness', 'alt2', 3],
      ['setColor', 'M1', GREEN], ['setColor', 'M2', GREEN], ['setColor', 'M3', GREEN], ['setColor', 'M4', GREEN],
      ['setPointSize', 'M1', 4], ['setPointSize', 'M2', 4], ['setPointSize', 'M3', 4], ['setPointSize', 'M4', 4],
      ['setColor', 'van1', ORANGE], ['setColor', 'van2', ORANGE], ['setColor', 'van3', ORANGE],
      ['setLineThickness', 'van1', 4], ['setLineThickness', 'van2', 4], ['setLineThickness', 'van3', 4],
      ['setColor', 'H', ORANGE], ['setPointSize', 'H', 6],
      ['setColor', 'V1', RED], ['setPointSize', 'V1', 7], ['setColor', 'V2', RED], ['setPointSize', 'V2', 6],
      ['setColor', 'V3', RED], ['setPointSize', 'V3', 7], ['setColor', 'P', MAGENTA], ['setPointSize', 'P', 6],
      ['setFixed', 'F', true], ['setFixed', 'A', true], ['setFixed', 'M1', true], ['setFixed', 'M2', true], ['setFixed', 'M3', true], ['setFixed', 'M4', true]]),
    showIf: { showH: ['H', 'van1', 'van2', 'van3'], showO: ['tri', 'alt1', 'alt2'] },
    layout: { FoV: [20, 30], showO: [20, 70], showH: [20, 100], info: [700, 490] }
  }
  ,
  // ---- Curvilinear perspective, step by step (doc 05) ----
  {
    name: '08-sphere-to-page',
    title: 'Curvilinear 1 · From the sphere to the page: r = R·g(θ)',
    doc: '05-curvilinear-perspective.md',
    blurb: 'Side view. The eye E sits at the centre of a sphere of radius R; the page is the line tangent to it at f. A direction P at angle θ from the line of sight lands on the page at a distance r from f, and only the rule for r changes. Linear (orange, Gridz today): the ray from E, r = R·tan θ, lost at 90°. Stereographic (green): the ray from S, the back of the sphere, r = 2R·tan(θ/2), still on the page past 90°. Equidistant (purple): the arc from f to P unrolled, r = R·θ. Red: any k, r = R·tan(kθ)/k (k = 1 linear, ½ stereographic, 0 equidistant).',
    view: [-6, 16, -4.5, 5],
    steps: [].concat(
      slider('R', 1, 4, 3), slider('th', 1, 179, 110), [
      'k = Slider(0, 1, 0.05, 1, 160, false, true, false, false)', ['setValue', 'k', 0.6],
      'E = (0, 0)', 'F = (0, R)', 'S = (0, -R)',
      'sphere = Circle(E, R)', 'page = Line(F, F + (1, 0))', 'sight = Segment(S, F)',
      'P = E + R (sin(th°), cos(th°))',
      'aTh = Angle(P, E, F)',
      'Lin = If(th < 90, (R tan(th°), R))', 'linRay = Segment(E, Lin)', 'toP = Segment(E, P)',
      'St = (2 R tan(th° / 2), R)', 'stRay = Segment(S, St)',
      'Eq = (R th°, R)', 'arc = CircularArc(E, P, F)',
      'Gk = If(k < 0.001, (R th°, R), If(k th < 90, (R tan(k th°) / k, R)))',
      'info = Text("θ = " + th + "°" + UnicodeToLetter(10) + "linear: r/R = tan θ = " + If(th < 90, "" + tan(th°), "off the page") + UnicodeToLetter(10) + "stereographic: r/R = 2 tan(θ/2) = " + (2 tan(th° / 2)) + UnicodeToLetter(10) + "equidistant: r/R = θ = " + th° + UnicodeToLetter(10) + "k = " + k + ": r/R = tan(kθ)/k = " + If(k < 0.001, "" + th°, If(k th < 90, "" + (tan(k th°) / k), "off the page")))',
      ['setCaption', 'F', 'f'], ['setCaption', 'E', 'E (eye)'], ['setCaption', 'S', 'S (back of the sphere)'], ['setCaption', 'P', 'P (direction θ)'],
      ['setCaption', 'Lin', 'linear'], ['setCaption', 'St', 'stereographic'], ['setCaption', 'Eq', 'equidistant'], ['setCaption', 'Gk', 'k']],
      label('aTh', 'θ'), label('page', 'page'), [
      ['setColor', 'sphere', GREY], ['setLineStyle', 'sphere', 1], ['setColor', 'sight', GREY], ['setLineStyle', 'sight', 1],
      ['setColor', 'page', BLUE], ['setLineThickness', 'page', 6], ['setColor', 'toP', GREY], ['setColor', 'aTh', GREY],
      ['setColor', 'linRay', ORANGE], ['setColor', 'Lin', ORANGE], ['setLineThickness', 'linRay', 4],
      ['setColor', 'stRay', GREEN], ['setColor', 'St', GREEN], ['setLineThickness', 'stRay', 4],
      ['setColor', 'arc', PURPLE], ['setColor', 'Eq', PURPLE], ['setLineThickness', 'arc', 6],
      ['setColor', 'Gk', RED], ['setPointSize', 'Gk', 7], ['setColor', 'P', BROWN],
      ['setFixed', 'E', true], ['setFixed', 'F', true], ['setFixed', 'S', true]]),
    layout: { R: [20, 30], th: [20, 70], k: [20, 110], info: [600, 500] }
  },
  {
    name: '09-g-curves',
    title: 'Curvilinear 2 · The curves g(θ): same middle, different edges',
    doc: '05-curvilinear-perspective.md',
    blurb: 'The rule of the previous model as a graph: angle from the line of sight across, distance from f (in R) up. tan θ (linear) leaves for infinity at 90°; 2 tan(θ/2) (stereographic) puts 90° at 2R and reaches 180°; θ (equidistant) is a straight line, 90° at πR/2. All three leave f with the same slope: the middle of the picture is the same for every k, only the edges differ. The red curve follows the k slider.',
    view: [-1, 8, -1, 7.5],
    steps: [].concat(
      slider('th', 0, 180, 60), [
      'k = Slider(0, 1, 0.05, 1, 160, false, true, false, false)', ['setValue', 'k', 0.75],
      'gLin(x) = If(0 <= x < 1.9, tan(x π / 4))',
      'gSt(x) = If(0 <= x < 3.9, 2 tan(x π / 8))',
      'gEq(x) = If(0 <= x <= 4, x π / 4)',
      'gK(x) = If(0 <= x <= 4, If(k < 0.001, x π / 4, If(k x < 1.98, tan(k x π / 4) / k)))',
      'axX = Segment((0, 0), (4.4, 0))', 'axY = Segment((0, 0), (0, 7))',
      'xTicks = Sequence(Text((45 j) + "°", (j - 0.25, -0.45)), j, 1, 4)',
      'yTicks = Sequence(Text(If(j == 1, "R", j + "R"), (-0.65, j - 0.15)), j, 1, 6)',
      'tTh = Text("θ", (4.55, -0.15))', 'tR = Text("r", (-0.15, 7.2))',
      'v90 = Segment((2, 0), (2, 7))', 'v180 = Segment((4, 0), (4, 7))',
      'm2R = Segment((0, 2), (2, 2))', 'mEq = Segment((0, π / 2), (2, π / 2))',
      'tLin = Text("tan θ (k = 1, linear)", (1.95, 6.5))',
      'tSt = Text("2 tan(θ/2) (k = ½, stereographic)", (4.1, 6.2))',
      'tEq = Text("θ (k = 0, equidistant)", (4.1, 3.1))',
      'Pk = If(k < 0.001 || k th < 177, (th / 45, gK(th / 45)))', 'drop = Segment((th / 45, 0), Pk)',
      'info = Text("θ = " + th + "°   k = " + k + UnicodeToLetter(10) + "r/R = tan(kθ)/k = " + If(Defined(Pk), "" + y(Pk), "off the page") + UnicodeToLetter(10) + "dashed: 90° lands at 2R (stereographic)" + UnicodeToLetter(10) + "and at πR/2 (equidistant)")'], [
      ['setColor', 'gLin', ORANGE], ['setLineThickness', 'gLin', 5], ['setColor', 'tLin', ORANGE],
      ['setColor', 'gSt', GREEN], ['setLineThickness', 'gSt', 5], ['setColor', 'tSt', GREEN],
      ['setColor', 'gEq', PURPLE], ['setLineThickness', 'gEq', 5], ['setColor', 'tEq', PURPLE],
      ['setColor', 'gK', RED], ['setLineThickness', 'gK', 3], ['setLineStyle', 'gK', 1],
      ['setColor', 'Pk', RED], ['setPointSize', 'Pk', 6], ['setColor', 'drop', RED], ['setLineStyle', 'drop', 1],
      ['setColor', 'axX', GREY], ['setColor', 'axY', GREY], ['setColor', 'v90', GREY], ['setColor', 'v180', GREY],
      ['setLineStyle', 'v90', 1], ['setLineStyle', 'v180', 1],
      ['setColor', 'm2R', GREEN], ['setLineStyle', 'm2R', 1], ['setColor', 'mEq', PURPLE], ['setLineStyle', 'mEq', 1],
      ['setLabelVisible', 'Pk', false]]),
    layout: { th: [20, 30], k: [20, 70], info: [600, 470] }
  },
  {
    name: '10-vp-and-anti-vp',
    title: 'Curvilinear 3 · A line has two ends: VP and anti-VP',
    doc: '05-curvilinear-perspective.md',
    blurb: 'A 3D line runs to its VP (direction θ) and comes from its anti-VP (the opposite direction, 180° − θ, on the other side of f). One row per projection, R = 2, small ticks at 90°. Linear: the two ends are never both on the page. Stereographic: they multiply to (2R)², the inversion of model 06 on a circle twice as big. Equidistant: they add up to πR. Bottom row: any k; below ½ both ends always fit, which is what makes five- and six-point grids.',
    view: [-14, 14, -6.5, 6.5],
    steps: [].concat(
      slider('th', 1, 179, 40), [
      'k = Slider(0, 1, 0.05, 1, 160, false, true, false, false)', ['setValue', 'k', 0.35],
      'rowL = Line((0, 4.5), (1, 4.5))', 'rowS = Line((0, 1.5), (1, 1.5))', 'rowE = Line((0, -1.5), (1, -1.5))', 'rowK = Line((0, -4.5), (1, -4.5))',
      'F1 = (0, 4.5)', 'F2 = (0, 1.5)', 'F3 = (0, -1.5)', 'F4 = (0, -4.5)',
      'VL = If(th < 90, (2 tan(th°), 4.5))', 'AL = If(th > 90, (-2 tan((180 - th)°), 4.5))',
      'VS = (4 tan(th° / 2), 1.5)', 'AS = (-4 tan((180 - th)° / 2), 1.5)',
      'VE = (2 th°, -1.5)', 'AE = (-2 (180 - th)°, -1.5)',
      'VK = If(k < 0.001, (2 th°, -4.5), If(k th < 90, (2 tan(k th°) / k, -4.5)))',
      'AK = If(k < 0.001, (-2 (180 - th)°, -4.5), If(k (180 - th) < 90, (-2 tan(k (180 - th)°) / k, -4.5)))',
      'T1 = (4, 1.5)', 'T2 = (-4, 1.5)', 'T3 = (π, -1.5)', 'T4 = (-π, -1.5)',
      'T5 = If(k < 0.999, (If(k < 0.001, π, 2 tan(k 90°) / k), -4.5))', 'T6 = If(k < 0.999, (-x(T5), -4.5))',
      'nL = Text("linear (k = 1)", (-13.5, 5.3))', 'nS = Text("stereographic (k = ½)", (-13.5, 2.3))',
      'nE = Text("equidistant (k = 0)", (-13.5, -0.7))', 'nK = Text("k = " + k, (-13.5, -3.7))',
      'rL = Text("never both on the page", (5, 5.1))',
      'rS = Text("|VP| · |anti-VP| = " + (x(VS) abs(x(AS))) + " = (2R)²", (5, 2.1))',
      'rE = Text("|VP| + |anti-VP| = " + (x(VE) - x(AE)) + " = πR", (5, -0.9))',
      'rK = Text(If(Defined(VK) && Defined(AK), "both ends on the page", "one end off the page"), (5, -3.9))',
      'info = Text("VP at θ = " + th + "°, anti-VP at 180° − θ = " + (180 - th) + "° on the other side of f")',
      ['setCaption', 'F1', 'f'], ['setCaption', 'F2', 'f'], ['setCaption', 'F3', 'f'], ['setCaption', 'F4', 'f'],
      ['setCaption', 'VL', 'VP'], ['setCaption', 'VS', 'VP'], ['setCaption', 'VE', 'VP'], ['setCaption', 'VK', 'VP'],
      ['setCaption', 'AL', 'anti-VP'], ['setCaption', 'AS', 'anti-VP'], ['setCaption', 'AE', 'anti-VP'], ['setCaption', 'AK', 'anti-VP']],
      ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'].reduce(function (a, t) {
        return a.concat([['setCaption', t, '90°'], ['setColor', t, GREY], ['setPointSize', t, 3], ['setFixed', t, true]]);
      }, []), [
      ['setColor', 'rowL', ORANGE], ['setColor', 'rowS', GREEN], ['setColor', 'rowE', PURPLE], ['setColor', 'rowK', RED],
      ['setLineThickness', 'rowL', 4], ['setLineThickness', 'rowS', 4], ['setLineThickness', 'rowE', 4], ['setLineThickness', 'rowK', 4],
      ['setColor', 'nL', ORANGE], ['setColor', 'nS', GREEN], ['setColor', 'nE', PURPLE], ['setColor', 'nK', RED],
      ['setColor', 'VL', RED], ['setColor', 'VS', RED], ['setColor', 'VE', RED], ['setColor', 'VK', RED],
      ['setColor', 'AL', BLUE], ['setColor', 'AS', BLUE], ['setColor', 'AE', BLUE], ['setColor', 'AK', BLUE],
      ['setPointSize', 'VL', 6], ['setPointSize', 'VS', 6], ['setPointSize', 'VE', 6], ['setPointSize', 'VK', 6],
      ['setPointSize', 'AL', 6], ['setPointSize', 'AS', 6], ['setPointSize', 'AE', 6], ['setPointSize', 'AK', 6],
      ['setFixed', 'F1', true], ['setFixed', 'F2', true], ['setFixed', 'F3', true], ['setFixed', 'F4', true]]),
    layout: { th: [20, 30], k: [20, 70], info: [20, 600] }
  },
  {
    name: '11-stereographic-compass',
    title: 'Curvilinear 4 · Stereographic lines with a compass',
    doc: '05-curvilinear-perspective.md',
    blurb: 'In stereographic perspective every line is an exact circle. Drag the VP: its anti-VP is found by inversion in the 2R circle (the 90° ring) and a half turn, so f·VP × f·anti-VP = (2R)². Every line of that family is a circle through both points: its centre is on their perpendicular bisector (drag the centre). Check: each circle crosses the 2R ring at two diametrically opposite points (the dashed diameter goes through f). The checkbox draws the whole family at equal angles; the straight one goes through f.',
    view: [-12.5, 12.5, -8, 8],
    steps: [].concat(
      slider('R', 1, 3, 2), [
      'n = Slider(2, 16, 1, 1, 160, false, true, false, false)', ['setValue', 'n', 8],
      'F = (0, 0)',
      'ring = Circle(F, 2 R)', 'ringR = Circle(F, R)',
      'V = (3, 1.5)',
      'A = F - 4 R^2 / Distance(F, V)^2 (V - F)',
      'bis = PerpendicularBisector(V, A)',
      'C = Point(bis)',
      'circ = Circle(C, V)',
      'X1 = Intersect(circ, ring, 1)', 'X2 = Intersect(circ, ring, 2)', 'diam = Segment(X1, X2)',
      'showP = Checkbox()', ['setValue', 'showP', 1], ['setCaption', 'showP', 'whole family'], ['setLabelVisible', 'showP', true], ['setLabelStyle', 'showP', 3],
      'pencil = Sequence(Circle(Midpoint(V, A) + Distance(V, A) / 2 cot(j 180° / n) UnitPerpendicularVector(Vector(V, A)), V), j, 1, n - 1)',
      'straight = Line(V, A)',
      'info = Text("f·VP × f·anti-VP = " + (Distance(F, V) Distance(F, A)) + " = (2R)² = " + (4 R^2) + UnicodeToLetter(10) + "X1 X2 = " + Distance(X1, X2) + " = 4R: a diameter of the 2R ring")',
      ['setCaption', 'F', 'f'], ['setCaption', 'V', 'VP (drag me)'], ['setCaption', 'A', 'anti-VP'], ['setCaption', 'C', 'centre (drag me)'],
      ['setCoords', 'C', -2, 2.4]],
      label('ring', '90° ring (2R)'), label('ringR', 'R'), [
      ['setColor', 'ring', GREEN], ['setLineThickness', 'ring', 6], ['setColor', 'ringR', GREY], ['setLineStyle', 'ringR', 1],
      ['setColor', 'bis', GREY], ['setLineStyle', 'bis', 1],
      ['setColor', 'circ', ORANGE], ['setLineThickness', 'circ', 6], ['setColor', 'C', ORANGE],
      ['setColor', 'diam', GREEN], ['setLineStyle', 'diam', 1], ['setColor', 'X1', GREEN], ['setColor', 'X2', GREEN],
      ['setColor', 'pencil', PURPLE], ['setLineThickness', 'pencil', 2], ['setColor', 'straight', PURPLE], ['setLineThickness', 'straight', 2],
      ['setColor', 'V', RED], ['setPointSize', 'V', 7], ['setColor', 'A', BLUE], ['setPointSize', 'A', 6],
      ['setFixed', 'F', true]]),
    showIf: { showP: ['pencil', 'straight'] },
    layout: { R: [20, 30], n: [20, 70], showP: [20, 110], info: [20, 580] }
  },
  {
    name: '12-stereographic-grid',
    title: 'Curvilinear 5 · A rotatable curved grid, drawn with circles',
    doc: '05-curvilinear-perspective.md',
    blurb: 'Model 11 for the three box axes at once, with the Gridz camera: rx, ry, rz turn the box, the FoV sets R (stereographic: R = C / (4 tan(FoV/4)), up to 360°). Each axis gives a VP and its anti-VP (rVP and r′, lVP and l′, tVP and t′); its family is the pencil of circles through them. The horizon (blue) is a straight line only at rx = 0; tilt the camera and it bends into an arc, the "planet" curve. The 90° ring is the 2R circle.',
    view: [-12.5, 12.5, -8, 8],
    steps: [].concat(
      slider('FoV', 30, 350, 180), slider('rx', -89, 89, 15), slider('ry', -89, 89, 35), slider('rz', -180, 180, 0), [
      'n = Slider(2, 16, 1, 1, 160, false, true, false, false)', ['setValue', 'n', 8],
      'c = 5',
      'page = Polygon((-c, -c), (c, -c), (c, c), (-c, c))',
      'R = c / (2 tan(FoV° / 4))',
      'F = (0, 0)', 'ring = Circle(F, 2 R)',
      'cx = cos(rx°)', 'sx = sin(rx°)', 'cy = cos(ry°)', 'sy = sin(ry°)', 'cz = cos(rz°)', 'sz = sin(rz°)',
      // box axes in the camera frame (y down), as curved-math.js: r = (sin ry, 0, cos ry), l = (-cos ry, 0, sin ry), t = up; tilt by rx, roll by rz
      'ar1 = sy cz - cy sx sz', 'ar2 = sy sz + cy sx cz', 'ar3 = cy cx',
      'al1 = -cy cz - sy sx sz', 'al2 = -cy sz + sy sx cz', 'al3 = sy cx',
      'at1 = cx sz', 'at2 = -cx cz', 'at3 = sx',
      // stereographic: a direction (a1, a2, a3) lands at f + 2R (a1, a2) / (1 + a3); the opposite one at f - 2R (a1, a2) / (1 - a3)
      'Vr = F + 2 R / (1 + ar3) (ar1, -ar2)', 'Ar = F - 2 R / (1 - ar3) (ar1, -ar2)',
      'Vl = F + 2 R / (1 + al3) (al1, -al2)', 'Al = F - 2 R / (1 - al3) (al1, -al2)',
      'Vt = F + 2 R / (1 + at3) (at1, -at2)', 'At = F - 2 R / (1 - at3) (at1, -at2)',
      'famR = Sequence(Circle(Midpoint(Vr, Ar) + Distance(Vr, Ar) / 2 cot(j 180° / n) UnitPerpendicularVector(Vector(Vr, Ar)), Vr), j, 1, n - 1)',
      'famL = Sequence(Circle(Midpoint(Vl, Al) + Distance(Vl, Al) / 2 cot(j 180° / n) UnitPerpendicularVector(Vector(Vl, Al)), Vl), j, 1, n - 1)',
      'famT = Sequence(Circle(Midpoint(Vt, At) + Distance(Vt, At) / 2 cot(j 180° / n) UnitPerpendicularVector(Vector(Vt, At)), Vt), j, 1, n - 1)',
      'lineR = Line(Vr, Ar)', 'lineL = Line(Vl, Al)', 'lineT = Line(Vt, At)',
      'hArc = If(abs(sx) > 0.0001, Circle(Vr, Vl, Ar))', 'hLine = If(abs(sx) <= 0.0001, Line(Vr, Vl))',
      'info = Text("stereographic (k = ½), FoV = " + FoV + "°" + UnicodeToLetter(10) + "R = C / (4 tan(FoV/4)) = " + (R / (2 c)) + " C" + UnicodeToLetter(10) + "every grid line is a circle through a VP and its opposite end" + UnicodeToLetter(10) + "horizon " + If(abs(sx) > 0.0001, "bent (rx ≠ 0)", "straight through f (rx = 0)"))',
      ['setCaption', 'F', 'f'], ['setCaption', 'Vr', 'rVP'], ['setCaption', 'Ar', 'r′'], ['setCaption', 'Vl', 'lVP'], ['setCaption', 'Al', 'l′'],
      ['setCaption', 'Vt', 'tVP'], ['setCaption', 'At', 't′']],
      label('ring', '90° ring (2R)'), [
      ['setColor', 'page', [200, 200, 200]], ['setFilling', 'page', 0.04], ['setLineThickness', 'page', 2],
      ['setColor', 'ring', GREEN], ['setLineThickness', 'ring', 4], ['setLineStyle', 'ring', 1],
      ['setColor', 'famR', ORANGE], ['setColor', 'lineR', ORANGE], ['setLineThickness', 'famR', 2], ['setLineThickness', 'lineR', 2],
      ['setColor', 'famL', PURPLE], ['setColor', 'lineL', PURPLE], ['setLineThickness', 'famL', 2], ['setLineThickness', 'lineL', 2],
      ['setColor', 'famT', BROWN], ['setColor', 'lineT', BROWN], ['setLineThickness', 'famT', 2], ['setLineThickness', 'lineT', 2],
      ['setColor', 'hArc', BLUE], ['setColor', 'hLine', BLUE], ['setLineThickness', 'hArc', 7], ['setLineThickness', 'hLine', 7],
      ['setColor', 'Vr', RED], ['setColor', 'Vl', RED], ['setColor', 'Vt', RED], ['setColor', 'Ar', BLUE], ['setColor', 'Al', BLUE], ['setColor', 'At', BLUE],
      ['setPointSize', 'Vr', 6], ['setPointSize', 'Vl', 6], ['setPointSize', 'Vt', 6],
      ['setFixed', 'F', true]]),
    layout: { FoV: [20, 30], rx: [20, 70], ry: [20, 110], rz: [20, 150], n: [20, 190], info: [20, 540] }
  }
];
