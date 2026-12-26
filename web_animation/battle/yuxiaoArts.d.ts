import type { BattleEvent } from '../../web/frontend/src/battle/replay';
import type { RigPose } from '../../web/frontend/src/battle/sampleMotion';

export const yuxiaoArt: {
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

export function waitForYuxiaoAssets(): Promise<void>;

export function yuxiaoMotion(event: BattleEvent, time: number, travel: number, dodged?: boolean): {
    x: number;
    lift: number;
    opacity: number;
    blink: number;
    pose: RigPose;
} | undefined;

export function drawYuxiaoEffects(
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
