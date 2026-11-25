import {account,card,catalog,data,signed,LIVE} from './api';
import {recommendationFeedbackContext} from './upstream/recommendationFeedback';
import {readSetting} from './preferences';
export const channels=[['recommend','推荐'],['popular','热门'],['ranking','排行榜'],['recent','继续观看'],['following','关注动态'],['favorites','收藏夹'],['later','稍后再看'],['history','观看历史'],['live','直播'],['regions','分区']];
const regions=[[4,'游戏'],[1,'动画'],[3,'音乐'],[36,'知识'],[5,'娱乐'],[119,'鬼畜']];
function folder(title,target,image){return {title,target,image:image?.replace(/^http:/,'https:')};}
function archive(v){return card({...v,bvid:v.bvid||v.bv_id,pic:v.pic||v.cover||v.thumb||'',owner:v.owner||v.upper||{name:v.author||''}});}
function localPage(rows,page,count){const start=(page-1)*count;return {rows:rows.slice(start,start+count),more:rows.length>start+count};}
function pageOf(list,count,more){return {rows:(list||[]).map(archive).filter(v=>v.id),more:more??list?.length===count};}
export async function listVideos(view,page,count,cursor,signal,scope){
  const {kind,term,id}=view;
  const user=account();
  if(['history','following','later','favorites'].includes(kind)&&!user)throw Error('登录后即可查看这个栏目');
  switch(kind){
    case 'search':{
      const d=await signed('/x/web-interface/search/type',{keyword:term,search_type:'video',page,page_size:count},signal);
      return pageOf(d.result,count,page<d.numPages);
    }
    case 'popular':{
      const d=await data('/x/web-interface/popular',{pn:page,ps:count},signal);return pageOf(d.list,count,!d.no_more);
    }
    case 'recommend':{
      const d=await signed('/x/web-interface/wbi/index/top/feed/rcmd',{fresh_idx:page,fresh_idx_1h:page,fresh_type:page===1?3:4,ps:count},signal);
      return {rows:(d.item||[]).filter(v=>v.bvid).slice(0,count).map(v=>({...archive(v),feedback:recommendationFeedbackContext(v)})),more:Boolean(d.item?.length)};
    }
    case 'ranking':return localPage((await signed('/x/web-interface/ranking/v2',{rid:0,type:'all'},signal)).list.map(archive),page,count);
    case 'recent':return localPage(await readSetting('recent.'+scope,[]),page,count);
    case 'regions':return {rows:regions.map(([id,title])=>folder(title,{kind:'region',id,title})),more:false};
    case 'region':return pageOf((await data('/x/web-interface/newlist',{rid:id,pn:page,ps:count,type:0},signal)).archives,count);
    case 'up':{
      const d=await signed('/x/space/wbi/arc/search',{mid:id,pn:page,ps:count,order:'pubdate',platform:'web'},signal);return pageOf(d.list?.vlist,count,page*count<d.page?.count);
    }
    case 'following':{
      const d=await data('/x/polymer/web-dynamic/v1/feed/all',{type:'video',page,offset:cursor||'',timezone_offset:-480},signal);
      const rows=(d.items||[]).map(i=>{const a=i.modules?.module_dynamic?.major?.archive;if(!a)return null;return archive({...a,author:i.modules?.module_author?.name,duration:a.duration_text});}).filter(Boolean);
      return {rows,more:!!d.has_more,next:d.offset};
    }
    case 'later':return localPage(((await data('/x/v2/history/toview',{},signal)).list||[]).map(archive),page,count);
    case 'history':{
      const d=await signed('/x/web-interface/history/cursor',{ps:count,max:cursor?.max||0,view_at:cursor?.view_at||0,type:cursor?.business||''},signal);
      return {rows:(d.list||[]).filter(v=>v.history?.bvid||v.history?.epid).map(v=>({...archive({...v,bvid:v.history.bvid,author:v.author_name}),cid:v.history.cid,epid:v.history.epid||undefined,startAt:Math.max(0,v.progress)})),next:d.cursor,more:!!d.list?.length&&!!d.cursor?.view_at};
    }
    case 'favorites':{
      const mine=(await data('/x/v3/fav/folder/created/list-all',{up_mid:user.mid},signal))?.list||[];
      return localPage([folder('订阅的收藏夹与合集',{kind:'subscribed',title:'订阅收藏'}),...mine.map(f=>folder(f.title,{kind:'folder',id:f.id,title:f.title},f.cover))],page,count);
    }
    case 'subscribed':{
      const d=await data('/x/v3/fav/folder/collected/list',{up_mid:user.mid,pn:page,ps:count,platform:'web'},signal);
      return {rows:(d.list||[]).map(f=>folder(f.title,{kind:f.type===21?'season':'folder',id:f.id,mid:f.mid||f.upper?.mid,title:f.title},f.cover)),more:!!d.has_more};
    }
    case 'season':return pageOf((await signed('/x/polymer/web-space/seasons_archives_list',{season_id:id,mid:view.mid,page_num:page,page_size:count},signal)).archives,count);
    case 'folder':{
      const d=await data('/x/v3/fav/resource/list',{media_id:id,pn:page,ps:count,platform:'web'},signal);return pageOf(d.medias,count,d.has_more);
    }
    case 'related':return localPage((await data('/x/web-interface/archive/related',{bvid:id},signal)).map(archive),page,count);
    case 'live':{
      const d=await data('/xlive/web-interface/v1/webMain/getMoreRecList',{platform:'web',page,page_size:count},signal,LIVE);
      const list=d.list||d.recommend_room_list||d.room_list||[];return {rows:list.map(v=>({roomId:v.roomid||v.room_id,title:v.title,image:(v.cover||v.user_cover||'').replace(/^http:/,'https:'),author:v.uname})).filter(v=>v.roomId),more:list.length>=count};
    }
    default:throw Error('未知栏目');
  }
}
export async function searchWords(term,signal){
  if(!term){const d=await data('/x/web-interface/search/square',{platform:'web',limit:6},signal);return (d.trending?.list||[]).map(x=>x.keyword);}
  const d=await data('/main/suggest',{func:'suggest',suggest_type:'accurate',sub_type:'tag',main_ver:'v1',term},signal,'https://s.search.bilibili.com');
  return (d?.tag||[]).slice(0,6).map(x=>x.value);
}
