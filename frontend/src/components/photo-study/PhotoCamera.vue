<template>
  <section class="photo-camera" aria-label="拍题相机">
    <div class="camera-top"><button class="icon-button" type="button" aria-label="关闭拍题" @click="close"><Close /></button><span>{{ manualSingle || automaticSolve ? modeLabel : '拍题' }}</span><span class="camera-count" v-if="count">{{ count }} 张</span></div>
    <div class="viewfinder">
      <video ref="video" autoplay playsinline muted aria-label="实时相机画面" />
      <PhotoCameraCrop v-if="(manualSingle || mode === 'solve' && singleQuestion && !automaticSolve) && state === 'ready'" v-model="crop" :disabled="busy || capturing" />
      <div v-else-if="automaticSolve" class="solve-guide" aria-hidden="true">平行纸面拍照<br>题目放入框内识别更准</div>
      <div v-else class="grid-lines" aria-hidden="true" />
      <p v-if="state === 'requesting'" class="camera-message" role="status">正在打开相机…</p>
      <div v-else-if="state === 'denied' || state === 'unavailable'" class="camera-message" role="alert"><p>{{ state === 'denied' ? '相机权限未开启，请在浏览器设置中允许访问，或从相册选择。' : '当前设备无法使用相机，请从相册选择图片。' }}</p><button type="button" @click="open">重试相机</button></div>
    </div>
    <div class="camera-bottom">
      <div v-if="error" class="capture-error" role="alert">{{ error }}<div v-if="failedUploads"><button type="button" :disabled="busy" @click="$emit('retry-upload')">重试未完成图片</button><button type="button" :disabled="busy" @click="$emit('discard-uploads')">移除未完成图片</button></div></div>
      <p v-if="status" class="crop-guidance" role="status">{{ status }}</p>
      <p v-else-if="manualSingle" class="crop-guidance">{{ busy || capturing ? '正在处理…' : '框住题目，点击拍照' }}</p>
      <div v-if="!automaticSolve && !manualSingle && pageUrls.length" class="captured-pages" aria-label="本次已拍题图"><button v-for="(url,index) in pageUrls" :key="index" type="button" :aria-label="`预览第 ${index + 1} 张图片`" @click="$emit('preview', index)"><img :src="url" :alt="`第 ${index + 1} 页缩略图`" /></button></div>
      <div v-if="!automaticSolve && !manualSingle && mode === 'solve' && count" class="camera-next" role="group" aria-label="选择下一步"><button type="button" :disabled="busy || capturing || !!failedUploads" @click="$emit('finish')">继续解答</button></div>
      <div v-if="!automaticSolve && !manualSingle && (directSolve || mode !== 'solve')" class="camera-intent" role="group" aria-label="拍题用途"><button v-for="item in (directSolve ? directModes : modes)" :key="item.value" type="button" :aria-pressed="mode === item.value" :disabled="busy || capturing" @click="$emit('intent', item.value)">{{ item.label }}</button></div>
      <div v-if="!automaticSolve && !manualSingle && (mode === 'teacher' || mode === 'solve')" class="camera-intent" role="group" aria-label="识别范围"><ElButton native-type="button" :aria-pressed="singleQuestion" :disabled="busy || capturing" @click="$emit('range', true)">框选单题</ElButton><ElButton native-type="button" :aria-pressed="!singleQuestion" :disabled="busy || capturing" @click="$emit('range', false)">整页题目</ElButton></div>
      <div class="camera-actions"><button class="icon-button" type="button" aria-label="从相册选图" :disabled="busy || capturing" @click="fileInput?.click()"><Picture /></button><button class="shutter" type="button" aria-label="拍照" :disabled="state !== 'ready' || busy || capturing" @click="takePhoto"><Camera /></button><button v-if="torchAvailable" class="icon-button" type="button" :aria-label="torchOn ? '关闭闪光灯' : '打开闪光灯'" :aria-pressed="torchOn" @click="toggleTorch"><Lightning /></button><span v-else class="camera-spacer" /></div>
      <input ref="fileInput" type="file" :accept="PHOTO_IMAGE_ACCEPT" :multiple="!manualSingle && (automaticSolve || mode === 'collect' || !singleQuestion)" hidden aria-label="选择题目图片" @change="selectFiles" />
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { ElButton } from 'element-plus'
import { Camera, Close, Lightning, Picture } from '@element-plus/icons-vue'
import { usePhotoCamera } from '@/composables/usePhotoCamera'
import PhotoCameraCrop from './PhotoCameraCrop.vue'
import { cameraCropToSource } from '@/modules/photo-camera-crop'
import { PHOTO_IMAGE_ACCEPT } from '@/modules/photo-upload-image'
import type { PhotoMode, Rect } from '@/modules/photo-study'
const props = defineProps<{ mode: PhotoMode; count: number; pageUrls: string[]; manualSingle?: boolean; directSolve?: boolean; automaticSolve?: boolean; singleQuestion?: boolean; busy?: boolean; status?: string; error?: string; failedUploads?: number }>()
const emit = defineEmits<{ range: [boolean]; capture: [File, Rect?]; select: [File[]]; close: []; finish: [mode?: 'teacher' | 'collect']; preview: [number]; 'retry-upload': []; 'discard-uploads': []; intent: [mode: PhotoMode] }>()
const modes: Array<{ value: 'teacher' | 'collect'; label: string }> = [{ value: 'teacher', label: '解题' }, { value: 'collect', label: '识别题目' }]
const directModes = [{ value: 'solve', label: '解题' }, { value: 'collect', label: '录入错题' }] as const
const modeLabel = computed(() => props.mode === 'solve' ? '直接解答' : modes.find(item => item.value === props.mode)?.label)
const fileInput = ref<HTMLInputElement | null>(null)
const { video, state, torchAvailable, torchOn, open, capture, toggleTorch } = usePhotoCamera()
const crop = ref<Rect>({ x: .08, y: .2, width: .84, height: .5 })
const capturing = ref(false)
let disposed = false
onUnmounted(() => { disposed = true })
function close() { emit('close') }
async function takePhoto() {
  if (props.busy || capturing.value || state.value !== 'ready' || !video.value) return
  const source = video.value, bounds = source.getBoundingClientRect()
  if (!source.videoWidth || !source.videoHeight || !bounds.width || !bounds.height) return
  const rect = props.manualSingle ? cameraCropToSource(crop.value, source.videoWidth, source.videoHeight, bounds.width, bounds.height) : undefined
  capturing.value = true
  try { const file = await capture(); if (file && !disposed) emit('capture', file, rect) }
  finally { capturing.value = false }
}
function selectFiles(event: Event) { if (props.busy || capturing.value) return; const input = event.target as HTMLInputElement; const files = [...(input.files || [])]; if (files.length) emit('select', files); input.value = '' }
</script>
<style scoped>
.photo-camera{position:fixed;inset:0;z-index:1000;background:#000;color:#fff;display:flex;flex-direction:column;min-width:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
.camera-top{display:flex;align-items:center;justify-content:space-between;min-height:64px;padding:0 16px;font-size:17px;font-weight:600}.camera-count{font-size:14px}.icon-button{display:grid;place-items:center;width:52px;height:52px;border:0;border-radius:50%;background:#242424;color:#fff;cursor:pointer}.icon-button svg{width:25px;height:25px}.icon-button:focus-visible,.shutter:focus-visible,.camera-next button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.viewfinder{position:relative;flex:1;min-height:0;overflow:hidden;background:#111;border-radius:18px}.viewfinder video{width:100%;height:100%;object-fit:cover}.grid-lines{position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,transparent 33.2%,#ffffff55 33.3%,#ffffff55 33.4%,transparent 33.5%,transparent 66.5%,#ffffff55 66.6%,#ffffff55 66.7%,transparent 66.8%),linear-gradient(to bottom,transparent 33.2%,#ffffff55 33.3%,#ffffff55 33.4%,transparent 33.5%,transparent 66.5%,#ffffff55 66.6%,#ffffff55 66.7%,transparent 66.8%)}.camera-message{position:absolute;left:16px;right:16px;top:45%;text-align:center;background:#000b;padding:16px;border-radius:12px}.camera-message button{min-height:44px;border:1px solid #fff;border-radius:10px;background:#222;color:#fff;padding:0 16px}
.capture-error{margin:0;background:#622;color:#fff;border-radius:8px;padding:10px;font-size:14px}
.camera-intent{display:flex;justify-content:center;gap:6px}.camera-intent button{min-height:44px;padding:8px 20px;border:0;border-radius:22px;background:transparent;color:#fff;font:inherit;cursor:pointer}.camera-intent button[aria-pressed=true]{background:#fff;color:#111;font-weight:700}.camera-intent button:focus-visible{outline:3px solid #fff;outline-offset:3px}.camera-next{display:flex;justify-content:center;gap:12px}.camera-next button{min-height:44px;min-width:110px;padding:0 18px;border:1px solid #999;border-radius:10px;background:#222;color:#fff;font:inherit}.camera-next button:first-child{background:var(--color-primary);border-color:var(--color-primary);font-weight:700}.camera-bottom{padding:16px 16px 12px;display:grid;gap:20px}.camera-actions{display:flex;align-items:center;justify-content:space-around}.shutter{width:76px;height:76px;display:grid;place-items:center;border:5px solid #fff;border-radius:50%;background:var(--color-primary);color:#fff;cursor:pointer}.shutter svg{width:34px;height:34px}.shutter:disabled{opacity:.45}.camera-spacer{width:52px}
.captured-pages{display:flex;align-items:center;gap:8px;overflow-x:auto}.captured-pages img{width:48px;height:48px;object-fit:cover;border:1px solid #fff;border-radius:6px}.captured-pages button{min-height:44px;padding:0 12px;border:1px solid #fff;border-radius:9px;background:#222;color:#fff;white-space:nowrap}
.solve-guide{position:absolute;inset:38% 10px auto;min-height:24%;display:grid;align-content:center;text-align:center;pointer-events:none;border:1px solid #fff;border-radius:16px;color:#fff;text-shadow:0 1px 5px #000;font-weight:600;padding:12px;line-height:1.7}
.crop-guidance{margin:0;text-align:center;font-size:14px;color:#ddd}.photo-camera button:disabled{opacity:.45}
@media(min-width:769px){.photo-camera{display:none}}
</style>
