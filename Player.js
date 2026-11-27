import React,{useEffect,useRef,useState} from 'react';
import {Text,Display,useMessage,statusMessage,qualityLabel} from './presentation';
import {useExtras} from './playbackExtras';
import Overlay from './Overlay';
import {useMask} from './MaskedComments';
import {useLiveChat} from './liveChat';
import {Pressable,View,useTVEventHandler,BackHandler,ScrollView,TextInput} from 'react-native';
import {VideoPlayer,KeplerVideoSurfaceView} from '@amazon-devices/react-native-w3cmedia';
import {clock,videoDetails,playback,mediaHeaders,castQualitySource} from './api';
import {Button,C} from './controls';
import {cast,controls} from './cast/receiver';

import {saveProgress,readSetting,saveSetting,videoKey} from './preferences';
let releasing=Promise.resolve();
function deadline(promise,ms,label){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label)),ms);})]).finally(()=>clearTimeout(timer));
}
const {pixels,displaySize,biliMedia,namedQuality,canFindCastQuality}=require('./src/media/quality');
function bufferLabel(v,t){
  try{const ranges=v?.buffered;if(!ranges?.length)return '';for(let i=0;i<ranges.length;i++){if(ranges.start(i)<=v.currentTime&&ranges.end(i)>=v.currentTime)return t('已缓冲 {n} 秒').replace('{n}',Math.round(ranges.end(i)-v.currentTime));}}catch{return '';}return '';
}
export default function Player({item,close,s,play,scope='guest'}) {
  const t=useMessage();
  const [menu,setMenu]=useState(''),[quality,setQuality]=useState(0),[available,setAvailable]=useState([]),[format,setFormat]=useState(''),[details,setDetails]=useState(item),[preview,setPreview]=useState(null);
  const compatAudio=useRef(false),lastSource=useRef(null);
  const context=useRef({}),resumeAt=useRef(item.startAt),detail=useRef(item),lastTime=useRef(0),forceMP4=useRef(false),attempts=useRef(0),hlsHosts=useRef([]),speed=useRef(1);
  const [trackSize,setTrackSize]=useState(''),[nativeSize,setNativeSize]=useState(''),[grade,setGrade]=useState('');
  const [variants,setVariants]=useState(null),[lookup,setLookup]=useState(null),[qualityNote,setQualityNote]=useState('');
  const selectVariant=useRef(null),lookupRequest=useRef(null),alternate=useRef(null),stayPaused=useRef(false);
  const currentQuality=displaySize(nativeSize||trackSize)||grade||'分辨率未知';
  function refreshAt(q){
    resumeAt.current=item.roomId?0:lastTime.current;stayPaused.current=isPaused.current;
    forceMP4.current=false;attempts.current=0;setQuality(q);setRetry(n=>n+1);setMenu('');
  }
  const [manualBv,setManualBv]=useState(false),[bvText,setBvText]=useState('');
  async function findQualities(manual=false,search=true){
    if(lookupRequest.current){if(!manual)return;lookupRequest.current.abort();}
    const bvid=manual?bvText.trim().match(/^(?:https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/)?(BV[a-zA-Z0-9]{10})(?:[/?#].*)?$/)?.[1]:'';
    if(manual&&!bvid){setQualityNote('请输入完整的 BV 号或含 BV 号的视频链接');return;}
    const abort=new AbortController();lookupRequest.current=abort;setQualityNote('正在查找这条视频的其他画质…');
    try{
      const recent=manual?[]:await readSetting('recent.'+scope,[]);
      const info=await castQualitySource(item,total,abort.signal,recent,bvid,search);
      if(abort.signal.aborted)return;
      const source=info && await playback(info,abort.signal);
      if(abort.signal.aborted)return;
      const videos=source?.dash?require('./src/media/adaptive').representations(source.dash).video:[];
      const choices=[...new Set(videos.map(v=>v.id))].map(q=>{
        const video=videos.find(v=>v.id===q);
        return {q,label:namedQuality(q,source.support)||pixels(video.width,video.height)||String(q)};
      });
      if(choices.length)setManualBv(false);
      setLookup(choices.length?{info,choices}:null);
      setQualityNote(choices.length?'已找到 · '+info.title+(info.author?' · '+info.author:''):manual?'无法确认这个 BV 号对应当前视频或分集。':'可按标题查找，也可以输入这条视频的 BV 号。');
    }catch(e){if(!abort.signal.aborted)setQualityNote('暂时无法自动匹配，可输入 BV 号。'+(search?'（'+(e.message||'请重试')+'）':''));}
    finally{if(lookupRequest.current===abort)lookupRequest.current=null;}
  }
  function chooseBili(q,info){
    if(info || item.directUrl){alternate.current=info||null;compatAudio.current=false;refreshAt(q);return;}
    saveSetting(item.roomId?'quality.live':'quality',q).then(()=>refreshAt(q)).catch(e=>setQualityNote(e.message));
  }
  useEffect(()=>()=>{lookupRequest.current?.abort();if(item.castKey&&item.castKey===cast.activeKey)cast.reportState({playState:'stop'});},[item.castKey]);

  const ref=useRef(null),surface=useRef(null),ready=useRef(false),parts=useRef([]),part=useRef(0),pending=useRef(null);
  const [message,setMessage]=useState('正在载入视频…'),[broken,setBroken]=useState(false),[time,setTime]=useState(0),[total,setTotal]=useState(0);
  const [visible,setVisible]=useState(true),[paused,setPaused]=useState(false),[retry,setRetry]=useState(0);
  const {prefs,change}=React.useContext(Display);const prefRef=useRef(prefs);prefRef.current=prefs;
  const extra=useExtras(details,time,total,prefs,preview);
  const mask=useMask(extra.mask,prefs.mask&&prefs.danmaku,ref);
  const chat=useLiveChat(details.roomId,prefs.danmaku||menu==='chat');
  const commentTime=React.useCallback(()=>{
    if(!ready.current)return 0;
    const time=ref.current?.currentTime;
    if(!Number.isFinite(time))return lastTime.current;
    let offset=0;
    for(let i=0;i<part.current;i++)offset+=parts.current[i].seconds;
    return offset+time;
  },[]);
  const hide=useRef(null),isPaused=useRef(false),press=useRef(null);
  function show() { setVisible(true);clearTimeout(hide.current);if (!isPaused.current) hide.current=setTimeout(()=>setVisible(false),4500); }
  function fail(m) { clearTimeout(hide.current);setBroken(true);setVisible(true);setMessage(m); }
  function loadPart(n,offset=0) {
    part.current=n;pending.current=offset;
    const url=parts.current[n].url;
    if(item.directUrl && /^http:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(url))ref.current.src=url;
    else ref.current.setSrcWithCustomHeaders(url,mediaHeaders);
    console.info('BiliTV stage progressive');
    return ref.current.play();
  }
  function seek(delta,absolute=false) {
    const v=ref.current;if (!ready.current || !parts.current.length) return;
    const elapsed=parts.current.slice(0,part.current).reduce((a,p)=>a+p.seconds,0)+(v.currentTime||0);
    let n=0,offset=Math.max(0,Math.min(absolute?delta:elapsed+delta,Math.max(0,(total||v.duration||0)-1)));
    while(n<parts.current.length-1 && offset>=parts.current[n].seconds){offset-=parts.current[n].seconds;n++;}
    if(n===part.current)v.currentTime=offset;else loadPart(n,offset).catch(()=>fail('跳转失败，请重试'));
    console.info('BiliTV2 seek '+Math.round(offset));show();
  }
  function toggle() {
    const v=ref.current;if(!v||!ready.current||!parts.current.length)return;
    if(isPaused.current || v.paused || v.ended) {
      v.play().catch(()=>fail('无法继续播放'));
    } else {
      v.pause();
      isPaused.current=true;setPaused(true);
      console.info('BiliTV2 pause requested at '+Math.floor(v.currentTime));
    }
    show();
  }
  function commitPreview(){if(preview!==null){seek(preview,true);setPreview(null);}else toggle();}
  context.current={preview,menu,total,time,quality};
  press.current={seek,toggle,show,broken};
  useEffect(()=>{
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(context.current.menu){setMenu('');show();return true;}
      if(context.current.preview!==null){setPreview(null);show();return true;}
      return false;
    });return ()=>sub.remove();
  },[]);
  useEffect(()=>{
    const handler=c=>{
      const v=ref.current;if(!v)return;
      if(c.type==='switchDanmaku')change('danmaku',Boolean(c.open)).catch(e=>fail(e.message));
      if(c.type==='seek')press.current.seek(c.positionSec,true);
      if(c.type==='pause')v.pause();
      if(c.type==='resume')v.play().catch(()=>fail('无法恢复播放'));
    };
    controls.on('command',handler);return ()=>controls.removeListener('command',handler);
  },[]);
  useTVEventHandler(e=>{
    if(!e||e.eventKeyAction===1||press.current.broken||menu)return;
    if(['left','right','rewind','fastForward'].includes(e.eventType) && total>0){
      const delta=['left','rewind'].includes(e.eventType)?-10:10;
      setPreview(p=>Math.max(0,Math.min(total-1,(p??time)+delta)));show();
    }
    if(e.eventType==='playPause')press.current.toggle();
    if(['up','down'].includes(e.eventType)){setMenu('main');setVisible(true);clearTimeout(hide.current);}
  });
  useEffect(()=>{
    const cancel=new AbortController(); let lastSaved=-1;let alive=true,initialized=false,completed=false,last=-1,serial=0,adaptive=null,building=true;
    let started=false;const watchdog=setTimeout(()=>{if(alive&&!started){cast.reportState({playState:'error'});fail('电视在 35 秒内没有开始播放。请重试或重新投屏。');}},35000);
    const previous=releasing;
    const restorePhone=()=>{
      if(!alternate.current||!alive)return false;
      alternate.current=null;resumeAt.current=lastTime.current;setQualityNote('此档未能播放，已切回手机片源');setRetry(n=>n+1);return true;
    };
    const recover=code=>{
      if(!alive||building)return;
      if(lastSource.current?.dash&&!compatAudio.current){compatAudio.current=true;resumeAt.current=lastTime.current;setRetry(n=>n+1);return;}
      if(attempts.current<1&&!item.directUrl){
        attempts.current++;resumeAt.current=lastTime.current;forceMP4.current=!item.roomId;
        setRetry(n=>n+1);return;
      }
      if(restorePhone())return;
      cast.reportState({playState:'error'});fail('播放器无法继续（'+(code||'媒体错误')+'）');
    };
    const v=new VideoPlayer();ref.current=v;isPaused.current=false;parts.current=[];ready.current=false;
    selectVariant.current=null;lastSource.current=null;part.current=0;pending.current=null;
    setAvailable([]);setVariants(null);setFormat('');setGrade('');setTrackSize('');setNativeSize('');
    let observed='';
    function measure(){
      const size=pixels(v.videoWidth,v.videoHeight);
      if(size && size!==observed){observed=size;setNativeSize(size);}
    }
    setBroken(false);setMessage('正在载入视频…');setTime(Math.floor(resumeAt.current||0));setTotal(0);setVisible(true);
    const events={
      resize:measure,
      loadedmetadata:()=>{measure();if(pending.current){v.currentTime=pending.current;}pending.current=null;if(parts.current.length===1&&Number.isFinite(v.duration)&&v.duration>0){parts.current[0].seconds=v.duration;setTotal(v.duration);}},
      playing:()=>{measure();if(stayPaused.current){stayPaused.current=false;started=true;clearTimeout(watchdog);setMessage('');v.pause();return;}isPaused.current=false;setPaused(false);setMessage('');show();console.info('BiliTV2 native playing');},
      pause:()=>{cast.reportState({playState:'paused'});console.info('BiliTV2 native paused');isPaused.current=true;setPaused(true);setVisible(true);clearTimeout(hide.current);},
      timeupdate:()=>{const t=v.currentTime;if(!Number.isFinite(t))return;
        if(t>0&&!started){started=true;clearTimeout(watchdog);setBroken(false);setMessage('');show();}
        const position=parts.current.slice(0,part.current).reduce((a,p)=>a+p.seconds,0)+t;
        if(Math.floor(position)!==Math.floor(cast.status.progress))cast.reportProgress({position:Math.floor(position),duration:Math.round(parts.current.reduce((a,p)=>a+p.seconds,0)||v.duration||0)});
        if(item.castKey && t>0 && surface.current && !v.paused && cast.status.playState!=='playing')cast.reportState({playState:'playing'});
        if(Math.floor(t)!==Math.floor(lastTime.current))measure();
        if(t>=2 && serial===0){const quality=v.getVideoPlaybackQuality?.();console.info('BiliTV rendered '+Math.round(v.videoWidth||0)+'x'+Math.round(v.videoHeight||0)+' frames '+(quality?.totalVideoFrames||0));}
        lastTime.current=position;setTime(Math.floor(position));
        if(Math.floor(position)>0 && Math.floor(position)%15===0 && Math.floor(position)!==lastSaved){lastSaved=Math.floor(position);saveProgress(detail.current,position,v.duration,false,scope).catch(()=>console.info('BiliTV2 resume write failed'));}
        if(t>=2 && Math.floor(t/5)!==last && serial<8){last=Math.floor(t/5);serial++;console.info('BiliTV2 native clock '+Math.floor(t)+' duration '+Math.round(v.duration||0));}},
      ended:()=>{if(part.current+1<parts.current.length)loadPart(part.current+1).catch(()=>fail('下一段播放失败'));else {completed=true;cast.reportState({playState:'end'});saveProgress(detail.current,lastTime.current,v.duration,true,scope).catch(()=>console.info('BiliTV2 resume write failed'));clearTimeout(hide.current);isPaused.current=true;setPaused(true);setVisible(true);setMessage('播放完毕');
          const policy=prefRef.current.ending;
          const queue=detail.current.episodes||item.queue||[];
          const idx=queue.findIndex(ep=>ep.cid===detail.current.cid || (ep.epid && ep.epid===detail.current.epid));
          if(!item.castKey&&policy==='repeat'){resumeAt.current=0;lastTime.current=0;setRetry(n=>n+1);}
          else if(!item.castKey&&policy==='next'&&idx>=0&&queue[idx+1])play({...queue[idx+1],queue,startAt:0});}},
      error:()=>{const code=v.error?.code ?? '';console.info('BiliTV2 media error '+code);recover(code);}
    };
    const handlers=Object.entries(events).map(([name,fn])=>{const safe=()=>{if(alive)fn();};v.addEventListener(name,safe);return [name,safe];});
    (async()=>{
      console.info('BiliTV stage waiting');await previous;if(!alive)return;console.info('BiliTV stage initializing');await v.initialize();initialized=true;
      if(!alive){await v.deinitialize();return;}
      ready.current=true;console.info('BiliTV2 native initialized');if(surface.current){v.setSurfaceHandle(surface.current);console.info('BiliTV2 native surface attached');}
      if(item.castError)throw Error(item.castError);
      const info=alternate.current||await videoDetails(item,cancel.signal);if(!alive)return;detail.current=info;setDetails(info);
      let start=resumeAt.current;
      if(start==null && !item.castKey && !info.roomId){
        const recent=await readSetting('recent.'+scope,[]);start=recent.find(r=>videoKey(r)===videoKey(info))?.startAt||0;
      }
      let q=retry===0?await readSetting(item.roomId?'quality.live':'quality',0):quality;if(!alive)return;setQuality(q);
      let source;
      try {
        source=await playback(info,cancel.signal,q,forceMP4.current,hlsHosts.current);
        if(!alive)return;lastSource.current=source;
        if(info.directUrl && /^http:\/\//i.test(info.directUrl) && source.parts){
          pending.current=start||0;
          const result=await require('./src/media/progressive').attachProgressive(v,info.directUrl,p=>{adaptive=p;},recover);
          if(!alive)return;parts.current=[{seconds:result.duration}];setTotal(result.duration);setFormat('手机投屏 · MP4');setTrackSize(pixels(result.video.width,result.video.height));
          console.info('BiliTV cast resolution '+result.video.width+'x'+result.video.height);
          if(pending.current && v.readyState>=1){v.currentTime=pending.current;pending.current=null;}building=false;await v.play();return;
        }
        if(source.dash||source.live||source.manifest){
          if(source.live){const h=source.live.url.match(/^https?:\/\/([^/]+)/)?.[1];if(h)hlsHosts.current.push(h);}
          const result=await require('./src/media/adaptive').attachAdaptive(v,source,q,start,p=>{adaptive=p;},recover,compatAudio.current||prefRef.current.aac,
            state=>{if(alive){setVariants(state);setTrackSize(state.size);}});
          if(!alive)return;
          parts.current=[{seconds:source.dash?.duration||0}];setTotal(source.dash?.duration||0);
          const track=result.video;
          selectVariant.current=result.select||null;
          setAvailable(source.live?source.live.accept.map(o=>({q:o.qn,label:o.label})):result.options.map(q=>({q,label:namedQuality(q,source.support)||String(q)})));
          if(track){setTrackSize(pixels(track.width,track.height));setGrade(namedQuality(track.id,source.support));}
          if(source.live)setGrade(source.live.accept.find(o=>o.qn===source.live.qn)?.label||'');
          setFormat(track?'DASH':source.live?'直播 HLS':source.manifest.format.toUpperCase());
          if(track)console.info('BiliTV HQ track '+track.width+'x'+track.height);
          building=false;await v.play();return;
        }
      }catch(e){
        if(!alive)return;
        console.info('BiliTV HQ fallback '+String(e?.code||e?.name||'media').replace(/[^a-zA-Z0-9]/g,'').slice(0,30));
        if(adaptive){await adaptive.destroy();adaptive=null;}
        if(source?.dash&&!compatAudio.current){compatAudio.current=true;resumeAt.current=start;setRetry(n=>n+1);return;}
        if(info.roomId)throw Error('直播播放器加载失败（'+(e?.code||'HLS')+'）');
        if(forceMP4.current||info.directUrl)throw e;
        source=await playback(info,cancel.signal,q,true);
      }
      if(!alive)return;
      lastSource.current=source;console.info('BiliTV stage parts');const list=source.parts;parts.current=list;setTotal(list.reduce((a,p)=>a+p.seconds,0));
      setFormat('MP4');setGrade(namedQuality(source.quality));
      building=false;
      let at=start||0,n=0;
      while(n<list.length-1 && at>=list[n].seconds){at-=list[n++].seconds;}
      await loadPart(n,at);
      if(alive && info.directUrl && !observed && (info.format==='mp4'||/\.mp4(?:[?#]|$)/i.test(info.directUrl))){
        try{
          const video=await require('./src/media/progressive').probeMp4Size(info.directUrl,cancel.signal);
          if(alive&&video)setTrackSize(pixels(video.width,video.height));
        }catch{if(alive)console.info('BiliTV cast MP4 dimensions unavailable');}
      }
    })().catch(e=>{if(alive){if(restorePhone())return;console.info('BiliTV2 playback request failed');cast.reportState({playState:'error'});fail(item.directUrl?('投屏载入失败 · '+(e.message||'媒体错误').replace(/https?:\/\/\S+/g,'').slice(0,120)):e.message||'视频载入失败');}});
    return ()=>{alive=false;cancel.abort();clearTimeout(watchdog);clearTimeout(hide.current);ready.current=false;
      handlers.forEach(([k,h])=>v.removeEventListener(k,h));
      if(lastTime.current>0)saveProgress(detail.current,lastTime.current,0,completed||!!v.ended,scope).catch(()=>console.info('BiliTV2 resume write failed'));
      if(initialized){v.pause();releasing=(async()=>{
        try{if(adaptive)await deadline(adaptive.destroy(),4000,'adaptive release');}
        finally{await deadline(v.deinitialize(),5000,'native release');if(global.gmedia===v)global.gmedia=null;}
      })().catch(()=>console.info('BiliTV stage release timeout'));}
      ref.current=null;};
  },[item.id,retry]);
  const choices=alternate.current?available:lookup?.choices||available;
  const hasManifestChoices=variants?.choices?.length>1;
  const canLookup=canFindCastQuality(item,variants);
  function openQuality(){
    setMenu('quality');
    if(canLookup&&!lookup&&!manualBv){
      // For arbitrary relay hosts, check known records first. Title search
      // is explicitly available even if the transport has no Bilibili host.
      findQualities(false,Boolean(biliMedia(item.directUrl)));
    }
  }
  const txt={color:'white',fontSize:27*s};
  return <View style={{flex:1,backgroundColor:'#000'}}>
    <KeplerVideoSurfaceView style={{position:'absolute',top:0,left:0,width:'100%',height:'100%'}} scalingmode="fit"
      onSurfaceViewCreated={h=>{surface.current=h;if(ready.current){ref.current?.setSurfaceHandle(h);console.info('BiliTV2 native surface attached');}}}
      onSurfaceViewDestroyed={h=>{surface.current=null;if(ready.current)ref.current?.clearSurfaceHandle(h);}}/>
    <Overlay mask={mask} s={s} prefs={prefs} extra={extra} live={details.roomId?chat.messages:null} readTime={commentTime} total={total} preview={preview} menu={menu}/>
    {!broken && !menu && <Pressable focusable hasTVPreferredFocus onPress={commitPreview} style={{flex:1}} accessibilityLabel={t('播放或暂停')}/>}
    {(visible||broken||preview!==null) && !menu && <View pointerEvents={broken?'auto':'none'} style={{position:'absolute',bottom:0,left:0,right:0,backgroundColor:'rgba(12,16,22,0.88)',paddingHorizontal:76*s,paddingVertical:32*s}}>
      <Text literal numberOfLines={1} style={{...txt,fontWeight:'bold',fontSize:36*s}}>{details.title||item.id}</Text>
      {!broken && format?<Text style={{...txt,color:C.pink}}>{t('当前画质')}　{qualityLabel(currentQuality,prefs.lang)}</Text>:null}
      {Boolean(total) && <View style={{height:5*s,marginVertical:14*s,backgroundColor:'#637080'}}><View style={{height:'100%',backgroundColor:C.pink,width:Math.min(100,100*time/total)+'%'}}/></View>}
      <Text style={txt}>{preview!==null?t('跳转到')+' '+clock(preview)+'     '+t('确定跳转 · 返回取消'):statusMessage(message,prefs.lang) || (t(paused?'已暂停':'播放中')+'   '+clock(time)+' / '+clock(total)+'     '+t('◀ ▶ 预览进度　上下 打开控制栏'))}</Text>
      {broken && <View style={{flexDirection:'row',marginTop:16*s}}><Button scale={s} preferred onPress={()=>setRetry(a=>a+1)}>重试</Button><Button scale={s} onPress={close}>返回</Button></View>}
    </View>}
    {!!menu&&<View style={{position:'absolute',bottom:0,left:0,right:0,maxHeight:'73%',padding:34*s,backgroundColor:'rgba(18,20,31,0.96)'}}>
      <Text literal numberOfLines={1} style={{...txt,fontSize:35*s,fontWeight:'700'}}>{details.title}</Text>
      <Text style={{...txt,color:C.muted,marginVertical:9*s}}>{t('当前画质')}　{qualityLabel(currentQuality,prefs.lang)}　·　{format||'正在识别片源'}　{clock(time)} / {clock(total)}　{bufferLabel(ref.current,t)}</Text>
      {menu==='quality' && <Text style={{...txt,color:C.muted,marginBottom:18*s}}>{statusMessage(qualityNote,prefs.lang) || (hasManifestChoices?'可选择自动调整，或固定一个档位。':choices.length?'可选择本次片源提供的画质。':format?(item.directUrl?'手机只发来一档画质，也可在手机的投屏菜单尝试切换。':'当前片源只有一档画质。'):'正在读取片源…')}</Text>}
      <ScrollView><View style={{flexDirection:'row',flexWrap:'wrap',gap:12*s}}>
      {menu==='main'?[
        [paused?'继续播放':'暂停',()=>{toggle();setMenu('');}],['画质',openQuality],['倍速',()=>setMenu('speed')],...(lastSource.current?.dash?[['音轨',()=>setMenu('audio')]]:[]),
        ...(details.roomId?[['切换线路',()=>{setMenu('');setRetry(n=>n+1);}],['聊天栏',()=>setMenu('chat')],[prefs.danmaku?'关闭弹幕':'开启弹幕',()=>{change('danmaku',!prefs.danmaku).catch(e=>fail(e.message));setMenu('');}]]:[]),
        ...(details.cid?[['字幕',()=>setMenu('subtitles')],[prefs.danmaku?'关闭弹幕':'开启弹幕',()=>{change('danmaku',!prefs.danmaku).catch(e=>fail(e.message));setMenu('');}]]:[]),
        ...(extra.chapters.length?[['章节',()=>setMenu('chapters')]]:[]),
        ...(details.episodes?.length?[['选集',()=>setMenu('episodes')]]:[]),['返回视频',()=>setMenu('')]
      ].map(([name,action],i)=><Button key={name} preferred={!i} scale={s} onPress={action}>{name}</Button>):
      menu==='quality'?<>
        {hasManifestChoices && [{key:'auto',label:'自动调整'},...variants.choices].map(({key,label},i)=><Button key={key} preferred={!i} scale={s} onPress={()=>{try{selectVariant.current(key);setMenu('');show();}catch(e){setQualityNote(e.message);}}}>{variants.selected===key?'✓ ':''}{qualityLabel(label,prefs.lang)}</Button>)}
        {choices.length>0 && <>
          {item.directUrl?<Button preferred scale={s} onPress={()=>{if(alternate.current)chooseBili(0,null);else {setMenu('');show();}}}>{!alternate.current?'✓ ':''}手机原始画质</Button>:
          <Button preferred scale={s} onPress={()=>chooseBili(0,null)}>{!quality?'✓ ':''}自动最高可用</Button>}
          {choices.map(({q,label})=><Button key={q} scale={s} onPress={()=>chooseBili(q,item.directUrl?lookup?.info:null)}>{quality===q&&(!item.directUrl||alternate.current)?'✓ ':''}{qualityLabel(label,prefs.lang)}</Button>)}
        </>}
        {canLookup&&!lookup&&(manualBv?<><TextInput hasTVPreferredFocus autoCapitalize="none" autoCorrect={false} value={bvText} onChangeText={setBvText} onSubmitEditing={()=>findQualities(true)} maxLength={240} placeholder={t('BV 号或视频链接')} placeholderTextColor={C.muted} style={{width:470*s,padding:12*s,fontSize:25*s,backgroundColor:C.panel,color:C.text}}/><Button scale={s} onPress={()=>findQualities(true)}>确认片源</Button></>:<>
          <Button preferred scale={s} onPress={()=>findQualities()}>查找这条视频的其他画质</Button>
          <Button scale={s} onPress={()=>{setManualBv(true);setQualityNote('输入手机上这条视频的 BV 号，电视将核对是否为同一片源。');}}>输入 BV 号</Button>
        </>)}
        <Button preferred={!hasManifestChoices&&!choices.length&&!canLookup} scale={s} onPress={()=>{setMenu('');show();}}>返回视频</Button>
      </>:
      menu==='audio'?[['自动最高可用',false],['AAC',true]].map(([name,aac],i)=><Button key={name} preferred={!i} scale={s} onPress={()=>change('aac',aac).then(()=>{compatAudio.current=aac;refreshAt(quality);}).catch(e=>fail(e.message))}>{name}</Button>):
      menu==='chat'?<View><Text style={txt}>{chat.state}</Text>{chat.messages.slice(-12).map(m=><Text literal key={m.id} style={txt}>{m.user}　{m.text}</Text>)}<Button preferred scale={s} onPress={()=>setMenu('')}>返回视频</Button></View>:
      menu==='subtitles'?<><Button preferred scale={s} onPress={()=>{extra.setTrack('');change('subLang','').catch(e=>fail(e.message));setMenu('');}}>关闭字幕</Button>{extra.tracks.map(tr=><Button literal key={tr.lan} scale={s} onPress={()=>{extra.setTrack(tr.lan);change('subLang',tr.lan).catch(e=>fail(e.message));setMenu('');}}>{tr.lan_doc||tr.lan}</Button>)}{!extra.tracks.length&&<Text style={txt}>{extra.error||'片源未提供字幕'}</Text>}</>:
      menu==='chapters'?extra.chapters.map((ch,i)=><Button literal key={i} scale={s} preferred={!i} onPress={()=>{seek(ch.from,true);setMenu('');}}>{clock(ch.from)} · {ch.content||ch.title}</Button>):
      menu==='speed'?[0.75,1,1.25,1.5,2].map((rate,i)=><Button key={rate} preferred={!i} scale={s} onPress={()=>{if(ref.current){ref.current.playbackRate=rate;speed.current=rate;}setMenu('');}}>{rate}×</Button>):
      details.episodes?.map((ep,i)=><Button literal key={ep.cid||ep.epid} preferred={!i} scale={s} onPress={()=>play({...ep,startAt:0})}>{i+1} · {ep.title}</Button>)}
      </View></ScrollView>
    </View>}
  </View>;
}
