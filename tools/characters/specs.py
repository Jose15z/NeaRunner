"""Who each character is: body, face, clothes (folders of the CC0 packs) and accessories."""
from functools import partial
import gear

JEANS6 = {'from': 'clothes/male_casualsuit06', 'comp': [1]}
TEE_M = {'from': 'clothes/male_casualsuit06', 'comp': [0]}
TEE_F = {'from': 'clothes/female_casualsuit01', 'comp': [0]}
TEE_OUT = {**TEE_F, 'offset': 0.011}  # worn over the trousers
JACKET = {'from': 'clothes/male_casualsuit05', 'comp': [0], 'offset': 0.009}
CARGO = {'from': 'clothes/cortu_cargo_pants', 'hides_legs': True}
WOOL = {'from': 'clothes/toigo_wool_pants', 'hides_legs': True}
SKIRT = {'from': 'clothes/toigo_long_full_skirt', 'offset': 0.012, 'drape': True}
LEGGINGS = {'from': 'clothes/female_sportsuit01', 'comp': [1], 'offset': 0.003, 'cuff': 0.007}
CAP = {'from': 'clothes/toigo_maga_hat', 'comp': [0, 1], 'fabric': False, 'optional': True, 'rigid': 'head', 'grow': 1.06}
HAT = {'from': 'clothes/fedora01', 'fabric': False, 'rigid': 'head', 'optional': True, 'grow': 1.08}


def face(brow, lash='eyelashes/eyelashes01'):
    s = {'face': True, 'fabric': False}
    return {'eyes': {'from': 'eyes/low-poly', **s}, 'brows': {'from': f'eyebrows/eyebrow{brow:03d}', **s}, 'lashes': {'from': lash, **s}, 'teeth': {'from': 'teeth/teeth_base', **s}}


def hair(name, **k):
    return {'hair': {'from': f'hair/{name}', 'fabric': False, **k}}


def shoes(name):
    return {'shoes': {'from': f'clothes/{name}', 'fabric': False}}


def glasses(name, lens=None):
    g = {'from': f'clothes/{name}', 'fabric': False, 'rigid': 'head', 'optional': True}
    if lens is None:
        return {'glasses': g}
    return {'glasses': {**g, 'comp': [i for i in range(7) if i not in lens]}, 'lens': {**g, 'comp': lens}}


CAPS = {'cap': CAP, 'capBack': {**CAP, 'spin': True}}

