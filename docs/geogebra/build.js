/* Builds the GeoGebra files from constructions.js in headless Chromium,
 * with the official GeoGebra app (needs internet), so every .ggb is saved by GeoGebra itself.
 *   PLAYWRIGHT_CORE=<path to node_modules/playwright-core> [CHROMIUM=<chrome.exe>] node docs/geogebra/build.js
 * Writes <name>.ggb, <name>.png and index.html next to this script.
 */
'use strict';
var fs = require('fs'), path = require('path');
var pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
var constructions = require('./constructions.js');
var W = 1000, H = 640, OUT = __dirname;

var PAGE = '<!doctype html><html><body style="margin:0"><div id="ggb"></div>' +
  '<script src="https://www.geogebra.org/apps/deployggb.js"></script><script>' +
  'new GGBApplet({appName:"classic",width:' + W + ',height:' + H + ',perspective:"G",showToolBar:false,' +
  'showMenuBar:false,showAlgebraInput:false,showResetIcon:true,enableShiftDragZoom:true,' +
  'appletOnLoad:function(api){window.api=api;}},true).inject("ggb");</script></body></html>';

function build(c) {
  var api = window.api, errors = [];
  api.newConstruction();
  api.setRounding('2');
  c.steps.filter(function (s) { return typeof s === 'string'; }).forEach(function (s) {
    if (!api.evalCommand(s)) errors.push(s);
  });
  api.getAllObjectNames().forEach(function (n) {
    var t = api.getObjectType(n);
    api.setLabelVisible(n, t === 'point');
    if (t === 'point') api.setLabelStyle(n, 3);
  });
  c.steps.filter(function (s) { return typeof s !== 'string'; }).forEach(function (s) {
    var args = s.slice(1).reduce(function (a, x) { return a.concat(x); }, []);
    if (typeof api[s[0]] !== 'function') errors.push('no api.' + s[0]); else api[s[0]].apply(api, args);
  });
  Object.keys(c.showIf || {}).forEach(function (box) {
    c.showIf[box].forEach(function (n) {
      api.evalXML(api.getXML(n).replace('</element>', '<condition showObject="' + box + '"/></element>'));
    });
  });
  Object.keys(c.layout).forEach(function (n) {
    var p = c.layout[n], xml = api.getXML(n);
    if (/<slider /.test(xml)) {
      api.setLabelVisible(n, true); api.setLabelStyle(n, 1); xml = api.getXML(n);
      xml = xml.replace(/<slider ([^>]*?)\/>/, function (m, a) {
        a = a.replace(/\s*\b(x|y|fixed)="[^"]*"/g, '');
        return '<slider ' + a + ' x="' + p[0] + '" y="' + p[1] + '" fixed="true"/>';
      });
    } else {
      xml = xml.replace(/<absoluteScreenLocation[^>]*\/>/, '').replace(/<startPoint[^>]*\/>/, '')
        .replace('</element>', '<absoluteScreenLocation x="' + p[0] + '" y="' + p[1] + '"/></element>');
    }
    api.evalXML(xml);
  });
  api.setAxesVisible(false, false);
  api.setGridVisible(false);
  // keep 1:1 units (circles stay circles): grow the shorter side of the view
  var v = c.view, cx = (v[0] + v[1]) / 2, cy = (v[2] + v[3]) / 2, hw = (v[1] - v[0]) / 2, hh = (v[3] - v[2]) / 2;
  if (hw / hh > c.aspect) hh = hw / c.aspect; else hw = hh * c.aspect;
  api.setCoordSystem(cx - hw, cx + hw, cy - hh, cy + hh);
  return errors;
}

(async function () {
  var browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  var page = await browser.newPage({ viewport: { width: W, height: H } });
  // a real origin: GeoGebra does not start from about:blank
  await page.route('https://gridz.local/', function (r) { r.fulfill({ contentType: 'text/html', body: PAGE }); });
  await page.goto('https://gridz.local/');
  await page.waitForFunction(function () { return !!window.api; }, null, { timeout: 60000 });
  var cards = [];
  for (var i = 0; i < constructions.length; i++) {
    var c = constructions[i]; c.aspect = W / H;
    var errors = await page.evaluate(build, c);
    if (errors.length) console.error(c.name + ': failed steps:\n  ' + errors.join('\n  '));
    var b64 = await page.evaluate(function () { return new Promise(function (r) { window.api.getBase64(r); }); });
    var png = await page.evaluate(function () { return window.api.getPNGBase64(1, false, 72); });
    fs.writeFileSync(path.join(OUT, c.name + '.ggb'), Buffer.from(b64, 'base64'));
    fs.writeFileSync(path.join(OUT, c.name + '.png'), Buffer.from(png, 'base64'));
    cards.push({ c: c, b64: b64 });
    console.log(c.name + ': ok' + (errors.length ? ' (with errors)' : ''));
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'index.html'), indexHtml(cards));
})().catch(function (e) { console.error(e); process.exit(1); });

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
function indexHtml(cards) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Gridz geometry models</title>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:1040px;margin:0 auto;padding:16px;color:#222;background:#fff}' +
    'h2{margin-top:2.5em}.ggb{border:1px solid #ddd}p.meta{color:#666;font-size:14px}</style></head><body>' +
    '<h1>Gridz geometry models</h1><p>One problem per model, built from <code>constructions.js</code> (generated by <code>build.js</code>; ' +
    'needs internet for the GeoGebra app). Each <code>.ggb</code> also opens in GeoGebra Classic. Formulas in the <a href="../README.md">docs</a>.</p>' +
    '<p><b>Legacy model in 02–06.</b> Models 02 to 06 draw the artist model Gridz used until 2026-11-30 (horizon through f whatever rx, f the foot of the altitude from tVP). Gridz now uses the camera model: f is the orthocentre of the three VPs and rx moves the horizon off f by R·tan rx. Model 07 draws the camera model. See <a href="../07-camera-model.md">07-camera-model.md</a>.</p>' +
    cards.map(function (k, i) {
      return '<h2>' + esc(k.c.title) + '</h2><p>' + esc(k.c.blurb) + '</p><p class="meta">File: <a href="' + k.c.name + '.ggb">' + k.c.name +
        '.ggb</a> · Doc: <a href="../' + k.c.doc + '">' + k.c.doc + '</a></p><div class="ggb" id="g' + i + '"></div>';
    }).join('') +
    '<script src="https://www.geogebra.org/apps/deployggb.js"></script><script>var M=' +
    JSON.stringify(cards.map(function (k) { return k.b64; })) +
    ';M.forEach(function(b,i){new GGBApplet({appName:"classic",width:Math.min(1000,document.body.clientWidth-34),height:640,' +
    'ggbBase64:b,showToolBar:false,showMenuBar:false,showAlgebraInput:false,showResetIcon:true,enableShiftDragZoom:true,scaleContainerClass:"ggb"},true).inject("g"+i);});' +
    '</script></body></html>';
}
