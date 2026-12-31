"""Pack a built Toy, keeping full-size originals alongside mobile derivatives.

Run from web/frontend after npm run build:toy:publish. Pillow with libwebp and
fontTools are build tools only. Never transcode alpha effects. Browser
premultiplication of WebP and PNG differs even for identical RGBA pixels.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile

from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont

DIST = Path(__file__).resolve().parents[1] / 'dist-toy-publish'


def encode(image):
    buf = io.BytesIO()
    image.save(buf, 'WEBP', lossless=True, exact=True, method=5)
    value = buf.getvalue()
    with Image.open(io.BytesIO(value)) as check:
        if check.size != image.size or check.convert('RGBA').tobytes() != image.convert('RGBA').tobytes():
            raise ValueError('WebP decode differs from source')
    return value


def file_name(stem, value):
    return stem + '-' + hashlib.sha256(value).hexdigest()[:12] + '.webp'


def region(files, stem, image, rect):
    # Preserve texture coordinates, the original pixel scale and the filtering
    # margin. The remaining area is never sampled at this breakpoint.
    tile = Image.new(image.mode, image.size)
    tile.paste(image.crop(rect), rect)
    preview = encode(tile)
    name = file_name(stem, preview)
    files['assets/'+name] = preview
    return name


def intro_font(files):
    # The full font remains available for every other glyph and for canvas.
    title = next(value for path,value in files.items() if path.startswith('assets/title-'))
    with TTFont(io.BytesIO(title), recalcTimestamp=False) as font:
        letters = '名战江湖初入开包侠客三连五十定向特殊天命召唤令叁拾贰壹伍出抽卡去历练玩法声音商店擂台录首试锋芒小有气集结群动选一揭晓全部翻鹤墨'
        cut = subset.Subsetter()
        cut.populate(text=letters)
        cut.subset(font)
        font.flavor = 'woff'
        buf = io.BytesIO()
        font.save(buf)
        data = buf.getvalue()
        name = 'intro-'+hashlib.sha256(data).hexdigest()[:12]+'.woff'
        files['assets/'+name] = data
        codes = ','.join(f'U+{v:X}' for v in sorted(font.getBestCmap()))
        return '@font-face{font-family:brush;src:url(./'+name+');unicode-range:'+codes+'}'


def package(output):
    files = {p.relative_to(DIST).as_posix():p.read_bytes() for p in DIST.rglob('*') if p.is_file()}
    if 'index.html' not in files or not any(p.endswith('.js') for p in files):
        raise ValueError('Build dist-toy-publish first')
    rename = {}
    variants = {}
    extra = [intro_font(files)]
    for path, raw in list(files.items()):
        # Keep the PNG favicon and Apple touch icon in the format declared by index.html.
        if not path.endswith('.png') or path.startswith('assets/namefight-192-'):
            continue
        with Image.open(io.BytesIO(raw)) as image:
            if image.info.get('icc_profile') or image.is_animated or image.mode != 'RGB':
                continue
            value = encode(image)
            if len(value) >= len(raw):
                continue
            name = Path(path).name
            stem = re.sub(r'-[\w-]{8}\.png$', '', name)
            rename[name] = file_name(stem, value)
            files['assets/'+rename[name]] = value
            del files[path]
            if stem == 'crane':
                for width in (512, 768):
                    if width >= image.width:
                        continue
                    size = (width, round(width * image.height / image.width))
                    sample = encode(image.resize(size, Image.Resampling.LANCZOS))
                    key = 'crane-' + str(width)
                    variants[key] = file_name(key, sample)
                    files['assets/'+variants[key]] = sample
            if stem == 'pack-moon':
                # Keep the same atlas coordinates and a border for filtering.
                # Only the first panel is visible to a new player.
                w,h = image.size
                first = region(files, 'pack-moon-trio', image, (0,0,w//3+16,h//2+16))
                variants['trio'] = first
                # The phoenix occupies the middle cell. A natural six splits it
                # and reveals the dragon in the bottom-right cell of this atlas.
                variants['seal'] = region(files,'pack-moon-seal',image,(w//3-16,h//2-16,w,h))
                extra.append('.item.packIcon,.gift{background-image:url(./'+first+')}')
            if stem == 'ink-bg':
                # center bottom / cover on the fixed viewport. At 3:4 and
                # narrower the edges beyond 3/8 of the height cannot appear.
                w,h = image.size
                edge = (w-(3*h+3)//4)//2-48
                if edge > 0:
                    narrow = region(files, 'ink-bg-portrait', image, (edge,0,w-edge,h))
                    variants['portrait'] = narrow
    for path, raw in files.items():
        if not path.endswith(('.css','.js','.html')):
            continue
        text = raw.decode('utf-8')
        for old, new in rename.items():
            # Only replace Vite's emitted filenames, not its original glob keys.
            text = text.replace(old,new)
        if path.endswith('.css') and '.bundle' in text:
            text += '\n'+'\n'.join(extra)+'\n'
        if path=='index.html':
            manifest = json.dumps(variants, separators=(',', ':'))
            text = text.replace('</head>', '<script type="application/json" id="toy-art">'+manifest+'</script>\n</head>')
        files[path] = text.encode('utf-8')
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in sorted(files.items()):
            archive.writestr(name, data)
    with zipfile.ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise ValueError('Archive failed CRC check')
    print(f'{len(files)} files, {len(rename)} lossless conversions, {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path, help='New ZIP path, existing files are never overwritten')
    package(parser.parse_args().output)
