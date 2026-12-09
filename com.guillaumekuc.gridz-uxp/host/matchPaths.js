// Persp. Match's paths and layers in Photoshop (UXP): the guides path, and
// the preview (a draft grid): pixels in an image layer of its own, or a path
// without the Imaging API. While Persp. Match is open the live grid's image
// layer stays hidden: its rays would cross the guides and the preview.
// photoshop: the adapter (photoshop.js).

// The guides, the preview path and the pen-drawn slots of older versions.
const PATH_KEYS = ['lVP', 'tVP', 'rVP', 'bVP', 'guides1', 'guides2', 'guides3', 'preview'];

function createMatchPaths(photoshop) {
  const { PATH_NAMES, IMAGE_NAMES } = photoshop;

  function removeAll() {
    PATH_KEYS.forEach((key) => photoshop.removePathIfAny(PATH_NAMES[key]));
    photoshop.removeImageIfAny(IMAGE_NAMES.preview);
  }

  // Match: the grid replaces the preview.
  function removePreview() {
    photoshop.removePathIfAny(PATH_NAMES.preview);
    photoshop.removeImageIfAny(IMAGE_NAMES.preview);
  }

  function hasPreview() {
    return photoshop.hasImage(IMAGE_NAMES.preview) || photoshop.hasPath(PATH_NAMES.preview);
  }

  // lists: the draft rays, in pixels over canvas.
  async function drawPreview(lists, canvas) {
    photoshop.removePathIfAny(PATH_NAMES.preview);
    if (photoshop.canDrawImage()) {
      await photoshop.drawImage(lists, canvas, IMAGE_NAMES.preview);
      return;
    }

    await photoshop.withPixelUnits(async () => photoshop.drawPath(PATH_NAMES.preview, lists));
  }

  // The preview when asked and drawn (isPreview), else the guides, shown by
  // selectGuides(name). guides: { name, count } or null.
  function show(guides, isPreview, selectGuides) {
    const isShown = isPreview && hasPreview();
    photoshop.setImageVisible(false);
    photoshop.setImageVisible(isShown, IMAGE_NAMES.preview);
    if (isShown && photoshop.hasPath(PATH_NAMES.preview)) {
      photoshop.selectPath(PATH_NAMES.preview);
    } else if (isShown && guides !== null) {
      photoshop.deselectPath(guides.name);
    } else if (!isShown && guides !== null) {
      selectGuides(guides.name);
    }
  }

  // Leaving Persp. Match: the guides and the preview hidden, kept.
  function hide(guides) {
    if (guides !== null) {
      photoshop.deselectPath(guides.name);
    }
    if (photoshop.hasPath(PATH_NAMES.preview)) {
      photoshop.deselectPath(PATH_NAMES.preview);
    }
    photoshop.setImageVisible(false, IMAGE_NAMES.preview);
  }

  return { removeAll, removePreview, drawPreview, show, hide };
}

module.exports = { createMatchPaths };
