import {spawn} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {start} from './web.mjs'
export function legacy(port,qqPort,db){
 const env={...process.env,NFIGHT_DB_PATH:db,NFIGHT_PUBLIC_ORIGIN:'http://127.0.0.1:'+port,NFIGHT_WEB_PORT:String(qqPort),PYTHONUTF8:'1'}
 return spawn('python',['../backend/run_web.py'],{env,windowsHide:true,stdio:'inherit'})
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const directory=resolve('../../local-data')
 mkdirSync(directory,{recursive:true})
 const qq=legacy(8410,8411,resolve(directory,'qq-local.db'))
 const server=start({directory})
 const end=()=>{server.close();qq.kill()}
 process.once('SIGINT',end);process.once('SIGTERM',end)
 server.on('error',()=>qq.kill())
 qq.on('exit',code=>{if(code)console.error('QQ backend stopped',code)})
}
