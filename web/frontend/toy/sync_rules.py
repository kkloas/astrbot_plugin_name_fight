"""Export the Web game's tuning data for the offline Toy. Run after balance edits."""
import ast
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
KEYS = {
    'database': ['ELO_INITIAL_RATING', 'ELO_NEWCOMER_K', 'ELO_STABLE_K', 'ELO_NEWCOMER_BATTLES',
                 'HP_BATTLE_SCALE', 'MAX_FIGHTERS_PER_USER', 'STAR_POOL_BY_RATING',
                 'STAR_EXP_REQUIREMENTS', 'INITIAL_SIX_STAR_CHANCE', 'INNATE_SIX_STAR_POOL',
                 'SIGNIN_POINTS', 'ITEM_CATALOG', 'BATTLE_POINT_REWARDS', 'BREAKTHROUGH_BONUS'],
    'engine': ['BODY_PARTS', 'TEXT_PART_TO_KEY'],
    'stat_quality': ['STAT_QUALITY_THRESHOLDS', 'STAT_QUALITY_COLORS', 'STAT_QUALITY_COMMENTS'],
}
data = {}
for module, names in KEYS.items():
    source = (ROOT / (module + '.py')).read_text(encoding='utf-8-sig')
    for node in ast.parse(source).body:
        if isinstance(node, (ast.Assign, ast.AnnAssign)):
            key = node.target if isinstance(node, ast.AnnAssign) else node.targets[0]
            if isinstance(key, ast.Name) and key.id in names:
                data[key.id] = ast.literal_eval(node.value)
    assert set(names) <= data.keys()
(HERE / 'rules.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n',
                                  encoding='utf-8', newline='\n')
# JavaScript has lowercase but no casefold. Only ship the exceptions.
folds = {c: c.casefold() for c in map(chr, range(0x110000)) if c.casefold() != c.lower()}
(HERE / 'casefold.json').write_text(json.dumps(folds, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
