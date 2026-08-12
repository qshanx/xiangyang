<template>
  <div class="not-found">
    <div class="not-found-content">
      <div class="not-found-icon">🌻</div>
      <h1 class="not-found-title">404</h1>
      <p class="not-found-desc">这个页面好像还没种下种子呢</p>
      <router-link to="/" class="not-found-btn">返回首页</router-link>
    </div>
  </div>
</template>

<style scoped>
.not-found {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-bg);
  padding: var(--space-lg);
}

.not-found-content {
  text-align: center;
}

.not-found-icon {
  font-size: 80px;
  margin-bottom: var(--space-lg);
  animation: sway 3s ease-in-out infinite;
}

.not-found-title {
  font-size: var(--font-size-hero);
  color: var(--color-primary);
  margin-bottom: var(--space-md);
}

.not-found-desc {
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-xl);
}

.not-found-btn {
  display: inline-block;
  padding: 12px 32px;
  background: var(--color-primary);
  color: var(--color-text-inverse);
  border-radius: var(--radius-button);
  font-size: var(--font-size-md);
  transition: all var(--transition-fast);
}

.not-found-btn:hover {
  background: var(--color-primary-dark);
  transform: translateY(-2px);
  box-shadow: var(--shadow-primary);
}

@keyframes sway {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(8deg); }
}
</style>
