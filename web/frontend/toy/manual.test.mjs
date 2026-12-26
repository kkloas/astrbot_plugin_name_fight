import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogs, fighter } from './game.ts';
import { manual, schools } from './manual.ts';

const card={seed:748,alias:0,rating:3.5,hp:0,atk:0,spd:0,art:0,inner:0,step:0};
test('all equipped skills describe active effects, move names and precise attack multipliers',()=>{
  for (const school of schools) {
    for (const [i,skill] of catalogs[school].entries()) {
      const hero={...card,[school]:i};
      const original=fighter(hero);
      const page=manual(hero,school);
      assert.equal(page.name,skill.name);
      assert.ok(page.description?.length,skill.name);
      assert.ok(page.changes.length,skill.name);
      assert.doesNotMatch(JSON.stringify(page),/NaN|undefined|null/);
      assert.equal(page.effects.length,skill.passives?.length??Number(!!skill.special_effect_data||!!skill.mechanic||skill.id==="wheel_wulun"));
      page.moves.forEach((m,i)=>assert.equal(m.effects.length,(skill.moves[i].effects?.length??0)+
        ['guard','spend','crit_bonus','armor_pierce','detonate_mark'].filter(k=>k in skill.moves[i]).length));
      assert.deepEqual(page.moves.map(m=>m.name),(skill.moves??[]).map(m=>m.name));
      for (const row of page.changes) assert.doesNotMatch(row.from+row.to+row.effect,/NaN|undefined/);
      assert.deepEqual(fighter(hero),original);
    }
  }
  assert.deepEqual(manual(card,'art').moves.map(({name,power})=>({name,power})),[{name:'裂潮击',power:'90%–115%'},{name:'断岳震',power:'100%–128%'}]);
  assert.equal(manual({...card,art:3},'art').moves.at(-1).power,'150%');
  assert.equal(manual(card,'step').changes[1].effect,'+8 个百分点');
  assert.equal(manual({...card,step:10},'step').changes[1].effect,'+5.5 个百分点');
});

test('manual compares the equipped build against the replacement with rounding and caps preserved',()=>{
  const next={...card,inner:1,ascended:true,rating:6}, old={...next,inner:0};
  const before=fighter(old).stats, after=fighter(next).stats;
  const page=manual(next,'inner',old);
  assert.deepEqual(page.changes.map(c=>[c.from,c.to]),[
    [String(before.hp),String(after.hp)],[String(before.def),String(after.def)]
  ]);
  assert.ok(page.changes[0].delta<0);
  assert.ok(page.changes[1].delta>0);
  assert.equal(fighter(card,'inner').stats.spd,fighter(card).stats.spd);
  assert.equal(fighter(card,'step').stats.hp,fighter(card).stats.hp);
});
