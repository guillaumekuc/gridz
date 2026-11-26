/* Curvilinear perspective for Gridz: the maths behind curved-grid.html and docs/05-curvilinear-perspective.md.
 * Works in document pixels, y down, like gridz-math.js. Camera frame: x right, y down, z = line of sight.
 * One idea: rotate on the view sphere (same camera as linear perspective), then map the sphere to the page
 * with a radial function r = g(theta). Only g changes between linear and curved. */
(function (root) {
  var D = Math.PI / 180, HALF = Math.PI / 2;

  // g_k(theta) / R: k = 1 linear (tan), k = 1/2 stereographic (2 tan(theta/2)), k -> 0 equidistant (theta).
  function g(k, t) { return k < 1e-6 ? t : Math.tan(k * t) / k; }
  function gInv(k, r) { return k < 1e-6 ? r : Math.atan(k * r) / k; }       // r in units of R
  function maxTheta(k) { return k < 1e-6 ? Math.PI : Math.min(Math.PI, HALF / k); } // where g blows up or the sphere ends
  function projName(k) {
    if (k > 0.995) return 'linear (gnomonic)';
    if (Math.abs(k - 0.5) < 0.005) return 'stereographic';
    if (k < 0.005) return 'equidistant fisheye';
    return 'in between';
  }

  // R so that theta = FoV/2 lands on the canvas edge (canvasUnit px). k = 1 gives Gridz's R = cu / tan(FoV/2).
  function radius(cu, fovDeg, k) { return cu / g(k, Math.min(fovDeg * D / 2, maxTheta(k) * 0.999)); }
  function maxFov(k) { return Math.min(360, 2 * maxTheta(k) / D); }

  // Camera rotation, Gridz names: ry turns the box (rVP at R tan ry for k = 1), rx tilts the camera up
  // (tVP at R cot rx above f for k = 1), rz rolls the picture around f.
  function rotate(v, s) {
    var x = v[0], y = v[1], z = v[2], c = Math.cos(s.rx * D), n = Math.sin(s.rx * D);
    var y1 = y * c + z * n, z1 = -y * n + z * c;                   // tilt up by rx
    var cz = Math.cos(s.rz * D), sz = Math.sin(s.rz * D);
    return [x * cz - y1 * sz, x * sz + y1 * cz, z1];                // roll by rz
  }
  // The box's three axes before the camera turns: r and l horizontal, t up (y down, so -y).
  function axes(s) {
    var c = Math.cos(s.ry * D), n = Math.sin(s.ry * D);
    return { r: rotate([n, 0, c], s), l: rotate([-c, 0, n], s), t: rotate([0, -1, 0], s) };
  }

  // Direction (unit, camera frame) -> page point, or null outside the valid part of the sphere.
  function project(d, s, R) {
    var t = Math.acos(Math.max(-1, Math.min(1, d[2])));
    if (t >= maxTheta(s.k) - 1e-4) return null;
    var r = R * g(s.k, t), h = Math.hypot(d[0], d[1]);
    if (h < 1e-12) return { x: s.fx, y: s.fy, theta: t, r: 0 };
    return { x: s.fx + r * d[0] / h, y: s.fy + r * d[1] / h, theta: t, r: r };
  }
  // Page point -> direction (the inverse, what a curved Grab would use).
  function unproject(p, s, R) {
    var dx = p.x - s.fx, dy = p.y - s.fy, r = Math.hypot(dx, dy), t = gInv(s.k, r / R);
    if (r < 1e-12) return [0, 0, 1];
    var sn = Math.sin(t);
    return [sn * dx / r, sn * dy / r, Math.cos(t)];
  }

  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }

  // Every 3D line parallel to a lies in a plane through the eye that contains a; on the sphere it is the
  // half great circle from a (its VP) to -a (its anti-VP). The planes form a pencil around a: n = 'lines'
  // planes at equal angles alpha. Each half circle is sampled and projected; polylines break where the
  // projection is undefined. Returns arrays of polylines ([ [x,y], ... ]).
  function family(a, s, R, n, samples) {
    var ref = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    var p = norm(cross(a, ref)), q = cross(a, p), out = [];
    for (var i = 0; i < n; i++) {
      var al = Math.PI * 2 * i / n, nrm = [Math.cos(al) * p[0] + Math.sin(al) * q[0], Math.cos(al) * p[1] + Math.sin(al) * q[1],
        Math.cos(al) * p[2] + Math.sin(al) * q[2]];
      var m = cross(nrm, a), cur = [];
      for (var j = 1; j < samples; j++) {
        var t = Math.PI * j / samples, c = Math.cos(t), sn = Math.sin(t);
        var pt = project([c * a[0] + sn * m[0], c * a[1] + sn * m[1], c * a[2] + sn * m[2]], s, R);
        var last = cur[cur.length - 1];
        // a curve passing close behind the eye wraps round the rim (k < 1/2): cut it there
        if (pt && last && Math.hypot(pt.x - last[0], pt.y - last[1]) > 0.3 * R) { if (cur.length > 1) out.push(cur); cur = []; }
        if (pt) cur.push([pt.x, pt.y]);
        else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; }
      }
      if (cur.length > 1) out.push(cur);
    }
    return out;
  }

  function circumcircle(A, B, C) {
    var d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
    if (Math.abs(d) < 1e-9) return null;
    var a2 = A[0] * A[0] + A[1] * A[1], b2 = B[0] * B[0] + B[1] * B[1], c2 = C[0] * C[0] + C[1] * C[1];
    var x = (a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d;
    var y = (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d;
    return { x: x, y: y, r: Math.hypot(A[0] - x, A[1] - y) };
  }

  root.CurvedMath = { g: g, gInv: gInv, maxTheta: maxTheta, maxFov: maxFov, projName: projName, radius: radius,
    rotate: rotate, axes: axes, project: project, unproject: unproject, family: family, circumcircle: circumcircle };
  if (typeof module !== 'undefined') module.exports = root.CurvedMath;
})(typeof window !== 'undefined' ? window : this);
