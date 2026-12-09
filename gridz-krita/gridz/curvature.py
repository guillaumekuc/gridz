"""The Curvature field's maths for the docker (the UXP panel's js/curvature.js,
docs/05-curvilinear-perspective.md): 0 % draws straight lines (k = 1), 50 %
circles (stereographic, k = 1/2), 100 % the equidistant fisheye (k = 0). It
sets how far the field of view can go (past 180 deg from 50 %) and how the
focal length reads (the same focal distance R: frame / 2 g_k(FoV/2)).
"""
import math

# Krita's straight field of view stops a degree short of 180 (R would be 0).
STRAIGHT_FOV_MAX_DEG = 179
# A whole turn would put the whole sphere on one ring: stop a degree short.
CURVED_FOV_MAX_DEG = 359
# Same limits as core/curves.js.
EQUIDISTANT_K = 1e-6
STRAIGHT_K = 0.9995


def curve_k(percent):
    return 1 - max(0.0, min(100.0, percent)) / 100.0


def is_curved(percent):
    return curve_k(percent) < STRAIGHT_K


def radial(percent, theta):
    """g_k(theta): tan theta when straight."""
    factor = curve_k(percent)
    if factor < EQUIDISTANT_K:
        return theta
    return math.tan(factor * theta) / factor


def radial_inverse(percent, distance):
    factor = curve_k(percent)
    if factor < EQUIDISTANT_K:
        return distance
    return math.atan(factor * distance) / factor


def max_fov_degrees(percent):
    factor = curve_k(percent)
    if not is_curved(percent):
        return STRAIGHT_FOV_MAX_DEG
    if factor <= 0.5:
        return CURVED_FOV_MAX_DEG
    return min(CURVED_FOV_MAX_DEG, math.floor(180 / factor))
