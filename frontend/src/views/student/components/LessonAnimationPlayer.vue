<template>
  <section class="animation-class" aria-label="动画课堂">
    <header class="animation-heading"><div><small>跟小岚和阿辰，看看这一刻</small><h2>{{ clip.title }}</h2></div><span>{{ index + 1 }} / {{ lesson.clips.length }}</span></header>
    <div class="animation-layout">
      <div class="film-area">
        <video :key="clip.id + lesson.catalogVersion" ref="video" :src="clip.video" :poster="clip.poster" playsinline preload="metadata"
          aria-label="英语动画" @loadedmetadata="restore" @timeupdate="update" @seeking="guard" @play="onPlay"
          @pause="onPause" @ended="onEnded" @error="mediaError = true">
          <track kind="captions" srclang="zh" label="中英字幕" :src="clip.captions" />
        </video>
        <div class="captions" aria-live="off"><p>{{ cue?.text || (waiting ? '视频在等你，想好了再继续。' : state.phase === 'ended' ? '轮到你，试着说一句。' : '准备好了，就开始吧。') }}</p><p v-if="cue?.translation" class="translation">{{ cue.translation }}</p></div>
        <div v-if="mediaError" class="media-failure" role="alert">视频暂时打不开。<button @click="retryMedia">重新加载</button><button v-if="coachAvailable !== false" @click="$emit('ask-coach')">问问教练</button></div>
        <div class="video-controls">
          <button class="play-control" :disabled="mediaError || waiting" :aria-label="playing ? '暂停动画' : '播放动画'" @click="togglePlay">{{ playing ? 'Ⅱ 暂停' : '▷ 播放' }}</button>
          <label class="speed">倍速 <select v-model.number="rate" aria-label="播放倍速" @change="applyRate"><option v-for="r in [0.75,1,1.25,1.5,2]" :key="r" :value="r">{{ r }}×</option></select></label>
          <span class="time">{{ format(positionMs) }} / {{ format(clip.durationMs) }}</span>
          <label class="seek"><span class="sr-only">播放进度</span><input type="range" aria-label="播放进度" min="0" :max="clip.durationMs" step="100" :value="positionMs" @input="seek" /></label>
        </div>
      </div>
      <aside class="learning-side">
        <div v-if="waiting" class="checkpoint" aria-label="暂停练习">
          <small>停一下，想一想</small><h3>{{ clip.checkpoint.prompt }}</h3>
          <div role="radiogroup" aria-label="选择答案" class="options">
            <label v-for="option in clip.checkpoint.options" :key="option.id" :class="{ selected: state.selectedOptionId === option.id }">
              <input type="radio" :name="clip.checkpoint.id" :value="option.id" :checked="state.selectedOptionId === option.id" :disabled="saving" @change="choose(option.id)" />
              <span class="option-letter">{{ option.id.toUpperCase() }}</span><span>{{ option.text }}</span>
            </label>
          </div>
          <p v-if="feedbackText" :class="['feedback', { correct: feedbackCorrect }]" role="status">{{ feedbackText }}</p>
          <button v-if="feedbackCorrect" class="primary" :disabled="saving || !!saveError" @click="continueVideo">继续看讲解 →</button>
          <button v-else class="primary" :disabled="!state.selectedOptionId || saving || !!saveError" @click="confirm">{{ saving ? '正在保存…' : '确认答案' }}</button>
          <button class="relisten" :disabled="saving" @click="relisten">↶ 回听刚才 8 秒</button>
        </div>
        <div v-else-if="state.phase === 'ended' && !mediaError" class="ending">
          <small>这段动画已学完</small><h3>把一句英语，带进生活。</h3><p>描述一个你身边正在发生的动作。</p>
          <button v-if="index < lesson.clips.length - 1" class="primary" :disabled="saving || !!saveError" @click="nextClip">下一段 →</button><button v-else-if="coachAvailable !== false" class="primary" @click="$emit('ask-coach')">和教练练一句 →</button><button v-else class="primary" @click="seekTo(0)">再看一遍 ↶</button>
          <button v-if="index < lesson.clips.length - 1 || coachAvailable !== false" class="relisten" @click="seekTo(0)">再看一遍</button>
        </div>
        <div v-else class="mission"><small>{{ clip.optional ? '选学小旅行' : '这一段的小任务' }}</small><h3>{{ task }}</h3><p>先看动作，听清英语，再跟着说。到了题目，视频会等你。</p><button v-if="coachAvailable !== false" class="text-button" @click="$emit('ask-coach')">有问题？问问教练 ↗</button></div>
        <p v-if="saveError" class="save-error" role="alert">{{ saveError }} <button @click="$emit('retry-save')">{{ saveError.startsWith('进度已更新') ? '使用最新进度' : '重试保存' }}</button></p>
        <nav class="clip-list" aria-label="本课动画">
          <button v-for="(item,i) in lesson.clips" :key="item.id" :aria-current="i === index ? 'step' : undefined" :disabled="saving || !!saveError" @click="changeClip(i)">
            <span class="clip-number">{{ lesson.progress.clips[item.id]?.passed ? '✓' : String(i + 1).padStart(2,'0') }}</span><span>{{ item.title }}<small v-if="item.optional">选学</small></span><span>{{ format(item.durationMs) }}</span>
          </button>
        </nav>
      </aside>
    </div>
    <footer class="animation-footer"><button @click="$emit('source',clip.physicalPages[0])">教材来源 · 第 {{ clip.physicalPages[0] - 9 }} 页 ↗</button><span>AI 整理 · 示范配音</span></footer>
  </section>
