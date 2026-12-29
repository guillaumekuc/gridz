// The shapes Gridz passes around, for the type check only (tsconfig.json:
// checkJs, noEmit). Nothing here ships: the hosts run the .js files as they
// are. Global (no import or export), so the JSDoc in core/, which runs as
// plain scripts, can name them.

/** A canvas point, in pixels (y down) unless said otherwise. */
interface Point {
  x: number;
  y: number;
}

/** A 3D direction (camera frame). */
interface Vector3 extends Point {
  z: number;
}

/**
 * A vanishing point: finite, or at infinity, where the coordinates its
 * direction reaches are ±Infinity and the others the center of vision's.
 */
interface VanishingPoint extends Point {
  direction?: Point;
}

/** Rotations in radians. */
interface Rotation {
  x: number;
  y: number;
  z: number;
}

/** The camera core works with (radians). */
interface Camera {
  centerOfVision: Point;
  fovRadians: number;
  rotation: Rotation;
  /** Set on a camera read back or moved: the canvas unit it was read with. */
  canvasUnit?: number;
}

interface Canvas {
  width: number;
  height: number;
}

/** A family of grid lines: planes turning around axis, from first to second (core/rays.js). */
interface LineFamily {
  axis: Vector3;
  first: Vector3;
  second: Vector3;
}

/** The side the field of view is measured on: horizontal, vertical, diagonal. */
type FovAxis = 'h' | 'v' | 'k';

/** A grid's three vanishing points with its center of vision and focal distance. */
interface VanishingPoints {
  radius: number;
  centerOfVision: Point;
  left: VanishingPoint;
  top: VanishingPoint;
  right: VanishingPoint;
}

/** A camera kept as a printed grid's group name. */
interface Perspective {
  centerOfVision: Point;
  fovRadians: number;
  axis: FovAxis;
}

/** How a frame change moved the grid: a similarity. */
interface FrameChange {
  from: Point;
  to: Point;
  scale: number;
  angle: number;
}

/** What Photoshop's frame change did to the grid path, read back. */
interface FrameMove {
  centerOfVision: Point;
  scale: number;
  angle: number;
}

/** A point on a curve, with its parameter on the circle once sampled. */
interface CurvePoint extends Point {
  t?: number;
}

/** A curved grid's lens (core/curves.js). */
interface Lens {
  k: number;
  radius: number;
  centerOfVision: Point;
  rotationZ: number;
}

/** A path as sub paths of [x, y] points. */
type PointLists = Array<Array<[number, number]>>;

/**
 * A panel control: an input, or a div role="button" that keeps `disabled`
 * as a plain property (js/buttons.js blocks its clicks).
 */
type PanelControl = HTMLElement & { disabled: boolean; value: string; unit?: string };

/** The calls the panel can make to the UXP host: host/gridz.js's facade. */
type HostCalls = ReturnType<typeof import('../com.guillaumekuc.gridz-uxp/host/gridz.js').createGridz>;
type HostCallName = { [Name in keyof HostCalls]: HostCalls[Name] extends Function ? Name : never }[keyof HostCalls];
type HostArgs<Name extends HostCallName> = HostCalls[Name] extends (...args: infer Args) => any ? Args : never;
type HostAnswer<Name extends HostCallName> =
  Promise<Awaited<HostCalls[Name] extends (...args: any[]) => infer Answer ? Answer : never>>;
