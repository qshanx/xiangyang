<template>
  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-brand">
        <BrandLogo />
        <p class="footer-slogan">让成绩向上，让少年向阳</p>
      </div>
      <div class="footer-links">
        <div class="footer-col">
          <h4>产品</h4>
          <a href="#features">产品介绍</a>
          <a href="#method">教学理念</a>
          <a href="#grades">适合学段</a>
        </div>
        <div class="footer-col">
          <h4>支持</h4>
          <a href="#">帮助中心</a>
          <a href="#">常见问题</a>
          <a href="#">联系我们</a>
        </div>
        <div class="footer-col">
          <h4>法律</h4>
          <a href="#">用户协议</a>
          <a href="#">隐私政策</a>
        </div>
      </div>
    </div>
    <div class="footer-bottom">
      <p>© 2026 向阳学力 All Rights Reserved</p>
    </div>
  </footer>
</template>

<script setup lang="ts">
import BrandLogo from '@/components/BrandLogo.vue'
</script>

<style scoped>
.footer {
  --color-brand-ink: #123e7b;
  --color-text-primary: #18396b;
  --color-text-secondary: #526780;
  --color-text-placeholder: #61778e;
  --color-border-light: #d9e8f5;
  background: #edf7ff;
  padding: var(--space-3xl) var(--space-lg) var(--space-lg);
  margin-top: auto;
}

.footer-inner {
  max-width: var(--max-content-width);
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  gap: var(--space-2xl);
  padding-bottom: var(--space-xl);
  border-bottom: 1px solid var(--color-border-light);
}

.footer-logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-ink);
}

.footer-logo-img {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  object-fit: cover;
}

.footer-slogan {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-top: var(--space-sm);
}

.footer-links { display: flex; gap: var(--space-2xl); }

.footer-col h4 {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  margin-bottom: var(--space-md);
  color: var(--color-text-primary);
}

.footer-col a {
  display: block;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-sm);
  transition: color var(--transition-fast);
}

.footer-col a:hover { color: var(--color-primary); }

.footer-bottom {
  max-width: var(--max-content-width);
  margin: var(--space-lg) auto 0;
  text-align: center;
  font-size: var(--font-size-xs);
  color: var(--color-text-placeholder);
}

@media (max-width: 768px) {
  .footer-inner { flex-direction: column; gap: var(--space-xl); }
  .footer-links { flex-wrap: wrap; gap: var(--space-xl); }
}
</style>
