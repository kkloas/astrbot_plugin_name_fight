"""Rebuild the Toy's display fonts from the existing web_animation fonts."""
import argparse
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

TOY = Path(__file__).resolve().parent
ROOT = TOY.parents[2]
ART = ROOT / "web_animation"


def characters():
    files = [p for pattern in ("*.ts", "*.tsx", "*.css") for p in TOY.glob(pattern)]
    files.append(TOY / "rules.json")
    files.extend((ART / "battle").rglob("*.js"))
    files.extend(ROOT / "configs" / f"{name}.json"
                 for name in ("martial_arts", "neigong", "qinggong", "pve_chapters"))
    # Keep legacy display text, including characters no longer in the current UI.
    chars = set("资佳遇稀驻贰赴赐珍闯说产")
    for path in files:
        chars.update(re.findall(r"[\u3400-\u9fff]", path.read_text(encoding="utf-8")))
    return set(map(ord, chars))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check coverage without writing files")
    args = parser.parse_args()
    remaining = characters()
    for source, target in [("STXINGKA.TTF", "title.ttf"), ("STKAITI.TTF", "kai.ttf")]:
        with TTFont(ART / source, recalcTimestamp=False) as font:
            wanted = remaining.intersection(font.getBestCmap())
            if not args.check:
                cut = subset.Subsetter()
                cut.populate(unicodes=wanted)
                cut.subset(font)
                font.save(TOY / target)
        with TTFont(TOY / target) as built:
            missing = wanted.difference(built.getBestCmap())
            if missing:
                raise SystemExit(target + " missing " + "".join(map(chr, sorted(missing))))
        print(target, len(wanted))
        remaining.difference_update(wanted)
    if remaining:
        raise SystemExit("Missing source glyphs " + "".join(map(chr, sorted(remaining))))


if __name__ == "__main__":
    main()
