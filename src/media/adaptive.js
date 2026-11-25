import {Buffer} from 'buffer';
import {MediaSource} from '@amazon-devices/react-native-w3cmedia';
import {mediaHeaders} from '../../api';

const {variantChoices,pixels}=require('./quality');

let shaka;
function engine(){
  if(shaka)return shaka;
  for(const p of [require('./polyfills/DocumentPolyfill'),require('./polyfills/ElementPolyfill'),require('./polyfills/TextDecoderPolyfill'),require('./polyfills/W3CMediaPolyfill'),require('./polyfills/MiscPolyfill')])p.default.install();
  const mod=require('./shaka');shaka=mod.default||mod;
  shaka.polyfill.installAll();
  return shaka;
}
const xml=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
export function representations(dash){
  const supported=r=>{
    if(!r?.codecs || !(r.baseUrl||r.base_url) || /^(dvh|dva)/i.test(r.codecs) || Number(r.width)>4096 || Number(r.height)>2160)return false;
    const mime=r.mimeType||r.mime_type;
    try{return !!MediaSource.isTypeSupported(mime+'; codecs="'+r.codecs+'"');}catch{return false;}
  };
  return {video:dash.video.filter(supported).sort((a,b)=>b.id-a.id||b.bandwidth-a.bandwidth),
    audio:[...[dash.dolby?.audio||[]].flat(),...[dash.flac?.audio||[]].flat(),...(dash.audio||[]).slice().sort((a,b)=>b.bandwidth-a.bandwidth)].filter(supported)};
}
function adaptation(kind,rep){
  const base=rep.SegmentBase||rep.segment_base||{};
  const init=base.Initialization||base.initialization,idx=base.indexRange||base.index_range;
  if(!/^\d+-\d+$/.test(init)||!/^\d+-\d+$/.test(idx))throw Error('音视频分段索引无效');
  const urls=[rep.baseUrl||rep.base_url,...(rep.backupUrl||rep.backup_url||[])].filter(Boolean);
  const size=kind==='video'?' width="'+Number(rep.width)+'" height="'+Number(rep.height)+'"':'';
  return '<AdaptationSet contentType="'+kind+'" mimeType="'+kind+'/mp4"><Representation id="'+kind+rep.id+'" codecs="'+xml(rep.codecs)+'" bandwidth="'+Number(rep.bandwidth)+'"'+size+'>'+urls.map(u=>'<BaseURL>'+xml(u.replace(/^http:/,'https:'))+'</BaseURL>').join('')+'<SegmentBase indexRange="'+idx+'"><Initialization range="'+init+'"/></SegmentBase></Representation></AdaptationSet>';
}
export function manifest(dash,video,audio){
  const duration=Number(dash.duration);
  if(!Number.isFinite(duration)||duration<=0)throw Error('视频时长无效');
  return '<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011" mediaPresentationDuration="PT'+duration+'S" minBufferTime="PT2S"><Period>'+adaptation('video',video)+(audio?adaptation('audio',audio):'')+'</Period></MPD>';
}
export async function attachAdaptive(media,source,qn,start,register,onFailure,preferAAC=false,onVariants){
  global.gmedia=media;
  const api=engine(),player=new api.Player();
  register(player);
  await player.attach(media);
  player.configure({abr:{enabled:!!source.manifest},streaming:{bufferingGoal:15,bufferBehind:5,rebufferingGoal:2,segmentPrefetchLimit:0},manifest:{retryParameters:{maxAttempts:2}},});
  player.getNetworkingEngine().registerRequestFilter((type,req)=>{
    if([api.net.NetworkingEngine.RequestType.SEGMENT,api.net.NetworkingEngine.RequestType.MANIFEST].includes(type))Object.assign(req.headers,mediaHeaders);
  });
  let loaded=false;
  player.addEventListener('error',e=>{if(loaded)onFailure(e.detail?.code);});
  let uri=source.live?.url||source.manifest?.url,type=source.manifest?.format==='dash'?'application/dash+xml':'application/x-mpegurl',video,audio,options=[];
  if(source.dash){
    const reps=representations(source.dash);
    options=Array.from(new Set(reps.video.map(v=>v.id)));
    video=reps.video.find(v=>qn && v.id<=qn)||reps.video[0];audio=preferAAC?(reps.audio.find(a=>/^mp4a/i.test(a.codecs))||reps.audio[0]):reps.audio[0];
    if(!video||(!audio&&source.dash.audio?.length))throw Error('本机无兼容的音视频格式');
    uri='data:application/dash+xml;base64,'+Buffer.from(manifest(source.dash,video,audio)).toString('base64');type='application/dash+xml';
  }
  await player.load(uri,start||null,type);
  loaded=true;
  if(source.manifest){
    let selected='auto';
    const report=()=>{
      const tracks=player.getVariantTracks();
      const active=tracks.find(t=>t.active);
      const choices=variantChoices(tracks);
      onVariants?.({choices:choices.map(({key,label})=>({key,label})),selected,size:pixels(active?.width,active?.height)});
    };
    for(const event of ['adaptation','variantchanged','trackschanged'])player.addEventListener(event,report);
    report();
    function select(key){
      const choice=key==='auto'?null:variantChoices(player.getVariantTracks()).find(c=>c.key===key);
      if(key!=='auto'&&!choice)throw Error('可选画质已更新，请重新选择');
      player.configure({abr:{enabled:!choice}});
      if(choice)player.selectVariantTrack(choice.track,true);
      selected=key;report();
    }
    return {player,options,select};
  }
  return {video,audio,options,player};
}
