import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import Store from '@amazon-devices/react-native-async-storage__async-storage';
import {mediaUrl} from './metadata';
import {cast,controls,receiverId,startReceiver,stopReceiver} from './receiver';

function castItem(c){
  if(c.type==='playDirectUrl'){
    if(!mediaUrl(c.url,c.peer))throw Error('手机未提供可识别的视频地址');
    const bvid=c.url.match(/\/video\/(BV[a-zA-Z0-9]{10})/)?.[1];
    return bvid?{id:bvid,title:c.title||bvid}:{directUrl:c.url,format:c.format,title:c.title||'手机投屏'};
  }
  return {id:c.bvid,aid:c.aid,cid:c.cid,epid:c.epid,roomId:c.roomId,title:c.title||'手机投屏',startAt:c.seekTs||0};
}
export default function useReceiver(play,close){
  const lastCast=useRef(null);const callbacks=useRef();callbacks.current={play,close};
  const [enabled,setEnabled]=useState(null),[status,setStatus]=useState('正在启动');
  const [foreground,setForeground]=useState(AppState.currentState!=='background');
  useEffect(()=>{
    let live=true;
    Store.getItem('cast.enabled').then(v=>{if(live)setEnabled(v!=='0');}).catch(e=>{if(live)setStatus(e.message);});
    const sub=AppState.addEventListener('change',v=>setForeground(v==='active'));
    return ()=>{live=false;sub.remove();};
  },[]);
  useEffect(()=>{
    if(enabled===null)return;
    let live=true;
    if(enabled&&foreground){
      receiverId().then(id=>{if(live)setStatus(startReceiver(id,e=>setStatus(e.message)));}).catch(e=>{if(live)setStatus(e.message);});
    }else setStatus(enabled?'等待前台':'已关闭');
    function command(c){
      cast.trace('intent '+c.type);
      try {
        if(c.type==='play'||c.type==='playDirectUrl'){
          const item=castItem(c);lastCast.current=item;const key=Date.now();cast.activeKey=key;callbacks.current.play({...item,castKey:key});setStatus('已收到投屏');
        }else if(c.type==='stop'){callbacks.current.close();setStatus('可投屏');cast.reportState({playState:'stop'});}
        else controls.emit('command',c);
      }catch(e){callbacks.current.play({castError:e.message,title:'手机投屏',castKey:Date.now()});setStatus(e.message);cast.reportState({playState:'error'});}
    }
    cast.emitter.on('intent',command);
    return ()=>{live=false;cast.emitter.removeListener('intent',command);stopReceiver();};
  },[enabled,foreground]);
  const toggle=useCallback(async()=>{try{await Store.setItem('cast.enabled',enabled?'0':'1');setEnabled(!enabled);}catch(e){setStatus(e.message);}},[enabled]);
  function replay(){
    const item=lastCast.current;if(!item)return;
    const key=Date.now();cast.activeKey=key;cast.reportState({playState:'loading'});
    callbacks.current.play({...item,castKey:key});
  }
  return {enabled,status:status==='已收到投屏'?({playing:'正在播放',paused:'已暂停',error:'投屏载入失败',end:'播放完毕'}[cast.status.playState]||status):status,toggle,replay,hasLast:!!lastCast.current};
}
