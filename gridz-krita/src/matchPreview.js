// The Persp. Match preview in Krita, over the CEP facade: drawn with the
// panel's Subdivisions, the grid Validate will give. The facade previews with
// few rays because Photoshop's paths are slow; Krita's are pixels.
/* global Gridz */
(function (api) {
  var rays = Gridz.rays;
  var facade = {
    setRayCount: api.setRayCount,
    matchPreview: api.matchPreview,
    gridSegments: rays.gridSegments
  };
  // The panel's count (bounded and even there), null until it sends one.
  var chosenCount = null;
  var isPreviewing = false;

  function setRayCount(rayCount) {
    chosenCount = isFinite(Number(rayCount)) ? Number(rayCount) : chosenCount;
    facade.setRayCount(rayCount);
  }

  function gridSegments(camera, canvasUnit, canvas, rayCount) {
    var count = isPreviewing && chosenCount !== null ? chosenCount : rayCount;

    return facade.gridSegments(camera, canvasUnit, canvas, count);
  }

  function matchPreview(centerMode) {
    isPreviewing = true;
    try {
      return facade.matchPreview(centerMode);
    } finally {
      isPreviewing = false;
    }
  }

  rays.gridSegments = gridSegments;
  api.setRayCount = setRayCount;
  api.matchPreview = matchPreview;
}(Gridz));
