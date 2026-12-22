"""Opener of the Way, Sleeper and Windwalker: settings and skeletons for creature.py."""
import math
from moves import smooth
from creature_clips import column, pair, arms, ragged, GOO, MOB, MAN
# ---------------------------------------------------------------- skeletons for bodies no biped rig fits
SPAWN = {'Hip': ('BoneRoot', .16, [(0, 0, 0), (0, 0, .22)]), 'Waist': ('Hip', .16, [(0, 0, .26), (0, 0, .44)]), 'Spine01': ('Waist', .16, [(0, 0, .48), (0, 0, .62)]), 'Spine02': ('Spine01', .15, [(0, 0, .66), (.02, 0, .78)]), 'Head': ('Spine02', .12, [(.04, .02, .82), (.1, .03, .98)])}
SERPENT = {**column([0, .36, .54, .68, .79], 0), 'NeckTwist01': ('Spine02', .035, [(0, 0, .81), (-.03, 0, .88)]), 'Head': ('NeckTwist01', .045, [(-.02, 0, .92), (.03, 0, .96), (.12, 0, .86)]), 'Tail1': ('Hip', .02, [(-.04, .14, .03), (-.05, .22, .02), (.05, .24, .02)]),
           **{s + '_Upperarm': ('Spine02', .025, [(.02, k * .13, .74), (.05, k * .12, .64), (.12, k * .04, .69)]) for s, k in (('L', 1), ('R', -1))}}
SERPENT = {'Hip' if n == 'Hip' else n: v for n, v in SERPENT.items()}
FORMLESS = {**column([0, .24, .42, .58, .72], 0), 'Head': ('Spine02', .1, [(0, -.03, .76), (.06, -.05, .96)]),
            'L_Upperarm': ('Spine01', .03, [(.02, .16, .54), (.06, .25, .48)]), 'L_Forearm': ('L_Upperarm', .03, [(.08, .27, .44), (.18, .29, .3)]), 'R_Upperarm': ('Spine01', .03, [(.04, -.16, .5), (.08, -.24, .5)]), 'R_Forearm': ('R_Upperarm', .03, [(.12, -.27, .54), (.2, -.22, .66)])}
TOAD = {'Hip': ('BoneRoot', .2, [(-.05, 0, .02), (-.05, 0, .2)]), 'Waist': ('Hip', .2, [(-.05, 0, .26), (-.05, 0, .42)]), 'Spine02': ('Waist', .18, [(-.06, 0, .5), (-.04, 0, .68)]), 'Head': ('Spine02', .1, [(.06, 0, .72), (.18, 0, .74), (.26, 0, .78)]),
        **arms([(.02, .3, .62), (.06, .36, .47), (.2, .22, .43), (.22, .2, .34)], [(.02, -.3, .62), (.06, -.36, .47), (.2, -.24, .43), (.22, -.21, .34)]), **pair('Legs', 'Hip', .1, [(.05, .3, .34), (.14, .3, .1), (.18, .28, .02)])}
RHAN = {'Hip': ('BoneRoot', .16, [(-.1, 0, .1), (-.1, 0, .28)]), 'Waist': ('Hip', .16, [(-.1, 0, .34), (-.09, 0, .5)]), 'Spine02': ('Waist', .14, [(-.09, 0, .56), (-.06, 0, .72)]), 'Head': ('Spine02', .1, [(-.02, 0, .8), (.02, 0, .92)]),
        'Tail1': ('Head', .02, [(.1, .03, .8), (.14, .05, .72), (.18, .04, .62)]), 'Tail2': ('Tail1', .02, [(.2, .03, .57), (.23, .02, .5), (.25, .05, .43)]),
        'L_Upperarm': ('Spine02', .03, [(0, .24, .7), (.02, .38, .68)]), 'L_Forearm': ('L_Upperarm', .03, [(.04, .41, .72), (.05, .4, .86), (.14, .3, .94)]), 'R_Upperarm': ('Spine02', .03, [(0, -.24, .7), (.02, -.38, .69)]), 'R_Forearm': ('R_Upperarm', .03, [(.04, -.4, .74), (.05, -.38, .88), (.12, -.24, .97)]),
        'L_Wing1': ('Spine02', .03, [(.02, .18, .62), (.12, .3, .57)]), 'L_Wing2': ('L_Wing1', .03, [(.18, .31, .52), (.26, .2, .42), (.33, .12, .32)]), 'R_Wing1': ('Spine02', .03, [(.02, -.18, .66), (.12, -.32, .58)]), 'R_Wing2': ('R_Wing1', .03, [(.18, -.32, .55), (.27, -.2, .47), (.32, -.11, .4)]),
        **pair('Legs', 'BoneRoot', .05, [(0, .2, .24), (.12, .38, .4), (.2, .36, .2), (.34, .28, .05)])}
RHAN['L_Legs'] = ('BoneRoot', *RHAN['L_Legs'][1:]); RHAN['R_Legs'] = ('BoneRoot', *RHAN['R_Legs'][1:])

