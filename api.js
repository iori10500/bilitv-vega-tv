import CookieManager from '@amazon-devices/react-native-cookies__cookies';
import Storage from '@amazon-devices/react-native-async-storage__async-storage';
import {formatOf} from './cast/metadata';
import {selectLivePlayback} from './upstream/liveStream';
import {getWbiKeys, signWbi} from './upstream/wbi';

// BiliTV v2.6.1 API and formatting adaptations. See upstream/LICENSE.
const API = 'https://api.bilibili.com';
const PASSPORT = 'https://passport.bilibili.com';
const SESSION = 'bili.session.v1';
export const mediaHeaders = {'User-Agent': 'BiliTV/2.6.1 (Fire TV; Vega)', Referer: 'https://www.bilibili.com/'};
// The Vega HTTP client has a persistent, app-private cookie jar. HttpOnly
// credentials stay there. Only older builds stored an explicit Cookie header.
let legacyCookie = '';
let signedIn = false;
let profile=null;
export function account(){return profile;}
let restoring = null;

export function hasSession() { return signedIn; }

async function checkLogin(signal, explicitCookie = '') {
  const nav = await request(API, '/x/web-interface/nav', signal, explicitCookie);
  if(nav.code===-101){profile=null;return false;}
  const info=result(nav);profile=info?.isLogin?{mid:info.mid,name:info.uname,vip:info.vipStatus===1}:null;
  return Boolean(profile);
}

export async function confirmSession(signal) {
  // Read back the login through the same authenticated API used by the app.
  const nativeLogin = await checkLogin(signal);
  if (nativeLogin && legacyCookie) {
    await Storage.removeItem(SESSION);
    legacyCookie = '';
  }
  const active = nativeLogin || (Boolean(legacyCookie) && await checkLogin(signal, legacyCookie));
  if (signal?.aborted) throw Error('已取消');
  signedIn = active;
  return active;
}

export function restoreSession() {
  if (!restoring) {
    restoring = (async () => {
      legacyCookie = await Storage.getItem(SESSION) || '';
      return confirmSession();
    })().finally(() => { restoring = null; });
  }
  return restoring;
}

