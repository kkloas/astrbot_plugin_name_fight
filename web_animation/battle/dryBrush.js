// All positions come from the replay. Bristle offsets are fixed in stroke
// space so pausing, seeking and drawing the opposite side don't change them.
const grain = n => {
    const x = Math.sin(n * 46.77 + 11.9) * 42173.55;
    return x - Math.floor(x);
};

// A fast, single tapered mark for needle tips, short sparks and dry edges.
export function flick(ctx, [x, y], [tx, ty], width, color) {
    const dx = tx - x, dy = ty - y, length = Math.hypot(dx, dy);
    if (length < .1) return;
    const nx = -dy * width / length, ny = dx * width / length;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * .63 + nx, y + dy * .63 + ny, tx, ty);
    ctx.quadraticCurveTo(x + dx * .72 - nx, y + dy * .72 - ny, x, y);
    ctx.fill();
}

// Thin, open ink contours for repeated ripples and aura layers. Avoid
// resampling the full split brush for every footfall in the trail.
export function dryArc(ctx, x, y, rx, ry, start, sweep, width, color, alpha) {
    if (!(alpha > 0) || rx <= 0 || ry <= 0) return;
    const steps = Math.max(8, Math.ceil(Math.abs(sweep) * 7));
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.beginPath();
    for (const side of [1, -1]) {
        for (let i = 0; i <= steps; i++) {
            const u = side === 1 ? i / steps : 1 - i / steps;
            const a = start + sweep * u;
            const pressure = Math.sin(Math.PI * u) * (.74 + .24 * Math.sin(9 * u + 1));
            const w = width * (side * pressure * .68 + .08 * Math.sin(u * 13));
            ctx.lineTo(x + (rx + w) * Math.cos(a), y + (ry + w) * Math.sin(a));
        }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

// span controls the spread of the split hairs, not the solid ink width.
export function dryStroke(ctx, points, span, ink, alpha, style = '') {
    if (points.length < 2 || !(alpha > 0)) return;
    let length = 0;
    const last = points.length - 1;
    const normals = points.map(([x, y], i) => {
        const prev = points[Math.max(i - 1, 0)], next = points[Math.min(i + 1, last)];
        length += Math.hypot(x - prev[0], y - prev[1]);
        const dx = next[0] - prev[0], dy = next[1] - prev[1];
        const len = Math.max(.01, Math.hypot(dx, dy));
        return [-dy / len, dx / len];
    });
    if (length < 2) return;
    const weight = Math.min(1, length / 70);
    span *= weight;
    const dark = style === 'feather' ? '#652d27' : style === 'tide' ? '#123e46' : '#27383c';
    const pale = style === 'feather' ? '#d77c54' : style === 'tide' ? '#74acaa' : '#98a7ae';
    ctx.save();
    // Use the same centreline for the wash, pressed edge and broken paper gaps.
    function strand(start, end, offset, width, color, density, seed) {
        const steps = Math.max(4, Math.ceil((end - start) * last));
        ctx.globalAlpha = Math.min(.96, alpha * density * weight);
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const side of [1, -1]) {
            for (let k = 0; k <= steps; k++) {
                const i = side === 1 ? k : steps - k, t = i / steps;
                const u = start + (end - start) * t, n = Math.min(last - 1, Math.floor(u * last)), f = u * last - n;
                const flow = Math.sin(Math.PI * u);
                const bias = offset * (.14 + .86 * flow) + Math.sin(2 * Math.PI * u + seed) * flow * .085;
                const pressure = Math.sin(t * Math.PI) ** .78 * (.32 + .83 * t);
                const d = span * (bias + side * width * pressure * (.81 + .32 * grain(i + seed * 9)));
                const a = points[n], b = points[n + 1], v = normals[n], w = normals[n + 1];
                ctx.lineTo(a[0] + (b[0] - a[0]) * f + (v[0] + (w[0] - v[0]) * f) * d,
                    a[1] + (b[1] - a[1]) * f + (v[1] + (w[1] - v[1]) * f) * d);
            }
        }
        ctx.closePath();
        ctx.fill();
    }
    strand(.01, .99, 0, .63, ink, .18, 2);
    strand(.06, 1, 0, .28, ink, .79, 3);
    strand(.16, 1, -.14, .138, dark, .88, 4);
    strand(.2, .95, .08, .042, '#faf6ec', .92, 5);
    if (style === 'feather') {
        for (let i = 0; i < 4; i++) {
            const u = .22 + i * .155;
            strand(u - .12, u + .155, .43 + i * .14, .135, i % 2 ? pale : ink, .59, 21 + i);
        }
    } else if (style === 'tide') {
        strand(.04, .89, .32, .42, pale, .32, 74);
        strand(.12, .72, .42, .045, '#fffff8', .83, 28);
        strand(.35, .98, .38, .072, ink, .53, 17);
    }
    for (let i = 0; i < (style ? 15 : 6); i++) {
        const u = grain(i + 82) * .53;
        strand(u, Math.min(1, u + .17 + grain(i + 9) * .52), (grain(i + 18) - .48) * 1.76,
            .016 + grain(i + 50) * .053, i % 4 === 0 ? dark : i % 4 === 1 ? pale : ink, .26 + grain(i + 74) * .48, 17 + i);
    }
    ctx.restore();
}
