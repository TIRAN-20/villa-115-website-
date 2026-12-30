"""Example villa, so you can see how every part of the kit is used. It is invented: replace all of it with the real one.

    python villa/villa.py && python villa/bake.py --draft
"""
from kit import *
from textures import *

villa('Example Villa', sun=(.34, .90, .36))  # direction towards the sun: x east, y up, z south

# ---------- surfaces: colours picked in the photos with pick(), sizes measured ----------
paint('wall', (236, 233, 226)); paint('ceil', (244, 243, 239)); paint('stucco', (232, 228, 219), 'stucco'); paint('skirting', (225, 222, 214)); paint('pot', (168, 160, 148), 'cement')
tiles('floor', (176, 170, 160), tile=(.6, .6), n=(4, 4), mirror=1); tiles('bathtile', (205, 200, 190), tile=(.6, .3), n=(3, 6), rough=.3); tiles('splash', (228, 226, 218), tile=(.15, .075), n=(4, 8), bond=.5, rough=.2)
tiles('paving', (178, 168, 152), tile=(.6, .6), n=(4, 4), rough=.8, joint=6); tiles('pool', [(92, 146, 140), (82, 138, 136), (104, 158, 150)], tile=(.05, .05), n=(20, 20), uneven=.016, rough=.18); tiles('coping', (196, 188, 172), tile=(.6, .3), n=(3, 4), rough=.75, joint=5)
wood('wood', (150, 104, 68)); wood('door', (128, 86, 54), grain='v'); cement('counter', (222, 218, 210), cloud=.02, rough=.25, polish=.75, round=.006); stone('stonewall', [(150, 140, 125), (126, 117, 104), (168, 156, 138)])
fabric('linen', (205, 199, 188), seam=1); fabric('bedding', (240, 238, 232), 'bedding'); fabric('rug', (186, 176, 160), 'rug'); fabric('curtain', (214, 206, 192), 'curtain'); fabric('green', (92, 112, 88)); wicker('rattan'); cane('cane'); ground('grass', (88, 112, 48))

# ---------- plan ----------
solid(-16, 16, -2.2, -.12, -14, 14, 'grass')
solid(-7.2, 6.6, -.4, 3.1, -4.6, .2, 'stucco'); solid(-4.55, 6.6, -.4, 2.3, .2, 5.6, 'stonewall')
outside('garden', 'Garden', -16, 16, -14, 14, y=-.12)
room('living', 'Living room', 0, 6.4, -4.4, 0, main=True)
room('bed1', 'Bedroom', -4.35, -.15, -4.4, 0)
room('bath1', 'Bathroom', -7, -4.5, -4.4, -1.8, h=2.6, wall='bathtile', kind='bath')
court('terrace', 'Pool terrace', -4.35, 6.4, .2, 5.4)
sliders('x', .1, .6, 3.8, 2.4, [(.6, 1.7, -1), (2.7, 3.8, 0)]); sliders('x', .1, -3.4, -1.2, 2.4, [(-3.4, -2.3, 0)])
window('x', -4.5, 1.2, 3.0, 1.0, 2.1, mull=(2.1,)); window('x', -4.5, -3.2, -1.4, .9, 2.2); window('z', -7.1, -3.9, -3.2, 1.5, 2.1, frost=True)
doorway('z', -.075, -1.2, -.35, leaf='door', swing=-88, hinge=1); doorway('z', -4.425, -2.9, -2.1, leaf='door', swing=-85, hinge=1)
front_door('z', 6.5, -1.7, -.7)
solid(6.6, 7.8, -.4, 0, -2.2, -.2, 'paving'); steps(-2.2, -.2, 7.8, .3, 0, -.06, 1, 'paving', along='x')
pool('terrace', 1.4, 5.2, 2.2, 4.6, water=-.16)
shell((-15, 15, -13, 13))
for r in ('living', 'bed1'): skirting(r)

