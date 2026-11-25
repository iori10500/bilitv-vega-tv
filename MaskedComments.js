import React,{useEffect,useMemo,useState} from 'react';
import {Buffer} from 'buffer';
import {DOMParser} from '@xmldom/xmldom';
import {Svg,G,Defs,Mask,Text as SvgText,Rect,Circle,Ellipse,Polygon,Polyline,Path} from '@amazon-devices/react-native-svg';
import {MASK_LIMITS,maskUrl,maskIndex,maskHeader,decodeMaskSegment,currentMaskFrame} from './upstream/maskSegments';
import {mediaHeaders} from './api';

const shapes={g:G,path:Path,rect:Rect,circle:Circle,ellipse:Ellipse,polygon:Polygon,polyline:Polyline};
function vector(uri){
  if(!uri)return null;
  const xml=Buffer.from(uri.split(',')[1],'base64').toString('utf8');
  if(xml.length>49152||/<!DOCTYPE|<!ENTITY/i.test(xml))return null;
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml'),root=doc.documentElement;
  if(root?.localName!=='svg'||doc.getElementsByTagName('*').length>512)return null;
  const box=root.getAttribute('viewBox')||['0','0',root.getAttribute('width'),root.getAttribute('height')].join(' ');
  const nums=box.trim().split(/[ ,]+/).map(Number);if(nums.length!==4||!nums.every(Number.isFinite)||nums[2]<=0||nums[3]<=0)return null;
  function nodes(parent,depth=0){
    if(depth>12)throw Error('人物遮罩层级过多');const out=[];
    for(let el=parent.firstChild;el;el=el.nextSibling){
      if(el.nodeType!==1)continue;const Component=shapes[el.localName];if(!Component)throw Error('人物遮罩形状不支持');
      const props={};for(let i=0;i<el.attributes.length;i++){
        const a=el.attributes.item(i),key=a.name,v=a.value;
        if(['fill','stroke'].includes(key)){if(!/^(?:none|white|black|#[0-9a-f]{3,8})$/i.test(v))throw Error('人物遮罩颜色无效');props[key]=v==='none'?'none':'white';}
        else if(key==='d'&&/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(v))props.d=v;
        else if(key==='transform'&&/^(?:(?:translate|scale|rotate|matrix|skewX|skewY)\([0-9eE+.,\s-]+\)\s*)+$/.test(v))props.transform=v;
        else if(key==='fill-rule'&&/^(evenodd|nonzero)$/.test(v))props.fillRule=v;
        else if(/^(x|y|width|height|cx|cy|r|rx|ry|points|stroke-width|opacity|fill-opacity)$/.test(key)&&/^[0-9eE+.,\s-]+$/.test(v))props[key==='stroke-width'?'strokeWidth':key==='fill-opacity'?'fillOpacity':key]=v;
      }
      out.push(<Component key={out.length} {...props}>{el.localName==='g'?nodes(el,depth+1):null}</Component>);
    }
    return out;
  }
  return {box,children:nodes(root)};
}
async function bytes(url,first,last,signal){
  const r=await fetch(url,{headers:{...mediaHeaders,Range:'bytes='+first+'-'+last},signal,credentials:'omit'});
  if(r.status!==206||Number(r.headers.get('content-length'))>MASK_LIMITS.compressed)throw Error('人物遮罩不支持分段载入');
  const a=new Uint8Array(await r.arrayBuffer());if(a.length>last-first+1)throw Error('遮罩长度异常');return a;
}
export function useMask(source,enabled,video){
  const [uri,setURI]=useState(null),url=maskUrl(source?.mask_url);
  useEffect(()=>{
    setURI(null);if(!enabled||!url)return;
    const ctl=new AbortController();let alive=true,busy=false,index=null,frames=[],segment=-1,sequence=0;
    async function sample(){
      if(!alive||busy||!video.current)return;
      const t=video.current.currentTime*1000;if(!Number.isFinite(t))return;busy=true;
      try{
        if(!index){const hdr=await bytes(url,0,15,ctl.signal);index=maskIndex(await bytes(url,0,maskHeader(hdr)-1,ctl.signal));}
        let n=index.length-1;while(n>=0&&index[n].time>t)n--;
        if(n<0){if(alive)setURI(null);return;}
        if(n!==segment){
          if(alive)setURI(null);const start=index[n].offset,end=index[n+1]?.offset||start+MASK_LIMITS.compressed;
          if(end-start>MASK_LIMITS.compressed)throw Error('遮罩分片过大');
          frames=decodeMaskSegment(await bytes(url,start,end-1,ctl.signal),index[n].time,index[n+1]?.time||Infinity);segment=n;
        }
        if(alive)setURI(currentMaskFrame(frames,video.current.currentTime*1000)?.uri||null);
      }catch{if(alive){setURI(null);clearInterval(sequence);console.info('BiliTV person mask unavailable');}}finally{busy=false;}
    }
    sequence=setInterval(sample,160);sample();return ()=>{alive=false;ctl.abort();clearInterval(sequence);};
  },[url,enabled,video]);
  return uri;
}
export default function MaskedComments({uri,rows,width,height,size}){
  const frame=useMemo(()=>{try{return vector(uri);}catch{return null;}},[uri]);
  return <Svg width={width} height={height} pointerEvents="none" style={{position:'absolute',left:0,top:0}}>
    {frame&&<Defs><Mask id="person" x="0" y="0" width={width} height={height} maskUnits="userSpaceOnUse"><Svg x={0} y={0} width={width} height={height} viewBox={frame.box} preserveAspectRatio="xMidYMid meet"><G fill="white">{frame.children}</G></Svg></Mask></Defs>}
    <G mask={frame?'url(#person)':undefined}>{rows.map(v=><SvgText key={v.key} x={v.x} textAnchor={v.fixed?'middle':'start'} y={v.y+size} fill={v.color} fontSize={size} stroke="#171717" strokeWidth={0.5}>{v.text}</SvgText>)}</G>
  </Svg>;
}
