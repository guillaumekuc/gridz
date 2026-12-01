"""Gridz for Krita: perspective grids as editable vector paths."""
import os

if not os.environ.get("GRIDZ_NO_PLUGIN"):
    from .plugin import register
    register()
