import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Text,View,Image,StyleSheet} from 'react-native';
import {sprite} from './playbackExtras';
import MaskedComments from './MaskedComments';
import {createCommentSchedule,positionComment} from './src/media/danmaku';

const shadow={textShadowColor:'#000',textShadowOffset:{width:2,height:2},textShadowRadius:2};

function Comments({mask,width,height,prefs,lines,live,readTime}){
  const size=32*Math.min(width/1920,height/1080)*prefs.dm;
  const lanes=Math.max(1,Math.min(prefs.density,Math.floor(height*prefs.area/(size*1.3))));
  const duration=6/prefs.speed;
  const isLive=live!==null;
  const videoLines=isLive?null:lines;
  const schedule=useMemo(()=>{
    const tracks=createCommentSchedule(lanes,duration,prefs.filter);
    if(videoLines)tracks.addVideo(videoLines);
    return tracks;
  },[videoLines,lanes,duration,prefs.filter]);
  const [now,setNow]=useState(0);
  useEffect(()=>{
    if(!isLive)return;
    const time=Date.now()/1000;
    schedule.addLive(live,time);
    setNow(time);
  },[schedule,live,isLive]);
  const hasMessages=Boolean((live||lines).length);
  useEffect(()=>{
    if(!hasMessages)return;
    let timer;
    function tick(){
      const time=isLive?Date.now()/1000:readTime();
      setNow(time);
      timer=setTimeout(tick,schedule.at(time).length?40:200);
    }
    tick();
    return ()=>clearTimeout(timer);
  },[readTime,schedule,isLive,hasMessages]);
  const rows=schedule.at(now).map(entry=>positionComment(entry,now,duration,width,height,size,prefs.area,lanes));
  // Very long comments use the viewport-sized SVG instead of a wide TV text surface.
  if(mask||rows.some(row=>!row.fixed&&row.extent>2*width))return <MaskedComments uri={mask} width={width} height={height} size={size} rows={rows}/>;
  return rows.map(row=><Text key={row.key} numberOfLines={1} style={[shadow,{
    position:'absolute',left:0,top:row.y,color:row.color,fontSize:size,
    width:row.fixed?width:Math.max(width,row.extent),textAlign:row.fixed?'center':'left',
    transform:[{translateX:row.fixed?0:row.x}],
  }]}>{row.text}</Text>);
}

export default function Overlay({mask,s,extra,prefs,readTime,total,preview,menu,live}){
  const [{width,height},setSize]=useState({width:0,height:0});
  const onLayout=useCallback(({nativeEvent:{layout}})=>{
    setSize(old=>old.width===layout.width&&old.height===layout.height?old:{width:layout.width,height:layout.height});
  },[]);
  const thumb=preview===null?null:sprite(extra.shot,preview,total);
  return <View pointerEvents="none" onLayout={onLayout} style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}>
    {!menu&&prefs.danmaku&&width>0&&height>0&&<Comments mask={mask} width={width} height={height} prefs={prefs} lines={extra.lines} live={live} readTime={readTime}/>}
    {!menu&&Boolean(extra.subtitle)&&<View style={{position:'absolute',bottom:'16%',alignSelf:'center',maxWidth:'82%',padding:6*s,backgroundColor:'rgba(0,0,0,.7)'}}><Text style={{color:'white',textAlign:'center',fontSize:36*s*prefs.sub}}>{extra.subtitle}</Text></View>}
    {thumb&&<View style={{position:'absolute',bottom:'23%',left:width*.38,width:width*.24,height:width*.135,overflow:'hidden',borderWidth:2*s,borderColor:'white'}}><Image resizeMode="stretch" source={{uri:thumb.uri}} style={{position:'absolute',left:-thumb.col*width*.24,top:-thumb.row*width*.135,width:thumb.cols*width*.24,height:thumb.rows*width*.135}}/></View>}
  </View>;
}
