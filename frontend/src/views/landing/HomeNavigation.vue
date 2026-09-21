<template>
  <aside class="home-navigation" aria-label="主要导航">
    <router-link class="brand" to="/"><img :src="logo" alt="" />向阳学力</router-link>
    <button :class="{ active: !wrong }" @click="$emit('chat')"><ChatDotRound />AI 教练</button>
    <button :class="{ active: wrong }" @click="$emit('wrong')"><Notebook />错题本</button>
    <button :aria-expanded="more" @click="more = !more"><MoreFilled />更多</button>
    <div v-if="more" class="more-menu">
      <button @click="$emit('workspace')">{{ loggedIn ? '学习工作台' : '登录 / 注册' }}</button>
      <button v-if="loggedIn" @click="$emit('history')">历史对话与学习项目</button>
      <button @click="$emit('new')">新建对话</button>
    </div>
  </aside>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { ChatDotRound, Notebook, MoreFilled } from '@element-plus/icons-vue'
import logo from '@/assets/brand/logo-mark.png'
defineProps<{ wrong?: boolean; loggedIn?: boolean }>()
defineEmits(['chat', 'wrong', 'workspace', 'history', 'new'])
const more = ref(false)
</script>
<style scoped>
.home-navigation{width:248px;flex:none;height:100%;padding:20px 16px;background:#f4f7ee;border-right:1px solid #dfe6dd;box-sizing:border-box;color:#405b38;overflow:auto}.brand{display:flex;align-items:center;gap:10px;padding:8px 0 42px;font-size:24px;font-weight:650;color:inherit;text-decoration:none}.brand img{width:38px;height:38px}.home-navigation button{display:flex;align-items:center;gap:14px;width:100%;padding:14px 18px;margin:6px 0;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}.home-navigation button.active{background:#e0e9d7;font-weight:600}.home-navigation button:hover{background:#e8efdf}.home-navigation svg{width:19px;height:19px;flex:none}.more-menu{border-top:1px solid #dfe6dd;margin-top:12px;padding-top:8px}.more-menu button{font-size:13px}.home-navigation button:focus-visible{outline:2px solid #397b3e;outline-offset:-2px}
@media(max-width:768px){.home-navigation{position:fixed;z-index:30;inset:auto 0 0;width:100%;height:64px;display:flex;padding:4px 10px;gap:6px;overflow:visible;border-top:1px solid #dfe6dd}.brand{display:none}.home-navigation button{justify-content:center;padding:10px 6px;gap:6px;margin:0;font-size:13px}.more-menu{position:absolute;right:10px;bottom:64px;background:#f4f7ee;border:1px solid #dfe6dd;border-radius:12px;width:210px;padding:8px;margin:0}.more-menu button{justify-content:flex-start;padding:12px}}
</style>