CHARACTERS = {
    # skinny kid from the hills, sharp cheekbones
    'nea': {
        'body': dict(gender=1, age=0.03, muscle=0.55, weight=0.36, height=0.5, race=(0.3, 0.35, 0.35),
                     detail={'cheek/*-cheek-bones-incr': 0.5, 'nose/nose-hump-incr': 0.4, 'mouth/mouth-lowerlip-volume-incr': 0.4, 'chin/chin-width-decr': 0.3}),
        'parts': {**face(2), **hair('culturalibre_hair_02', under_hat=0.46), 'shirt': TEE_M, 'jacket': {**JACKET, 'optional': True}, 'pants': CARGO, **shoes('shoes05'), **CAPS, **glasses('spamrakuen_sagerfrogs_glasses_01', [3, 4])},
        'gear': {'fannyPack': gear.fanny_pack, 'chain': gear.chain, 'scarf': gear.scarf},
    },
    # forty-something, fit, big glasses, always dressed up
    'cobradora': {
        'body': dict(gender=0, age=0.3, muscle=0.55, weight=0.6, height=0.62, race=(0.25, 0.25, 0.5),
                     detail={'cheek/*-cheek-bones-incr': 0.6, 'mouth/mouth-scale-horiz-incr': 0.4, 'mouth/mouth-lowerlip-volume-incr': 0.5, 'buttocks/buttocks-volume-incr': 0.5, 'nose/nose-hump-incr': 0.2}),
        'parts': {**face(3, 'eyelashes/eyelashes02'), **hair('long01'), 'shirt': TEE_OUT, 'pants': LEGGINGS, **shoes('toigo_ankle_boots_female'), **glasses('spamrakuen_tbm_glasses_frames_01')},
        'gear': {'chain': gear.chain, 'bag': gear.shoulder_bag, 'earrings': partial(gear.earrings, r=0.024)},
    },
    'mototaxista': {
        'body': dict(gender=1, age=0.35, muscle=0.55, weight=0.6, height=0.45, race=(0.35, 0.35, 0.3), detail={'nose/nose-flaring-incr': 0.4, 'head/head-square': 0.4}),
        'parts': {**face(9), **hair('short01'), 'mustache': {'from': 'clothes/rehmanpolanski_moustache_viking', 'fabric': False, 'face': True}, 'shirt': TEE_M, 'jacket': {**JACKET, 'optional': True}, 'vest': {**JACKET, 'offset': 0.02, 'sleeveless': True, 'optional': True}, 'pants': JEANS6, **shoes('toigo_ankle_boots_male'),
                  'helmet': {'from': 'clothes/culturalibre_motorcycle_helmet', 'comp': [0], 'fabric': False, 'rigid': 'head', 'optional': True}, 'visor': {'from': 'clothes/culturalibre_motorcycle_helmet', 'comp': [1], 'fabric': False, 'rigid': 'head', 'optional': True}},
        'gear': {'backpack': gear.backpack},
    },
    'empanadera': {
        'body': dict(gender=0, age=0.5, muscle=0.45, weight=0.78, height=0.35, race=(0.35, 0.35, 0.3), detail={'cheek/*-cheek-volume-incr': 0.6, 'head/head-round': 0.6, 'nose/nose-flaring-incr': 0.3}),
        'parts': {**face(1), **hair('rehmanpolanski_hair_bun_brown'), 'shirt': TEE_F, 'skirt': SKIRT, **shoes('toigo_ballet_flats')},
        'gear': {'apron': gear.apron, 'tray': gear.basket, 'earrings': gear.earrings, 'headband': gear.headband},
    },
    'reguetonero': {
        'body': dict(gender=1, age=0.0, muscle=0.72, weight=0.5, height=0.5, race=(0.55, 0.15, 0.3), detail={'chin/chin-jaw-drop-incr': 0.3, 'cheek/*-cheek-bones-incr': 0.4}),
        'parts': {**face(9), **hair('short02'), 'shirt': TEE_M, 'jacket': {**JACKET, 'optional': True}, 'pants': CARGO, **shoes('shoes05'), **glasses('spamrakuen_sagerfrogs_glasses_02', [3, 4])},
        'gear': {'chain': partial(gear.chain, pendant=True, thick=0.007), 'headphones': gear.headphones, 'watch': gear.watch},
    },
    'parcero': {
        'body': dict(gender=1, age=0.1, muscle=0.68, weight=0.58, height=0.55, race=(0.45, 0.2, 0.35), detail={'head/head-square': 0.4, 'nose/nose-flaring-incr': 0.3}),
        'parts': {**face(8), **hair('afro01', optional=True, under_hat=0.4), 'shirt': TEE_M, 'pants': {**JEANS6, 'optional': True}, 'shorts': {**JEANS6, 'above': 0.12, 'offset': 0.008, 'optional': True}, **shoes('shoes05'), **CAPS},
        'gear': {'fannyPack': gear.fanny_pack},
    },
    # wide belly, sixty years of traffic jams
    'busetero': {
        'body': dict(gender=1, age=0.55, muscle=0.4, weight=0.92, height=0.42, race=(0.2, 0.3, 0.5), detail={'stomach/stomach-tone-decr': 0.6, 'head/head-fat-incr': 0.4, 'neck/neck-double-incr': 0.5, 'nose/nose-hump-incr': 0.4}),
        'parts': {**face(12), 'mustache': {'from': 'clothes/rehmanpolanski_moustache_viking', 'fabric': False, 'face': True}, 'shirt': {'from': 'clothes/namuhekam_male_polo_shirt'}, 'pants': JEANS6, **shoes('shoes01'), 'hat': HAT},
        'gear': {'towel': gear.towel, 'ruana': gear.ruana},
    },
    'senora': {
        'body': dict(gender=0, age=0.88, muscle=0.35, weight=0.62, height=0.28, race=(0.15, 0.25, 0.6), detail={'cheek/*-cheek-volume-incr': 0.3, 'mouth/mouth-laugh-lines-in': 0.4}),
        'parts': {**face(6), **hair('rehmanpolanski_hair_bun_brown'), 'shirt': {'from': 'clothes/female_elegantsuit01', 'comp': [0]}, 'skirt': SKIRT, **shoes('toigo_ballet_flats'), **glasses('spamrakuen_tbm_glasses_frames_01')},
        'gear': {'bag': partial(gear.shoulder_bag, size=(0.24, 0.19, 0.1)), 'umbrella': gear.umbrella, 'earrings': partial(gear.earrings, r=0.01), 'scarf': gear.scarf},
    },
    'arriero': {
        'body': dict(gender=1, age=0.45, muscle=0.6, weight=0.48, height=0.5, race=(0.15, 0.3, 0.55), detail={'cheek/*-cheek-bones-incr': 0.5, 'nose/nose-hump-incr': 0.6, 'chin/chin-prominent-incr': 0.4}),
        'parts': {**face(10), **hair('short01', under_hat=0.48), 'mustache': {'from': 'clothes/rehmanpolanski_moustache_viking', 'fabric': False, 'face': True}, 'shirt': {'from': 'clothes/male_casualsuit03', 'comp': [0]}, 'pants': WOOL, **shoes('toigo_flats'), 'hat': HAT},
        'gear': {'carriel': partial(gear.shoulder_bag, size=(0.23, 0.2, 0.08)), 'ruana': gear.ruana, 'scarf': gear.scarf},
    },
    'silletera': {
        'body': dict(gender=0, age=0.08, muscle=0.6, weight=0.5, height=0.45, race=(0.3, 0.35, 0.35), detail={'cheek/*-cheek-bones-incr': 0.5, 'mouth/mouth-upperlip-volume-incr': 0.4}),
        'parts': {**face(4, 'eyelashes/eyelashes02'), **hair('elvs_double_mh_braid', under_hat=0.48), 'shirt': TEE_F, 'skirt': SKIRT, **shoes('toigo_flats'), 'hat': HAT},
        'gear': {'silleta': gear.silleta, 'earrings': gear.earrings},
    },
    'hincha': {
        'body': dict(gender=1, age=0.12, muscle=0.58, weight=0.55, height=0.52, race=(0.55, 0.2, 0.25), detail={'nose/nose-flaring-incr': 0.5, 'mouth/mouth-lowerlip-volume-incr': 0.4}),
        'parts': {**face(9), **hair('short01'), 'shirt': TEE_M, 'pants': {**JEANS6, 'above': 0.2, 'offset': 0.01}, **shoes('shoes05')},
        'gear': {'headband': gear.headband, 'scarf': gear.scarf},
    },
    'runner': {
        'body': dict(gender=0, age=0.05, muscle=0.72, weight=0.4, height=0.62, race=(0.1, 0.2, 0.7), detail={'cheek/*-cheek-bones-incr': 0.4, 'chin/chin-width-decr': 0.3}),
        'parts': {**face(5, 'eyelashes/eyelashes02'), **hair('ponytail01'), 'shirt': TEE_OUT, 'pants': LEGGINGS, **shoes('shoes05')},
        'gear': {'headband': partial(gear.headband, width=0.03), 'headphones': gear.headphones, 'watch': gear.watch, 'backpack': gear.backpack},
    },
}

