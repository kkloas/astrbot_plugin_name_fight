import type { BattleEvent } from '../../web/frontend/src/battle/replay';
import type { RigPose } from '../../web/frontend/src/battle/sampleMotion';

export const jiuyinArt: {
    name: string;
    type: string;
    weapon: string;
    ink: string;
    glow: string;
    glowBright: string;
    sealColor: string;
    sash: string;
    sashHighlight: string;
    moves: {
        name: string;
        style: string;
        power: number;
        angle: number;
        lift: number;
        strokes: number;
        ranged: boolean;
        signature: boolean;
        ultimate: boolean;
    }[];
};

export function waitForJiuyinAssets(): Promise<void>;

export function drawVerticalStripImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | undefined,
    cx: number,
    bottomY: number,
    drawW: number,
    drawH: number,
    opts?: {
        slices?: number;
        ampX?: number;
        freq?: number;
        phase?: number;
        flipX?: boolean;
        alpha?: number;
        reveal?: number;
        rigidFromY?: number;
        clipTopY?: number;
        clipBottomY?: number;
    },
): void;

export function jiuyinMotion(event: BattleEvent, time: number, travel: number, dodged?: boolean): {
    x: number;
    lift: number;
    opacity: number;
    blink: number;
    pose: RigPose;
} | undefined;

export function drawJiuyinEffects(
    ctx: CanvasRenderingContext2D,
    event: BattleEvent,
    local: number,
    sampleAt: (t: number) => { tip: [number, number]; hand: [number, number]; rearHand?: [number, number]; root: [number, number]; frame?: unknown },
    target: [number, number],
    dir: number,
    impactAge: number,
    hit: boolean,
    width?: number,
    webEnhanced?: boolean,
): void;
