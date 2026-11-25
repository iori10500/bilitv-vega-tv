import Store from '@amazon-devices/react-native-async-storage__async-storage';
const pending=new Map();
export async function readSetting(key,fallback){
  const raw=await Store.getItem('bilitv.'+key);
  return raw===null?fallback:JSON.parse(raw);
}
export function saveSetting(key,value){return Store.setItem('bilitv.'+key,JSON.stringify(value));}
export function updateList(key,change){
  const next=(pending.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>saveSetting(key,change(await readSetting(key,[]))));
  pending.set(key,next);
  const clear=()=>{if(pending.get(key)===next)pending.delete(key);};next.then(clear,clear);
  return next;
}
export function videoKey(v){return [v.epid||v.id||v.aid,v.cid||0].join(':');}
export function saveProgress(item,at,duration,finished=false,scope='guest'){
  if(!item?.id || item.roomId || !Number.isFinite(at) || at<2)return Promise.resolve();
  const {id,cid,aid,epid,title,image,mid,author}=item;
  const entry={id,cid,aid,epid,title,image,mid,author,startAt:finished?0:Math.floor(at),finished,updated:Date.now()};
  return updateList('recent.'+scope,rows=>[entry,...rows.filter(v=>videoKey(v)!==videoKey(item))].slice(0,60));
}
