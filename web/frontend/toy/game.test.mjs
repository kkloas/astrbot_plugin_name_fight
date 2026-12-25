import test from 'node:test';
import assert from 'node:assert/strict';
import { cap, code, decode, duel, fighter, pack, points, validHero } from './game.ts';

const base = { seed: 0, alias: 0, hp: 0, atk: 0, spd: 0 };

test('the launch challenge still decodes to the advertised hero', () => {
  const hero = fighter(decode('025054008'));
  assert.deepEqual([hero.name, hero.stars, hero.martialArt.name], ['萧长风', 5, '玄铁重剑']);
  assert.deepEqual(hero.stats, { hp: 490, atk: 130, def: 35, spd: 74, crt: 10, eva: 11 });
});

test('pack offers distinct faces and styles, changing the name leaves stats intact', () => {
  for (let i = 0; i < 100; i++) {
    const trio = pack().map(fighter);
    assert.equal(new Set(trio.map(f => f.portrait)).size, 3);
    assert.equal(new Set(trio.map(f => f.martialArt.id)).size, 3);
  }
  assert.deepEqual(fighter(base).stats, fighter({ ...base, alias: 99 }).stats);
});

test('challenge codes preserve leading zeros and every valid build, reject a changed digit', () => {
  assert.equal(code(base), '000000000');
  const seen = new Set();
  for (let hp = 0; hp <= cap; hp++) for (let atk = 0; atk <= cap - hp; atk++) {
    for (let spd = 0; spd <= cap - hp - atk; spd++) {
      const card = { seed: 9999, alias: 99, hp, atk, spd };
      const digits = code(card);
      seen.add(digits);
      assert.deepEqual(decode(digits), card);
      for (let i = 0; i < 9; i++) {
        const changed = digits.slice(0, i) + (Number(digits[i]) + 1) % 10 + digits.slice(i + 1);
        assert.equal(decode(changed), null);
      }
    }
  }
  assert.equal(seen.size, 84);
  for (const bad of ['0', 'abc123456', '999999999', '0000000000']) assert.equal(decode(bad), null);
});

test('wins, allocation and available points stay bounded', () => {
  const hero = { ...base, fights: 2, wins: 1, hp: 2 };
  assert.ok(validHero(hero));
  assert.equal(points(hero), 0);
  assert.equal(points({ ...hero, fights: 100 }), cap - 2);
  for (const patch of [{ wins: 3 }, { hp: 3 }, { atk: -1 }, { alias: 100 }, { seed: 10000 }, { fights: 2.5 }])
    assert.equal(validHero({ ...hero, ...patch }), false);
});

test('same names remain distinct and reversing the challenge mirrors the outcome', () => {
  assert.equal(duel(base, { ...base, alias: 1 }).victor, null);
  const styles = new Set();
  for (let seed = 1; seed <= 1000; seed++) {
    const rival = { ...base, seed, atk: seed % 7 };
    const first = duel(base, rival);
    const second = duel(rival, base);
    styles.add(first.defender.martialArt.id);
    assert.notEqual(first.attacker.name, first.defender.name);
    assert.equal(first.victor, second.victor === 'a' ? 'b' : second.victor === 'b' ? 'a' : null);
    assert.deepEqual(first.events.map(e => e.hpAfter), second.events.map(e => e.hpAfter));
    assert.ok(first.events.some(e => e.type === 'damage'));
    assert.ok(first.events.every(e => e.hpAfter === undefined || (e.hpAfter >= 0 && e.hpAfter <= e.maxHp)));
    assert.equal(first.events.at(-1).type, 'battle_end');
  }
  assert.equal(styles.size, 20);
});
