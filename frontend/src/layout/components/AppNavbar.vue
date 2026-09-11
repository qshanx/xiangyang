<template>
  <header class="navbar" :class="{ 'navbar-scrolled': isScrolled }">
    <div class="navbar-inner">
      <router-link to="/" class="navbar-brand" aria-label="向阳学力首页"><BrandLogo /></router-link>
      <nav class="navbar-menu" aria-label="官网导航">
        <a href="#hero-title" class="nav-link nav-home" aria-current="page">首页</a>
        <a href="#features" class="nav-link">产品介绍</a>
        <a href="#method" class="nav-link">教学理念</a>
        <a href="#grades" class="nav-link">适合学段</a>
        <a href="#about" class="nav-link">关于我们</a>
      </nav>
      <div class="navbar-actions">
        <router-link to="/login" class="nav-btn-login">登录</router-link>
        <router-link to="/register" class="nav-btn-register">注册</router-link>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import BrandLogo from '@/components/BrandLogo.vue'
const isScrolled = ref(false)
function handleScroll() { isScrolled.value = window.scrollY > 20 }
onMounted(() => {
  handleScroll()
  window.addEventListener('scroll', handleScroll, { passive: true })
})
onUnmounted(() => window.removeEventListener('scroll', handleScroll))
</script>

<style scoped>
.navbar { position: fixed; top: 12px; left: 12px; right: 12px; max-width: 1600px; margin: auto; height: 92px; background: #fffffff0; border: 1px solid #fff; border-radius: 25px; z-index: var(--z-navbar); transition: box-shadow .2s; }
.navbar-scrolled { box-shadow: 0 6px 25px #1b62931f; background: #fffffff7; }
.navbar-inner { height: 100%; padding: 0 36px; display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.navbar-brand { flex-shrink: 0; --brand-logo-size: 31px; }
.navbar-menu { display: flex; align-items: center; gap: clamp(20px, 2.7vw, 42px); }
.nav-link { color: #18315f; font-size: 14px; font-weight: 600; padding: 12px 0; position: relative; white-space: nowrap; }
.nav-link:hover, .nav-home { color: #087aff; }.nav-home::after { content: ''; position: absolute; bottom: 2px; left: 0; right: 0; height: 3px; border-radius: 3px; background: #087aff; }
.navbar-actions { display: flex; gap: 16px; align-items: center; }.nav-btn-login,.nav-btn-register { padding: 9px 27px; border-radius: 99px; font-size: 14px; font-weight: 600; white-space: nowrap; transition: transform .2s, box-shadow .2s; }
.nav-btn-login { color: #0675f6; border: 1px solid #4b97ff; background: #f5fbff; }.nav-btn-register { color: #fff; background: linear-gradient(110deg,#ffb200,#ff6500); box-shadow: 0 4px 10px #ff960032; }.nav-btn-login:hover,.nav-btn-register:hover { transform: translateY(-2px); box-shadow: 0 5px 14px #2c79cb1f; }
a:focus-visible { outline: 3px solid #087aff; outline-offset: 4px; }
@media (max-width: 1100px) { .navbar-inner { padding-inline: 24px; gap: 20px; }.navbar-brand { --brand-logo-size: 26px; }.navbar-menu { gap: 22px; }.nav-link { font-size: 12px; }.navbar-actions { gap: 10px; }.nav-btn-login,.nav-btn-register { padding: 8px 20px; } }
@media (max-width: 900px) { .navbar { height: 108px; }.navbar-inner { height: 65px; }.navbar-menu { position: absolute; bottom: 8px; left: 18px; right: 18px; display: flex; justify-content: center; gap: 30px; }.nav-link { padding: 5px 0; font-size: 12px; }.nav-home::after { bottom: 0; } }
@media (max-width: 480px) { .navbar { height: 108px; top: 10px; left: 10px; right: 10px; border-radius: 18px; }.navbar-inner { padding-inline: 12px; gap: 10px; }.navbar-menu { gap: 22px; }.nav-link { font-size: 11px; }.navbar-brand { --brand-logo-size: 21px; }.navbar-actions { gap: 8px; }.nav-btn-login,.nav-btn-register { padding: 7px 15px; font-size: 12px; } }
@media (prefers-reduced-motion: reduce) { .navbar,a { transition: none; } }
</style>