# ---------- living room and kitchen ----------
with into('living'):
    kitchen(4.9, -4.4, 0, 2.9, sink=.7, hob=2.1, uppers='white', splash='splash', hood=False)
    island(4.9, -2.55, 0, 1.8, .85); [chair(4.9 + d, -1.95, 180, h=.65, back=0, seat='rattan') for d in (-.5, .1)]
    rug(.7, 3.1, -3.5, -1.5); sofa(.02, -2.5, 90, 2.2, cushions=('green', 'linen')); table(1.75, -2.5, 0, .9, .9, .38, round_=True); vase(1.75, .38, -2.5, leaves='darkleaf')
    pendant(4.9, -2.55, 2.8, 1.75); fan(2.0, -2.3, 2.8)
    [downlight(x, z, 2.8) for x in (1, 3, 5) for z in (-3.6, -.8)]; pot(5.95, -.45)
    curtain('x', -.12, .15, .75, 2.55); curtain('x', -.12, 3.65, 4.25, 2.55)
# ---------- bedroom ----------
with into('bed1'):
    bed(-2.25, -4.4, 0, panel='cane', runner='green', cushions='linen'); [nightstand(-2.25 + s * 1.28, -4.4, 0) for s in (-1, 1)]
    wardrobe(-4.33, -.95, 90, 1.3, panel='cane'); fan(-2.25, -2.2, 2.8); aircon(-.17, 2.3, -2.6, -90); curtain('x', -.10, -3.75, -3.2, 2.55); curtain('x', -.14, -3.2, -1.1, 2.55, m='sheer', wave=.02)
# ---------- bathroom ----------
with into('bath1'):
    vanity(-5.2, -4.4, 0, .9); toilet(-6.4, -1.82, 180); shower(-6.98, -3.9, 90); glass_screen('x', -3.1, -7, -6.0); mirror('x', -4.385, -5.6, -4.8, 1.1, 2.0, 1); towel(-5.6, 1.4, -1.82, 180); lamp(-5.7, 2.5, -3, 12)
# ---------- outdoors ----------
with into('terrace'):
    lounger(-.6, 2.6, 0); lounger(.3, 2.6, 0); parasol(-.15, 2.4); table(-2.8, 2.6, 0, 1.4, .8); [chair(-2.8 + dx, 2.6 + s * .72, 90 + 90 * s, seat='rattan') for dx in (-.35, .35) for s in (-1, 1)]; pot(6.0, .7, .24, .45); pot(-4.0, 5.0, .24, .45)
bed_of('heliconia', 'terrace', 1.0, 6.2, 5.05, 5.35, 0, per_m2=9); bed_of('broad', 'garden', -3.6, 4.5, -5.6, -5.0, -.12); bed_of('fern', 'garden', -8.2, -7.5, -4.4, 0, -.12, per_m2=4)
lawn('garden', -12, 12, -10, -5.7, -.12); lawn('garden', 9, 13, -5, 5, -.12); creeper('garden', 'z', 6.62, 1.0, 5.4, 2.3); palm('garden', 8.6, 3.2, -.12, 5.5); tree('garden', -9.8, 3.4, -.12, 6, 2.4); tree('garden', 2.8, 8.2, -.12, 5.5, 2.2); tree('garden', 3.2, -10.6, -.12, 5, 2.2); around('trees', gap=7)
leafshade((-1.5, 1.4, .2), (1, -.2, 0))

# ---------- stops in the room bar: where a visitor lands and looks ----------
spot('living', 'Living room', 3.6, -.9, 48); spot('kitchen', 'Kitchen', 2.9, -1.6, -50); spot('bed1', 'Bedroom', -.7, -.75, 32); spot('bath1', 'Bathroom', -4.9, -2.2, 42); spot('terrace', 'Pool terrace', 5.6, 1.3, 128); spot('garden', 'Garden', 11.4, -4.6, 118, y=-.12)
finish()