def belly_mouth(p): return smooth(.1, .2, p[0]) * (1 - smooth(.1, .16, abs(p[1]))) * smooth(.18, .26, p[2]) * (1 - smooth(.74, .84, p[2]))
def arm_tentacles(p): return smooth(.17, .24, p[1]) * smooth(.3, .36, p[2]) * (1 - smooth(.6, .74, p[2]))
def ribbons(p): return smooth(.04, .16, -p[0]) * smooth(.42, .56, p[2]) + .8 * smooth(.95, 1, p[2])
def ears(p): return .35 * smooth(.2, .32, abs(p[1])) * smooth(.8, .9, p[2])
def fringe(p): return .8 * smooth(.02, .12, p[0]) * (1 - smooth(.2, .28, abs(p[1]))) * smooth(.06, .12, p[2]) * (1 - smooth(.5, .7, p[2])) * (1 - smooth(.18, .24, p[0]))
# the three High Priests stand on hidden feet and hold things Tripo's bones know nothing about: a staff, a censer on a chain, a horn
FEET = {'L_Boot': ('BoneRoot', .06, [(-.01, .14, .03), (.12, .16, .02)]), 'R_Boot': ('BoneRoot', .06, [(-.01, -.14, .03), (.12, -.16, .02)])}
OW_HP = {**column([.08, .34, .5, .62, .74], 0), 'Head': ('Spine02', .06, [(0, 0, .8), (.02, 0, .95)]), **arms([(0, .15, .7), (0, .23, .62), (.06, .2, .67), (.09, .19, .69)], [(0, -.15, .7), (.02, -.24, .66), (.14, -.19, .77), (.15, -.18, .85)]), 'Staff': ('L_Hand', .035, [(.07, .19, .01), (.07, .19, .72), (.09, .2, .96)]), **FEET}
SL_HP = {**column([.08, .34, .48, .6, .7], -.04), 'Head': ('Spine02', .1, [(.02, 0, .78), (.02, 0, .95)]), **arms([(0, .16, .66), (.03, .2, .56), (.13, .06, .575), (.14, .05, .56)], [(0, -.16, .66), (.03, -.2, .56), (.13, -.06, .575), (.14, -.05, .56)]), 'Tail1': ('Spine02', .02, [(.15, 0, .54), (.16, 0, .48)]), 'Tail2': ('Tail1', .07, [(.17, 0, .45), (.17, 0, .34), (.17, 0, .28)]), **FEET}
WW_HP = {**column([.08, .36, .5, .64, .76], -.03), 'Head': ('Spine02', .06, [(.02, 0, .86), (.05, 0, .97)]), 'Horn': ('Spine02', .045, [(.19, -.26, .79), (.18, -.12, .7), (.17, .08, .66), (.13, .3, .74)]), **arms([(-.02, .2, .76), (.03, .26, .66), (.14, .2, .63), (.15, .19, .63)], [(-.02, -.2, .76), (.03, -.26, .66), (.15, -.17, .68), (.16, -.16, .68)]), **FEET}
WW_HP['L_Hand'] = ('Horn', .045, WW_HP['L_Hand'][2]); WW_HP['R_Hand'] = ('Horn', .045, WW_HP['R_Hand'][2])
PRIEST = dict(faces=11000, texture=1024)
BIG = {**MOB, 'faces': 13000}
MORE = {
    'OW-Acolyte': dict(**MAN, grade=dict(sat=1.25, gain=1.45)),
    'Mutant': dict(**MOB, grade=dict(sat=1.35, gain=1.4), sway=arm_tentacles),
    'Abomination': dict(**BIG, grade=dict(sat=1.45, gain=1.25), sway=belly_mouth),
    'SpawnOfYog': dict(**{**MOB, 'faces': 15000}, grade=dict(sat=1.45, gain=1.2), sway=lambda p: .9 * ragged((0, 0), .3, .42, .22)(p), rig=SPAWN),
    'YogSothoth': dict(**GOO, grade=dict(sat=1.5, gain=1.55), sway=lambda p: .8 * ragged((0, 0), .24, .34, .1)(p), rig=column([0, .24, .44, .62, .8, 1])),
    'SL-Acolyte': dict(**MAN, grade=dict(sat=1.2, gain=1.3)),
    'Wizard': dict(**MOB, grade=dict(sat=1.2, gain=1.35)),
    'SerpentMan': dict(**MOB, grade=dict(sat=1.2, gain=1.3), rig=SERPENT),
    'FormlessSpawn': dict(**BIG, grade=dict(sat=1.35, gain=1.25), sway=lambda p: ragged((0, 0), .2, .32, .1)(p), rig=FORMLESS),
    'Tsathoggua': dict(**GOO, grade=dict(sat=1.35, gain=1.4), sway=ears, rig=TOAD),
    'WW-Acolyte': dict(**MAN, grade=dict(sat=1.25, gain=1.35)),
    'Wendigo': dict(**MOB, grade=dict(sat=1.15, gain=1.35)),
    'GnophKeh': dict(**BIG, grade=dict(sat=1.35, gain=1.15)),
    'RhanTegoth': dict(**GOO, grade=dict(sat=1.35, gain=1.3), sway=fringe, rig=RHAN),
    'Ithaqua': dict(**GOO, yaw=-90, grade=dict(sat=1.4, gain=1.2), sway=ribbons),
    'OW-HighPriest': dict(**PRIEST, grade=dict(sat=1.2, gain=1.35), rig=OW_HP),
    'SL-HighPriest': dict(**PRIEST, grade=dict(sat=1.2, gain=1.3), rig=SL_HP),
    'WW-HighPriest': dict(**PRIEST, grade=dict(sat=1.25, gain=1.2), rig=WW_HP),
}
