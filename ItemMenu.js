import React,{useEffect,useRef,useState} from 'react';
import {Text,useMessage,statusMessage,Display} from './presentation';
import {ScrollView,View} from 'react-native';
import {Button,C} from './controls';
import {account,data,videoDetails,writeAction} from './api';

export default function ItemMenu({item,s,close,play,section}){
  const t=useMessage();
  const {prefs}=React.useContext(Display);
  const [v,setVideo]=useState(item),[relation,setRelation]=useState({}),[mode,setMode]=useState('main');
  const [rows,setRows]=useState([]),[root,setRoot]=useState(null),[page,setPage]=useState(1),[note,setNote]=useState('');
  const [confirm,setConfirm]=useState(null),lock=useRef(false),generation=useRef(0);
  useEffect(()=>{
    const c=new AbortController();let active=true;
    videoDetails(item,c.signal).then(async x=>{if(!active)return;setVideo(x);if(account()&&x.aid){const r=await data('/x/web-interface/archive/relation',{aid:x.aid},c.signal);if(active)setRelation(r);}}).catch(e=>{if(active)setNote(e.message);});
    return ()=>{active=false;generation.current++;c.abort();};
  },[item]);
  const label={fontSize:28*s,color:C.text},action=(title,fn,i,literal=false)=><Button literal={literal} key={title} preferred={i===0} scale={s} onPress={fn}>{title}</Button>;
  async function comments(thread=null,pn=1){
    const id=++generation.current;setMode('comments');setNote('正在载入评论…');setPage(pn);setRoot(thread);setRows([]);
    try{const r=await data(thread?'/x/v2/reply/reply':'/x/v2/reply',{type:1,oid:v.aid,pn,ps:10,...(thread?{root:thread}:{sort:1})});
      if(id===generation.current){setRows(r.replies||[]);setNote(r.replies?.length?'':'这里还没有评论');}
    }catch(e){if(id===generation.current)setNote(e.message);}
  }
  async function folders(){
    if(!account()){setNote('请先登录');return;}
    const id=++generation.current;setMode('folders');setNote('正在打开收藏夹…');setRows([]);
    try{const r=await data('/x/v3/fav/folder/created/list-all',{up_mid:account().mid,rid:v.aid,type:2});if(id===generation.current){setRows(r?.list||[]);setNote('选择收藏夹');}}
    catch(e){if(id===generation.current)setNote(e.message);}
  }
  async function write(path,form,verify){
    if(lock.current)return;if(!account()){setNote('请先登录');return;}lock.current=true;setConfirm(null);setNote('正在提交…');
    try{await writeAction(path,form);setNote('已提交，正在回读…');const r=await data('/x/web-interface/archive/relation',{aid:v.aid});setRelation(r);setNote(await verify(r)?'已确认保存':'已提交，尚未核验到变更');}
    catch(e){setNote('操作或回读失败：'+e.message);}finally{lock.current=false;}
  }
  function main(){generation.current++;setMode('main');setNote('');setConfirm(null);}
  function coin(n){const before=Number(relation.coin||0);setConfirm({text:t('投 {n} 枚硬币？投出后无法撤回。').replace('{n}',n),run:()=>write('/x/web-interface/coin/add',{aid:v.aid,multiply:n},r=>Number(r.coin)>=before+n)});}
  const list=[['播放',()=>play(v)],...(v.id?[['相关推荐',()=>section({kind:'related',id:v.id,title:'相关推荐'})]]:[]),...(v.mid?[['UP 主主页',()=>section({kind:'up',id:v.mid,title:v.author||'UP 主'})]]:[])];
  if(v.aid)list.push(['评论',()=>comments()],[relation.like?'取消点赞':'点赞',()=>write('/x/web-interface/archive/like',{aid:v.aid,like:relation.like?2:1},r=>Boolean(r.like)!==Boolean(relation.like))],['投 1 币',()=>coin(1)],['投 2 币',()=>coin(2)],['收藏夹',folders],['加入稍后再看',()=>write('/x/v2/history/toview/add',{aid:v.aid},async()=>((await data('/x/v2/history/toview')).list||[]).some(x=>x.aid===v.aid))],['一键三连',()=>setConfirm({text:'点赞、投币并收藏？最多消耗 2 枚硬币。',run:()=>write('/x/web-interface/archive/like/triple',{aid:v.aid},r=>r.like&&r.coin&&r.favorite)})]);
  if(item.feedback)list.push(['不感兴趣',async()=>{
    if(lock.current)return;lock.current=true;
    try{await writeAction('/x/web-interface/feedback/dislike',{app_id:100,platform:5,from_spmid:'',spmid:'333.1007.0.0',feedback_page:1,...item.feedback,reason_id:1},undefined,true);setNote('哔哩哔哩已收到推荐反馈');}
    catch(e){setNote(e.message);}finally{lock.current=false;}
  }]);
  if(v.mid)list.push([relation.attention?'取消关注':'关注 UP 主',()=>write('/x/relation/modify',{fid:v.mid,act:relation.attention?2:1,re_src:11},r=>Boolean(r.attention)!==Boolean(relation.attention))]);
  return <ScrollView style={{flex:1,backgroundColor:C.bg}} contentContainerStyle={{padding:60*s,gap:18*s}}>
    <Text literal numberOfLines={2} style={{...label,fontSize:42*s,fontWeight:'700'}}>{v.title}</Text>
    {mode==='main'&&!confirm&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:12*s}}>{list.map(([t,f],i)=>action(t,f,i))}{action('返回',close)}</View>}
    {confirm&&<><Text style={label}>{confirm.text}</Text><View style={{flexDirection:'row'}}>{action('取消',()=>setConfirm(null),0)}{action('确认',confirm.run)}</View></>}
    {mode==='comments'&&<><View style={{flexDirection:'row'}}>{action('返回',root?()=>comments():main,0)}{page>1&&action('上一页',()=>comments(root,page-1))}{rows.length===10&&action('下一页',()=>comments(root,page+1))}</View>{rows.map(r=><View key={r.rpid_str||r.rpid}><Text literal style={label}>{r.member?.uname}　{r.content?.message}</Text>{!root&&r.rcount>0&&action(t('查看 {n} 条回复').replace('{n}',r.rcount),()=>comments(r.rpid_str||r.rpid))}</View>)}</>}
    {mode==='folders'&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:10*s}}>{action('返回',main,0)}{rows.map(f=>action((f.fav_state?'✓ ':'')+f.title,()=>{setMode('main');write('/x/v3/fav/resource/deal',{rid:v.aid,type:2,[f.fav_state?'del_media_ids':'add_media_ids']:f.id},async()=>{const x=await data('/x/v3/fav/folder/created/list-all',{up_mid:account().mid,rid:v.aid,type:2});return Boolean(x.list.find(folder=>folder.id===f.id)?.fav_state)!==Boolean(f.fav_state);});},undefined,true))}</View>}
    {!!note&&<Text style={{...label,color:C.muted}}>{statusMessage(note,prefs.lang)}</Text>}
  </ScrollView>;
}
