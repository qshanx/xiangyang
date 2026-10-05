import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,symlinkSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../../..');
const runtime=process.env.REMOTION_RUNTIME;
if(!runtime)throw Error('REMOTION_RUNTIME is required; no network installation');
const pkg=JSON.parse(readFileSync(path.join(runtime,'package.json')));
for(const [name,version] of Object.entries({remotion:'4.0.354',react:'19.0.0','react-dom':'19.0.0'}))
 if(pkg.dependencies[name]!==version)throw Error('Unexpected authoring version: '+name);
const temporary=path.join(runtime,'public/unit1-full'),target=path.join(root,'frontend/public/learning-media/english-unit1/v1');
const data=JSON.parse(readFileSync(path.join(temporary,'timed-scenes.json')));
copyFileSync(path.join(temporary,'timed-scenes.json'),path.join(here,'timed-scenes.json'));
const runtimeLink=path.join(here,'node_modules'),createdRuntimeLink=!existsSync(runtimeLink);
if(createdRuntimeLink)symlinkSync(path.join(runtime,'node_modules'),runtimeLink);
try {
mkdirSync(target,{recursive:true});
const run=(binary,args)=>{const r=spawnSync(binary,args,{stdio:'inherit',cwd:here});if(r.status!==0)throw Error(binary+' exited '+r.status);};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function stamp(ms){const n=Math.round(ms);return [Math.floor(n/3600000),Math.floor(n/60000)%60,Math.floor(n/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+String(n%1000).padStart(3,'0')}
function captionCues(beat){
 const parts=beat.voice==='Tingting'?(beat.text.match(/[^。！？；]+[。！？；]?/g)||[beat.text]).flatMap(part=>{
   if(part.length<=34)return [part];return part.match(/.{1,30}(?:[，、]|$)|.{1,30}/g)||[part]
 }):[beat.text];
 const total=parts.reduce((sum,p)=>sum+p.length,0);let count=0;
 return parts.map((text,index)=>{const startMs=beat.startMs+beat.durationMs*count/total;count+=text.length;return {startMs:Math.round(startMs),endMs:index===parts.length-1?beat.endMs:Math.round(beat.startMs+beat.durationMs*count/total),text,translation:beat.voice!=='Tingting'&&['sound1','sound2','sound3'].includes(beat.action)?({sound1:'/juː/',sound2:'/uː/',sound3:'/ʌ/'}[beat.action]+' · '+beat.translation):beat.translation};});
}
const clipArg=process.argv.includes('--clip')?process.argv[process.argv.indexOf('--clip')+1]:null;
if(!clipArg&&!process.argv.includes('--all'))throw Error('Use --all or --clip u1-XX');
for(const clip of data.clips.filter(c=>!clipArg||c.id===clipArg)){
 const movie=path.join(temporary,clip.id,'render.mp4');
 if(clipArg&&existsSync(movie))unlinkSync(movie);
 if(!existsSync(movie))run(path.join(runtime,'node_modules/.bin/remotion'),['render',path.join(here,'Unit1.jsx'),clip.id,movie,'--codec=h264','--audio-codec=aac','--crf=26','--concurrency=2','--log=error','--public-dir='+path.join(runtime,'public'),'--browser-executable=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']);
 const bytes=readFileSync(movie),hash=digest(bytes);
 if(bytes.length>=25*1024*1024)throw Error('Clip exceeds 25MiB: '+clip.id);
 const video='/learning-media/english-unit1/v1/'+clip.id+'-'+hash.slice(0,8)+'.mp4';copyFileSync(movie,path.join(target,path.basename(video)));
 const cues=clip.beats.flatMap(captionCues);
 const vtt='WEBVTT\n\n'+cues.map((b,i)=>i+'\n'+stamp(b.startMs)+' --> '+stamp(b.endMs)+'\n'+b.text+(b.translation?'\n'+b.translation:'')+'\n').join('\n');
 const captions='/learning-media/english-unit1/v1/'+clip.id+'-'+digest(vtt).slice(0,8)+'.vtt';writeFileSync(path.join(target,path.basename(captions)),vtt);
 const posterFile=path.join(temporary,clip.id,'poster.jpg');
 run('ffmpeg',['-v','error','-y','-ss','3','-i',movie,'-frames:v','1','-q:v','3',posterFile]);
 const poster='/learning-media/english-unit1/v1/'+clip.id+'-'+digest(readFileSync(posterFile)).slice(0,8)+'.jpg';copyFileSync(posterFile,path.join(target,path.basename(poster)));
 const {beats,checkpoint,...rest}=clip;
 writeFileSync(path.join(temporary,clip.id,'package.json'),JSON.stringify({...rest,checkpoint:{id:checkpoint.id,prompt:checkpoint.prompt,options:checkpoint.options},video,videoSha256:hash,captions,poster,cues}));
 console.log('PACKAGED',clip.id,hash,clip.durationMs,bytes.length);
}
const files=data.clips.map(clip=>{
 const packed=path.join(temporary,clip.id,'package.json');return existsSync(packed)?JSON.parse(readFileSync(packed)):null;
});
if(files.every(Boolean)){
 const version='unit1-v1-'+digest(JSON.stringify(files)).slice(0,16);
 writeFileSync(path.join(target,'media-manifest.json'),JSON.stringify({catalogVersion:version,sourcePdfSha256:data.sourcePdfSha256,clips:files},null,2)+'\n');
 const catalog={catalogVersion:version,sourcePdfSha256:data.sourcePdfSha256,clips:files.map(c=>({...c,checkpoint:data.clips.find(d=>d.id===c.id).checkpoint}))};
 const backend=path.join(root,'backend/src/student/animation');mkdirSync(backend,{recursive:true});
 writeFileSync(path.join(backend,'english-unit1-catalog.ts'),'// Generated by the offline Unit 1 authoring pipeline. Private checkpoint answers.\nexport const UNIT1_CATALOG = '+JSON.stringify(catalog,null,2)+' as const\n');
 console.log('COMPLETE',version,files.reduce((sum,c)=>sum+c.durationMs,0)/60000,'minutes');
}

} finally {
 if(createdRuntimeLink)unlinkSync(runtimeLink);
}
