import React,{useState} from 'react';
import {Text} from './presentation';
import {Pressable} from 'react-native';
export const C={bg:'#11151c',panel:'#1f2833',text:'#f8f8fb',muted:'#b6c1ce',pink:'#ff9bbb',ink:'#25121c'};
export function Button({children,onPress,literal=false,preferred=false,onFocus,scale=1}) {
  const [focus,setFocus]=useState(false);
  return <Pressable focusable hasTVPreferredFocus={preferred} onPress={onPress} onFocus={()=>{setFocus(true);onFocus?.();}} onBlur={()=>setFocus(false)}
    style={{backgroundColor:focus?C.pink:C.panel,borderRadius:12*scale,paddingHorizontal:24*scale,paddingVertical:12*scale,marginRight:12*scale}}>
    <Text literal={literal} style={{fontSize:25*scale,fontWeight:'600',color:focus?C.ink:C.text}}>{children}</Text>
  </Pressable>;
}
