"""
tools/models/ribbon-spool.py: a spool of ribbon, part of the busy desk's clutter (a Decoration).
A fat ring of wound ribbon with soft rounded rims on a card core that stands a hair proud of it, lying flat. The approved
preview's spool at its real size: radius 0.037 m, the core's hole 0.0115, 0.0285 m tall. Round the Z axis, standing on
z = 0 (the core's foot; the ribbon floats half a millimetre over it, as in the preview).
Materials: 'gold' is the ribbon and is recolourable (the wiring swaps it for opts.colour: 'gold', 'giftGreen', 'red');
'sill' is the card core.
Options: colour: swap the 'gold' material. onEdge: stand it on its rim, exactly as the preview did: put the model in an
inner group turned rotation.x = PI / 2 (its axis then points at the Seat) at position (0, 0.0375, -0.01425).
Made by tools/models.mjs (npm run models -- ribbon-spool) into core/desk3d/models/ribbon-spool.js.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

# Lathe profiles (r, z) in metres, closed loops walked with the outside on the right, and their corners' rounding.
RIBBON = [(0.017, 0.0005), (0.037, 0.0005), (0.037, 0.026), (0.017, 0.026), (0.017, 0.0005)]
RIBBON_ROUND = [0, 0.0045, 0.0045, 0, 0]  # its inside wall hides against the core
CORE = [(0.0115, 0), (0.018, 0), (0.018, 0.0285), (0.0115, 0.0285), (0.0115, 0)]
CORE_ROUND = [0, 0, 0.0012, 0.0012, 0]

reset()
ribbon = lathe('ribbon', fillet(RIBBON, RIBBON_ROUND, 3), 40, mat('gold'))
core = lathe('core', fillet(CORE, CORE_ROUND, 2), 28, mat('sill'))

parts = merge_by_material([ribbon, core])
bake_ao(parts)
export_glb(output_path())
