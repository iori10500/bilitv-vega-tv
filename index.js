import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Text,Display,defaults} from './presentation';
import {AppRegistry,AppState,BackHandler,I18nManager,Linking,View,useWindowDimensions} from 'react-native';
import {displayLanguage} from './src/i18n/language';
import {name} from './app.json';
import {account,restoreSession} from './api';
import {Button,C} from './controls';
import Library,{Search,homeView} from './Library';
import Player from './Player';
import Login from './Login';
import ItemMenu from './ItemMenu';
import Settings from './Settings';
import useReceiver from './cast/useReceiver';
import {readSetting,saveSetting} from './preferences';

function App(){
  const {width,height}=useWindowDimensions(),s=Math.min(width/1920,height/1080);
  const [route,setRoute]=useState('library'),[view,setView]=useState(homeView),[item,setItem]=useState(null);
  const [ready,setReady]=useState(false),[scope,setScope]=useState('guest'),[cols,setCols]=useState(3),[notice,setNotice]=useState('');
  const cache=useRef(null),navigation=useRef({});
  const refreshAuth=useCallback(()=>{cache.current=null;setScope(String(account()?.mid||'guest'));},[]);
  function close(){if(route==='library')return false;setRoute('library');return true;}
  function play(v){setItem(v);setRoute('player');}
  function section(v){cache.current=null;setView({...v,parent:view,focus:0,page:1,cursors:[null]});setRoute('library');}
  function search(q){
    const bv=q.match(/^(?:(?:https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/))?(BV[0-9a-zA-Z]{10})(?:[/?#].*)?$/);
    if(bv){play({id:bv[1],page:Number(q.match(/[?&]p=(\d+)/)?.[1])||1,title:bv[1]});return;}
    const ep=q.match(/^(?:https?:\/\/(?:www\.|m\.)?bilibili\.com\/bangumi\/play\/)?(ep|ss)(\d+)(?:[/?#].*)?$/i);
    if(ep){play({[ep[1].toLowerCase()==='ss'?'seasonId':'epid']:Number(ep[2]),title:'番剧'});return;}
    section({kind:'search',term:q,title:q});
  }
  navigation.current={close,play};
  const receiver=useReceiver(play,()=>{if(route==='player' && item?.castKey)close();});
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>navigation.current.close());
    let active=true;
    Promise.all([readSetting('columns',3),restoreSession()]).then(([n])=>{
      if(active){setCols([2,3,4].includes(n)?n:3);refreshAuth();}
    }).catch(e=>{if(active)setNotice(e.message);}).finally(()=>{if(active)setReady(true);});
    function deep(url){const id=/^pkg:\/\/com\.iori\.bilibilitv\.main\/?\?bvid=(BV[0-9a-zA-Z]{10})$/.exec(url||'')?.[1];if(id)navigation.current.play({id,title:id});}
    Linking.getInitialURL().then(deep).catch(()=>{});const sub=Linking.addEventListener('url',e=>deep(e.url));
    return ()=>{active=false;back.remove();sub.remove();};
  },[refreshAuth]);
  async function columns(n){await saveSetting('columns',n);setCols(n);cache.current=null;setView(v=>({...v,page:1,focus:0,cursors:[null]}));}
  if(route==='player'&&item)return <Player key={[item.castKey,item.id,item.aid,item.cid,item.epid,item.seasonId,item.roomId].join('-')} item={item} scope={scope} close={close} play={play} s={s}/>;
  if(route==='login')return <Login s={s} close={close} onAuth={refreshAuth}/>;
  if(route==='search')return <Search s={s} close={close} open={search} scope={scope}/>;
  if(route==='menu')return <ItemMenu item={item} s={s} close={close} play={play} section={section}/>;
  if(route==='settings')return <Settings s={s} cols={cols} columns={columns} close={close} login={()=>setRoute('login')} notice={notice}/>;
  if(route==='cast')return <View style={{flex:1,backgroundColor:C.bg,justifyContent:'center',paddingHorizontal:140*s,gap:24*s}}>
    <Text style={{color:C.pink,fontSize:28*s}}>手机投屏</Text><Text style={{color:C.text,fontSize:54*s,fontWeight:'bold'}}>BiliTV · Fire TV</Text>
    <Text style={{color:C.text,fontSize:32*s}}>{receiver.status}</Text>
    <Text style={{color:C.muted,fontSize:27*s}}>保持 BiliTV 在前台。手机连同一 Wi-Fi，在哔哩哔哩投屏列表下方选择「BiliTV · Fire TV」。</Text>
    <View style={{flexDirection:'row'}}><Button preferred scale={s} onPress={close}>返回</Button><Button scale={s} onPress={receiver.toggle}>{receiver.enabled?'关闭投屏':'开启投屏'}</Button>{receiver.enabled&&receiver.hasLast&&<Button scale={s} onPress={receiver.replay}>重播上次投屏</Button>}</View></View>;
  if(!ready)return <View style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><Text style={{color:C.text,fontSize:36*s}}>正在打开 BiliTV…</Text></View>;
  return <Library s={s} view={view} setView={setView} scope={scope} play={play} open={setRoute} cache={cache} cols={cols} openMenu={v=>{setItem(v);setRoute('menu');}}/>;
}
function Root(){
  const [prefs,setPrefs]=useState(null);
  const [locale,setLocale]=useState(()=>I18nManager.getSystemLocale());
  useEffect(()=>{
    const refresh=()=>setLocale(I18nManager.getSystemLocale());
    const setting=I18nManager.addEventListener(I18nManager.SettingEventName.Locale,refresh);
    const foreground=AppState.addEventListener('change',state=>{if(state==='active')refresh();});
    refresh();
    return ()=>{setting?.remove();foreground.remove();};
  },[]);
  const ref=useRef(defaults);
  useEffect(()=>{let active=true;readSetting('display',{}).then(v=>{if(active){ref.current={...defaults,...v};setPrefs(ref.current);}}).catch(e=>{console.warn('BiliTV display settings unavailable',e.message);if(active)setPrefs(ref.current);});return ()=>{active=false;};},[]);
  const writes=useRef(Promise.resolve());
  function change(key,value){
    const next={...ref.current,[key]:value};ref.current=next;setPrefs(next);
    writes.current=writes.current.catch(()=>{}).then(()=>saveSetting('display',next));
    return writes.current;
  }
  if(!prefs)return null;
  const effective={...prefs,lang:displayLanguage(prefs.lang,locale)};
  return <Display.Provider value={{prefs:effective,languagePreference:prefs.lang,change}}><App/></Display.Provider>;
}
AppRegistry.registerComponent(name,()=>Root);
