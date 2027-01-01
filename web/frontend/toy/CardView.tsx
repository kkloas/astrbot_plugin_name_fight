import { fighter, type Card, type Stats as Values } from './game';
import rules from './rules.json';
import { SkillStrip } from './SkillBook';

const portraits = import.meta.glob('./portraits/ink-*.webp',
  { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const icons = import.meta.glob('../public/assets/material/06_stat_icons/*_light.png',
  { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const labels = ['气血', '攻击', '防御', '速度', '暴击', '闪避'];
const files = ['hp_gourd', 'atk_sword', 'def_shield', 'spd_runner', 'crit_burst', 'eva_cloud'];
const dims = ['hp','atk','def','spd','crt','eva'] as const;
export const grade = (stars: number) => Math.floor(stars);
export const tiers = ['', '初学', '入门', '精锐', '卓绝', '传奇', '绝世'];
const star = 'M12 1.2 15.3 8.2 23 9.2 17.3 14.6 18.8 22.2 12 18.5 5.2 22.2 6.7 14.6 1 9.2 8.7 8.2Z';
export function Stars({ value }: { value: number }) {
  return <span className="stars" role="img" aria-label={value + ' 星'}>
    {Array.from({length: Math.ceil(value)}, (_,i) => {
      const half = i === Math.floor(value);
      return <svg key={i} className={half ? 'half' : undefined} viewBox="0 0 24 24" aria-hidden>
        <path d={star} fill="currentColor" fillOpacity={half ? .16 : 1} stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round"/>
        {half && <path d="M12 1.2V18.5L5.2 22.2 6.7 14.6 1 9.2 8.7 8.2Z" fill="currentColor"/>}
      </svg>;
    })}
  </span>;
}

export function portraitSrc(id: number) {
  return portraits[`./portraits/ink-${String(id).padStart(2, '0')}.webp`];
}

export function Portrait({ card }: { card: Card }) {
  const fallback=portraitSrc(fighter(card).portrait);
  const revision=card.qqFighter?.portraitRevision;
  const src=card.qqFighter?.portrait ? '/api/fighters/'+encodeURIComponent(card.qqFighter.name)+'/avatar'+(revision?'?v='+encodeURIComponent(revision):'') : fallback;
  return <img key={src} className="portrait" src={src} alt="" draggable={false} decoding="async"
    onError={event=>{if(event.currentTarget.getAttribute('src')!==fallback)event.currentTarget.src=fallback}}
    onLoad={event=>{
      const image=event.currentTarget;
      const show=()=>image.classList.add('painted');
      if(image.decode) void image.decode().then(show,show);
      else show();
    }}/>;
}

const color = (key: keyof Values, n: number) => rules.STAT_QUALITY_THRESHOLDS[key].filter(v => n >= v).length;
const pos = (i: number, r: number) => [90 + r * Math.sin(i * Math.PI / 3), 90 - r * Math.cos(i * Math.PI / 3)];
const polygon = (r: number[]) => r.map((radius, i) => pos(i, radius).join(',')).join(' ');

export { power } from './game';

export function Stats({ card }: { card: Card }) {
  const { stats } = fighter(card);
  const data = dims.map((key, i) => {
    const n = stats[key], tier = color(key, n);
    const pct = Math.min(1, n / (rules.STAT_QUALITY_THRESHOLDS[key][4] * 1.12));
    const text = i > 3 ? n.toFixed(1) + '%' : String(Math.round(n));
    const rgb = rules.STAT_QUALITY_COLORS[tier].join(',');
    return { key, label: labels[i], tier, text, pct, rgb, comment: rules.STAT_QUALITY_COMMENTS[key][tier] };
  });
  return <section className="chart">
    <SkillStrip card={card}/>
    <div className="dimensions">
      <svg viewBox="0 0 180 180" aria-label="六维属性图" role="img">
        {[15,30,45,60].map(r => <polygon key={r} points={polygon(Array(6).fill(r))} />)}
        {data.map((d,i) => <line key={d.key} x1="90" y1="90" x2={pos(i,60)[0]} y2={pos(i,60)[1]} />)}
        <polygon className="web" points={polygon(data.map(d => d.pct * 60))} />
        {data.map((d,i) => <g key={d.key}><circle cx={pos(i,d.pct*60)[0]} cy={pos(i,d.pct*60)[1]} r="3.5"
          fill={'rgb(' + d.rgb + ')'} stroke="#fffbde" />
          <text x={pos(i,78)[0]} y={pos(i,78)[1]+5} textAnchor="middle">{d.label}</text></g>)}
      </svg>
      <div className="metrics">{data.map((d,i) => <div key={d.key} className={'quality q' + d.tier}>
        <img src={icons['../public/assets/material/06_stat_icons/' + files[i] + '_light.png']} alt="" />
        <span>{d.label}</span><b>{d.text}</b><small>{d.comment}</small>
        <i style={{ width: d.pct * 100 + '%', background: 'rgb(' + d.rgb + ')' }} />
      </div>)}</div>
    </div>
  </section>;
}
