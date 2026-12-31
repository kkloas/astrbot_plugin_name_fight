import { katana, spear } from './threeSchools/gear.js';
import { getWulunAsset } from './wulunArts.js';

export function drawWeapon(ctx, weapon, ink, time, spearFlex, spearLength) {
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#e5e6db';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const line = (x1, y1, x2, y2, width, color = ink) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    };
    if (weapon === 'whip') {
        line(-15, 0, 10, 0, 5, '#514c46');
        ctx.strokeStyle = '#b1c0b7'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(8, 0);
        for (let i = 1; i <= 30; i++) {
            const x = 8 + i * 5.7;
            ctx.lineTo(x, Math.sin(i * .27 - time / 100) * Math.sin(i / 30 * Math.PI) * 19);
        }
        ctx.stroke();
        line(174, 0, 184, 0, 1.4, '#727f78');
    } else if (weapon === 'tokens') {
        ctx.fillStyle = '#8b9395'; ctx.strokeStyle = '#30383b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(32, -8); ctx.lineTo(43, 0);
        ctx.lineTo(32, 8); ctx.lineTo(-10, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        line(2, 0, 30, 0, 2, '#bd542f');
    } else if (weapon === 'heavy_sword') {
        line(-23, 0, 5, 0, 7, '#484440');
        line(2, -13, 2, 13, 5);
        ctx.fillStyle = '#3d454b'; ctx.strokeStyle = '#83939c'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(6, -10); ctx.lineTo(105, -12); ctx.lineTo(110, -7); ctx.lineTo(110, 7);
        ctx.lineTo(105, 12); ctx.lineTo(6, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
        line(13, 0, 99, 0, 1, '#737c83');
    } else if (weapon === 'unarmed') {
        line(0, -4, 3, 4, 4);
    }
    else if (weapon === 'katana') {
        katana(ctx);
    }
    else if (weapon === 'spear' && spearLength !== undefined) {
        spear(ctx, spearLength, time, 4 * Math.sin(time / 110) - (spearFlex || 0) * 1.8, spearFlex);
    }
    else if (weapon === 'spear') {
        if (spearFlex === undefined) line(-94, 0, 112, 0, 4, '#5c5747');
        else {
            line(-94, 0, 0, 0, 4, '#554b38');
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(29, 0, 69, spearFlex * 1.9, 106, 0);
            ctx.stroke();
            ctx.strokeStyle = ink;
        }
        ctx.beginPath();
        ctx.moveTo(103, -6);
        ctx.lineTo(140, 0);
        ctx.lineTo(103, 6);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.stroke();
        const flutter = Math.sin(time / 110) * 6;
        if (spearFlex === undefined) {
            line(100, 0, 75, 12 + flutter, 2.5, '#8d463a');
            line(100, 0, 77, 6 + flutter, 2, '#8d463a');
        } else {
            line(94, 0, 103, 0, 6, '#793029');
            line(101, -3, 101, 3, 1.8, '#c59655');
            for (let j=0; j<4; j++) {
                const h = 4 + j*4 + flutter - spearFlex*1.8;
                const end = 53 + j*6 + 3*Math.sin(time/90+j);
                ctx.fillStyle = ['#923427','#ac4934','#7f2c23','#bf6744'][j];
                ctx.beginPath();
                ctx.moveTo(99, 0);
                ctx.bezierCurveTo(85, 4+j, 77, h-6, end, h);
                ctx.bezierCurveTo(72, h+4, 86, 6+j*2, 99, 1);
                ctx.fill();
            }
        }
    }
    else if (weapon === 'brush') {
        line(-12, 0, 27, 0, 5);
        line(0, 0, 22, 0, 2, '#999783');
        ctx.fillStyle = '#dbdacd';
        ctx.beginPath();
        ctx.moveTo(26, -5);
        ctx.lineTo(45, 0);
        ctx.lineTo(26, 5);
        ctx.closePath();
        ctx.fill();
        line(40, 0, 45, 0, 2, '#883e31');
    }
    else if (weapon === 'flute') {
        const tassel = Math.sin(time / 120) * 5;
        line(-17, 1, -28, 12 + tassel, 1.8, '#e11d48');
        line(-17, 1, -25, 16 + tassel * 0.8, 1.2, '#fb7185');
        line(-18, 0, 86, 0, 4.8, '#0f766e');
        line(-16, -1.3, 84, -1.3, 1.4, '#5eead4');
        for (const nx of [6, 28, 52, 72])
            line(nx, -2.8, nx, 2.8, 1.2, '#142622');
        ctx.fillStyle = '#142622';
        for (const hx of [18, 36, 44, 62]) {
            ctx.beginPath();
            ctx.arc(hx, 0, 1.0, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    else if (weapon === 'chakram') {
        const spin = time * 0.008;
        const img = getWulunAsset('dharma-wheel');
        ctx.save();
        ctx.translate(18, 0);
        ctx.rotate(spin);
        if (img) {
            const d = 54;
            ctx.drawImage(img, -d * 0.5, -d * 0.5, d, d);
        } else {
            ctx.strokeStyle = '#1e1612';
            ctx.lineWidth = 4.6;
            ctx.beginPath();
            ctx.arc(0, 0, 15, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = '#b45309';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, 15, 0, Math.PI * 2);
            ctx.stroke();
            for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI) / 4;
                const c = Math.cos(a), s = Math.sin(a);
                ctx.fillStyle = '#3f3f46';
                ctx.strokeStyle = '#1e1612';
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(c * 14.5 - s * 3.0, s * 14.5 + c * 3.0);
                ctx.lineTo(c * 24 + s * 2.2, s * 24 - c * 2.2);
                ctx.lineTo(c * 14.5 + s * 2.6, s * 14.5 - c * 2.6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                line(c * 3.5, s * 3.5, c * 14, s * 14, 1.5, '#d97706');
            }
            ctx.fillStyle = '#d97706';
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
    else if (weapon === 'needles') {
        line(-5, -5, 16, -5, 3);
        line(6, -3, 25, -7, 1.5);
        line(7, 1, 28, 0, 1.5);
    }
    else if (weapon === 'zither') {
        ctx.fillStyle = '#41483c';
        ctx.beginPath();
        ctx.roundRect(-60, -9, 125, 22, 6);
        ctx.fill();
        for (let i = 0; i < 6; i++)
            line(-52, -5 + i * 2.5, 55, -5 + i * 2.5, .65, '#c6c4ab');
        line(48, -10, 48, 12, 2, '#9f9b84');
    }
    else {
        line(-17, 0, 3, 0, 5);
        line(2, -8, 2, 8, 3);
        ctx.beginPath();
        ctx.moveTo(5, -2.5);
        if (weapon === 'blade') {
            ctx.quadraticCurveTo(56, -6, 104, -23);
            ctx.quadraticCurveTo(92, 0, 76, 9);
            ctx.lineTo(5, 5);
        }
        else {
            ctx.lineTo(85, -1.5);
            ctx.lineTo(99, 0);
            ctx.lineTo(85, 2);
            ctx.lineTo(5, 2.5);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
        ctx.stroke();
    }
    ctx.restore();
}
