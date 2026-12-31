import base from '../toy/vite.config.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
function derivative(source){
 const file='realm/webp/'+digest(source)+'.webp'
 return existsSync(file)?readFileSync(file):undefined
}
// Include the final bytes in the name before Vite hashes the referring CSS and JS.
function assetFileNames(asset){
 if(asset.names.some(n=>/\.(png|webp)$/.test(n))){
  const image=derivative(asset.source)
  if(image)return 'world-assets/[name]-'+digest(image).slice(0,16)+'.webp'
 }
 return 'world-assets/[name]-[hash][extname]'
}
const optimized={
 name:'world-webp',enforce:'post',
 generateBundle(_,bundle){
  for(const [path,asset] of Object.entries(bundle)){
   if(asset.type!=='asset'||!/-[a-f0-9]{16}\.webp$/.test(path))continue
   const image=derivative(asset.source)
   if(!image||!path.endsWith('-'+digest(image).slice(0,16)+'.webp'))throw Error('WebP 内容与路径不符 '+path)
   asset.source=image
  }
 }
}
export default {...base,plugins:[...base.plugins,optimized],root:'realm',base:'/',build:{
 ...base.build,assetsDir:'world-assets',outDir:'../dist-web',rolldownOptions:{output:{assetFileNames}}
}}
