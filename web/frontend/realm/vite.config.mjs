import base from '../toy/vite.config.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'

// Match the exact source bytes before using a pre-compressed mobile derivative.
const optimized={
 name:'world-webp',enforce:'post',
 generateBundle(_,bundle){
  const replacements=new Map()
  for(const [path,asset] of Object.entries(bundle)){
   if(asset.type!=='asset'||!path.match(/\.(png|webp)$/))continue
   const digest=createHash('sha256').update(asset.source).digest('hex')
   const image='realm/webp/'+digest+'.webp'
   if(!existsSync(image))continue
   const next=path.replace(/\.png$/,'.webp')
   if(path===next){asset.source=readFileSync(image);continue}
   delete bundle[path]
   this.emitFile({type:'asset',fileName:next,source:readFileSync(image)})
   if(path!==next)replacements.set(path.split('/').pop(),next.split('/').pop())
  }
  for(const entry of Object.values(bundle)){
   const field=entry.type==='chunk'?'code':'source'
   if(typeof entry[field]!=='string')continue
   for(const [old,next] of replacements)entry[field]=entry[field].replaceAll(old,next)
  }
 }
}
export default {...base,plugins:[...base.plugins,optimized],root:'realm',base:'/',build:{...base.build,assetsDir:'world-assets',outDir:'../dist-web'}}
