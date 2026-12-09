// Center of vision shown as a centered percentage: 0 is the canvas center,
// -100/+100 the left/right border on X, the bottom/top border on Y (up is +,
// unlike pixels). Values past ±100 lie outside the canvas.
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.centeredUnit = (function () {
  // isUp: the Y axis, where pixels grow downwards.
  function fromPx(pixels, side, isUp) {
    const half = side / 2;
    const offset = isUp ? half - pixels : pixels - half;

    return half ? offset / half * 100 : 0;
  }

  function toPx(percent, side, isUp) {
    const half = side / 2;
    const offset = percent / 100 * half;

    return isUp ? half - offset : half + offset;
  }

  return { fromPx, toPx };
}());
