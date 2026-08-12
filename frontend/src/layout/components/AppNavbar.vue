<template>
  <header class="navbar" :class="{ 'navbar-scrolled': isScrolled }">
    <div class="navbar-inner">
      <router-link to="/" class="navbar-brand">
        <span class="brand-logo">☀️</span>
        <span class="brand-name">向阳学力</span>
      </router-link>

      <nav class="navbar-menu">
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

const isScrolled = ref(false)

function handleScroll() {
  isScrolled.value = window.scrollY > 20
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>

<style scoped>
.navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--navbar-height);
  background: rgba(255, 253, 248, 0.95);
  backdrop-filter: blur(10px);
  z-index: var(--z-navbar);
  transition: box-shadow var(--transition-normal);
}

.navbar-scrolled {
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.06);
}

.navbar-inner {
  max-width: var(--max-content-width);
  height: 100%;
  margin: 0 auto;
  padding: 0 var(--space-lg);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.navbar-brand {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  text-decoration: none;
}

.brand-logo { font-size: 28px; }

.brand-name {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
}

.navbar-menu { display: flex; gap: var(--space-xl); }

.nav-link {
  font-size: var(--font-size-sm);
  color: var(--color-text-regular);
  transition: color var(--transition-fast);
  position: relative;
}

.nav-link::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 0;
  width: 0;
  height: 2px;
  background: var(--color-primary);
  transition: width var(--transition-normal);
}

.nav-link:hover { color: var(--color-primary); }
.nav-link:hover::after { width: 100%; }

.navbar-actions {
  display: flex;
  gap: var(--space-md);
  align-items: center;
}

.nav-btn-login {
  padding: 8px 20px;
  font-size: var(--font-size-sm);
  color: var(--color-text-regular);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-button);
  transition: all var(--transition-fast);
}

.nav-btn-login:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
  background: var(--color-primary-bg);
}

.nav-btn-register {
  padding: 8px 20px;
  font-size: var(--font-size-sm);
  color: var(--color-text-inverse);
  background: var(--color-primary);
  border-radius: var(--radius-button);
  transition: all var(--transition-fast);
}

.nav-btn-register:hover {
  background: var(--color-primary-dark);
  transform: translateY(-1px);
  box-shadow: var(--shadow-primary);
}
</style>
