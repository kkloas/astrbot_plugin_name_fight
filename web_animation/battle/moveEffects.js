import { dryStroke } from './dryBrush.js';
import { unit } from './choreography.js';
import { themeColors } from './moveProfiles.js';
const noise = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
// All particles are sampled from absolute time. Seeking never reseeds an effect.
export function drawMoveTheme(ctx, p, tip, target, dir, age, impact) {
    if (age < -300 || age > 570)
        return;
    const life = unit((age + 300) / 870), fade = unit((age + 300) / 100) * (1 - unit((age - 170) / 400));
    const strength = (.75 + impact.force * .7) * p.amplitude;
    const plum = p.theme === 'petal' && p.style === 'spin';
    const color = plum ? '#9c4252' : p.theme === 'mist' ? '#526c7c' : themeColors[p.theme];
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * .8)), .65) * 1.15);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    const curve = (x, y, w, h, width) => {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x - dir * w, y + h);
        ctx.quadraticCurveTo(x + dir * w * .55, y - h, x + dir * w, y);
        ctx.stroke();
    };
    const particleCount = plum ? 5 : Math.round((p.style === 'rain' ? 38 : 18) * strength);
    if (p.theme === 'petal' || p.theme === 'leaf' || p.theme === 'snow') {
        for (let i = 0; i < particleCount; i++) {
            const n = noise(i + 17 * p.variation), progress = (life + n * .6) % 1;
            const x = tip[0] + dir * ((progress - .5) * 175 + Math.sin(i * 2.1 + life * 7) * 22);
            const y = tip[1] + (noise(i + 72) - .5) * 92 + progress * 50;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(i + life * 5);
            ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * (.3 + .6 * n))), .65) * 1.15);
            if (p.theme === 'snow') {
                ctx.lineWidth = 1;
                for (let j = 0; j < 3; j++) {
                    ctx.rotate(Math.PI / 3);
                    ctx.beginPath();
                    ctx.moveTo(-3, 0);
                    ctx.lineTo(3, 0);
                    ctx.stroke();
                }
            }
            else {
                ctx.beginPath();
                ctx.moveTo(-5, 0);
                ctx.quadraticCurveTo(0, -5, 7, 0);
                ctx.quadraticCurveTo(1, p.theme === 'leaf' ? 2 : 6, -5, 0);
                ctx.fill();
            }
            ctx.restore();
        }
    }
    if (p.theme === 'cloud' || p.theme === 'mist' || p.theme === 'wind') {
        for (let i = 0; i < 6; i++) {
            const x = tip[0] - dir * (20 + i * 17 + life * 30), y = tip[1] + Math.sin(life * 6 + i) * 24;
            ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * (.16 - i * .018))), .65) * 1.15);
            curve(x, y, 48 + life * 32, 13 + i * 3, 8 - i);
            ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * .32)), .65) * 1.15);
            curve(x, y, 48 + life * 32, 13 + i * 3, 1);
        }
    }
    if (p.theme === 'jade' || p.style === 'coil') {
        // Inward curls suggest drawing breath, not a life-steal tether.
        for (let i = 0; i < 4; i++) {
            const radius = (p.style === 'coil' ? 1 - life * .55 : .5 + life * .5) * (28 + i * 13);
            const x = tip[0] - dir * i * 13;
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * (.6 - i * .1))), .65) * 1.15);
            ctx.beginPath();
            ctx.ellipse(x, tip[1], radius * .6, radius, dir * life, life * 5 + i, life * 5 + i + Math.PI * (.75 + .12 * i));
            ctx.stroke();
        }
    }
    if (p.theme === 'ink' || p.theme === 'vermilion' || p.style === 'hook') {
        ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * .7)), .65) * 1.15);
        curve(tip[0], tip[1], 30 + 25 * p.amplitude, 22 + p.variation * 6, 4);
        ctx.fillStyle = p.style === 'hook' ? '#9e4632' : color;
        for (let i = 0; i < 12; i++) {
            ctx.beginPath();
            ctx.ellipse(tip[0] + dir * (noise(i + 9) - .7) * 95, tip[1] + (noise(i + 38) - .5) * 60, 1 + noise(i) * 3, 1 + noise(i + 4) * 2, i, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    if (p.theme === 'gold' || p.theme === 'silver') {
        ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * .65)), .65) * 1.15);
        const length = (p.style === 'draw' ? 145 : 95) * strength;
        const edge = Array.from({ length: 16 }, (_, i) => {
            const u = i / 15;
            return [tip[0] + dir * (22 * u - length * (1 - u)), tip[1] + 3 * (1 - u)];
        });
        dryStroke(ctx, edge, p.style === 'draw' ? 16 : 12, p.theme === 'gold' ? '#927441' : '#506573', fade);
        for (let i = 0; i < 10; i++) {
            const x = tip[0] - dir * noise(i + 4) * length, y = tip[1] + (noise(i + 33) - .5) * 50;
            curve(x, y, 5 + life * 9, 2, 1);
        }
    }
    if (p.theme === 'sound') {
        const phase = unit((age + 280) / 380), count = p.style === 'crescendo' ? 6 : 3;
        for (let i = 0; i < count; i++) {
            const progress = unit(phase - i * .095), x = tip[0] + (target[0] - tip[0]) * progress;
            const radius = (25 + i * 5) * strength;
            ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, (fade * (1 - i / (count + 1)) * .75)), .65) * 1.15);
            ctx.lineWidth = i === 0 ? 4 : 1.5;
            ctx.beginPath();
            ctx.moveTo(x - dir * 10, tip[1] - radius);
            ctx.quadraticCurveTo(x + dir * radius * .95, tip[1], x - dir * 10, tip[1] + radius);
            ctx.stroke();
        }
    }
    if ((p.style === 'palm' || p.style === 'shock') && age > -100) {
        const radius = (25 + life * 65) * strength;
        const front = Array.from({ length: 24 }, (_, i) => {
            const a = i / 23 * 2.6 - 1.3;
            return [tip[0] + dir * (20 + Math.cos(a) * radius * .35), tip[1] + Math.sin(a) * radius];
        });
        dryStroke(ctx, front, p.style === 'shock' ? 27 : 19, color, fade * .86);
    }
    // Decorative motion can play on misses. A contact burst requires actual damage.
    if (impact.hit && age >= 0 && age < 310) {
        const progress = age / 310;
        ctx.globalAlpha = Math.min(1, Math.pow(Math.max(0, ((1 - progress) * .75)), .65) * 1.15);
        ctx.strokeStyle = color;
        for (let i = 0; i < Math.round(10 + impact.force * 14); i++) {
            const angle = i * 2.399, reach = (18 + noise(i + 11) * 36) * strength * progress;
            ctx.lineWidth = 1 + noise(i) * 2;
            ctx.beginPath();
            ctx.moveTo(target[0] + Math.cos(angle) * reach * .4, target[1] + Math.sin(angle) * reach * .4);
            ctx.lineTo(target[0] + Math.cos(angle) * reach, target[1] + Math.sin(angle) * reach);
            ctx.stroke();
        }
    }
    ctx.restore();
}
