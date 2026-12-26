export declare const moves: readonly {readonly release:number; readonly catchTime:number}[];
export declare const needleCounts: readonly number[];
export declare function needleTiming(i:number,j:number): {spawn:number;lag:number;back:boolean};
export declare function arsenalIndex(attack?:{martialArtId?:string;move?:string}): number;
export declare function rand(i:number): number;
