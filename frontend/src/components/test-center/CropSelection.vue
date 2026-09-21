<template><section><label>页码<input type="number" min="1" max="30" v-model.number="page" /></label><p>在图片上拖动框选配图，避免包含答案或其他题目。</p><p v-if="error" role="alert">{{ error }}</p><div class="crop-surface" @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="dragging = false"><img v-if="url" ref="image" :src="url" draggable="false" alt="拖动框选原卷配图" /><div v-if="selection" class="selection" :style="selectionStyle" /></div><p v-if="selection">已选择 {{ selection.width }} × {{ selection.height }} 像素</p></section></template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import request from '@/api/request'
import { testCenterPreviewEnabled, previewAssetUrl } from '@/modules/test-center-preview'
const props=defineProps<{assetId:string}>(), emit=defineEmits<{change:[value:{page:number;left:number;top:number;width:number;height:number}]}>()
const page=ref(1),url=ref(''),error=ref(''),image=ref<HTMLImageElement>(),dragging=ref(false),selection=ref<any>(null);let origin={x:0,y:0},seq=0
const selectionStyle=computed(()=>!selection.value||!image.value?{}:{left:selection.value.left/image.value.naturalWidth*100+'%',top:selection.value.top/image.value.naturalHeight*100+'%',width:selection.value.width/image.value.naturalWidth*100+'%',height:selection.value.height/image.value.naturalHeight*100+'%'})
watch(()=>[props.assetId,page.value],async()=>{const token=++seq;selection.value=null;error.value='';if(testCenterPreviewEnabled){url.value=previewAssetUrl(props.assetId);return}try{const blob=await request.get(`/teacher/test-center/assets/${props.assetId}/page`,{params:{page:page.value},responseType:'blob'}) as unknown as Blob;if(token!==seq)return;if(url.value)URL.revokeObjectURL(url.value);url.value=URL.createObjectURL(blob)}catch{if(token===seq)error.value='此页读取失败，请检查页码'}},{immediate:true})
function point(e:PointerEvent){const r=image.value!.getBoundingClientRect();return{x:Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*image.value!.naturalWidth),y:Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*image.value!.naturalHeight)}}
function start(e:PointerEvent){if(!image.value)return;origin=point(e);dragging.value=true;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
function move(e:PointerEvent){if(!dragging.value)return;const p=point(e);selection.value={left:Math.min(origin.x,p.x),top:Math.min(origin.y,p.y),width:Math.abs(p.x-origin.x),height:Math.abs(p.y-origin.y)}}
function end(e:PointerEvent){move(e);dragging.value=false;if(selection.value?.width>0&&selection.value?.height>0)emit('change',{page:page.value,...selection.value})}
onBeforeUnmount(()=>{seq++;if(url.value)URL.revokeObjectURL(url.value)})
</script>
<style scoped>.crop-surface{position:relative;touch-action:none;cursor:crosshair;line-height:0}.crop-surface img{width:100%;user-select:none}.selection{position:absolute;border:2px solid #267255;background:#26725522;pointer-events:none;box-sizing:border-box}input{width:70px}</style>
