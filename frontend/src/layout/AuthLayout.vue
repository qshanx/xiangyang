<template>
  <main class="auth-layout" :class="{ 'login-compact': $route.name === 'Login' }">
    <router-link :to="$route.query.homeCoach === 'wrong' ? '/?tab=wrong' : '/'" class="back-link">← 返回官网</router-link>
    <div class="auth-container">
      <div class="auth-card"><router-view /></div>
      <p class="auth-footer">向阳学力 · 让成绩向上，让少年向阳</p>
    </div>
  </main>
</template>

<style scoped>
.auth-layout {
  --color-brand-ink: #0a3375;
  --color-text-primary: #15366a;
  --color-text-regular: #435776;
  --color-text-secondary: #697991;
  --color-text-placeholder: #7c889e;
  --color-border: #dce4ee;
  --color-border-light: #e8edf5;
  --color-bg-card: #fff;
  --color-primary: #ff9200;
  --color-primary-dark: #f06a00;
  --color-primary-bg: #fff6e9;
  --color-warning: #b44820;
  min-height: 100dvh; display: flex; align-items: center; justify-content: center;
  background: #abe0ff url('@/assets/brand/hero-meadow.png') center / cover;
  padding: 78px 24px 28px; position: relative; color: var(--color-text-primary);
}
.back-link { position: absolute; top: 23px; left: 28px; color: #10487e; background: #ffffffdb; border: 1px solid #fff; padding: 8px 18px; border-radius: 99px; font-size: 13px; z-index: 1; }
.back-link:hover { color: #087af5; background: #fff; }
.auth-container { width: 100%; max-width: 650px; }
.auth-card { background: linear-gradient(135deg,#f4fbfff7,#fffffffa 50%); border: 1px solid #fff; border-radius: 38px; padding: 36px 48px; box-shadow: 0 18px 60px #276c9b20; animation: auth-enter .5s ease-out both; }
.auth-footer { text-align: center; margin-top: 20px; font-size: 12px; color: #264f64; text-shadow: 0 1px 3px #fff; }
.auth-card :deep(a:focus-visible), .back-link:focus-visible { outline: 3px solid #1677ed; outline-offset: 4px; }
.auth-card :deep(.register-form .form-input) { min-height: 50px; border-radius: 12px; }
.auth-card :deep(.register-form .btn-register) { min-height: 52px; border-radius: 99px; background: linear-gradient(100deg,#ffac16,#ff7207); }
.auth-card :deep(.register-form .form-section-title) { font-size: 17px; border-bottom: 0; margin-top: 28px; }
@keyframes auth-enter { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
@media (max-width: 640px) { .auth-layout { padding: 76px 16px 24px; align-items: flex-start; background-attachment: scroll; }.auth-card { padding: 27px 23px; border-radius: 27px; }.back-link { left: 16px; top: 18px; }.auth-footer { font-size: 11px; } }

.login-compact { padding: 52px 20px 16px; }
.login-compact .auth-container { max-width: 460px; }
.login-compact .auth-card { padding: 22px 30px; border-radius: 26px; }
.login-compact .auth-footer { margin-top: 12px; font-size: 11px; }
.login-compact :deep(.auth-brand) { --brand-logo-size: 28px; margin-bottom: 10px; }
.login-compact :deep(h1) { font-size: 22px; margin-bottom: 4px; }
.login-compact :deep(.auth-subtitle) { font-size: 13px; margin-bottom: 14px; }
.login-compact :deep(.role-selector) { gap: 10px; }
.login-compact :deep(.role-card) { --role-art-size: 52px; padding: 9px 4px; gap: 4px; border-radius: 14px; }
.login-compact :deep(.role-label) { font-size: 14px; }
.login-compact :deep(.role-hint) { font-size: 11px; margin: 10px 0 14px; }
.login-compact :deep(.form-item) { margin-bottom: 12px; }
/* Keep accessible labels while avoiding duplicate text above the compact inputs. */
.login-compact :deep(.form-item > label) { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.login-compact :deep(.form-input) { height: 44px; font-size: 14px; }
.login-compact :deep(.password-toggle) { top: 1px; height: 42px; }
.login-compact :deep(.form-options) { font-size: 12px; margin: 2px 0 16px; }
.login-compact :deep(.btn-login) { min-height: 46px; font-size: 15px; }
.login-compact :deep(.btn-sun) { font-size: 23px; }
.login-compact :deep(.register-entry) { font-size: 13px; margin-top: 14px; }
.login-compact :deep(.admin-entry) { margin-top: 8px; }
@media (max-width: 640px) {
  .login-compact { padding: 68px 16px 16px; }
  .login-compact .auth-card { padding: 22px; }
}
@media (prefers-reduced-motion: reduce) { .auth-card { animation: none; }.auth-card :deep(*) { animation: none !important; transition: none !important; } }
</style>
