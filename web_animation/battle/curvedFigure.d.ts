import type { RigPose } from './sampleMotion';
import type { Weapon } from './martialVisuals';
export declare function drawHeldWeapon(ctx: CanvasRenderingContext2D, pose: RigPose, time: number, weapon: Weapon, sheathed: boolean, ink: string, artId?: string): void;
export declare function drawCurvedFigure(ctx: CanvasRenderingContext2D, x: number, dir: number, pose: RigPose, time: number, weapon: Weapon, alpha: number, lift: number, sheathed: boolean, artId?: string): void;
export declare const inkFighter: import('./InkStage').FigurePainter;
