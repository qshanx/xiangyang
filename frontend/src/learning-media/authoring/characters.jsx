import React from 'react';
const palette={sandra:'#a782bd',liumeng:'#719a92',alex:'#d89775',xiaolan:'#5688d4',achen:'#ed9560',peter:'#ed9560',tengfei:'#719b82',adam:'#b49bda',binbin:'#6b95b6',jane:'#a782bd',mrsclark:'#b48c66',leonardo:'#709884',emily:'#628ebd',mira:'#a085b6',reiko:'#d89775',beth:'#719a92',liangliang:'#e5a453'};
export function Avatar({actor='achen',frame=0,speaking=false,action='talk',x=0,y=0,scale=1,flip=false}){
 const girl=['sandra','liumeng','xiaolan','jane','emily','mira','reiko','mrsclark','beth'].includes(actor);
 const ink='#293b4c',skin='#f4c8a9',color=palette[actor]||'#6997a0';
 const blink=frame%127>=123,walk=['walk','run','skating','bike','dog','surf'].includes(action),phase=Math.sin(frame/(action==='run'?4:8));
 const arm=action==='volleyball'?110+phase*22:action==='singing'?-55+phase*16:action==='exercise'?-80+phase*28:action==='bike'?-65:action==='phone'?-70:action==='reading'?-30:action==='painting'?phase*18:action==='piano'?phase*10:action==='gardening'?30+phase*12:action==='question'?-25:10+phase*4;
 const mouth=speaking?3+Math.abs(Math.sin(frame/3))*7:1.5;
 return <g transform={`translate(${x} ${y+(walk?Math.abs(phase)*3:Math.sin(frame/29)*1.2)}) scale(${flip?-scale:scale} ${scale})`} stroke={ink} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
  <ellipse cx="0" cy="301" rx="42" ry="8" fill="#314550" opacity=".12" stroke="none"/>
  {action==='bike'?<g><path d={`M-17 178L-29 218L${12+Math.cos(frame/7)*19} ${242+Math.sin(frame/7)*19}`} stroke="#46576a" strokeWidth="22" fill="none"/><path d={`M17 178L43 218L${12-Math.cos(frame/7)*19} ${242-Math.sin(frame/7)*19}`} stroke="#46576a" strokeWidth="22" fill="none"/></g>:<><g transform={`rotate(${walk?phase*17:0} -15 181)`}><path d="M-17 178L-21 280" stroke="#46576a" strokeWidth="25"/><path d="M-23 280l-17 8h34" stroke={ink} strokeWidth="14"/></g><g transform={`rotate(${walk?-phase*17:0} 15 181)`}><path d="M17 178L22 280" stroke="#46576a" strokeWidth="25"/><path d="M23 280l17 8H7" stroke={ink} strokeWidth="14"/></g></>}
  <path d="M-32 95Q0 80 32 95L36 187Q0 201-36 187Z" fill={color}/>
  <path d="M-15 92L0 108L15 92" fill="#f9f5ed"/><path d="M0 110v75" opacity=".35"/>
  <path d="M-23 154h46" stroke="#fff" opacity=".3"/><rect x="12" y="123" width="13" height="17" rx="3" fill="#fff5" stroke="none"/>
  <path d="M-10 74v17q10 14 20 0V74" fill={skin}/>
  {action==='phone'?<g><path d="M-31 105L-53 102L-45 70" fill="none" stroke={color} strokeWidth="20"/><path d="M-45 70L-43 55" stroke={skin} strokeWidth="13"/></g>:<g transform={`rotate(${arm} -31 104)`}><path d="M-31 105l-8 55" stroke={color} strokeWidth="21"/><path d="M-39 160l3 24" stroke={skin} strokeWidth="13"/></g>}
  <g transform={`rotate(${-arm+(walk?phase*8:0)} 31 104)`}><path d="M31 105l8 55" stroke={color} strokeWidth="21"/><path d="M39 160l-3 24" stroke={skin} strokeWidth="13"/></g>
  {girl&&<path d="M-37 20Q-54 58-39 90L-27 69H30l12 21Q52 41 31 15" fill="#34414e"/>}
  <ellipse cx="0" cy="42" rx="34" ry="40" fill={skin}/>
  <path d={girl?"M-34 35Q-49-13 6-7Q44-7 36 39L20 14Q0 32-34 35":"M-35 32Q-45-7-13-5L3-13L14-3Q45-13 35 28L19 12L7 23L-4 10L-18 27Z"} fill="#34414e"/>
  <path d="M-21 38q6-3 11 0M10 38q6-3 11 0" strokeWidth="2"/>
  {blink?<path d="M-20 47h8M12 47h8" strokeWidth="2.5"/>:<><ellipse cx="-16" cy="47" rx="2.6" ry="3.6" fill={ink} stroke="none"/><ellipse cx="16" cy="47" rx="2.6" ry="3.6" fill={ink} stroke="none"/></>}
  <path d="M0 48l-2 9h4" stroke="#cf987d" strokeWidth="1.7"/>
  <ellipse cx="0" cy="66" rx={speaking?7:6} ry={mouth} fill={speaking?'#a95151':'#cf806c'} stroke="none"/>
  <ellipse cx="-25" cy="58" rx="5" ry="2" fill="#e69b8f" stroke="none" opacity=".5"/><ellipse cx="25" cy="58" rx="5" ry="2" fill="#e69b8f" stroke="none" opacity=".5"/>
  {['reading','homework','postcard'].includes(action)&&<g><path d="M-42 155l42 10l42-10v42L0 207l-42-10Z" fill={action==='homework'?'#f6edce':'#f2c35c'}/><path d="M0 166v37" strokeWidth="2"/><path d="M-32 169l23 6M-32 180l23 6M10 176l23-6" stroke="#fff" strokeWidth="2"/></g>}
  {action==='phone'&&<rect x="-55" y="23" width="18" height="38" rx="4" fill="#384b64"/>}
  {['painting','gardening'].includes(action)&&<path d="M-40 180l-8 24" stroke={action==='painting'?'#b66e47':'#778697'} strokeWidth="7"/>}
  {action==='camera'&&<g><rect x="-48" y="150" width="96" height="51" rx="9" fill="#33475a"/><circle cy="176" r="17" fill="#86b4c4"/><circle cy="176" r="9" fill="#293d50"/></g>}
  {action==='interview'&&<g><path d="M-40 179v-35" strokeWidth="7"/><circle cx="-40" cy="136" r="9" fill="#586b7b"/></g>}
 </g>
}
