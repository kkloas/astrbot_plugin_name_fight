// Sample time, not the screen's last few frames. Only the ink in between
// anchors is interpolated. Both ends and the live weapon use the real pose.
export function tipTrail(count, at) {
    const path = new Array(count);
    path[0] = at(0);
    for (let a = 0; a < count - 1; a += 3) {
        const b = Math.min(a + 3, count - 1);
        const [x,y] = path[a], [u,v] = path[b] = at(b);
        for (let i = a + 1; i < b; i++) {
            const s = (i - a) / (b - a);
            path[i] = [x + (u - x) * s, y + (v - y) * s];
        }
    }
    return path;
}
