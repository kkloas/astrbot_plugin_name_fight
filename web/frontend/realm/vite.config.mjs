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
// Keep the full brush typeface in Toy. Web uses its compressed edition with extra league glyphs.
const webFont={
 name:'world-font',enforce:'pre',
 transform(source,id){
  if(id.endsWith('/toy/toy.css'))return source.replaceAll('./title.ttf','../realm/title.woff2')
 }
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
export default {...base,define:{...base.define,__NF_WEB__:true},plugins:[...base.plugins,webFont,optimized],root:'realm',base:'/',build:{
 ...base.build,assetsDir:'world-assets',outDir:'../dist-web',rolldownOptions:{output:{assetFileNames}}
}}
