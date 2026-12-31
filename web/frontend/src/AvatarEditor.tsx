import { useEffect, useRef, useState } from 'react';
import { api } from './api';

type Props = { name:string; current?:string|null; close:()=>void; saved:()=>Promise<void> };
const clamp=(v:number)=>Math.max(-1,Math.min(1,v));

export function AvatarEditor({name,current,close,saved}:Props) {
  const modal=useRef<HTMLDialogElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const lastPoint=useRef({x:0,y:0});
  const [source,setSource]=useState<File>();
  const [photo,setPhoto]=useState<HTMLImageElement>();
  const [zoom,setZoom]=useState(1);
  const [pan,setPan]=useState({x:0,y:0});
  const [reset,confirmReset]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,showError]=useState('');
  useEffect(()=>{modal.current?.showModal();},[]);
  useEffect(()=>{
    if (!source) return;
    if (source.size>5*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(source.type)) {
      showError('请选择 5 MB 以内的 JPG、PNG 或 WebP 图片');return;
    }
    const img=new Image(), url=URL.createObjectURL(source);
    img.onload=()=>{
      if (img.naturalWidth*img.naturalHeight>16000000) return showError('请使用 1600 万像素以内的图片');
      setPhoto(img); setZoom(1); setPan({x:0,y:0});
    };
    img.onerror=()=>showError('图片无法打开，请重新选择');
    img.src=url;
    return ()=>{img.onload=null;img.onerror=null;URL.revokeObjectURL(url);};
  },[source]);
  const side=photo?Math.min(photo.naturalWidth,photo.naturalHeight)/zoom:1;
  const dx=photo?(photo.naturalWidth-side)/2:0;
  const dy=photo?(photo.naturalHeight-side)/2:0;
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!ctx || !photo) return;
    ctx.clearRect(0,0,512,512);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(photo,(1+pan.x)*dx,(1+pan.y)*dy,side,side,0,0,512,512);
  },[photo,side,pan,dx,dy]);
  async function submit(remove:boolean) {
    if(busy) return;
    setBusy(true);showError('');
    try {
      const body=remove ? null : await new Promise<Blob>((resolve,reject)=>
        canvas.current!.toBlob(b=>b?resolve(b):reject(Error('裁切失败，请重新选图')),'image/png'));
      await api('/api/fighters/'+encodeURIComponent(name)+'/avatar',remove ?
        {method:'DELETE'} : {method:'PUT',headers:{'Content-Type':'image/png'},body});
      await saved();
      close();
    } catch(e) {showError(e instanceof Error?e.message:'保存失败，请重试');}
    finally {setBusy(false);}
  }
  return <dialog ref={modal} className="avatar-editor" aria-label="自定义头像"
    onCancel={event=>{event.preventDefault();if(!busy) close();}}>
    <h2>自定义头像</h2>
    <p>「{name}」的头像将同步到 QQ 机器人。</p>
    {reset ? <p>确定移除此侠客的自定义头像，恢复默认立绘？</p> : <>
      {photo ? <>
        <canvas ref={canvas} width="512" height="512" aria-label="头像裁切预览"
          onPointerDown={e=>{
            lastPoint.current={x:e.clientX,y:e.clientY};
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e=>{
            if(!e.currentTarget.hasPointerCapture(e.pointerId) || busy)return;
            const k=side/e.currentTarget.clientWidth;
            const mx=e.clientX-lastPoint.current.x, my=e.clientY-lastPoint.current.y;
            lastPoint.current={x:e.clientX,y:e.clientY};
            setPan(prev=>({x:dx?clamp(prev.x-mx*k/dx):0,y:dy?clamp(prev.y-my*k/dy):0}));
          }}/>
        <small>拖动照片调整位置</small>
        {([['缩放',zoom,1,3,setZoom],['水平',pan.x,-1,1,(x:number)=>setPan({...pan,x})],
          ['垂直',pan.y,-1,1,(y:number)=>setPan({...pan,y})]] as const).map(([label,value,min,max,change])=>
          <label key={label}>{label}<input type="range" min={min} max={max} step=".01" value={value} disabled={busy}
            onChange={e=>change(Number(e.target.value))}/></label>)}
      </> : current && <img src={current} alt="当前头像"/>}
      <label className="avatar-pick">
        <input type="file" aria-label="选择头像" accept="image/png,image/jpeg,image/webp" disabled={busy}
          onChange={e=>{
            const file=e.target.files?.[0];
            if(file){setPhoto(undefined);setSource(file);showError('');}
            e.target.value='';
          }}/>
        {photo?'重新选图':'从设备选择图片'}
      </label>
      <small>支持 JPG、PNG、WebP，最大 5 MB<br/>仅上传裁切后的方形头像</small>
    </>}
    {error && <p role="alert">{error}</p>}
    <footer>
      <button disabled={busy} onClick={()=>reset?confirmReset(false):close()}>取消</button>
      {!reset && current && <button disabled={busy} onClick={()=>confirmReset(true)}>恢复默认</button>}
      <button className="cinnabar" disabled={busy || (!photo&&!reset)} onClick={()=>void submit(reset)}>
        {busy?'正在保存':reset?'确认恢复':'保存头像'}</button>
    </footer>
  </dialog>;
}
