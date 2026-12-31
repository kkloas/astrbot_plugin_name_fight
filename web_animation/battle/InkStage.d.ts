import type { ReplayBattle, BattleEvent, Side } from '../../web/frontend/src/battle/replay';
import type { RigPose } from '../../web/frontend/src/battle/sampleMotion';
import type { MotionMode } from '../../web/frontend/src/battle/motionVariants';
import type { SceneTheme } from './wuxiaMasterArts';
import type { Weapon } from './martialVisuals';
export type FigurePainter = (ctx: CanvasRenderingContext2D, x: number, side: Side, pose: RigPose, time: number,
    weapon: Weapon, alpha: number, lift: number, sheathed: boolean, artId: string, history?: { x: number; lift: number }[]) => void;
export type SceneFrames = Record<Side,{ x:number; lift:number; pose:RigPose }>;
export type PoseRefiner = (pose:RigPose, motion:{ time:number; lift:number; art?:string })=>RigPose;
export type Stance = (idle:RigPose, motion:{side:Side; time:number; weapon:Weapon; victory?:BattleEvent; reducedMotion:boolean})=>RigPose;
export type Defense = (idle:RigPose, motion:{age:number; outcome:BattleEvent; weapon:Weapon; footwork?:string;
    force:number; heavy:boolean; distance:number; height:number})=>{pose:RigPose; retreat:number; lift:number};
export type StageOptions = { webEnhanced?: boolean; sceneTheme?: SceneTheme; battleStains?: boolean; figure?: FigurePainter; refinePose?: PoseRefiner; stance?:Stance;
    extraDistance?:number; defense?:Defense;
    frameScene?: (ctx:CanvasRenderingContext2D,frames:SceneFrames,width:number,reducedMotion:boolean)=>void };
export function draw(ctx: CanvasRenderingContext2D, battle: ReplayBattle, time: number, width: number, reducedMotion: boolean, effects: boolean, mode?: MotionMode, options?: StageOptions): void;
export function poseAt(battle: ReplayBattle, side: Side, time: number, width: number, turn?: BattleEvent, mode?: MotionMode, webEnhanced?:boolean, refinePose?:PoseRefiner, stance?:Stance, reducedMotion?:boolean, extraDistance?:number, defense?:Defense): { x: number; lift: number; opacity: number; blink: number; pose: RigPose; weapon: Weapon; armed: boolean; sheathed: boolean; variant: string };
export function setBossDragonUrl(url: URL): void;
export function waitForBattleAssets(battle?: Partial<Pick<ReplayBattle, 'attacker' | 'defender' | 'events'>>): Promise<void>;
