import React,{useEffect,useRef,useState} from 'react';
import {Text,useMessage,statusMessage,Display} from './presentation';
import {View,Image,Pressable,ScrollView,BackHandler,TextInput,useWindowDimensions} from 'react-native';
import {account} from './api';
import {channels,listVideos,searchWords} from './libraryApi';
import {readSetting,saveSetting,updateList} from './preferences';
import {C,Button} from './controls';
export const homeView=()=>({kind:'popular',title:'热门',page:1,focus:0,cursors:[null]});
function Poster({item,scale:s,width,height,preferred,open,focus,menu}){
  const [active,set]=useState(false),img=(item.image||'').replace(/^\/\//,'https://');
  return <Pressable focusable hasTVPreferredFocus={preferred} onFocus={()=>{set(true);focus();}} onBlur={()=>set(false)}
    onPress={open} onLongPress={menu} style={{width,borderWidth:3*s,borderColor:active?C.pink:'transparent',borderRadius:12*s,overflow:'hidden',backgroundColor:active?'#402f3f':C.panel}}>
    <View style={{height,backgroundColor:'#2b3443',justifyContent:'center',alignItems:'center'}}>
      {img?<Image source={{uri:img.includes('/bfs/')?img+'@480w_267h_1c.jpg':img}} style={{width:'100%',height:'100%'}} resizeMode="cover"/>:<Text style={{fontSize:32*s,color:C.muted}}>{item.target?'▤':'▶'}</Text>}
      {Boolean(item.duration||item.roomId)&&<Text style={{position:'absolute',bottom:6*s,right:9*s,color:'white',backgroundColor:'#23242c',fontSize:18*s,paddingHorizontal:6*s}}>{item.roomId?'直播':item.duration}</Text>}
    </View>
    <View style={{paddingHorizontal:12*s,paddingVertical:7*s}}><Text literal={item.target?.kind!=='region' && item.target?.kind!=='subscribed'} numberOfLines={1} style={{color:C.text,fontSize:24*s,fontWeight:'600'}}>{item.title}</Text>
    <Text literal={Boolean(item.author)||['folder','season'].includes(item.target?.kind)} numberOfLines={1} style={{color:C.muted,fontSize:18*s,marginTop:2*s}}>{item.author||item.target?.title||' '}</Text></View>
  </Pressable>;
}
export function Search({s,close,open,scope}){
  const t=useMessage();
  const {prefs}=React.useContext(Display);
  const [word,setWord]=useState(''),[suggest,setSuggest]=useState([]),[history,setHistory]=useState([]),[err,setErr]=useState('');
  useEffect(()=>{readSetting('search.'+scope,[]).then(setHistory).catch(e=>setErr(e.message));},[scope]);
  useEffect(()=>{
    let alive=true;const c=new AbortController();const t=setTimeout(()=>searchWords(word.trim(),c.signal).then(rows=>{if(alive)setSuggest(rows);}).catch(()=>{if(alive)setSuggest([]);}),250);
    return ()=>{alive=false;clearTimeout(t);c.abort();};
  },[word]);
  async function search(value){
    value=value.trim();if(!value)return;
    try{await updateList('search.'+scope,rows=>[value,...rows.filter(w=>w!==value)].slice(0,12));open(value);}catch(e){setErr(e.message);}
  }
  return <View style={{flex:1,backgroundColor:C.bg,padding:70*s,gap:25*s}}>
    <Text style={{color:C.text,fontSize:46*s,fontWeight:'700'}}>搜索</Text>
    <TextInput autoFocus={false} hasTVPreferredFocus value={word} onChangeText={setWord} onSubmitEditing={()=>search(word)} placeholder={t('视频、BV 号或番剧链接')} placeholderTextColor={C.muted} style={{color:C.text,fontSize:30*s,backgroundColor:C.panel,padding:18*s}}/>
    <View style={{flexDirection:'row'}}><Button scale={s} onPress={()=>search(word)}>搜索</Button><Button scale={s} onPress={close}>返回</Button></View>
    {[[word?'搜索联想':'热搜',suggest],['搜索历史',history]].map(([name,words])=>words.length>0&&<View key={name}><Text style={{fontSize:22*s,color:C.muted,marginBottom:10*s}}>{name}</Text><View style={{flexDirection:'row',gap:8*s,flexWrap:'wrap'}}>{words.slice(0,8).map(w=><Button literal key={w} scale={s} onPress={()=>search(w)}>{w}</Button>)}</View></View>)}
    {!!err&&<Text style={{color:C.pink}}>{statusMessage(err,prefs.lang)}</Text>}
  </View>;
}
export default function Library({s,view,setView,scope,play,open,cache,cols,setCols,tools,openMenu}){
  const t=useMessage();
  const {prefs}=React.useContext(Display);
  const {width,height}=useWindowDimensions();
  const [side,setSide]=useState(false),[result,setResult]=useState({rows:[],more:false}),[state,setState]=useState('loading'),[refresh,bump]=useState(0);
  const lastFocus=useRef(view.focus||0),displayed=useRef(null);
  const gridWidth=width-100*s,gap=16*s,count=cols*2;
  const key=JSON.stringify([view.kind,view.term,view.id,view.page,cols,scope]);
  useEffect(()=>{
    let live=true;const c=new AbortController();const hit=cache.current;
    if(hit?.key===key && !refresh){setResult(hit.result);setState('ok');return;}
    const listKey=JSON.stringify([view.kind,view.term,view.id,cols,scope]);
    setState(displayed.current===listKey?'paging':'loading');
    listVideos(view,view.page,count,view.cursors?.[view.page-1],c.signal,scope).then(r=>{
      if(!live)return;displayed.current=listKey;setResult(r);cache.current={key,result:r};setState('ok');
    }).catch(e=>{if(live)setState(e.message);});
    return ()=>{live=false;c.abort();};
  },[key,refresh]);
  useEffect(()=>{
    const b=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(side){setSide(false);return true;}
      if(view.parent){setView(view.parent);return true;}
      if(view.page>1){move(-1);return true;}
      setSide(true);return true;
    });return ()=>b.remove();
  },[view,side,result]);
  function select(next,parent){
    setSide(false);lastFocus.current=0;setView({...next,page:1,cursors:[null],focus:0,parent});
  }
  function move(delta){
    const cursors=(view.cursors||[null]).slice();
    if(delta>0)cursors[view.page]=result.next||null;
    lastFocus.current=0;setView({...view,page:view.page+delta,cursors,focus:0});
  }
  function choose(v,i){
    const current={...view,focus:i};setView(current);
    if(v.target)select(v.target,current);else play(v);
  }
  const nav=(label,fn,i,literal=false)=> <Button literal={literal} key={label} preferred={i===0} scale={s*.85} onPress={fn}>{label}</Button>;
  return <View style={{flex:1,backgroundColor:C.bg,paddingHorizontal:50*s,paddingTop:26*s}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
      <Text style={{color:C.pink,fontSize:37*s,fontWeight:'900'}}>BiliTV</Text>
      <View style={{flexDirection:'row'}}>{[['栏目',()=>setSide(!side)],['搜索',()=>open('search')],['投屏',()=>open('cast')],[account()?.name||'我的',()=>open('login')],['设置',()=>open('settings')]].map(([t,f],i)=>nav(t,f,undefined,i===3&&Boolean(account()?.name)))}</View>
    </View>
    {side?<ScrollView style={{marginTop:28*s}}><Text style={{color:C.muted,fontSize:24*s}}>浏览栏目</Text><View style={{marginTop:18*s,flexDirection:'row',flexWrap:'wrap',gap:15*s}}>{channels.map(([kind,title],i)=>nav(title,()=>select({kind,title},null),i))}{nav('返回视频列表',()=>setSide(false))}{nav('退出应用',()=>BackHandler.exitApp())}</View></ScrollView>:
    <><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginVertical:14*s}}>
      <Text literal={['search','folder','season','up'].includes(view.kind)} numberOfLines={1} style={{flex:1,color:C.text,fontSize:42*s,fontWeight:'700'}}>{view.title}</Text>
      <Text style={{fontSize:21*s,color:C.muted,marginRight:14*s}}>{t('第 {n} 页').replace('{n}',view.page)}</Text>
      {view.page>1&&nav('上一页',()=>move(-1))}{result.more&&state==='ok'&&nav('下一页',()=>move(1))}
    </View>
    {!['ok','paging'].includes(state)||!result.rows.length?<View style={{flex:1,alignItems:'center',justifyContent:'center',gap:18*s}}>
      <Text style={{fontSize:29*s,color:C.muted}}>{state==='loading'?'正在载入…':state==='ok'?'这里还没有内容':statusMessage(state,prefs.lang)}</Text>
      {state!=='loading'&&nav('重新载入',()=>bump(n=>n+1),0)}{state!=='loading'&&nav('换个栏目',()=>setSide(true))}
    </View>:<ScrollView><View style={{flexDirection:'row',flexWrap:'wrap',gap}}>
      {result.rows.map((v,i)=><Poster key={[v.id||v.aid||v.roomId||v.target?.id||v.title,i].join('-')} item={v} scale={s} width={(gridWidth-gap*(cols-1))/cols} height={Math.min((height-322*s)/2,(gridWidth/cols)*.55)} preferred={i===Math.min(view.focus||0,result.rows.length-1)} focus={()=>{lastFocus.current=i;}} open={()=>{if(state!=='paging')choose(v,i);}} menu={()=>{if(state==='paging')return;if(v.target){choose(v,i);return;}setView({...view,focus:i});openMenu(v);}}/>)}
    </View></ScrollView>}</>}
  </View>;
}
