import React from 'react';
import {Text,View,Image,useWindowDimensions} from 'react-native';
import {sprite} from './playbackExtras';
import MaskedComments from './MaskedComments';
export default function Overlay({mask,s,extra,prefs,time,total,preview,menu,live}){
  const {width,height}=useWindowDimensions(),thumb=preview===null?null:sprite(extra.shot,preview,total);
  const text={color:'white',fontSize:32*s*prefs.dm,textShadowColor:'#000',textShadowOffset:{width:2,height:2},textShadowRadius:2};
  const items=live||extra.visible;
  const rows=items.map((v,i)=>{
    const phase=Math.min(1,Math.max(0,time-v.time)*prefs.speed/6);
    return {key:v.id||v.time+'-'+i,text:v.text,color:v.color||'white',x:live||v.mode===4||v.mode===5?40*s:Math.max(0,(width-200*s)*(1-phase)),y:height*prefs.area*i/Math.max(1,prefs.density)+16*s};
  });
  return <View pointerEvents="none" style={{position:'absolute',top:0,bottom:0,right:0,left:0}}>
    {!menu&&prefs.danmaku&&mask?<MaskedComments uri={mask} width={width} height={height} size={text.fontSize} rows={rows}/>:!menu&&prefs.danmaku&&rows.map(v=><Text key={v.key} numberOfLines={1} style={{...text,position:'absolute',top:v.y,left:v.x,color:v.color}}>{v.text}</Text>)}
    {!menu&&Boolean(extra.subtitle)&&<View style={{position:'absolute',bottom:'16%',alignSelf:'center',maxWidth:'82%',padding:6*s,backgroundColor:'rgba(0,0,0,.7)'}}><Text style={{color:'white',textAlign:'center',fontSize:36*s*prefs.sub}}>{extra.subtitle}</Text></View>}
    {thumb&&<View style={{position:'absolute',bottom:'23%',left:width*.38,width:width*.24,height:width*.135,overflow:'hidden',borderWidth:2*s,borderColor:'white'}}><Image resizeMode="stretch" source={{uri:thumb.uri}} style={{position:'absolute',left:-thumb.col*width*.24,top:-thumb.row*width*.135,width:thumb.cols*width*.24,height:thumb.rows*width*.135}}/></View>}
  </View>;
}
