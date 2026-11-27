import React,{useEffect,useMemo,useState} from 'react';
import {Text,useMessage,statusMessage,Display} from './presentation';
import {View} from 'react-native';
import QR from 'qrcode-generator';
import {issueQr,pollQr,hasSession,restoreSession,confirmSession,logout} from './api';
import {Button,C} from './controls';

function QRCode({value,size}) {
  const t=useMessage();
  const {rects,n}=useMemo(()=>{
    const q=QR(0,'M');q.addData(value);q.make();const n=q.getModuleCount(),rects=[];
    for(let y=0;y<n;y++)for(let x=0;x<n;){if(!q.isDark(y,x)){x++;continue;}const a=x++;while(x<n&&q.isDark(y,x))x++;rects.push([a,y,x-a]);}
    return {rects,n};
  },[value]);
  const step=Math.max(1,Math.floor(size/(n+8)));
  return <View accessible accessibilityLabel={t('哔哩哔哩登录二维码')} style={{width:(n+8)*step,height:(n+8)*step,backgroundColor:'white'}}>
    {rects.map(([x,y,w])=><View key={y+'-'+x} style={{position:'absolute',left:(x+4)*step,top:(y+4)*step,width:w*step,height:step,backgroundColor:'#080a0d'}}/>)}
  </View>;
}
export default function Login({s,close,onAuth}) {
  const {prefs}=React.useContext(Display);
  const [attempt,next]=useState(0),[qr,setQR]=useState(''),[note,setNote]=useState('正在核验登录状态…');
  const [failed,setFailed]=useState(false),[signed,setSigned]=useState(hasSession),[verifying,setVerifying]=useState(false);
  useEffect(()=>{
    if(signed)return;
    let live=true,timer;const controller=new AbortController();
    setQR('');setFailed(false);setNote('正在核验登录状态…');
    function success() {
      setQR('');setNote('');setSigned(true);onAuth(true);
      console.info('BiliTV2 account verified');
    }
    function showError(error) {
      if(live){setQR('');setFailed(true);setNote(error.message);}
    }
    async function start() {
      if(await restoreSession()) {if(live)success();return;}
      if(!live)return;
      setVerifying(false);setNote('正在申请二维码…');
      const data=await issueQr(controller.signal);if(!live)return;
      setQR(data.url);setNote('打开手机哔哩哔哩，扫一扫');console.info('BiliTV2 QR ready');
      async function poll(){
        const code=await pollQr(data.qrcode_key,controller.signal);if(!live)return;
        if(code===0){
          setQR('');setVerifying(true);setNote('手机已授权，正在向哔哩哔哩核验…');
          const active=await confirmSession(controller.signal);if(!live)return;
          if(active){success();return;}
          setVerifying(false);throw Error('哔哩哔哩未确认这台电视的登录，请刷新二维码');
        }
        if(code===86038)throw Error('二维码已过期');
        if(code!==86101 && code!==86090)throw Error('登录返回 '+code);
        setNote(code===86090?'已扫码，请在手机上确认登录':'打开手机哔哩哔哩，扫一扫');
        timer=setTimeout(()=>poll().catch(showError),2500);
      }
      timer=setTimeout(()=>poll().catch(showError),2500);
    }
    start().catch(showError);
    return ()=>{live=false;clearTimeout(timer);controller.abort();};
  },[attempt,signed,onAuth]);
  return <View style={{flex:1,backgroundColor:C.bg,alignItems:'center',justifyContent:'center',gap:26*s}}>
    <Text style={{color:C.text,fontSize:54*s,fontWeight:'bold'}}>{signed?'已登录哔哩哔哩':'扫码登录'}</Text>
    {!!qr&&<QRCode value={qr} size={400*s}/>}
    {Boolean(note) && (!signed || failed) && <Text style={{color:C.muted,fontSize:30*s}}>{statusMessage(note,prefs.lang)}</Text>}
    <View style={{flexDirection:'row'}}>
      <Button preferred scale={s} onPress={close}>返回</Button>
      {failed&&!signed&&<Button scale={s} onPress={()=>next(n=>n+1)}>{verifying?'重新核验登录':'刷新二维码'}</Button>}
      {signed&&<Button scale={s} onPress={async()=>{try{await logout();onAuth(false);close();}catch(e){setNote(e.message);setFailed(true);}}}>退出登录</Button>}
    </View>
  </View>;
}
