import {useEffect,useState} from 'react';
import {Buffer} from 'buffer';
import {Inflate} from 'pako';
import {account,data,signed,LIVE} from './api';

function packet(op,body=''){
  const payload=Buffer.from(body),b=Buffer.alloc(16+payload.length);
  b.writeUInt32BE(b.length,0);b.writeUInt16BE(16,4);b.writeUInt16BE(1,6);b.writeUInt32BE(op,8);b.writeUInt32BE(1,12);payload.copy(b,16);return b;
}
function packets(b,accept,depth=0){
  if(b.length>1024*1024||depth>1)throw Error('直播聊天数据过大');
  for(let i=0;i+16<=b.length;){
    const size=b.readUInt32BE(i),h=b.readUInt16BE(i+4),v=b.readUInt16BE(i+6),op=b.readUInt32BE(i+8);
    if(h<16||size<h||i+size>b.length)throw Error('直播聊天数据不完整');
    const body=b.slice(i+h,i+size);i+=size;
    if(op===5&&v===2){
      const inflater=new Inflate({chunkSize:16384}),chunks=[];let bytes=0;
      inflater.onData=chunk=>{bytes+=chunk.length;if(bytes>1024*1024)throw Error('直播聊天数据过大');chunks.push(Buffer.from(chunk));};
      inflater.push(body,true);if(inflater.err)throw Error('聊天数据解压失败');packets(Buffer.concat(chunks,bytes),accept,depth+1);
    }else if((op===5&&v===0)||op===8)accept(op,JSON.parse(body.toString('utf8')));
  }
}
export function useLiveChat(room,enabled){
  const [messages,setMessages]=useState([]),[state,setState]=useState('');
  useEffect(()=>{
    setMessages([]);setState('');if(!room||!enabled)return;
    let active=true,ws,heartbeat,retry,timer,flush,failures=0,id=0,batch=[];
    const c=new AbortController();
    function disconnect(){clearInterval(heartbeat);clearTimeout(timer);if(ws){ws.onopen=ws.onmessage=ws.onerror=ws.onclose=null;ws.close();ws=null;}}
    function lost(reason){if(!active)return;disconnect();setState(reason);if(failures<3)retry=setTimeout(connect,2000*++failures);}
    async function connect(){
      try{
        setState('正在连接直播聊天…');
        const info=await data('/room/v1/Room/room_init',{id:room},c.signal,LIVE);const real=Number(info.room_id);
        const config=await signed('/xlive/web-room/v1/index/getDanmuInfo',{id:real,type:0,web_location:444.8},c.signal,LIVE);
        if(!active)return;const hosts=(config.host_list||[]).filter(h=>/^[a-z0-9.-]+\.bilibili\.com$/i.test(h.host)&&Number(h.wss_port)>0);
        if(!hosts.length||!config.token)throw Error('没有可用的聊天线路');
        const host=hosts[failures%hosts.length];ws=new WebSocket('wss://'+host.host+':'+host.wss_port+'/sub');ws.binaryType='arraybuffer';
        const send=(op,body)=>{const b=packet(op,body);ws.send(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
        timer=setTimeout(()=>lost('聊天连接超时'),10000);
        ws.onopen=()=>send(7,JSON.stringify({uid:Number(account()?.mid||0),roomid:real,protover:2,platform:'web',type:2,key:config.token}));
        ws.onmessage=e=>{try{packets(Buffer.from(e.data),(op,msg)=>{
          if(op===8){if(msg.code!==0)throw Error('聊天室未授权');clearTimeout(timer);setState('聊天已连接');heartbeat=setInterval(()=>{if(ws?.readyState===1)send(2,'');},30000);return;}
          if(msg.cmd?.split(':')[0]==='DANMU_MSG'&&typeof msg.info?.[1]==='string'){
            batch.push({id:++id,text:msg.info[1].slice(0,220),user:String(msg.info?.[2]?.[1]||'').slice(0,50),time:Date.now()});
            if(batch.length>15)batch.shift();if(!flush)flush=setTimeout(()=>{flush=null;if(active){const fresh=batch;batch=[];setMessages(old=>[...old,...fresh].slice(-30));}},400);
          }
        });}catch(e){lost(e.message);}};
        ws.onerror=()=>lost('直播聊天连接失败');ws.onclose=()=>lost('直播聊天已断开');
      }catch(e){if(active)lost(e.message);}
    }
    connect();return ()=>{active=false;c.abort();disconnect();clearTimeout(retry);clearTimeout(flush);};
  },[room,enabled]);return {messages,state};
}
