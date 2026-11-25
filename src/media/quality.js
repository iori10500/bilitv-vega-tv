// Keep the playing stream independent of the user's preferred quality.
const names={6:'240P',16:'360P',32:'480P',64:'720P',74:'720P60',80:'1080P',112:'1080P+',116:'1080P60',120:'4K',125:'HDR',126:'杜比视界',127:'8K'};
function pixels(width,height){
  return Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0?width+' × '+height:'';
}
function displaySize(size){
  const standard={'426 × 240':'240P','640 × 360':'360P','854 × 480':'480P','1280 × 720':'720P','1920 × 1080':'1080P','2560 × 1440':'1440P','3840 × 2160':'4K'};
  return standard[size]?standard[size]+' · '+size:size;
}
function variantChoices(tracks){
  const active=tracks.find(t=>t.active),choices=new Map();
  for(const track of tracks){
    const size=pixels(track.width,track.height);
    if(!size || (active && (track.language!==active.language || track.audioRoles?.join()!==active.audioRoles?.join())))continue;
    const rate=Number(track.frameRate)||0;
    const key=size+(rate?' · '+Math.round(rate*100)/100+' fps':'');
    const prev=choices.get(key);
    if(!prev || track.active || (!prev.active && (track.bandwidth||0)>(prev.bandwidth||0)))choices.set(key,track);
  }
  return [...choices].map(([label,track])=>({key:label,label,track})).sort((a,b)=>b.track.height-a.track.height||b.track.width-a.track.width||(b.track.frameRate||0)-(a.track.frameRate||0));
}
function namedQuality(q,support=[]){
  return support.find(f=>Number(f.quality)===Number(q))?.new_description || names[q] || '';
}
function biliMedia(url){
  const match=/^https?:\/\/(?:[a-z0-9-]+\.)*(?:bilivideo\.(?:com|cn)|szbdyd\.com|bilibili\.com)(?::\d+)?(\/[^?#]*)/i.exec(url||'');
  if(!match)return null;
  return {cid:match[1].match(/\/upgcxcode\/\d+\/\d+\/(\d+)\//i)?.[1]||''};
}
function canFindCastQuality(item,variants){
  return Boolean(item.castKey && item.directUrl && !(variants?.choices.length>1));
}
function normalizedTitle(value){
  return String(value||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
}
function matchingPage(pages,videoTitle,itemTitle,seconds,cid){
  if(cid)return pages.find(p=>String(p.cid)===cid);
  const target=normalizedTitle(itemTitle);
  if(!target||itemTitle==='手机投屏'||!(seconds>2))return;
  const matches=pages.filter(p=>(normalizedTitle(videoTitle)===target || normalizedTitle(p.part)===target) && Math.abs(p.duration-seconds)<=2);
  return matches.length===1?matches[0]:undefined;
}
function durationSeconds(clock){
  const fields=String(clock||'').split(':');
  return fields.every(f=>/^\d+$/.test(f))?fields.reduce((n,f)=>n*60+Number(f),0):0;
}
module.exports={pixels,displaySize,variantChoices,namedQuality,biliMedia,durationSeconds,matchingPage,normalizedTitle,canFindCastQuality};
