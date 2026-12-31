import {isAbsolute,dirname,join} from 'node:path'
import {start} from './web.mjs'

const {NFIGHT_WORLD_DIR:directory,NFIGHT_WORLD_SOCKET:socketPath,NFIGHT_PUBLIC_ORIGIN:publicOrigin}=process.env
if(!directory||!isAbsolute(directory)||!socketPath||!isAbsolute(socketPath)
  ||!publicOrigin?.startsWith('https://')||new URL(publicOrigin).origin!==publicOrigin){
  throw new Error('请配置独立的存档目录、私有套接字路径和 HTTPS 域名')
}
process.umask(0o077)
const botFile=process.env.NFIGHT_DB_PATH||join(dirname(socketPath),'fighters.db')
const server=start({directory,socketPath,publicOrigin,botFile})
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close())
