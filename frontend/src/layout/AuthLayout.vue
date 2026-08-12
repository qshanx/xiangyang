<template>
  <div class="auth-layout">
    <!-- 返回链接 -->
    <router-link to="/" class="back-link">
      ← 返回官网
    </router-link>

    <!-- 装饰背景元素 -->
    <div class="auth-decoration">
      <div class="deco-circle deco-1"></div>
      <div class="deco-circle deco-2"></div>
      <div class="deco-circle deco-3"></div>
    </div>

    <!-- 表单容器 -->
    <div class="auth-container">
      <div class="auth-card">
        <router-view />
      </div>

      <!-- 底部装饰 -->
      <div class="auth-footer-deco">
        <span class="deco-sunflower">🌻</span>
        <span class="deco-tree">🌱</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth-layout {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-bg) 0%, var(--color-primary-bg) 50%, var(--color-bg) 100%);
  padding: var(--space-lg);
  position: relative;
  overflow: hidden;
}

/* 返回链接 */
.back-link {
  position: absolute;
  top: var(--space-lg);
  left: var(--space-lg);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  transition: color var(--transition-fast);
  z-index: 1;
}

.back-link:hover {
  color: var(--color-primary);
}

/* 装饰元素 */
.auth-decoration {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.deco-circle {
  position: absolute;
  border-radius: 50%;
  opacity: 0.15;
}

.deco-1 {
  width: 400px;
  height: 400px;
  background: var(--color-primary);
  top: -100px;
  right: -100px;
}

.deco-2 {
  width: 250px;
  height: 250px;
  background: var(--color-secondary);
  bottom: -50px;
  left: -80px;
}

.deco-3 {
  width: 150px;
  height: 150px;
  background: var(--color-primary);
  bottom: 20%;
  right: 10%;
}

/* 表单容器 */
.auth-container {
  width: 100%;
  max-width: var(--auth-form-width);
  z-index: 1;
}

.auth-card {
  background: var(--color-bg-card);
  border-radius: var(--radius-xl);
  padding: var(--space-2xl) var(--space-xl);
  box-shadow: var(--shadow-lg);
}

/* 底部装饰 */
.auth-footer-deco {
  text-align: center;
  margin-top: var(--space-lg);
  font-size: 24px;
  display: flex;
  gap: var(--space-md);
  justify-content: center;
  opacity: 0.6;
}

.deco-sunflower {
  animation: sway 3s ease-in-out infinite;
}

.deco-tree {
  animation: sway 3s ease-in-out infinite 0.5s;
}

@keyframes sway {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(5deg); }
}
</style>
