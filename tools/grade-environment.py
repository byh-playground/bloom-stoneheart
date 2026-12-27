"""Offline environment art palette/crop from exact original generated rasters.
No character, ore or gameplay assets touched. Alpha silhouette is preserved."""
from pathlib import Path
from PIL import Image
import numpy as np
p=Path("assets")
def crop_grade(im,max_size):
    im=im.convert("RGBA")
    box=im.getchannel("A").point(lambda a:255 if a>12 else 0).getbbox()
    im=im.crop(box); im.thumbnail((max_size,max_size),Image.Resampling.LANCZOS)
    a=np.asarray(im,dtype=np.float32).copy()
    # Lift deepest rock shadows and harmonize with existing sage/teal
    # environment lighting, while preserving natural fracture contrast.
    rgb=a[:,:,:3]; L=(rgb*np.array([.23,.57,.20],dtype=np.float32)).sum(2,keepdims=True)
    lit=L*.94+9.0
    rgb[:]=np.clip(lit+(rgb-L)*np.array([.84,.90,.84],dtype=np.float32)+np.array([-1.5,2.8,1.3],dtype=np.float32),0,255)
    a[:,:,3]=np.where(a[:,:,3]<=3,0,a[:,:,3])
    return Image.fromarray(np.rint(a).astype(np.uint8),"RGBA")
im=Image.open(p/"barrier-paint-original.png");w,h=im.size
for i in range(3):crop_grade(im.crop((i*w//3,0,(i+1)*w//3,h)),384).save(p/f"barrier-painted-{i}.png",optimize=True)
crop_grade(Image.open(p/"landmark-paint-original.png"),420).save(p/"barrier-giant-landmark.png",optimize=True)
im=Image.open(p/"portal-paint-original.png");w,h=im.size
for i,(lo,hi) in enumerate([(0,739),(739,w)]):crop_grade(im.crop((lo,0,hi,h)),700).save(p/f"portal-shoulder-{i}.png",optimize=True)
# One atlas quad for background bedrock footprint contact. Existing physical
# radius/projection defines draw dimensions; no new shadow pass or animation.
w,h=128,80
yy,xx=np.mgrid[0:h,0:w];r=np.sqrt(((xx+.5-w/2)/(w/2))**2+((yy+.5-h/2)/(h/2))**2)
t=np.clip(1-r,0,1);soft=t*t*(3-2*t)
a=np.zeros((h,w,4),dtype=np.uint8);a[:,:,:3]=[18,34,33];a[:,:,3]=np.rint(170*np.exp(-r*r*1.25)*soft).astype(np.uint8)
Image.fromarray(a,"RGBA").save(p/"barrier-contact-shadow.png",optimize=True)
