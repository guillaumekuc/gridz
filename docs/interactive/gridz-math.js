/* Gridz geometry, ported from com.guillaumekuc.gridz/Host/hostScript.jsx
 * so the docs and interactive pages run the same formulas as the plugin.
 * Coordinates: Photoshop document pixels, origin top-left, y pointing down.
 * Angles in the state are degrees, as in the panel.
 */
(function (global) {
  'use strict';
  var D2R = Math.PI / 180;
  var ANGLE_EPS = 0.01; // degrees: as ANGLE_EPSILON in hostScript.jsx
  function near(a, b) { return Math.abs(a - b) < ANGLE_EPS; }
  // rx and rx ± 180° give the same grid: keep the one closest to the previous value (hostScript nearestHalfTurn()).
  function nearestHalfTurn(a, prev) {
    while (a - prev > 90) a -= 180;
    while (a - prev < -90) a += 180;
    if (a > 180 + ANGLE_EPS) a -= 360;
    if (a < -180 - ANGLE_EPS) a += 360;
    return a;
  }

  // calculateCanvasUnit(): the half-extent the FoV is measured across.
  function canvasUnit(s) {
    if (s.axis === 'h') return s.w / 2;
    if (s.axis === 'v') return s.h / 2;
    return Math.round(Math.sqrt(s.w * s.w + s.h * s.h) / 2); // 'k' = diagonal
  }

  // radius = distance eye -> picture plane, in px.
  function radius(s) {
    return canvasUnit(s) / Math.tan((s.fov * D2R) / 2);
  }

  // Signed VP distances from f, in radius units (calculatePointCoordinates()).
  function distances(s) {
    var ry = s.ry, rx = s.rx;
    return {
      l: near(ry, 0) ? -Infinity : (near(Math.abs(ry), 180) ? Infinity : Math.tan((ry - 90) * D2R)),
      r: near(ry, 90) ? Infinity : (near(ry, -90) ? -Infinity : Math.tan(ry * D2R)),
      t: near(rx, 0) ? -Infinity : (near(Math.abs(rx), 180) ? Infinity : Math.tan((rx - 90) * D2R)),
      b: near(rx, 90) ? Infinity : (near(rx, -90) ? -Infinity : Math.tan(rx * D2R))
    };
  }

  // Forward model: panel values -> the 4 vanishing points.
  function vanishingPoints(s) {
    var R = radius(s), d = distances(s), z = s.rz * D2R;
    var c = Math.cos(z), sn = Math.sin(z);
    function pt(k, ux, uy) {
      var x = s.fx + d[k] * ux * R, y = s.fy + d[k] * uy * R;
      return { x: isNaN(x) ? s.fx : x, y: isNaN(y) ? s.fy : y, d: d[k] };
    }
    return {
      R: R,
      l: pt('l', c, sn),   // horizon axis  (cos rz,  sin rz)
      r: pt('r', c, sn),
      t: pt('t', -sn, c),  // vertical axis (-sin rz, cos rz)
      b: pt('b', -sn, c)
    };
  }

  // Clip the infinite line through (x,y) with direction (dx,dy) to the canvas.
  function clipLine(x, y, dx, dy, w, h) {
    var t0 = -Infinity, t1 = Infinity;
    var p = [-dx, dx, -dy, dy], q = [x, w - x, y, h - y];
    for (var i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return null; continue; }
      var t = q[i] / p[i];
      if (p[i] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (t0 > t1) return null;
    return [x + t0 * dx, y + t0 * dy, x + t1 * dx, y + t1 * dy];
  }

  // rayTracing(x,y): a fan of lines through a finite VP.
  function fan(x, y, w, h, maxRays) {
    var minA, dA, n, first;
    if (x >= 0 && x <= w && y >= 0 && y <= h) {
      minA = 0; dA = 180; n = maxRays / 2;        // inside: full lines, so 180° covers every direction
    } else {
      function slope(dy, dx) {
        return Math.abs(dx) < 1e-4 ? (dy >= 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan(dy / dx);
      }
      var tl = slope(y, x), tr = slope(y, x - w), bl = slope(y - h, x), br = slope(y - h, x - w);
      if (x > 0 && x < w && y < 0) { tl += Math.PI; bl += Math.PI; }
      if (x > 0 && x < w && y > h) { tr += Math.PI; br += Math.PI; }
      var mx = Math.max(tl, tr, bl, br), mn = Math.min(tl, tr, bl, br);
      minA = mn / D2R; dA = (mx - mn) / D2R; n = maxRays / 2;
    }
    first = dA === 180 ? n - 1 : n;               // the 180° ray is the 0° line again
    var out = [], inc = dA / n;
    for (var i = first; i >= 0; i--) {
      var a = (minA + i * inc) * D2R;
      var seg = clipLine(x, y, Math.cos(a), Math.sin(a), w, h);
      if (seg) out.push(seg);
    }
    return out;
  }

  // paralellRaysTracing(angle): VP at infinity -> evenly spaced parallels.
  function parallels(angleRad, w, h, maxRays) {
    var n = maxRays / 2, out = [], i;
    var dx = Math.cos(angleRad), dy = Math.sin(angleRad);
    if (Math.abs(dx) < 1e-9) {
      for (i = n; i >= 0; i--) out.push([i * w / n, 0, i * w / n, h]);
      return out;
    }
    var m = dy / dx, minO, maxO;
    if (m >= 0) { maxO = h; minO = -m * w; } else { maxO = h - m * w; minO = 0; }
    var inc = (maxO - minO) / n;
    for (i = n; i >= 0; i--) {
      var seg = clipLine(0, minO + i * inc, 1, m, w, h);
      if (seg) out.push(seg);
    }
    return out;
  }

  // construct(): which 3 families are drawn, and whether each is a fan or parallels.
  var CYCLES = { top: ['t', 'l', 'r'], right: ['r', 't', 'b'], bottom: ['b', 'r', 'l'], left: ['l', 'b', 't'] };
  function families(s) {
    var vp = vanishingPoints(s), z = s.rz * D2R, n = s.rays || 72;
    var atInf = {
      l: near(s.ry, 0) || near(Math.abs(s.ry), 180),
      t: near(s.rx, 0) || near(Math.abs(s.rx), 180),
      r: near(Math.abs(s.ry), 90),
      b: near(Math.abs(s.rx), 90)
    };
    var angle = { l: z, r: z, t: z + Math.PI / 2, b: z + Math.PI / 2 };
    var res = {};
    CYCLES[s.cycle || 'top'].forEach(function (k) {
      res[k] = atInf[k] || !isFinite(vp[k].x) || !isFinite(vp[k].y)
        ? parallels(angle[k], s.w, s.h, n)
        : fan(vp[k].x, vp[k].y, s.w, s.h, n);
    });
    return { vp: vp, lines: res };
  }

  function wrapRad(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }
  function toLocal(p, s) { // rotate a point -rz around f (the "$" variables)
    var z = -s.rz * D2R, x = p.x - s.fx, y = p.y - s.fy;
    return { x: Math.cos(z) * x - Math.sin(z) * y, y: Math.sin(z) * x + Math.cos(z) * y };
  }

  // grab(): one VP was moved -> new rz and ry (or rx). Returns a new state.
  function grab(s, key, p) {
    var n = Object.assign({}, s);
    if (key === 'f') { n.fx = p.x; n.fy = p.y; return n; }
    var R = radius(s), q = toLocal(p, s), z = s.rz * D2R, dz, d;
    if (key === 'l' || key === 'r') {
      d = Math.sign(q.x) * Math.hypot(q.x, q.y);
      dz = Math.asin(q.y / d);
      n.ry = nearestHalfTurn((Math.atan(d / R) + (key === 'l' ? Math.PI / 2 : 0)) / D2R, s.ry);
    } else {
      d = Math.sign(q.y) * Math.hypot(q.x, q.y);
      dz = (q.y < 0 ? 1 : -1) * Math.sign(q.x) * Math.acos(q.y / d);
      n.rx = nearestHalfTurn((Math.atan(d / R) + (key === 't' ? Math.PI / 2 : 0)) / D2R, s.rx);
    }
    if (!isFinite(dz)) dz = 0;
    n.rz = wrapRad(z + dz) / D2R;
    return n;
  }

  // twoLinesCrossPoint(): intersection of line (p1,p2) and line (p3,p4).
  function cross(p1, p2, p3, p4) {
    var d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(d) < 1e-9) return null;
    var a = p1.x * p2.y - p1.y * p2.x, b = p3.x * p4.y - p3.y * p4.x;
    return { x: (a * (p3.x - p4.x) - (p1.x - p2.x) * b) / d, y: (a * (p3.y - p4.y) - (p1.y - p2.y) * b) / d };
  }

  // perspectiveMatch(), 'top' cycle: lVP, rVP, tVP -> f, rz, fov, ry, rx.
  function match(L, Rv, T, base) {
    var s = Object.assign({}, base);
    var ux = Rv.x - L.x, uy = Rv.y - L.y, len2 = ux * ux + uy * uy;
    if (len2 < 1e-9) return { error: 'lVP and rVP coincide' };
    var t = ((T.x - L.x) * ux + (T.y - L.y) * uy) / len2;   // foot of the perpendicular from tVP
    if (t < 0 || t > 1) return { error: 'f falls outside [lVP, rVP]: both points are on the same side' };
    s.fx = L.x + t * ux; s.fy = L.y + t * uy;
    var z = Math.atan2(uy, ux);                              // horizon direction, l -> r
    s.rz = z / D2R;
    var loc = function (p) { var x = p.x - s.fx, y = p.y - s.fy;
      return { x: Math.cos(-z) * x - Math.sin(-z) * y, y: Math.sin(-z) * x + Math.cos(-z) * y }; };
    var l = loc(L), r = loc(Rv), tt = loc(T);
    var Rpx = Math.sqrt(Math.abs(l.x * r.x));
    s.fov = 2 * Math.atan(canvasUnit(s) / Rpx) / D2R;
    s.ry = (Math.atan(l.x / Rpx) + Math.PI / 2) / D2R;
    s.rx = (Math.atan(tt.y / Rpx) + Math.PI / 2) / D2R;
    return { state: s, R: Rpx };
  }

  global.GridzMath = {
    canvasUnit: canvasUnit, radius: radius, distances: distances,
    vanishingPoints: vanishingPoints, families: families, fan: fan, parallels: parallels,
    clipLine: clipLine, grab: grab, nearestHalfTurn: nearestHalfTurn, cross: cross, match: match, CYCLES: CYCLES
  };
})(this);