export async function logout() {
  await CookieManager.clearAll();
  await Storage.removeItem(SESSION);
  legacyCookie = '';
  if (await confirmSession()) throw Error('电视上仍有登录状态，请重试退出');
}
function query(params) { return Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'); }
async function request(host, path, signal, explicitCookie = legacyCookie, body) {
  const headers = {...mediaHeaders};
  if (explicitCookie && host === API) headers.Cookie = explicitCookie;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort',abort);
  const timer = setTimeout(abort,18000);
  try {
    if(body)headers['Content-Type']='application/x-www-form-urlencoded';
    const response = await fetch(host+path,{method:body?'POST':'GET',body,headers,signal:controller.signal,credentials:'include'});
    if (!response.ok) throw Error('哔哩哔哩返回 HTTP '+response.status);
    try { return await response.json(); } catch { throw Error('哔哩哔哩没有返回有效数据'); }
  } catch (e) {
    if (controller.signal.aborted) throw Error('连接超时，请检查电视网络后重试');
    throw e;
  } finally {
    clearTimeout(timer);signal?.removeEventListener('abort',abort);
  }
}
function result(j) {
  if (j.code !== 0) throw Error('哔哩哔哩返回 '+j.code+(j.message && String(j.code)!==j.message ? ' · '+j.message : ''));
  return j.data ?? j.result;
}
export async function signed(path, params, signal, host=API) {
  const keys = await getWbiKeys(keyPath=>request(API,keyPath,signal));
  return result(await request(host,path+'?'+signWbi(params,keys.imgKey,keys.subKey),signal));
}
export function clock(s) {
  if (!Number.isFinite(s)) return '';
  s=Math.max(0,Math.floor(s));
  const h=Math.floor(s/3600),m=Math.floor(s%3600/60),sec=String(s%60).padStart(2,'0');
  return h ? h+':'+String(m).padStart(2,'0')+':'+sec : m+':'+sec;
}
export function card(v) {
  const title = String(v.title || '').replace(/<\/?em\b[^>]*>/gi,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  const pic = (v.pic || '').replace(/^\/\//,'https://').replace(/^http:/,'https:');
  const count=v.stat?.view ?? v.play;
  return {id:v.bvid,aid:v.aid||v.id,mid:v.owner?.mid||v.mid,cid:v.cid,title:title.normalize('NFKC'),image:pic,author:v.owner?.name || v.author || '',duration:typeof v.duration==='string' ? v.duration : clock(v.duration),views:count>=10000 ? (count/10000).toFixed(1)+'万' : String(count??'')};
}
export const pageSize=6;
export async function catalog(term, page, signal) {
  const path=term?'/x/web-interface/search/type':'/x/web-interface/popular';
  const args=term?{search_type:'video',keyword:term,page,page_size:pageSize,order:'',duration:0,tids:0}:{pn:page,ps:pageSize};
  const data=await signed(path,args,signal);
  const rows=(term?data.result:data.list) || [];
  return {items:rows.filter(v=>v.bvid).map(card),more:term?page<data.numPages:!data.no_more && rows.length===pageSize};
}
export async function lookup(id,signal) { return card(result(await request(API,'/x/web-interface/view?bvid='+encodeURIComponent(id),signal))); }
export async function data(path,params={},signal,host=API) {
  return result(await request(host,path+'?'+query(params),signal));
}
export async function writeAction(path,params,signal,sign=false){
  if(!signedIn)throw Error('请先登录');
  const jar=await CookieManager.get(API);
  const csrf=jar.bili_jct?.value || legacyCookie.match(/(?:^|;\s*)bili_jct=([^;]+)/)?.[1];
  if(!csrf)throw Error('当前登录缺少操作凭据，请在账号页重新核验');
  if(sign){
    const keys=await getWbiKeys(keyPath=>request(API,keyPath,signal));
    path+='?'+signWbi({},keys.imgKey,keys.subKey);
  }
  return result(await request(API,path,signal,legacyCookie,query({...params,csrf})));
}
export async function videoDetails(item,signal){
  if(item.roomId || item.directUrl)return item;
  if(item.epid || item.seasonId){
    const season=await data('/pgc/view/web/season',item.epid?{ep_id:item.epid}:{season_id:item.seasonId},signal);
    const eps=(season.episodes||[]).map(e=>({epid:e.id,id:e.bvid,aid:e.aid,cid:e.cid,title:[e.show_title||e.title,e.long_title].filter(Boolean).join(' · '),image:e.cover}));
    const ep=eps.find(e=>e.epid===item.epid)||eps[0];if(!ep)throw Error('暂无可播放的剧集');
    return {...item,...ep,episodes:eps};
  }
  const v=await data('/x/web-interface/view',item.id?{bvid:item.id}:{aid:item.aid},signal);
  const pages=(v.pages||[]).map(p=>({...card(v),cid:p.cid,title:p.part,page:p.page}));
  const episodes=v.ugc_season?.sections?.flatMap(sec=>(sec.episodes||[]).map(e=>({id:e.bvid,aid:e.aid,cid:e.cid||e.page?.cid,title:e.title,image:e.arc?.pic})))||[];
  return {...item,...card(v),cid:item.cid||pages.find(p=>p.page===item.page)?.cid||v.cid,desc:v.desc,episodes:pages.length>1?pages:episodes};
}
// A phone may send only one CDN file. Offer other qualities only for a
// verifiable part of the same Bilibili video, using the TV account's streams.
export async function castQualitySource(item,seconds,signal,known=[],bvid='',search=true){
  const {biliMedia,matchingPage,normalizedTitle}=require('./src/media/quality');
  // A LAN relay may have no catalog identifiers. Send only the title in a
  // catalog search. The signed media URL stays with the original player.
  const cid=biliMedia(item.directUrl)?.cid;
  const title=item.title==='手机投屏'?'':normalizedTitle(item.title);
  async function verify(id){
    const v=await data('/x/web-interface/view',{bvid:id},signal);
    const video=card(v),page=matchingPage(v.pages||[],video.title,item.title,seconds,cid);
    return page?{...video,cid:page.cid}:null;
  }
  if(bvid)return verify(bvid);
  const checked=new Set();
  async function match(rows){
    let found=null;
    for(const row of rows){
      if(!row.id || checked.has(row.id))continue;
      if(!(cid&&String(row.cid)===cid) && !(title&&normalizedTitle(row.title)===title))continue;
      checked.add(row.id);
      const candidate=await verify(row.id);
      if(!candidate)continue;
      if(cid)return candidate;
      if(found)return null;
      found=candidate;
    }
    return found;
  }
  const local=await match(known);
  if(local)return local;
  if(signedIn && (cid||title)){
    try{
      const history=await signed('/x/web-interface/history/cursor',{ps:30,max:0,view_at:0,type:'archive'},signal);
      const rows=(history.list||[]).map(v=>({id:v.history?.bvid,cid:v.history?.cid,title:v.title}));
      const recent=await match(rows);
      if(recent)return recent;
    }catch(e){
      if(signal.aborted||!search)throw e;
      console.info('BiliTV cast history lookup unavailable');
    }
  }
  if(!search||!title)return null;
  const results=await catalog(item.title.slice(0,80),1,signal);
  return match(results.items);
}
export const LIVE='https://api.live.bilibili.com';
export async function playback(item,signal,qn=0,compat=false,avoided=[]){
  if(item.directUrl){
    let format=item.format||formatOf(item.directUrl);
    if(!format){
      const probe=new AbortController();
      const abort=()=>probe.abort();signal?.addEventListener('abort',abort);
      const timer=setTimeout(abort,3500);
      try{
        const response=await fetch(item.directUrl,{method:'HEAD',credentials:'omit',headers:mediaHeaders,signal:probe.signal});
        format=formatOf(response.url,response.headers.get('content-type')||'');
        console.info('BiliCast flow probe '+response.status+' '+(format||'unknown'));
      }catch{console.info('BiliCast flow probe unavailable');}
      finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    }
    if(signal?.aborted)throw Error('已退出投屏');
    if(format==='hls'||format==='dash')return {manifest:{url:item.directUrl,format}};
    if(format==='fragment')throw Error('手机只发送了一条音轨或视频分片。请在 BiliTV 搜索该视频播放。');
    return {parts:[{url:item.directUrl,seconds:0}]};
  }
  if(item.roomId){
    const res=await data('/xlive/web-room/v2/index/getRoomPlayInfo',{room_id:item.roomId,protocol:'0,1',format:'0,1,2',codec:'0,1,2',platform:'web',ptype:8,qn:qn||10000},signal,LIVE);
    return {live:selectLivePlayback({data:res},'fmp4',avoided)};
  }
  let media;
  if(item.epid){
    const res=await signed('/pgc/player/web/v2/playurl',{ep_id:item.epid,cid:item.cid,fnval:compat?0:4048,fnver:0,fourk:1,qn:qn||127},signal);
    media=res.video_info||res;
  }else if(compat){
    media=await data('/x/player/playurl',{cid:item.cid,bvid:item.id,platform:'html5',high_quality:1,qn:qn||80},signal);
  }else{
    media=await signed('/x/player/wbi/playurl',{cid:item.cid,bvid:item.id,fnval:4048,fnver:0,fourk:1,qn:qn||127},signal);
  }
  if(media.dash?.video?.length && !compat)return {dash:media.dash,support:media.support_formats||[]};
  if(!media.durl?.length)throw Error('此内容未返回当前账号可播放的音视频流');
  return {quality:media.quality,parts:media.durl.map(part=>({url:part.url.replace(/^http:/,'https:'),seconds:part.length/1000,backup:(part.backup_url||[]).map(u=>u.replace(/^http:/,'https:'))}))};
}
export async function streams(item,signal){
  const detail=await videoDetails(item,signal);
  const source=await playback(detail,signal,0,true);
  if(!source.parts)throw Error('当前播放器需要兼容视频流');
  return source.parts;
}
export async function issueQr(signal) {
  const data=result(await request(PASSPORT,'/x/passport-login/web/qrcode/generate',signal));
  if (!data.url || !data.qrcode_key) throw Error('未收到登录二维码');
  return data;
}
export async function pollQr(key,signal) {
  const d=result(await request(PASSPORT,'/x/passport-login/web/qrcode/poll?qrcode_key='+encodeURIComponent(key),signal));
  // The approved poll sets domain cookies on the HTTP response. The URL
  // in the JSON is optional and is not needed to establish a session.
  return d.code;
}
