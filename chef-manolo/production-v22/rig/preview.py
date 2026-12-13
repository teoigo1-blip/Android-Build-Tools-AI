"""Compose 51 full-canvas RGBA sprites; experimental frontal rig."""
import math, sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
order='hair__hair_back legs__thigh_L legs__thigh_R legs__lower_leg_L legs__lower_leg_R feet__foot_L feet__foot_R body__hip body__neck body__torso body__waist body__apron_front body__chest body__scarf_knot body__scarf_tails body__jacket_buttons body__flag_red body__flag_yellow body__towel body__towel_stripe'.split()
for s in ['L','R']:
    order += [f'arms__shoulder_{s}',f'arms__upper_arm_{s}',f'arms__forearm_{s}',f'arms__wrist_{s}',f'hands__hand_relaxed_{s}']
order += 'head__head_base_bald head__ear_L head__ear_R hair__hair_side_L hair__hair_side_R eyes__eye_open_L eyes__eye_open_R pupils__pupil_center_L pupils__pupil_center_R eyebrows__eyebrow_neutral_L eyebrows__eyebrow_neutral_R head__nose beard__beard_side_L beard__beard_side_R beard__beard_center beard__beard_tip mouths__mouth_smile_open mouths__mouth_smile_teeth mouths__mouth_smile_tongue mustache__mustache_L mustache__mustache_R'.split()
imgs={k:Image.open(root/('PART__'+k+'.png')).convert('RGBA') for k in order}
assert len(order)==len(set(order))==51
assert all(im.size==(512,512) and im.getchannel('A').getbbox() for im in imgs.values())
pivot=(256+.67*512/5.3,256-(2.60-2.52)*512/5.3)
def pose(a):
    canvas=Image.new('RGBA',(512,512))
    for k in order:
        im=imgs[k]
        if k.endswith('_R') and k.startswith(('arms__','hands__')) and 'shoulder' not in k:
            im=im.rotate(a,center=pivot,resample=Image.Resampling.BICUBIC)
        canvas.alpha_composite(im)
    return canvas
frames=[pose(35*math.sin(i*math.pi/12)) for i in range(24)]
frames[0].save(out/'neutral.png')
frames[6].save(out/'gesture.png')
frames[0].save(out/'gesture.gif',save_all=True,append_images=frames[1:],duration=80,loop=0,disposal=2)
