<template>
  <div class="student-card" :class="{ clickable: !!$attrs.onClick }">
    <slot />
  </div>
</template>

<style scoped>
.student-card { background: #fff; border-radius: 14px; padding: 20px; box-shadow: 0 4px 16px rgba(0,0,0,0.04); transition: all 0.2s; }
.student-card.clickable:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.08); }
</style>
