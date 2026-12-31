"""Assemble a Web runtime and optionally catalogue existing, verified platform packages."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
FRONT = ROOT / 'web/frontend'
LINKED_UPDATE = ('main.py', 'bot_saves.py', 'BOT_PLAYER_GUIDE.md', 'web/backend/app.py', 'web/README.md')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(path, platform):
    with ZipFile(path) as archive:
        names = archive.namelist()
        if len(set(n.casefold() for n in names)) != len(names) or archive.testzip():
            raise ValueError('Duplicate paths or damaged ZIP')
        for name in names:
            parts = PurePosixPath(name).parts
            if (not parts or name.startswith('/') or '..' in parts or '\\' in name or ':' in name
                    or any(p in {'.git','local-data','qa','.shaper'} or p.startswith('.env') for p in parts)
                    or name.endswith(('.sqlite','.db','.sqlite3','.pem','.key'))):
                raise ValueError('Unexpected path: '+name)
        if platform == 'linked-update':
            if set(names) != set(LINKED_UPDATE):
                raise ValueError('Unexpected linked update layout')
            for name in names:
                if name.endswith('.py'):
                    compile(archive.read(name), name, 'exec')
        elif platform == 'web':
            for name in ['server/production.mjs','realm/honor.ts','dist-web/index.html','toy/arena-service.mjs']:
                archive.getinfo('web/frontend/'+name)
        elif platform == 'astrbot':
            base = 'astrbot_plugin_name_fight/'
            for name in ['metadata.yaml','main.py']:
                archive.getinfo(base+name)
            if not all(n.startswith(base) for n in names):
                raise ValueError('Unexpected plugin layout')
        else:
            archive.getinfo('index.html')
            if not all(n=='index.html' or n.startswith('assets/') for n in names):
                raise ValueError('Unexpected mobile layout')
            js = b''.join(archive.read(n) for n in names if n.endswith('.js'))
            hp = platform == 'hupu'
            if (b'nf-hupu' in js) != hp or (b'name-fight:toy:v2' in js) == hp:
                raise ValueError('Wrong platform storage key')
            if hp and (len(names)>100 or path.stat().st_size>=25000000 or
                       max(f.file_size for f in archive.infolist())>=5000000):
                raise ValueError('Exceeds Hupu package budget')
        return len(names)


def web(path):
    dist = FRONT/'dist-web'
    html = (dist/'index.html').read_text('utf8')
    for name in re.findall(r'"/(world-assets/[^"]+)"', html):
        if not (dist/name).is_file():
            raise ValueError('Missing Web asset '+name)
    files = [ROOT/'LICENSE', ROOT/'web_animation/battle/replay.js', FRONT/'package.json', FRONT/'package-lock.json', FRONT/'realm/honor.ts']
    for name in ['accounts','actions','continuity','linked-saves','save-center','save-merge','qq-roster','qq-live','funnel','production','web','triad']:
        files.append(FRONT/'server'/(name+'.mjs'))
    for name in ['martial_arts','neigong','qinggong','pve_chapters']:
        files.append(ROOT/'configs'/(name+'.json'))
    files.extend(p for p in (FRONT/'toy').iterdir() if p.suffix in {'.ts','.json','.mjs'}
                 and '.test.' not in p.name and not p.name.startswith(('balance','simulate','vite.','verify-')))
    files.extend(p for p in dist.rglob('*') if p.is_file() and p.suffix in
                 {'.html','.js','.css','.woff2','.woff','.ttf','.mp3','.wav','.webp','.png','.txt','.svg','.jpg'})
    for folder in ('@noble/hashes','mersenne-twister'):
        files.extend(p for p in (FRONT/'node_modules'/folder).rglob('*') if p.is_file()
                     and (p.suffix in {'.js','.json','.mjs'} or p.name.startswith('LICENSE')))
    files.extend((ROOT/'docs/showcase').glob('realm-*.jpg'))
    files.extend(ROOT/'docs/showcase'/name for name in ['index.html','brush.ttf','river.webp','namefight-192.png'])
    with ZipFile(path,'x',ZIP_DEFLATED,compresslevel=5) as archive:
        for p in sorted(files):
            if p.is_symlink() or not p.resolve().is_relative_to(ROOT):
                raise ValueError(p)
            archive.write(p,p.relative_to(ROOT).as_posix())


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('release')
    args.add_argument('--linked', action='store_true', help='Include the /nfweb Bot and Python gateway update')
    for key in ('hupu','bili-toy','astrbot'):
        args.add_argument('--'+key,nargs=2,metavar=('VERSION','ZIP'))
    options = args.parse_args()
    if options.linked and options.astrbot:
        args.error('The linked update and standalone marketplace plugin use different branches')
    version = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,63}')
    if not version.fullmatch(options.release):
        args.error('Invalid release name')
    folder = ROOT/'output/releases'/options.release
    folder.mkdir(parents=True,exist_ok=False)
    items = []
    for key,option in [('web',(options.release,None)),('linked-update',(options.release,None) if options.linked else None),('hupu',options.hupu),
                       ('bili-toy',options.bili_toy),('astrbot',options.astrbot)]:
        if not option:
            continue
        tag,source = option
        if not version.fullmatch(tag):
            args.error('Invalid platform version')
        dest = folder/key/f'NameFight-{key}-{tag}.zip'
        dest.parent.mkdir()
        if key == 'linked-update':
            with ZipFile(dest,'x',ZIP_DEFLATED) as z:
                for name in LINKED_UPDATE:
                    p = ROOT/name
                    if p.is_symlink() or not p.resolve().is_relative_to(ROOT):
                        raise ValueError(p)
                    z.write(p,name)
        elif source:
            validate(Path(source),key)
            shutil.copyfile(source,dest)
            if digest(dest)!=digest(Path(source)):
                raise ValueError('Copy mismatch')
        else:
            web(dest)
            # Import from outside the checkout so missing runtime dependencies cannot leak in.
            with tempfile.TemporaryDirectory() as tmp:
                with ZipFile(dest) as z:
                    z.extractall(tmp)
                subprocess.run(['node','--input-type=module','-e',
                                "import {start} from './server/web.mjs'; const app=start({port:0});"
                                "app.on('listening',()=>app.close())"],
                               cwd=Path(tmp)/'web/frontend',check=True)
        items.append(dict(platform=key,version=tag,file=dest.relative_to(folder).as_posix(),
                          files=validate(dest,key),bytes=dest.stat().st_size,sha256=digest(dest)))
    (folder/'manifest.json').write_text(json.dumps(items,indent=2)+'\n',encoding='utf8')
    (folder/'SHA256SUMS').write_text(''.join(i['sha256']+'  '+i['file']+'\n' for i in items),encoding='ascii',newline='\n')
    print(folder)


if __name__ == '__main__':
    main()
