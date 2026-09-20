<template><div class="preview-shell"><header class="preview-bar"><a href="/" class="preview-brand"><img src="/test-center-preview/brand.png" alt="" /><span>向阳学力 <small>测试中心</small></span></a><nav aria-label="预览身份"><button :class="{active:role==='teacher'}" @click="role='teacher'">老师端</button><button :class="{active:role==='student'}" @click="role='student'">学生端</button></nav><button class="reset" @click="reset">重置示例</button></header><TeacherTestManagement v-if="role==='teacher'" :key="'teacher'+epoch"/><StudentTestCenter v-else :key="'student'+epoch"/></div></template>
<script setup lang="ts">
import { ref } from 'vue'
import TeacherTestManagement from '@/views/teacher/TestManagement.vue'
import StudentTestCenter from '@/views/student/TestCenter.vue'
import { resetTestCenterPreview } from '@/modules/test-center-preview'
const role=ref('teacher'),epoch=ref(0)
function reset(){if(window.confirm('重置所有示例操作，恢复初始试卷和测试？')){resetTestCenterPreview();epoch.value++}}
</script>
<style scoped>.preview-shell{min-height:100vh;background:#f5f7f3;color:#273b31}.preview-bar{height:76px;border-bottom:1px solid #dde5dc;background:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 5vw;gap:20px}.preview-brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#284333;font-weight:600}.preview-brand img{width:38px;height:38px;object-fit:contain}.preview-brand small{display:block;font-size:11px;font-weight:400;color:#7b877f;margin-top:2px}.preview-bar nav{display:flex;background:#f0f3ee;border-radius:9px;padding:4px;gap:4px}.preview-bar button{font:inherit;font-size:13px;cursor:pointer;border:0;padding:9px 22px;border-radius:6px;background:transparent;color:#69756d}.preview-bar button.active{background:white;color:#24583d;box-shadow:0 1px 5px #233b2910}.preview-bar .reset{padding:9px 0;font-size:12px}.preview-bar button:focus-visible{outline:2px solid #387c51;outline-offset:3px}@media(max-width:600px){.preview-bar{padding:0 16px;gap:10px;height:68px}.preview-brand small{display:none}.preview-brand img{width:30px;height:30px}.preview-brand{font-size:13px}.preview-bar button{padding:8px 12px}.preview-bar .reset{font-size:11px}}
</style>
