"""What moved the grid since it was drawn, no Krita needed (unit-tested on its
own): a crop or canvas resize, an image resize, or an image rotation.

Krita tells a script nothing about them. The paint layer, painted at 0, 0,
shows a crop or a quarter turn in its position; an image resize, a canvas
resize from the top left corner and a turn by a free angle leave it at 0, 0.
So a few marks are kept with the grid, points on its rays and points off
them: each possible change says where they went, and the one that finds them
painted and empty there is what happened.
"""
import math

MARK_COUNT = 64
# A line shrunk with the image is fainter: any trace counts.
PAINTED_ALPHA = 8
# Under this share of the marks found, no change explains the pixels.
FOUND_SHARE = 0.6
# Shares this close are the same: the simplest change is taken.
SAME_SHARE = 0.03
# Steps that spread points evenly, in one and two dimensions.
GOLDEN_STEP = 0.6180339887
PLANE_STEPS = (0.7548776662, 0.5698402910)
ANGLE_STEPS_PER_DEGREE = 10
IDENTITY = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def moved_point(matrix, x, y):
    a, b, c, d, e, f = matrix
    return a * x + c * y + e, b * x + d * y + f


def moved_lists(matrix, point_lists):
    """Point lists [x, y, handleX, handleY] through matrix."""
    return [[[*moved_point(matrix, *point[:2]), *moved_point(matrix, *point[2:4])]
             for point in points] for points in point_lists]


def point_along(points, part):
    """A point on a sub path's middle segment, at part (0-1) of it: [x, y]
    points (a straight ray) or Bézier points [x, y, inX, inY, outX, outY]."""
    index = len(points) // 2
    start, end = points[index - 1], points[index]
    if len(start) < 6 or len(end) < 6:
        return tuple(start[axis] + part * (end[axis] - start[axis]) for axis in (0, 1))
    rest = 1 - part
    return tuple(rest ** 3 * start[axis] + 3 * rest ** 2 * part * start[4 + axis] +
                 3 * rest * part ** 2 * end[2 + axis] + part ** 3 * end[axis] for axis in (0, 1))


def is_painted(alpha_at, x, y):
    return any(alpha_at(column, row) >= PAINTED_ALPHA for row in (y - 1, y, y + 1) for column in (x - 1, x, x + 1))


def marks_on(point_lists, size, alpha_at):
    """{"on", "off"}: at most MARK_COUNT points each, on the rays (spread over
    them, at various places along) and where nothing is painted.
    alpha_at(x, y): the alpha of a pixel as painted."""
    rays = [points for points in point_lists if len(points) > 1]
    step = max(1, math.ceil(len(rays) / MARK_COUNT))
    on_rays = [point_along(points, 0.1 + 0.8 * (index * GOLDEN_STEP % 1)) for index, points in enumerate(rays[::step])]
    width, height = size
    off_rays = []
    if width > 2 and height > 2:
        for index in range(1, MARK_COUNT + 1):
            x, y = (1 + int(index * part % 1 * (length - 2)) for part, length in zip(PLANE_STEPS, size))
            if not is_painted(alpha_at, x, y):
                off_rays.append((x + 0.5, y + 0.5))
    return {"on": [[round(value, 2) for value in point] for point in on_rays], "off": off_rays}


def rotation(degrees, width, height):
    """(matrix, new size) of Krita's image rotation (clockwise degrees): the
    turned canvas's bounding box, its corner back at 0, 0."""
    cosine, sine = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    corners = [(cosine * x - sine * y, sine * x + cosine * y) for x in (0, width) for y in (0, height)]
    left, top = min(x for x, _y in corners), min(y for _x, y in corners)
    size = (max(x for x, _y in corners) - left, max(y for _x, y in corners) - top)
    return (cosine, sine, -sine, cosine, float(-round(left)), float(-round(top))), size


def rotations(old_size, new_size, position):
    """Every turn that gives this canvas size and layer position (Krita turns
    the pixels of a quarter turn in place, corner included, and draws a
    free one anew at 0, 0)."""
    found = []
    for step in range(1 - 180 * ANGLE_STEPS_PER_DEGREE, 180 * ANGLE_STEPS_PER_DEGREE + 1):
        degrees = step / ANGLE_STEPS_PER_DEGREE
        if step == 0:
            continue
        matrix, size = rotation(degrees, *old_size)
        corner = moved_point(matrix, 0.5, 0.5) if degrees % 90 == 0 else (0, 0)
        if (math.floor(corner[0]), math.floor(corner[1])) != position:
            continue
        if abs(size[0] - new_size[0]) <= 1 and abs(size[1] - new_size[1]) <= 1:
            found.append(("rotate", degrees, matrix))
    return found


def found_share(matrix, marks, size, alpha_at):
    """(share of the marks inside the canvas found on and off the rays, the
    mean alpha of those on them), or None: none inside, or too few found."""
    width, height = size
    shares = []
    strength = 0.0
    for kind in ("on", "off"):
        found = inside = total = 0
        for mark in marks[kind]:
            x, y = (math.floor(value) for value in moved_point(matrix, *mark))
            if 1 <= x < width - 1 and 1 <= y < height - 1:
                inside += 1
                found += is_painted(alpha_at, x, y) == (kind == "on")
                total += alpha_at(x, y)
        if kind == "on":
            if inside == 0 or found / inside < FOUND_SHARE:
                return None
            strength = total / inside
        if inside:
            shares.append(found / inside)
    return sum(shares) / len(shares), strength


def movement(old_size, new_size, position, marks, read_alphas):
    """(kind, clockwise degrees, matrix) as the facade's reframe names it, or
    None: nothing moved. position: the layer's, painted at 0, 0.
    read_alphas(): the layer's alphas over the canvas, row by row. A crop is
    the answer when the pixels tell nothing (cut to a part without rays)."""
    old_size, new_size, position = tuple(old_size), tuple(new_size), tuple(position)
    if old_size == new_size and position == (0, 0):
        return None
    crop = ("crop", 0, (1.0, 0.0, 0.0, 1.0, float(position[0]), float(position[1])))
    candidates = [crop]
    if old_size != new_size and position == (0, 0):
        scale_x, scale_y = new_size[0] / old_size[0], new_size[1] / old_size[1]
        candidates.append(("imageSize", 0, (scale_x, 0.0, 0.0, scale_y, 0.0, 0.0)))
    candidates += rotations(old_size, new_size, position)

    alphas, width = read_alphas(), new_size[0]
    scored = [(found_share(candidate[2], marks, new_size, lambda x, y: alphas[y * width + x]), candidate)
              for candidate in candidates]
    scored = [(found, candidate) for found, candidate in scored if found is not None]
    if not scored:
        # Same canvas and unexplained (mirrored): the grid is left as drawn.
        return crop if old_size != new_size else None
    best_share = max(found[0] for found, _candidate in scored)

    def simplicity(entry):
        (_share, strength), (kind, degrees, _matrix) = entry
        is_whole = degrees == round(degrees)
        # A grid symmetric around its center looks the same after two turns: the smaller.
        return (kind != "rotate", is_whole, -abs(degrees) if is_whole else 0, strength)
    return max((entry for entry in scored if entry[0][0] >= best_share - SAME_SHARE), key=simplicity)[1]
