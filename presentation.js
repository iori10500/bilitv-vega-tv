import React,{createContext,useContext} from 'react';
import {Text as NativeText,StyleSheet} from 'react-native';
import english from './src/i18n/english';
import en from './upstream/en';
import es from './upstream/es';
export const defaults={lang:'system',ui:1,sub:1,dm:1,area:0.35,density:3,speed:1,filter:'',subLang:'',danmaku:false,ending:'stop',translation:false,mask:false};
export const Display=createContext({prefs:defaults,change:async()=>{}});
const labels={
  '第 {n} 页':['Page {n}','Página {n}'],
  '{n} 张':['{n} per row','{n} por fila'],
  '已缓冲 {n} 秒':['Buffered {n}s','{n} s en búfer'],
  '视频接口':['Video API','API de vídeo'],
  '投 {n} 枚硬币？投出后无法撤回。':['Give {n} coin(s)? This cannot be undone.','¿Dar {n} moneda(s)? No se puede deshacer.'],
  '查看 {n} 条回复':['View replies ({n})','Ver respuestas ({n})'],
  '跟随电视':['Use TV language','Usar idioma del televisor'],
  '搜索':['Search','Buscar'],'栏目':['Browse','Explorar'],'投屏':['Cast','Transmitir'],'手机投屏':['Cast from phone','Transmitir desde el móvil'],'设置':['Settings','Ajustes'],'我的':['Account','Mi cuenta'],'返回':['Back','Volver'],'热门':['Popular','Popular'],'推荐':['For you','Para ti'],'排行榜':['Charts','Clasificación'],'继续观看':['Continue watching','Seguir viendo'],'关注动态':['Following','Siguiendo'],'收藏夹':['Favorites','Favoritos'],'稍后再看':['Watch later','Ver más tarde'],'观看历史':['History','Historial'],'直播':['Live','En directo'],'分区':['Categories','Categorías'],'浏览栏目':['Browse channels','Explorar canales'],'退出栏目':['Close','Cerrar'],'退出应用':['Exit app','Salir'],'返回视频列表':['Back to videos','Volver a los vídeos'],'下一页':['Next','Siguiente'],'上一页':['Previous','Anterior'],'网络诊断':['Network diagnostics','Diagnóstico de red'],'管理账号':['Manage account','Gestionar cuenta'],'每行视频数量':['Videos per row','Vídeos por fila'],'字幕':['Subtitles','Subtítulos'],'弹幕':['Danmaku','Comentarios en pantalla'],'开':['On','Activado'],'关':['Off','Desactivado'],'播放':['Play','Reproducir'],'暂停':['Pause','Pausa'],'继续播放':['Resume','Continuar'],'返回视频':['Back to video','Volver al vídeo'],'画质':['Quality','Calidad'],'倍速':['Speed','Velocidad'],'选集':['Episodes','Episodios'],'章节':['Chapters','Capítulos'],'相关推荐':['Related videos','Vídeos relacionados'],'评论':['Comments','Comentarios'],'点赞':['Like','Me gusta'],'重试':['Retry','Reintentar'],'重新载入':['Reload','Recargar'],'换个栏目':['Change channel','Cambiar canal'],'扫码登录':['Sign in with QR','Acceder con QR'],'热搜':['Trending','Tendencias'],'搜索联想':['Suggestions','Sugerencias'],'搜索历史':['Search history','Historial de búsqueda'],'已登录哔哩哔哩':['Signed in','Sesión iniciada'],'退出登录':['Sign out','Cerrar sesión'],'重新核验':['Check session','Verificar sesión'],'正在载入…':['Loading…','Cargando…'],'这里还没有内容':['No items yet','Todavía no hay contenido'],'界面语言':['Interface language','Idioma de interfaz'],'界面字号':['Interface text','Texto de interfaz'],'字幕字号':['Subtitle size','Tamaño de subtítulos'],'弹幕字号':['Danmaku size','Tamaño de comentarios'],'弹幕区域':['Danmaku area','Área de comentarios'],'弹幕密度':['Danmaku density','Densidad de comentarios'],'弹幕速度':['Danmaku speed','Velocidad de comentarios'],'弹幕过滤词':['Blocked words','Palabras bloqueadas'],'字幕翻译':['Subtitle translation','Traducción de subtítulos'],'播放完毕':['Playback finished','Reproducción finalizada'],'播完停止':['Stop at end','Parar al final'],'连续播放':['Play next','Siguiente episodio'],'单集循环':['Repeat episode','Repetir episodio'],'播放顺序':['Playback order','Orden de reproducción'],'保存':['Save','Guardar'],'关闭字幕':['Subtitles off','Desactivar subtítulos'],'关闭弹幕':['Hide danmaku','Ocultar comentarios'],'开启弹幕':['Show danmaku','Mostrar comentarios'],'直播线路':['Live source','Fuente de directo'],'切换线路':['Switch source','Cambiar fuente'],'聊天栏':['Chat','Chat'],'取消':['Cancel','Cancelar'],'确认':['Confirm','Confirmar'],'正在打开 BiliTV…':['Opening BiliTV…','Abriendo BiliTV…']
};
export function message(value,lang){
  if(typeof value!=='string'||lang==='zh')return value;
  const marker=value.startsWith('✓ ')?'✓ ':'',key=marker?value.slice(2):value;
  const translated = labels[key]?.[lang==='es'?1:0] || (lang==='es'?es[key]:english[key] || en[key]);
  if (typeof translated === 'string') return marker+translated;
  return value;
}
// Status text comes from the app or the service. Only translate known app prefixes.
export function statusMessage(value,lang){
  if(lang!=='en'||typeof value!=='string')return value;
  const found='已找到 · ';
  if(value.startsWith(found))return message('已找到',lang)+' · '+value.slice(found.length);
  const error=value.match(/^(播放器无法继续|直播播放器加载失败|暂时无法自动匹配，可输入 BV 号。)（(.+)）$/);
  if(error)return message(error[1],lang)+' ('+statusMessage(error[2],lang)+')';
  const cast=value.match(/^(投屏载入失败|操作或回读失败)( · |：)(.+)$/);
  if(cast)return message(cast[1],lang)+': '+statusMessage(cast[3],lang);
  const code=value.match(/^(登录返回|哔哩哔哩返回|视频源返回|弹幕 HTTP) (.+)$/);
  if(code)return message(code[1],lang)+' '+code[2];
  return message(value,lang);
}
export function qualityLabel(value,lang){
  if(lang!=='en'||!value)return value;
  return value.replace(/杜比视界|高码率|高帧率|超高清|超清|准高清|高清|清晰|流畅|蓝光|原画|极清|智能修复/g,
    word=>' '+message(word,lang)+' ').trim().replace(/ +/g,' ');
}
export function useMessage(){
  const {prefs}=useContext(Display);
  return value=>message(value,prefs.lang);
}
export function Text({children,style,literal=false,...props}){
  const {prefs}=useContext(Display),size=StyleSheet.flatten(style)?.fontSize;
  return <NativeText {...props} style={[style,size?{fontSize:size*prefs.ui}:null]}>{literal?children:React.Children.map(children,x=>message(x,prefs.lang))}</NativeText>;
}
