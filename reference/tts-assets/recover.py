"""Run with Python 3 from the extracted folder. Optionally pass the path to Mods."""
import csv, re, shutil, sys
from pathlib import Path
home = Path.home()
base = Path(__file__).resolve().parent
roots = [Path(sys.argv[1])] if len(sys.argv)>1 else [
    home / p / 'Tabletop Simulator/Mods' for p in
    ('Documents/My Games','OneDrive/Documents/My Games','Library','Library/Application Support','.local/share')]
def key(url):
    return re.sub('[^a-z0-9]', '', url.lower()).removeprefix('https').removeprefix('http')
files = {key(p.stem):p for root in roots for sub in ['Images','Models','Assetbundles']
         for p in (root/sub).glob('*') if p.is_file() and p.suffix.lower() in
         ('.jpg','.jpeg','.png','.webp','.obj','.unity3d','.assetbundle','.bmp','.tga')}
out = base/'recovered'
out.mkdir(exist_ok=True)
count=0
for row in csv.DictReader((base/'assets.csv').open(encoding='utf8')):
    src=files.get(key(row['Source']))
    if src and not row['File']:
        dst=out/(row['ID'].zfill(3)+'_'+row['Role'].split(',')[0]+src.suffix)
        if not dst.exists():
            shutil.copyfile(src,dst)
            count+=1
print('Cache files indexed:',len(files),' New files copied:',count)
