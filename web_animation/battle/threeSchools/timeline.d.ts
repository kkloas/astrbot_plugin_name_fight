type Move = {martialArtId?:string;move?:string;moveIndex?:number}
export function schoolIndex(event?:Move):number
export function schoolSounds(index:number,turn:number,outcome:{type:string;time:number;amount?:number}):Array<{
 time:number;id:'saber'|'chop'|'cut'|'slash'|'swing'|'sweep'|'pierce'|'sleeve'|'draw'|'guard'|'wave'|'kick'|'heavy'|'jab'|'land'|'staff'|'pole'|'dodge'
 volume:number;rate:number;trim:number;accent:boolean;arsenal:true
}>