</template>
<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,ref,watch} from 'vue'
import {safeAnimationTime,selectAnimationOption,receiveAnimationFeedback,type AnimationLesson,type AnimationPlayerState} from '@/modules/lesson-animation'
const props=defineProps<{lesson:AnimationLesson;saving:boolean;saveError?:string;feedback?:{clipId:string;correct:boolean;text:string;commandId:string}|null;coachAvailable?:boolean}>()
const emit=defineEmits<{
  position:[value:{clipId:string;positionMs:number}];checkpoint:[value:{clipId:string;optionId:string}]
  source:[page:number];'ask-coach':[];'retry-save':[]
}>()
const savedIndex=()=>Math.max(0,props.lesson.clips.findIndex(c=>c.id===props.lesson.progress.currentClipId))
const index=ref(savedIndex()),video=ref<HTMLVideoElement|null>(null),rate=ref(1),playing=ref(false),positionMs=ref(0),mediaError=ref(false)
const state=ref<AnimationPlayerState>({phase:'watching',selectedOptionId:null,passed:false})
const feedbackText=ref(''),feedbackCorrect=ref(false)
const clip=computed(()=>props.lesson.clips[index.value]||props.lesson.clips[0])
const cue=computed(()=>clip.value.cues.find(c=>positionMs.value>=c.startMs&&positionMs.value<c.endMs))
const waiting=computed(()=>state.value.phase==='question'||state.value.phase==='feedback')
const task=computed(()=>({
 'u1-01':'说说此刻在做什么','u1-02':'看动作，拼出完整句子','u1-03':'问一句，再猜一猜','u1-04':'给朋友留一条消息',
 'u1-05':'听出三个不同的 u','u1-06':'连起城市、时间和活动','u1-07':'从阅读里找线索','u1-08':'做一次英语小采访',
 'u1-09':'给一个房间配旁白','u1-10':'给贴合困难的建议','u1-11':'说一句旅行中的新发现'
 }[clip.value.id]||'看动作，试着说一句'))