_C, _A = {'mode': 'color'}, {'mode': 'color', 'alpha': True, 'size': 256}
_S = {'mode': 'color', 'size': 1536, 'q': 90}


def _skin(a, b, tone):
    """Skins a and b mixed until the chest has the wanted tone."""
    return {'from': f'skins/{a}', 'mix': (f'skins/{b}', tone), **_S}


TEXTURES = {
    'face-mask': {},
    # mixing two of the pack's skins gives the in-between tones of the people of Medellín
    'skin-nea': _skin('young_asian_male', 'young_african_male', '#c98f66'),
    'skin-cobradora': _skin('middleage_caucasian_female', 'middleage_african_female', '#d6a07a'),
    'skin-mototaxista': _skin('middleage_asian_male', 'middleage_african_male', '#b07a54'),
    'skin-empanadera': _skin('middleage_asian_female', 'middleage_african_female', '#ba7d56'),
    'skin-reguetonero': _skin('young_african_male', 'young_caucasian_male', '#8d5a3b'),
    'skin-parcero': _skin('young_caucasian_male2', 'young_african_male', '#b98058'),
    'skin-busetero': _skin('old_caucasian_male', 'middleage_african_male', '#d6a37c'),
    'skin-senora': _skin('old_caucasian_female', 'old_african_female', '#e0b392'),
    'skin-arriero': _skin('middleage_caucasian_male', 'middleage_african_male', '#c98d64'),
    'skin-silletera': _skin('young_asian_female', 'young_african_female', '#ba7d54'),
    'skin-hincha': _skin('young_african_male', 'young_caucasian_male2', '#9a6440'),
    'skin-runner': _skin('young_caucasian_female2', 'young_african_female', '#d9a47f'),
    'eyes-brown': {'from': 'eyes/materials/brown_eye', **_C, 'size': 256},
    'eyes-hazel': {'from': 'eyes/materials/brownlight_eye', **_C, 'size': 256},
    'eyes-green': {'from': 'eyes/materials/green_eye', **_C, 'size': 256},
    'teeth': {'from': 'teeth/teeth_base', **_C, 'size': 256},
    'lashes-1': {'from': 'eyelashes/eyelashes01', **_A},
    'lashes-2': {'from': 'eyelashes/eyelashes02', **_A},
    **{f'brows-{n}': {'from': f'eyebrows/eyebrow{n:03d}', **_A} for n in (1, 2, 3, 4, 5, 6, 8, 9, 10, 12)},
    'hair-male02': {'from': 'hair/culturalibre_hair_02', 'mode': 'hair', 'size': 1024},
    'hair-short01': {'from': 'hair/short01', 'mode': 'hair', 'size': 1024},
    'hair-short02': {'from': 'hair/short02/short02_diffuse', 'mode': 'hair', 'size': 1024},
    'hair-afro': {'from': 'hair/afro01', 'mode': 'hair', 'size': 1024},
    'hair-long01': {'from': 'hair/long01', 'mode': 'hair', 'size': 1024},
    'hair-bun': {'from': 'hair/rehmanpolanski_hair_bun_brown', 'mode': 'hair', 'size': 1024},
    'hair-braid': {'from': 'hair/elvs_double_mh_braid', 'mode': 'hair', 'size': 1024},
    'hair-ponytail': {'from': 'hair/ponytail01', 'mode': 'hair', 'size': 1024},
    'mustache': {'from': 'clothes/rehmanpolanski_moustache_viking', 'mode': 'hair', 'size': 256},
    'suit06': {'from': 'clothes/male_casualsuit06/male_casualsuit06_ao', 'mode': 'ao', 'size': 1024},
    'suit06-n': {'from': 'clothes/male_casualsuit06/male_casualsuit06_normal', **_C, 'size': 1024},
    'denim': {'from': 'clothes/male_casualsuit06/male_casualsuit06_diffuse', 'size': 1024, 'gamma': 1.0, 'blur': 60},
    'suit05': {'from': 'clothes/male_casualsuit05/male_casualsuit05_diffuse', 'size': 1024, 'blur': 40},
    'suit05-n': {'from': 'clothes/male_casualsuit05/male_casualsuit05_normal', **_C, 'size': 1024},
    'suit03': {'from': 'clothes/male_casualsuit03/male_casualsuit03_ao', 'mode': 'ao', 'size': 1024},
    'suit03-n': {'from': 'clothes/male_casualsuit03/male_casualsuit03_normal', **_C, 'size': 1024},
    'fsuit01': {'from': 'clothes/female_casualsuit01/female_casualsuit01_ao', 'mode': 'ao', 'size': 1024},
    'fsuit01-n': {'from': 'clothes/female_casualsuit01/female_casualsuit01_normal', **_C, 'size': 1024},
    'fsport': {'from': 'clothes/female_sportsuit01/female_sportsuit01_ao', 'mode': 'ao'},
    'elegant': {'from': 'clothes/female_elegantsuit01/female_elegantsuit01_ao', 'mode': 'ao', 'size': 1024},
    'elegant-n': {'from': 'clothes/female_elegantsuit01/female_elegantsuit01_normal', **_C, 'size': 1024},
    'cargo': {'from': 'clothes/cortu_cargo_pants/cargo_pants_diff', 'size': 1024},
    'cargo-n': {'from': 'clothes/cortu_cargo_pants/cargo_pants_norm', **_C},
    'fedora': {'from': 'clothes/fedora01/fedora_diffuse', 'size': 512},
    'fedora-n': {'from': 'clothes/fedora01/fedora_normal', **_C},
    'shoes05': {'from': 'clothes/shoes05', 'size': 512, 'blur': 60},
    'shoes01': {'from': 'clothes/shoes01/shoes01_diffuse', 'size': 512, 'blur': 60},
    'boots': {'from': 'clothes/toigo_ankle_boots_male/BootsAnkleM', 'size': 512, 'blur': 60},
}
