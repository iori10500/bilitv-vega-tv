import {useEffect,useRef,useState} from 'react';
import {data,signed,mediaHeaders} from './api';
import {createDanmakuSegments,parseDanmakuSegment} from './upstream/danmakuSegments';
import TextDecoderPolyfill from './src/media/polyfills/TextDecoderPolyfill';

const cdn=u=>String(u||'').replace(/^\/\//,'https://').replace(/^http:/,'https:');
const trusted=u=>/^https:\/\/(?:[\w-]+\.)*(?:hdslb\.com|bilibili\.com|bilivideo\.com)\//i.test(u);
export function useExtras(item,time,total,prefs,preview){
  const [meta,setMeta]=useState(null),[shot,setShot]=useState(null),[lines,setLines]=useState([]),[cues,setCues]=useState([]),[err,setErr]=useState('');
  const [track,setTrack]=useState(''),[translated,translate]=useState(''),[attempt,newAttempt]=useState(0);
  const manager=useRef(),clock=useRef(time);clock.current=time;
  useEffect(()=>{
    let live=true;const c=new AbortController();setMeta(null);setTrack('');setErr('');setShot(null);
    if(item.aid&&item.cid)signed('/x/player/wbi/v2',{aid:item.aid,cid:item.cid},c.signal).then(v=>{if(live){setMeta(v);setTrack(prefs.subLang||'');}}).catch(e=>{if(live)setErr(e.message);});
    return ()=>{live=false;c.abort();};
  },[item.aid,item.cid]);
  const want=preview!==null;
  useEffect(()=>{
    if(!want||shot||!item.id||!item.cid)return;
    const c=new AbortController();let live=true;data('/x/player/videoshot',{bvid:item.id,cid:item.cid,index:1},c.signal).then(v=>{if(live)setShot(v);}).catch(()=>{if(live)setErr('进度缩略图未能加载');});
    return ()=>{live=false;c.abort();};
  },[want,item.cid,shot]);
  const tracks=meta?.subtitle?.subtitles||[],sub=tracks.find(v=>v.lan===track);
  useEffect(()=>{
    const c=new AbortController();let live=true;setCues([]);
    const url=cdn(sub?.subtitle_url);
    if(trusted(url))fetch(url,{headers:mediaHeaders,signal:c.signal,credentials:'omit'}).then(async r=>{if(!r.ok)throw Error('字幕载入失败');const j=await r.json();if(live)setCues((j.body||[]).slice(0,15000));}).catch(e=>{if(live)setErr(e.message);});
    return ()=>{live=false;c.abort();};
  },[sub?.subtitle_url]);
  useEffect(()=>{
    setLines([]);if(!prefs.danmaku||!item.cid)return;
    const c=new AbortController();TextDecoderPolyfill.install();
    const dm=createDanmakuSegments({fetchSegment:async n=>{
      const r=await fetch('https://api.bilibili.com/x/v2/dm/web/seg.so?type=1&oid='+Number(item.cid)+'&segment_index='+n,{headers:mediaHeaders,signal:c.signal});
      if(!r.ok)throw Error('弹幕 HTTP '+r.status);return parseDanmakuSegment(new Uint8Array(await r.arrayBuffer()));
    },fetchFallback:async()=>{if(!c.signal.aborted)setErr('本段弹幕暂不可用');return [];},onItems:setLines});
    manager.current=dm;dm.update(clock.current,total,true);return ()=>{c.abort();dm.dispose();manager.current=null;};
  },[item.cid,prefs.danmaku,attempt]);
  useEffect(()=>{manager.current?.update(time,total,true);},[time,total]);
  const subtitle=range(cues,time,'from',20).find(v=>v.from<=time&&v.to>time)?.content||'';
  useEffect(()=>{
    let live=true;const c=new AbortController();translate('');
    if(prefs.translation && prefs.lang!=='zh' && subtitle){
      const body='q='+encodeURIComponent(subtitle.slice(0,1000));
      fetch('https://translate.googleapis.com/translate_a/t?client=gtx&format=text&sl=auto&tl='+prefs.lang,{method:'POST',body,headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:c.signal,credentials:'omit'}).then(async r=>{
        if(!r.ok)throw Error('字幕翻译不可用');const a=await r.json();const str=Array.isArray(a?.[0])?a[0][0]:a?.[0];if(live && typeof str==='string')translate(str);
      }).catch(()=>{if(live)setErr('字幕翻译暂不可用');});
    }
    return ()=>{live=false;c.abort();};
  },[subtitle,prefs.translation,prefs.lang]);
  const window=6/prefs.speed;
  const filters=prefs.filter.split(/[,，]/).map(s=>s.trim()).filter(Boolean);
  const visible=range(lines,time,'time',window).filter(v=>[1,4,5,6].includes(v.mode)&&!filters.some(w=>v.text.includes(w))).slice(-prefs.density);
  return {mask:meta?.dm_mask,tracks,track,setTrack,subtitle:translated||subtitle,visible,shot,chapters:meta?.view_points||[],error:err,reload:()=>newAttempt(n=>n+1)};
}
function range(rows,t,field,window){
  let l=0,h=rows.length;
  while(l<h){const m=(l+h)>>>1;if(rows[m][field]<t-window)l=m+1;else h=m;}
  const out=[];for(let i=l;i<rows.length&&rows[i][field]<=t;i++)out.push(rows[i]);return out;
}
export function sprite(shot,time,total){
  if(!shot?.image?.length)return null;
  const cols=shot.img_x_len||10,rows=shot.img_y_len||10,n=cols*rows;
  let frame=0;
  if(shot.index?.length){let l=0,h=shot.index.length;while(l<h){const m=(l+h)>>>1;if(shot.index[m]<=time)l=m+1;else h=m;}frame=Math.max(0,l-1);}
  else frame=Math.floor(time/Math.max(1,total)*shot.image.length*n);
  const uri=cdn(shot.image[Math.floor(frame/n)]);return trusted(uri)?{uri,cols,rows,col:frame%cols,row:Math.floor(frame%n/cols)}:null;
}
