export const wulunArt: any;
export function waitForWulunAssets(): Promise<void>;
export function getWulunAsset(name: string): HTMLImageElement | null;
export function drawDharmaWheel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    spin: number,
    alpha?: number,
    squashY?: number,
    tilt?: number,
    tint?: 'gold' | 'silver' | 'bronze' | 'iron' | 'vermilion' | 'crimson',
    webEnhanced?: boolean,
    spinBlur?: boolean,
): void;
export function wulunMotion(event: any, time: number, travel: number, dodged?: boolean): any;
export function drawWulunEffects(
    ctx: CanvasRenderingContext2D,
    event: any,
    time: number,
    sampleAt: (t: number) => any,
    target: [number, number],
    dir: number,
    impactAge: number,
    hit: boolean,
    width: number,
    webEnhanced?: boolean,
): void;
