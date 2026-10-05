import React from 'react';
import {AbsoluteFill,Audio,Composition,registerRoot,staticFile,useCurrentFrame} from 'remotion';
import data from './timed-scenes.json';
import {Scene} from './scenes.jsx';
function Film({clip}){
 const frame=useCurrentFrame(),ms=frame/30*1000;
 const beat=clip.beats.find(b=>ms>=b.startMs&&ms<b.endMs)||clip.beats.filter(b=>b.startMs<=ms).at(-1)||clip.beats[0];
 const words=beat.voice==='Tingting'?'':beat.text;
 const phrase=clip.scene==='pronunciation'?words.split(/(walking|dog|football|sports park|three o'clock)/gi).map((part,i)=><span key={i} style={/^(walking|dog|football|sports park|three o'clock)$/i.test(part)?{color:'#ad7040',textDecoration:'underline',textUnderlineOffset:5}:{}}>{part}</span>):words;
 return <AbsoluteFill style={{background:'#f5efe1',fontFamily:'Arial,"PingFang SC",sans-serif'}}>
  <Audio src={staticFile('unit1-full/'+clip.id+'/narration.wav')}/>
  <svg viewBox="0 0 1280 720" width="1280" height="720">
   <Scene scene={clip.scene} beat={beat} frame={frame}/>
   <rect x="35" y="24" width="415" height="45" rx="22" fill="#fcf6e6" opacity=".96"/>
   <text x="59" y="54" fontSize="23" fontWeight="700" fill="#324857">{clip.optional?'选学 · ':clip.id.slice(-2)+' · '}{clip.optional?clip.title.replace(/^选学[：:]\s*/,''):clip.title}</text>
   <rect y="608" width="1280" height="112" fill="#fcf6e9"/>
   <path d="M0 609h1280" stroke="#d8ccb5" strokeWidth="2"/>
  </svg>
  <div style={{position:'absolute',left:66,right:66,bottom:21,height:77,display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',fontWeight:700,color:'#324857',fontSize:words.length>90?28:words.length>60?33:40,lineHeight:1.22}}>{words?phrase: (beat.action==='question'?'暂停 · 想一想，再继续':beat.ending?'轮到你，试着说一句':'看动作 · 听英语 · 跟着说')}</div>
 </AbsoluteFill>
}
const Root=()=> <>{data.clips.map(clip=><Composition key={clip.id} id={clip.id} component={Film} width={1280} height={720} fps={30} durationInFrames={Math.ceil(clip.durationMs/1000*30)} defaultProps={{clip}}/>)}</>;
registerRoot(Root);
