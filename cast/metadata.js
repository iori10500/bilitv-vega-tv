const {Buffer}=require('buffer');
function ids(obj){
  if(!obj || typeof obj!=='object')return null;
  const bvid=/^BV[a-zA-Z0-9]{10}$/.test(obj.bvid)?obj.bvid:undefined;
  const number=x=>Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):undefined;
  const aid=number(obj.aid||obj.avid),cid=number(obj.cid),epid=number(obj.ep_id||obj.epId||obj.epid),roomId=number(obj.room_id||obj.roomId);
  if(!bvid&&!aid&&!epid&&!roomId)return null;
  return {type:'play',bvid,aid,cid,epid,roomId,seekTs:number(obj.seekTs||obj.seek_ts)||0};
}
function json(s){try{return JSON.parse(s);}catch{return null;}}
function unescape(s){try{return decodeURIComponent(s.replace(/\+/g,' '));}catch{return s;}}
function fromURI(uri){
  const input=String(uri||'').replace(/^<!\[CDATA\[|\]\]>$/g,'').trim();
  const fields={};
  for(const pair of input.slice(input.indexOf('?')+1).split(/[&#]/)){
    const i=pair.indexOf('=');if(i>0)fields[pair.slice(0,i).toLowerCase()]=unescape(pair.slice(i+1));
  }
  for(const field of ['nva_ext','nva_ext_','_nva_ext','_nva_ext_']){
    const ext=fields[field];if(!ext || ext.length>32768)continue;
    const obj=json(ext)||json(unescape(ext))||json(Buffer.from(ext,'base64').toString('utf8'));
    const item=ids(typeof obj?.content==='string'?json(obj.content):obj?.content)||ids(obj?.video)||ids(obj?.data)||ids(obj);
    if(item)return item;
  }
  const known=ids(fields);if(known)return known;
  const bv=input.match(/\/(BV[a-zA-Z0-9]{10})(?:[/?#]|$)/);
  return bv?{type:'play',bvid:bv[1]}:null;
}
function mediaUrl(uri,peer){
  const m=/^https?:\/\/([a-z0-9.-]+)(?::(\d{1,5}))?(\/[^\s]*)$/i.exec(uri||'');
  if(!m)return false;
  const host=m[1].toLowerCase();
  if(host==='localhost'||host.endsWith('.local')||host.endsWith('.internal')||!host.includes('.'))return false;
  if(/^[.\d]+$/.test(host)){
    const ip=host.split('.').map(Number);
    if(peer===host && ((ip[0]===192&&ip[1]===168)||ip[0]===10||(ip[0]===172&&ip[1]>=16&&ip[1]<=31)))return true;
    if(ip.length!==4 || ip.some(n=>n>255) || !ip[0]||[10,127].includes(ip[0])||ip[0]>=224||(ip[0]===192&&ip[1]===168)||(ip[0]===172&&ip[1]>=16&&ip[1]<=31)||(ip[0]===169&&ip[1]===254)||(ip[0]===100&&ip[1]>=64&&ip[1]<=127))return false;
  }
  return true;
}
function shape(uri,peer){
  const scheme=/^([a-z]{2,12}):/i.exec(uri||'')?.[1]||'none';
  return [scheme,/nva_ext/i.test(uri)?'ext':'no-ext',fromURI(uri)?'id':'no-id',mediaUrl(uri,peer)?'media':'no-media',(formatOf(uri)||'unknown'),(/^https?:\/\/(?:[^/?#]+\.)?(?:bilivideo\.(?:com|cn)|bilibili\.com|szbdyd\.com|mcdn\.bilivideo\.(?:com|cn))(?::|\/)/i.test(uri)?'bili-cdn':peer&&uri.includes('://'+peer+':')?'sender':'other')].join(' ');
}
function formatOf(uri,mime=''){
  const path=String(uri||'').split(/[?#]/)[0];
  if(/\.m3u8$/i.test(path)||/mpegurl/i.test(mime))return 'hls';
  if(/\.mpd$/i.test(path)||/dash\+xml/i.test(mime))return 'dash';
  if(/\.m4s$/i.test(path))return 'fragment';
  if(/\.flv$/i.test(path)||/flv/i.test(mime))return 'flv';
  if(/\.mp4$/i.test(path)||/video\/mp4/i.test(mime))return 'mp4';
  return '';
}
module.exports={fromURI,mediaUrl,shape,formatOf};
