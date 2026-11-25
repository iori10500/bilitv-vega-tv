// Vega's native URL player can stall before issuing a cleartext LAN request.
// Read the sender's file by ranges and feed its existing tracks to native MSE.
import {MediaSource} from '@amazon-devices/react-native-w3cmedia';
import {createFile} from 'mp4box';

const CHUNK=256*1024,MAX_WHOLE=8*1024*1024;
function range(url,start,rangeOnly=false){
  const xhr=new XMLHttpRequest();
  const promise=new Promise((resolve,reject)=>{
    xhr.open('GET',url);xhr.responseType='arraybuffer';xhr.timeout=12000;
    xhr.setRequestHeader('Range','bytes='+start+'-'+(start+CHUNK-1));
    xhr.onreadystatechange=()=>{
      if(xhr.readyState===2 && xhr.status===200){
        const size=Number(xhr.getResponseHeader('Content-Length'));
        if(rangeOnly||!size||size>MAX_WHOLE||start!==0)xhr.abort();
      }
    };
    xhr.onprogress=e=>{if(e.loaded>MAX_WHOLE)xhr.abort();};
    xhr.onload=()=>{
      if(xhr.status>=400){reject(Error('视频源返回 HTTP '+xhr.status));return;}
      const content=xhr.response,header=xhr.getResponseHeader('Content-Range')||'';
      const m=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(header);
      if(xhr.status===200&&start===0&&content?.byteLength>0&&content.byteLength<=MAX_WHOLE){resolve({content,size:content.byteLength});return;}
      if(xhr.status!==206||!m||Number(m[1])!==start||content?.byteLength!==Number(m[2])-start+1||content.byteLength>CHUNK){reject(Error('手机未返回可用的 MP4 字节范围'));return;}
      resolve({content,size:Number(m[3])});
    };
    xhr.onerror=xhr.ontimeout=()=>reject(Error('无法读取手机的视频'));
    xhr.onabort=()=>reject(Error('手机未提供分段读取'));xhr.send();
  });
  return {promise,cancel:()=>xhr.abort()};
}
// Some native URL sessions render frames but report videoWidth=0. Inspect
// only the file header, without opening a second media player or decoding.
export async function probeMp4Size(url,signal){
  const file=createFile(false);let video=null,next=0,request;
  file.onReady=info=>{video=info.videoTracks[0]?.video;};
  const cancel=()=>request?.cancel();signal.addEventListener('abort',cancel);
  try{
    for(let i=0;i<4&&!signal.aborted&&!video;i++){
      request=range(url,next,true);const {content,size}=await request.promise;
      content.fileStart=next;const offset=file.appendBuffer(content);
      if(!Number.isFinite(offset)||offset===next||offset>=size)break;
      next=offset;
    }
    return video;
  }finally{signal.removeEventListener('abort',cancel);file.stop();}
}
export function attachProgressive(media,url,register,onFailure){
  const ms=new MediaSource(),file=createFile(),tracks=new Map();
  let next=0,size=Infinity,eof=false,dead=false,request,timer,metadata=false,pumping=false;
  let resolve,reject;const ready=new Promise((ok,no)=>{resolve=ok;reject=no;});
  function error(e){if(dead)return;destroy();reject(e);onFailure('MP4');}
  function destroy(){dead=true;clearTimeout(timer);request?.cancel();file.stop();ms.removeEventListener('sourceopen',pump);media.removeEventListener('seeking',onSeek);}
  register({destroy});
  function push(track){
    if(dead||track.buffer.updating)return;
    if(track.queue.length){
      try{const bytes=track.queue.shift();track.buffer.appendBuffer(new Uint8Array(bytes));}catch(e){error(e);}return;
    }
    if(eof&&ms.readyState==='open'&&Array.from(tracks.values()).every(t=>!t.buffer.updating&&!t.queue.length)){
      try{ms.endOfStream();}catch(e){error(e);}
    }
  }
  function schedule(ms){clearTimeout(timer);if(!dead&&!eof)timer=setTimeout(pump,ms);}
  file.onError=e=>error(Error('MP4 文件无法解析'));
  file.onReady=info=>{
    try{
      const candidates=[info.videoTracks?.[0],info.audioTracks?.[0]].filter(Boolean);
      if(!info.videoTracks?.length)throw Error('手机提供的文件缺少视频轨');
      for(const t of candidates){
        const mime=(t.video?'video':'audio')+'/mp4; codecs="'+t.codec+'"';
        if(!MediaSource.isTypeSupported(mime))throw Error('本机不支持手机视频的编码');
        const buffer=ms.addSourceBuffer(mime),track={buffer,queue:[]};tracks.set(t.id,track);
        buffer.addEventListener('updateend',()=>{if(dead)return;push(track);schedule(0);});
        buffer.addEventListener('error',()=>error(Error('MP4 解码失败')));
        file.setSegmentOptions(t.id,track,{nbSamples:t.video?48:95,rapAlignement:false});
      }
      console.info('BiliTV cast tracks video '+info.videoTracks.length+' audio '+info.audioTracks.length);
      ms.duration=info.duration/info.timescale;
      for(const init of file.initializeSegmentation()){const track=tracks.get(init.id);track.queue.push(init.buffer);push(track);}
      file.start();metadata=true;resolve({duration:info.duration/info.timescale,video:info.videoTracks[0].video});
    }catch(e){error(e);}
  };
  file.onSegment=(id,track,bytes,sample)=>{if(dead)return;track.queue.push(bytes);file.releaseUsedSamples(id,sample);push(track);};
  function onSeek(){
    if(dead||!metadata)return;
    const target=media.currentTime;const tract=Array.from(tracks.values())[0];if(!tract||!Number.isFinite(target))return;
    const b=tract.buffer.buffered;
    for(let i=0;i<b.length;i++)if(b.start(i)<=target && b.end(i)>=target)return;
    if(tract.buffer.updating||pumping)return;
    next=file.seek(target,true).offset;eof=false;schedule(0);
  }
  async function pump(){
    if(dead||pumping||eof)return;
    for(const t of tracks.values()){
      const b=t.buffer.buffered;
      if(!t.buffer.updating&&b.length&&media.currentTime-b.start(0)>20){t.buffer.remove(b.start(0),media.currentTime-8);schedule(250);return;}
      if(t.queue.length>1||(b.length&&b.end(b.length-1)-media.currentTime>16)){schedule(300);return;}
    }
    pumping=true;
    try{
      request=range(url,next);const part=await request.promise;if(dead)return;
      size=part.size;part.content.fileStart=next;next=file.appendBuffer(part.content);
      if(!Number.isFinite(next))throw Error('找不到下一个视频分段');
      if(next>=size){file.flush();eof=true;if(!metadata)throw Error('无法读取视频索引');for(const t of tracks.values())push(t);}
    }catch(e){if(!dead)error(e);}finally{pumping=false;request=null;schedule(0);}
  }
  media.addEventListener('seeking',onSeek);ms.addEventListener('sourceopen',pump);media.srcObject=ms;
  return ready;
}
