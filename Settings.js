import React,{useState,useContext} from 'react';
import {Text,Display,useMessage,statusMessage} from './presentation';
import {ScrollView,TextInput,View} from 'react-native';
import {Button,C} from './controls';
import {account,confirmSession,data} from './api';
import {castTrace} from './cast/receiver';
import {version} from './package.json';
import privacy from './docs/privacy.json';

export default function Settings({s,cols,columns,close,login,notice}){
  const t=useMessage();
  const {prefs,change,languagePreference}=useContext(Display),[blocked,setBlocked]=useState(prefs.filter);
  const [message,setMessage]=useState(notice||''),[busy,setBusy]=useState(false);
  const [privacyPage,setPrivacyPage]=useState(null);
  const policy=privacy[prefs.lang] || privacy.en;
  async function diagnostics(){
    if(busy)return;setBusy(true);setMessage('正在检查视频接口和账号…');
    try{
      const t=Date.now();await data('/x/web-interface/popular',{pn:1,ps:1});
      const ms=Date.now()-t;const signed=await confirmSession();
      setMessage(t('视频接口')+' '+ms+' ms　·　'+t(signed?'登录有效':'访客')+'\n'+castTrace());
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  return <ScrollView style={{flex:1,backgroundColor:C.bg}} contentContainerStyle={{padding:64*s,gap:20*s}}>
    <Text style={{color:C.text,fontSize:46*s,fontWeight:'700'}}>设置</Text>
    <Text style={{color:C.muted,fontSize:25*s}}>每行视频数量</Text><View style={{flexDirection:'row'}}>{[2,3,4].map(n=><Button key={n} preferred={n===cols} scale={s} onPress={()=>columns(n).catch(e=>setMessage(e.message))}>{n===cols?'✓ ':''}{t('{n} 张').replace('{n}',n)}</Button>)}</View>
    <Text style={{color:C.muted,fontSize:25*s}}>{account()?(account().vip?'大会员':'已登录'):'访客'}　·　BiliTV {version}　·　Vega OS</Text>
    <View style={{flexDirection:'row'}}><Button scale={s} onPress={login}>管理账号</Button><Button scale={s} onPress={diagnostics}>网络诊断</Button><Button scale={s} onPress={()=>setPrivacyPage(page=>page===null?0:null)}>{policy.title}</Button><Button scale={s} onPress={close}>返回</Button></View>
    {privacyPage!==null && <View style={{gap:10*s}}>
      <Text style={{color:C.text,fontSize:27*s,fontWeight:'700'}}>{policy.sections[privacyPage][0]}</Text>
      <Text style={{color:C.muted,fontSize:24*s}}>{policy.sections[privacyPage][1]}</Text>
      <View style={{flexDirection:'row',alignItems:'center'}}>
        <Button scale={s} onPress={()=>setPrivacyPage((privacyPage+policy.sections.length-1)%policy.sections.length)}>‹</Button>
        <Text style={{color:C.text,fontSize:24*s}}>{privacyPage+1} / {policy.sections.length}</Text>
        <Button scale={s} onPress={()=>setPrivacyPage((privacyPage+1)%policy.sections.length)}>›</Button>
      </View>
    </View>}
    {[
      ['界面语言','lang',[['跟随电视','system'],['中文','zh'],['English','en'],['Español','es']]],
      ...[['界面字号','ui'],['字幕字号','sub'],['弹幕字号','dm']].map(([label,key])=>[label,key,[['85%',0.85],['100%',1],['115%',1.15],['130%',1.3]]]),
      ['人物防挡（有遮罩的片源）','mask',[['关',false],['开',true]]],
      ['弹幕区域','area',[['20%',0.2],['35%',0.35],['60%',0.6]]],
      ['弹幕密度','density',[['2',2],['3',3],['6',6]]],
      ['弹幕速度','speed',[['0.75×',0.75],['1×',1],['1.5×',1.5]]],
      ['播放顺序','ending',[['播完停止','stop'],['连续播放','next'],['单集循环','repeat']]],
      ['字幕翻译','translation',[['关',false],['Google Translate',true]]]
    ].map(([label,key,options])=><View key={key} style={{flexDirection:'row',alignItems:'center',marginVertical:3*s}}><Text style={{width:300*s,color:C.muted,fontSize:26*s}}>{label}</Text>{options.map(([t,v])=><Button key={t} scale={s*.87} onPress={()=>change(key,v).catch(e=>setMessage(e.message))}>{((key==='lang'?languagePreference:prefs[key])===v?'✓ ':'')+t}</Button>)}</View>)}
    <Text style={{color:C.muted,fontSize:23*s}}>弹幕过滤词</Text><View style={{flexDirection:'row'}}><TextInput value={blocked} onChangeText={setBlocked} maxLength={240} placeholder={t('用逗号分隔')} style={{width:550*s,color:C.text,fontSize:25*s,backgroundColor:C.panel,padding:10*s}}/><Button scale={s} onPress={()=>change('filter',blocked).catch(e=>setMessage(e.message))}>保存</Button></View>
    {prefs.translation&&<Text style={{color:C.muted,fontSize:22*s}}>开启后，选中的字幕文字将发送到 Google 翻译，目标语言跟随界面。</Text>}
    {!!message&&<Text style={{color:C.text,fontSize:24*s}}>{statusMessage(message,prefs.lang)}</Text>}
  </ScrollView>;
}
