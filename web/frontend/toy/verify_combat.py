"""Exercise the same moves with controlled rolls on both sides of the Python/TS boundary."""
import json
import random
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT))
from engine import CombatEngine


class FixedRoll(random.Random):
    def __init__(self, value):
        super().__init__(0)
        self.value = value

    def random(self):
        return self.value


def catalog(name):
    return json.loads((ROOT / 'configs' / (name + '.json')).read_text(encoding='utf-8'))


arts, inner, steps = map(catalog, ['martial_arts', 'neigong', 'qinggong'])
cases = []
for i, art in enumerate(arts):
    for j, move in enumerate(art['moves']):
        for roll in (.03, .47, .97):
            k = len(cases)
            pair = []
            for side in range(2):
                style = arts[(i + side) % len(arts)]
                selected = style['moves'][j % len(style['moves'])]
                stats = dict(hp=327, atk=92, spd=55-7*side, crt=0 if k % 2 else 10,
                             eva=10 if side == 0 and k % 4 == 0 else 0)
                stats['def'] = 46
                pair.append(dict(name='ab'[side], stats=stats, martial_art={**style, 'moves': [selected]},
                                 neigong=inner[(k+side*7) % len(inner)], qinggong=steps[(k+side*5) % len(steps)]))
            cases.append([*pair, roll])

# Compare combat events, not narrative choices, random outro poses or HUD text.
fields = 'type action actor target cause amount hpBefore hpAfter crit bodyPartKey move status duration stacks effect reason multiplier'.split()
script = """
import {fight} from './game.ts';
import {readFileSync} from 'node:fs';
const [fields,cases]=JSON.parse(readFileSync(0,'utf8'));
const results=cases.map(([a,b,roll])=>{
  const adapt=x=>({...x,martialArt:x.martial_art});
  const result=fight(adapt(a),adapt(b),()=>roll);
  return [result.victor,result.hp,result.events.filter(e=>!['battle_start','battle_end','victory_start','opening'].includes(e.type))
    .map(e=>fields.map(k=>e[k]))];
});
process.stdout.write(JSON.stringify(results));
"""
toy = json.loads(subprocess.run(['node', '--no-warnings', '--input-type=module', '-e', script],
                 input=json.dumps([fields, cases]).encode(), cwd=HERE, stdout=subprocess.PIPE, check=True).stdout)
for (a, b, value), (winner, hp, events) in zip(cases, toy, strict=True):
    expected = CombatEngine(rng=FixedRoll(value)).battle_with_events(a, b)
    label = (a['martial_art']['name'], a['martial_art']['moves'][0]['name'], value)
    relevant = [e for e in expected['events'] if e['type'] not in ('battle_start', 'battle_end', 'victory_start', 'opening')]
    for e, row in zip(relevant, events):
        target = [e.get(key) for key in fields]
        assert row == target, (label, [(key, x, y) for key, x, y in zip(fields, row, target) if x != y])
    assert len(events) == len(relevant), (label, len(events), len(relevant))
    assert winner == expected['winner'], (label, winner, expected['winner'])
    assert hp == {side: expected['state'][f'fighter_{side}_hp'] for side in 'ab'}, label
print(f'{len(cases)} controlled battles matched Python · {len(arts)} arts, {len(inner)} inner, {len(steps)} steps')