let frameHandle:number|undefined
function format(ms:number){const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function applyRate(){if(video.value){video.value.playbackRate=rate.value;video.value.defaultPlaybackRate=rate.value;video.value.preservesPitch=true}}
function save(){if(video.value&&!mediaError.value)emit('position',{clipId:clip.value.id,positionMs:Math.min(clip.value.durationMs,Math.round(video.value.currentTime*1000))})}
function guard(){
 const v=video.value;if(!v)return
 const safe=safeAnimationTime(clip.value,state.value.passed,v.currentTime*1000)
 if(!state.value.passed&&safe>=clip.value.gateMs){
  v.pause();if(Math.abs(v.currentTime-clip.value.gateMs/1000)>.03)v.currentTime=clip.value.gateMs/1000
  if(state.value.phase!=='feedback')state.value.phase='question'
  positionMs.value=clip.value.gateMs
 }else if(v.currentTime*1000>safe+30)v.currentTime=safe/1000
}
function update(){guard();if(video.value)positionMs.value=Math.min(clip.value.durationMs,video.value.currentTime*1000)}
function frameLoop(){const v=video.value;if(!v?.requestVideoFrameCallback)return;frameHandle=v.requestVideoFrameCallback(()=>{update();frameLoop()})}
function restore(){
 const v=video.value;if(!v)return
 if(frameHandle!==undefined)v.cancelVideoFrameCallback?.(frameHandle)
 const saved=props.lesson.progress.clips[clip.value.id]
 state.value={phase:'watching',selectedOptionId:null,passed:saved?.passed===true};feedbackText.value='';feedbackCorrect.value=false
 positionMs.value=safeAnimationTime(clip.value,state.value.passed,saved?.positionMs||0);v.currentTime=positionMs.value/1000
 if(state.value.passed&&positionMs.value>=clip.value.gateMs&&positionMs.value<clip.value.durationMs){state.value.phase='feedback';feedbackCorrect.value=true;feedbackText.value='这一题已经通过。准备好了，继续看讲解。'}
 if(state.value.passed&&positionMs.value>=clip.value.durationMs-100)state.value.phase='ended'
 for(const track of Array.from(v.textTracks))track.mode='hidden'
 applyRate();guard();frameLoop()
}
function onPlay(){if(waiting.value||props.saveError){video.value?.pause();return}playing.value=true;guard()}
function onPause(){playing.value=false;save()}
function onEnded(){playing.value=false;if(state.value.passed&&!mediaError.value)state.value.phase='ended';save()}
async function togglePlay(){const v=video.value;if(!v)return;if(v.paused){await v.play().catch(()=>{playing.value=false})}else v.pause()}
function choose(id:string){state.value=selectAnimationOption(state.value,id);feedbackText.value='';feedbackCorrect.value=false}
function confirm(){if(!state.value.selectedOptionId||props.saving)return;video.value?.pause();save();emit('checkpoint',{clipId:clip.value.id,optionId:state.value.selectedOptionId})}
async function continueVideo(){if(!state.value.passed||props.saving||props.saveError)return;state.value.phase='continuing';await video.value?.play().catch(()=>{state.value.phase='feedback'})}
function seekTo(ms:number){if(!video.value)return;video.value.pause();state.value.phase='watching';feedbackText.value='';feedbackCorrect.value=false;video.value.currentTime=safeAnimationTime(clip.value,state.value.passed,ms)/1000;update();save()}
function seek(e:Event){seekTo(Number((e.target as HTMLInputElement).value))}
async function relisten(){seekTo(Math.max(0,clip.value.gateMs-8000));await video.value?.play().catch(()=>{})}
async function changeClip(i:number){
 if(i===index.value||props.saving)return
 video.value?.pause();save();if(frameHandle!==undefined)video.value?.cancelVideoFrameCallback?.(frameHandle)
 index.value=i;playing.value=false;positionMs.value=0;mediaError.value=false;state.value={phase:'watching',selectedOptionId:null,passed:false}
 feedbackText.value='';feedbackCorrect.value=false;await nextTick()
 emit('position',{clipId:clip.value.id,positionMs:props.lesson.progress.clips[clip.value.id]?.positionMs||0})
}
function nextClip(){void changeClip(index.value+1)}
function retryMedia(){mediaError.value=false;video.value?.load()}
watch(()=>props.feedback,f=>{if(!f||f.clipId!==clip.value.id)return;video.value?.pause();state.value=receiveAnimationFeedback(state.value,f.correct);feedbackText.value=f.text;feedbackCorrect.value=f.correct})
watch(()=>props.saveError,value=>{if(value){video.value?.pause();if(value.startsWith('进度已更新'))restore()}})
watch(()=>props.lesson.catalogVersion,()=>{video.value?.pause();index.value=savedIndex();state.value={phase:'watching',selectedOptionId:null,passed:false};feedbackText.value='';feedbackCorrect.value=false})
defineExpose({pauseAndSave(){video.value?.pause();save()}})
function pauseWhenHidden(){if(document.hidden){video.value?.pause();save()}}
document.addEventListener('visibilitychange',pauseWhenHidden)
const guardInterval=setInterval(()=>{if(video.value&&!video.value.paused)update()},50)
const interval=setInterval(()=>{if(playing.value)save()},20_000)
onBeforeUnmount(()=>{video.value?.pause();save();clearInterval(interval);clearInterval(guardInterval);document.removeEventListener('visibilitychange',pauseWhenHidden);if(frameHandle!==undefined)video.value?.cancelVideoFrameCallback?.(frameHandle)})
</script>
<style scoped>
.animation-class{--ink:#2c4437;--green:#476d50;--cream:#faf6eb;color:var(--ink);background:var(--cream);border-radius:18px;overflow:hidden;border:1px solid #e1decf}
.animation-heading{display:flex;align-items:center;justify-content:space-between;padding:22px 26px;gap:16px}.animation-heading small{font-size:13px;color:#71806c}.animation-heading h2{margin:6px 0 0;font-size:25px;font-weight:650}.animation-heading>span{font-size:13px;color:#74816e;white-space:nowrap}
.animation-layout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(270px,1fr);gap:24px;padding:0 26px 20px;align-items:start}.film-area{min-width:0}.film-area video{width:100%;aspect-ratio:16/9;display:block;border-radius:12px;background:#cadde0}.captions{min-height:90px;padding:14px 6px 4px;font-size:17px;line-height:1.6;text-align:center;overflow-wrap:anywhere}.captions p{margin:0 0 4px}.captions .translation{color:#6f7b6b;font-size:16px}.video-controls{display:grid;grid-template-columns:auto auto 1fr;align-items:center;gap:12px}.animation-class button,.animation-class select{font:inherit;cursor:pointer}.video-controls button,.speed select{min-height:44px;border:1px solid #d4dacb;border-radius:9px;background:#fffdf5;color:var(--ink);padding:8px 12px}.speed{font-size:13px;white-space:nowrap}.speed select{font-size:15px;margin-left:4px;padding:6px}.time{font-size:12px;text-align:right;white-space:nowrap;color:#7b8576}.seek{grid-column:1/-1}.seek input{width:100%;height:32px;accent-color:var(--green);cursor:pointer}
.learning-side{min-width:0}.mission,.checkpoint,.ending{background:#fffdf6;border:1px solid #e3dfcf;padding:22px;border-radius:12px}.learning-side small{font-size:12px;color:#87927a}.learning-side h3{font-size:21px;line-height:1.45;overflow-wrap:anywhere;margin:9px 0 14px}.mission p,.ending p{font-size:14px;color:#78836e;line-height:1.8}.primary{display:block;width:100%;min-height:46px;background:var(--green);border:0;border-radius:9px;padding:12px;color:#fff;font-weight:650!important}.options{display:grid;gap:9px;margin-bottom:18px}.options label{display:flex;align-items:center;gap:10px;padding:12px;min-height:44px;border:1px solid #dddcca;border-radius:9px;cursor:pointer;background:#faf8ee;font-size:16px;overflow-wrap:anywhere}.options label.selected{background:#eef4e7;border-color:#6e8c64}.options input{position:absolute;opacity:0;width:1px;height:1px}.options label:has(input:focus-visible){outline:2px solid #426d4d;outline-offset:2px}.option-letter{border:1px solid #d1d9c8;border-radius:50%;font-size:12px;min-width:24px;height:24px;display:grid;place-items:center;color:#728466}.feedback{font-size:15px;line-height:1.7;color:#94764a;margin:12px 0}.feedback.correct{color:#3e704a}.relisten,.text-button{min-height:44px;border:0;background:transparent;color:#6e8262;padding:10px 0;font-size:14px!important}.relisten{display:block;margin:3px auto 0}.clip-list{display:grid;gap:4px;margin-top:18px}.clip-list button{display:grid;grid-template-columns:30px 1fr auto;text-align:left;align-items:center;gap:8px;border:0;border-radius:8px;background:transparent;min-height:48px;padding:9px;font-size:14px;color:#788672}.clip-list button[aria-current]{background:#e8efdf;color:#3f6949}.clip-list button>span:last-child{font-size:11px}.clip-list small{display:inline-block;margin-left:5px}.clip-number{font-size:12px;color:#839877}.animation-footer{border-top:1px solid #e1dfd1;display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 26px;font-size:12px;color:#909581}.animation-footer button{border:0;background:none;color:#75846b;min-height:44px}.save-error,.media-failure{font-size:14px;line-height:1.7;color:#956448}.save-error button,.media-failure button{border:0;background:none;color:#41694b;text-decoration:underline;min-height:44px}.animation-class button:disabled{opacity:.5;cursor:default}.animation-class button:focus-visible,.animation-class select:focus-visible{outline:2px solid #426d4d;outline-offset:3px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
@media(max-width:800px){.animation-heading{padding:18px 16px}.animation-heading h2{font-size:21px}.animation-layout{display:block;padding:0 14px 16px}.captions{min-height:72px;font-size:16px;padding:12px 2px}.video-controls{gap:8px}.video-controls button{padding:8px}.time{font-size:11px}.learning-side{margin-top:14px}.mission,.checkpoint,.ending{padding:18px}.learning-side h3{font-size:19px}.clip-list{margin-top:14px}.animation-footer{padding:8px 14px;gap:6px;flex-wrap:wrap}.animation-footer>span{font-size:11px}.film-area video{border-radius:9px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
