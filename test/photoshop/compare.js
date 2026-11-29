// Compares what Photoshop left with what the stub left: same paths by name,
// same anchors within a tolerance (Photoshop stores path points in fixed
// point), same alerts.
const TOLERANCE_PX = 0.01;

// Infinite values arrive as text ("-Infinity"): equal only to the same infinity.
function isSameCoordinate(value, expected) {
  const actual = Number(value);

  return actual === expected || Math.abs(actual - expected) <= TOLERANCE_PX;
}

function anchorGap(subPaths, expectedSubPaths) {
  if (subPaths.length !== expectedSubPaths.length) {
    return `${subPaths.length} subpaths, expected ${expectedSubPaths.length}`;
  }

  for (const [subIndex, anchors] of subPaths.entries()) {
    const expectedAnchors = expectedSubPaths[subIndex];
    if (anchors.length !== expectedAnchors.length) {
      return `subpath ${subIndex}: ${anchors.length} points, expected ${expectedAnchors.length}`;
    }
    const offIndex = anchors.findIndex((anchor, pointIndex) =>
      anchor.length !== expectedAnchors[pointIndex].length || anchor.some((value, axis) => !isSameCoordinate(value, expectedAnchors[pointIndex][axis])),
    );
    if (offIndex !== -1) {
      return `subpath ${subIndex} point ${offIndex}: ${anchors[offIndex]}, expected ${expectedAnchors[offIndex]}`;
    }
  }

  return null;
}

// Paths compared by name: a redrawn path moves to the end of Photoshop's list.
function byName(paths) {
  return [...paths].sort((first, second) => first.name.localeCompare(second.name));
}

function pathGap(paths, expectedPaths) {
  const sorted = byName(paths);
  const expectedSorted = byName(expectedPaths);
  const names = sorted.map((drawn) => drawn.name).join(', ');
  const expectedNames = expectedSorted.map((drawn) => drawn.name).join(', ');
  if (names !== expectedNames) {
    return `paths [${names}], expected [${expectedNames}]`;
  }

  for (const [index, drawn] of sorted.entries()) {
    const gap = anchorGap(drawn.subPaths, expectedSorted[index].subPaths);
    if (gap) {
      return `${drawn.name}: ${gap}`;
    }
  }

  return null;
}

function scenarioGap(result, expected) {
  if (!result) {
    return 'no result';
  }
  if (result.error) {
    return `error: ${result.error}`;
  }
  if (result.alerts.join('\n') !== expected.alerts.join('\n')) {
    return `alerts [${result.alerts}], expected [${expected.alerts}]`;
  }

  return pathGap(result.paths, expected.paths);
}

function compareAll(built, results) {
  const failures = built
    .map((scenario, index) => ({ id: scenario.id, reason: scenarioGap(results[index], scenario.expected) }))
    .filter((failure) => failure.reason !== null);

  return { total: built.length, passed: built.length - failures.length, failures };
}

module.exports = { compareAll };
