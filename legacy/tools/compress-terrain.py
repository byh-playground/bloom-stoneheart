"""One-time offline authoring, high quality WebP conversion after terrain generation."""
from pathlib import Path
from PIL import Image, ImageChops
from concurrent.futures import ThreadPoolExecutor
def save(p):
    im=Image.open(p).convert('RGB')
    dest=p.with_suffix('.webp')
    im.save(dest,'WEBP',quality=97,method=5)
    assert Image.open(dest).size==im.size
if __name__=='__main__':
    with ThreadPoolExecutor(4) as ex: list(ex.map(save,Path('assets/baked').glob('*.png')))
