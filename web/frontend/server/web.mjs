import {createServer,request as httpRequest} from 'node:http'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {funnel} from './funnel.mjs'
import {accounts,lifetime} from './accounts.mjs'
import {Refusal,requireRule as check} from './actions.mjs'
const root=fileURLToPath(new URL('../dist-web/',import.meta.url))
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.ttf':'font/ttf','.woff':'font/woff','.woff2':'font/woff2','.mp3':'audio/mpeg','.wav':'audio/wav','.svg':'image/svg+xml','.txt':'text/plain'}

const qqCookies=req=>(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>/^nfight-(session|device)=/.test(v)).join('; ')
export function start({port=8410,qqPort=8411,directory=resolve('../../local-data'),webDir=root,adapters={},socketPath,publicOrigin}={}){
 mkdirSync(directory,{recursive:true})
 let origin=socketPath?publicOrigin:'http://127.0.0.1:'+port,host=new URL(origin).host
 const qq='http://127.0.0.1:'+qqPort
 const cookieName=socketPath?'__Host-nf_world':'nf_world'
 const world=accounts(directory,adapters)
 const visits=funnel(directory)
 const limits=new Map()
 const cleanup=setInterval(()=>{
   for(const [key,limit] of limits)if(limit.until<=Date.now())limits.delete(key)
 },60000).unref()
 const server=createServer(async(req,res)=>{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Referrer-Policy','same-origin')
   const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
   try{
     check(req.headers.host===host,'请求域名不符',403)
     if(!['GET','HEAD'].includes(req.method))check(req.headers.origin===origin,'请求来源不符',403)
     const url=new URL(req.url,origin)
     const path=url.pathname
     if(socketPath)check(path.startsWith('/api/v1/'),'接口不存在',404)
     if(path.startsWith('/api/v1/')){
       const route=path.slice(8)
       check(req.method==='POST'&&req.headers['content-type']?.split(';')[0]==='application/json','请输入 JSON 请求',405)
       const key=(socketPath?req.headers['x-world-address']:req.socket.remoteAddress)+(['register','login','guest','exchange','qq'].includes(route)?'auth':'game')
       const limit=limits.get(key)
       if(!limit||limit.until<Date.now())limits.set(key,{until:Date.now()+60000,n:1})
       else check(++limit.n<=(key.endsWith('auth')?25:400),'请求太频繁，请稍后再试',429)
       const chunks=[]
       let size=0
       for await(const chunk of req){size+=chunk.length;check(size<=16384,'请求过长',413);chunks.push(chunk)}
       const body=JSON.parse(Buffer.concat(chunks).toString())
       check(body&&typeof body==='object'&&!Array.isArray(body))
       const token=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''
       const result=await world.request(route,token,body,async()=>{
         // The private socket accepts only the identity reconstructed by FastAPI.
         if(socketPath)return req.headers['x-world-identity']?JSON.parse(req.headers['x-world-identity']):null
         const response=await fetch(qq+'/api/session/bootstrap',{headers:{cookie:qqCookies(req)},signal:AbortSignal.timeout(4500)})
         if(response.ok)return (await response.json()).session
       })
       visits.record(route,body,result)
       if(Object.hasOwn(result,'cookie')){
         res.setHeader('Set-Cookie',cookieName+'='+result.cookie+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(result.cookie?lifetime:0)+(socketPath?'; Secure':''))
         delete result.cookie
       }
       return send(200,result)
     }
     if(path==='/'||path==='/index.html'||['/assets/canvas-confetti-LICENSE.txt','/assets/name-engine-LICENSE.txt'].includes(path)||/^\/world-assets\/[\w.-]+$/.test(path)){
       const file=path==='/'?'index.html':path.slice(1)
       const bytes=readFileSync(resolve(webDir,file))
       if(path.startsWith('/world-assets/'))res.setHeader('Cache-Control','public, max-age=31536000, immutable')
       res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream')
       return res.end(bytes)
     }
     check(/^\/(qq\/?$|api\/|assets\/|boss-assets\/|spectate\/|r\/|motion-preview\.html$)/.test(path),'找不到页面',404)
     const headers={cookie:qqCookies(req)}
     for(const name of ['content-type','origin','accept','range'])if(req.headers[name])headers[name]=req.headers[name]
     const proxy=httpRequest(qq+(path==='/qq'||path==='/qq/'?'/':path)+url.search,{method:req.method,headers},r=>{
       res.writeHead(r.statusCode,r.headers);r.pipe(res)
     })
     proxy.on('error',()=>{if(!res.headersSent)send(503,{detail:'QQ 服务未启动'});else res.end()})
     req.pipe(proxy)
   }catch(e){
     if(e instanceof Refusal)return send(e.status,{error:e.message})
     if(e instanceof SyntaxError)return send(400,{error:'格式有误'})
     if(e.code==='ENOENT')return send(404,{error:'资源不存在'})
     console.error(e.name,e.code,e.stack?.split('\n')[1])
     send(500,{error:'服务暂不可用，请稍后重试'})
   }
 })
 server.on('close',()=>{clearInterval(cleanup);visits.close();world.close()})
 if(socketPath)return server.listen(socketPath,()=>console.log('名战江湖 '+origin))
 return server.listen(port,'127.0.0.1',()=>{
   origin='http://127.0.0.1:'+server.address().port
   host=new URL(origin).host
   console.log('名战江湖 '+origin)
 })
}
if(process.argv[1]===fileURLToPath(import.meta.url))start()
