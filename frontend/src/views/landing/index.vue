<template>
  <div class="landing-page">

    <!-- ════ HERO SECTION — 官网主视觉风格 ════ -->
    <section class="hero-section">
      <!-- 蓝天绿野背景 -->
      <div class="hero-bg" :style="{ backgroundImage: `url(${heroMeadow})` }"></div>
      <div class="hero-bg-mask"></div>

      <!-- Content -->
      <div class="hero-content page-container">
        <span class="hero-badge">智慧学习 · 相伴成长</span>
        <h1 class="hero-title">
          <span class="hero-title-navy">让成绩向上，</span><span class="hero-title-gradient">让少年向阳</span>
        </h1>
        <p class="hero-desc">陪伴每一个孩子发现潜力，提升学力，快乐成长</p>
        <p class="hero-sub">小初高 · 智能学习成长平台</p>

        <!-- 四个特性小卡 -->
        <div class="hero-features">
          <div class="hero-feature">
            <span class="hf-icon hf-icon-blue"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
            <span class="hf-title">高效学习</span>
            <span class="hf-desc">效果看得见</span>
          </div>
          <div class="hero-feature">
            <span class="hf-icon hf-icon-orange"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg></span>
            <span class="hf-title">省时省力</span>
            <span class="hf-desc">提升更轻松</span>
          </div>
          <div class="hero-feature">
            <span class="hf-icon hf-icon-green"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg></span>
            <span class="hf-title">个性化学习</span>
            <span class="hf-desc">定制专属方案</span>
          </div>
          <div class="hero-feature">
            <span class="hf-icon hf-icon-navy"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg></span>
            <span class="hf-title">精准定位问题</span>
            <span class="hf-desc">科学分析诊断</span>
          </div>
        </div>

        <div class="hero-actions">
          <router-link to="/register" class="btn-primary">
            <svg viewBox="0 0 20 20" width="18" height="18" style="vertical-align:middle;margin-right:6px"><path d="M10 2a1 1 0 011 1v6h6a1 1 0 110 2h-6v6a1 1 0 11-2 0v-6H3a1 1 0 010-2h6V3a1 1 0 011-1z" fill="currentColor"/></svg>
            开始使用
          </router-link>
          <a href="#features" class="btn-outline">
            <svg viewBox="0 0 20 20" width="16" height="16" style="vertical-align:middle;margin-right:6px"><circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.15"/><path d="M8 6l5 4-5 4V6z" fill="currentColor"/></svg>
            了解更多
          </a>
        </div>
      </div>

      <!-- 底部数据条 -->
      <div class="hero-stats page-container">
        <div class="hero-stats-inner">
          <div class="stat-item">
            <span class="stat-ico stat-ico-blue"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg></span>
            <div class="stat-txt"><strong>50万+</strong><span>学生在使用</span></div>
          </div>
          <div class="stat-item">
            <span class="stat-ico stat-ico-green"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/><path d="M9 12l2 2 4-4"/></svg></span>
            <div class="stat-txt"><strong>5000+</strong><span>学校的信赖选择</span></div>
          </div>
          <div class="stat-item">
            <span class="stat-ico stat-ico-orange"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10"/><path d="M18 20V5"/><path d="M6 20v-4"/></svg></span>
            <div class="stat-txt"><strong>98%</strong><span>家长满意度</span></div>
          </div>
          <div class="stat-item">
            <span class="stat-ico stat-ico-navy"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="6"/><path d="M8.5 13.5L7 22l5-3 5 3-1.5-8.5"/></svg></span>
            <div class="stat-txt"><strong>持续提升</strong><span>学力与成长</span></div>
          </div>
        </div>
      </div>
    </section>

    <!-- ════ 七步流 ════ -->
    <section id="method" class="section step-flow-section">
      <div class="page-container">
        <h2 class="section-title">
          <svg viewBox="0 0 24 24" width="22" height="22" style="vertical-align:middle;margin-right:8px"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>
          向阳七步成长学习法
        </h2>
        <div class="ornament-line"></div>
        <div class="steps">
          <div class="step-item" v-for="(step, i) in steps" :key="i">
            <div class="step-icon" v-html="step.icon"></div>
            <div class="step-label">{{ step.label }}</div>
            <div class="step-desc">{{ step.desc }}</div>
            <div class="step-arrow" v-if="i < steps.length - 1" v-html="stepArrow"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- ════ 优势 ════ -->
    <section id="features" class="section advantage-section">
      <div class="page-container">
        <h2 class="section-title">
          <svg viewBox="0 0 24 24" width="22" height="22" style="vertical-align:middle;margin-right:8px"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="currentColor"/></svg>
          向阳学力的独特之处
        </h2>
        <div class="ornament-line"></div>
        <div class="advantage-cards">
          <div class="advantage-card" v-for="item in advantages" :key="item.title">
            <div class="adv-icon" v-html="item.icon"></div>
            <h3 class="adv-title">{{ item.title }}</h3>
            <p class="adv-desc">{{ item.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ════ 学段 ════ -->
    <section id="grades" class="section grade-section">
      <div class="page-container">
        <h2 class="section-title">
          <svg viewBox="0 0 24 24" width="22" height="22" style="vertical-align:middle;margin-right:8px"><path d="M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zm0 4v2h14V7H5zm0 4v2h14v-2H5zm0 4v2h7v-2H5z" fill="currentColor"/></svg>
          适合学段
        </h2>
        <div class="ornament-line"></div>
        <div class="grade-grid">
          <div class="grade-card" v-for="grade in grades" :key="grade.id">{{ grade.name }}</div>
        </div>
      </div>
    </section>

    <!-- ════ 家长好评 ════ -->
    <section class="section testimonial-section">
      <div class="page-container">
        <h2 class="section-title">
          <svg viewBox="0 0 24 24" width="22" height="22" style="vertical-align:middle;margin-right:8px"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z" fill="currentColor"/></svg>
          家长见证
        </h2>
        <div class="ornament-line"></div>
        <div class="testimonial-cards">
          <div class="testimonial-card">
            <div class="testi-stars" v-html="stars"></div>
            <p class="testi-text">孩子学习自觉了很多，每天主动打开向阳学力</p>
            <p class="testi-author">—— 李爸爸</p>
          </div>
          <div class="testimonial-card">
            <div class="testi-stars" v-html="stars"></div>
            <p class="testi-text">成绩提高了，孩子也更自信了</p>
            <p class="testi-author">—— 王妈妈</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ════ 底部 ════ -->
    <section class="section cta-section">
      <div class="page-container">
        <h2 class="cta-title">
          <svg viewBox="0 0 24 24" width="24" height="24" style="vertical-align:middle;margin-right:10px"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z" fill="currentColor"/></svg>
          现在就开启孩子的向阳成长之旅
        </h2>
        <router-link to="/register" class="btn-primary btn-cta">
          <svg viewBox="0 0 20 20" width="18" height="18" style="vertical-align:middle;margin-right:8px"><path d="M10 2a1 1 0 011 1v6h6a1 1 0 110 2h-6v6a1 1 0 11-2 0v-6H3a1 1 0 010-2h6V3a1 1 0 011-1z" fill="currentColor"/></svg>
          免费试用
        </router-link>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import heroMeadow from '@/assets/brand/hero-meadow.png'

const steps = [
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>', label: '学', desc: '预习新课，掌握知识' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>', label: '练', desc: '同步练习，巩固所学' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 12l2 2 4-4"/></svg>', label: '测', desc: '阶段测验，检验成果' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>', label: '问', desc: '不懂就问，学习陪伴' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg>', label: '错', desc: '收集错题，精准攻克' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10"/><path d="M18 20V5"/><path d="M6 20v-4"/></svg>', label: '评', desc: '多维评估，看见成长' },
  { icon: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>', label: '长', desc: '点滴积累，向阳生长' },
]

const advantages = [
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFF6E0"/><path d="M16 20l8-6 8 6v10a2 2 0 01-2 2H18a2 2 0 01-2-2V20z" fill="#FF9500"/><path d="M20 22h8M20 26h6M20 30h4" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>', title: '知识花园', desc: '汇集优质教学资源，贴合教材版本同步更新' },
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#F0F7E4"/><circle cx="24" cy="20" r="8" fill="#7CB518"/><path d="M24 30l-8 12h16l-8-12z" fill="#7CB518"/><path d="M24 10v4M24 26v2M18 16l3 3M27 16l-3 3" stroke="#7CB518" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/></svg>', title: '专属向导', desc: '为每个孩子定制学习路径与方法，因材施教' },
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFF6E0"/><circle cx="24" cy="18" r="6" fill="#FF7A00"/><ellipse cx="24" cy="32" rx="10" ry="6" fill="#FF9500"/><rect x="19" y="28" width="10" height="2" rx="1" fill="#fff"/><line x1="24" y1="24" x2="24" y2="28" stroke="#FF7A00" stroke-width="1.5"/></svg>', title: '成长大脑', desc: '智能分析学习数据，给出成长建议报告' },
]

const grades = [
  { id: 1, name: '三年级' }, { id: 2, name: '四年级' }, { id: 3, name: '五年级' },
  { id: 4, name: '六年级' }, { id: 5, name: '七年级' }, { id: 6, name: '八年级' }, { id: 7, name: '九年级' },
]

const stars = Array(5).fill('').map(() => '<svg viewBox="0 0 20 20" width="16" height="16" style="display:inline;color:#FF9500"><path d="M10 1l2.39 4.84L18 6.68l-4 3.88.94 5.5L10 13.43l-4.94 2.63.94-5.5-4-3.88 5.61-.84L10 1z" fill="currentColor"/></svg>').join('')

const stepArrow = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 12h14M13 5l7 7-7 7" stroke="#FF9500" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
</script>

<style scoped>
/* ════ HERO ════ */
.hero-section {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 40px;
  overflow: hidden;
  padding-top: var(--navbar-height);
  padding-bottom: var(--space-2xl);
}

.hero-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center 30%;
  pointer-events: none;
}

.hero-bg-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(255,255,255,.78) 0%, rgba(255,255,255,.38) 45%, rgba(255,255,255,.02) 75%);
  pointer-events: none;
}

.hero-content {
  position: relative;
  z-index: 1;
  width: 100%;
  padding-top: var(--space-3xl);
}

.hero-badge {
  display: inline-block;
  padding: 6px 16px;
  border-radius: 999px;
  background: var(--color-secondary-bg);
  border: 1px solid var(--color-border);
  color: var(--color-secondary-dark);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 1px;
  margin-bottom: var(--space-lg);
}

.hero-title {
  font-size: var(--font-size-hero);
  font-weight: var(--font-weight-black);
  margin-bottom: var(--space-md);
  line-height: 1.25;
}

.hero-title-navy { color: var(--color-brand-ink); display: inline-block; }

.hero-title-gradient {
  display: inline-block;
  background: linear-gradient(100deg, var(--color-secondary) 10%, var(--color-brand-blue) 90%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero-desc {
  font-size: var(--font-size-lg);
  color: var(--color-text-regular);
  margin-bottom: var(--space-sm);
}

.hero-sub {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  letter-spacing: 2px;
  margin-bottom: var(--space-xl);
}

/* 四个特性小卡 */
.hero-features {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 200px));
  gap: var(--space-md);
  margin-bottom: var(--space-xl);
}

.hero-feature {
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  border-radius: var(--radius-lg);
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-normal);
}

.hero-feature:hover { transform: translateY(-4px); box-shadow: var(--shadow-card-hover); }

.hf-icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

.hf-icon-blue { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); }
.hf-icon-orange { background: var(--color-primary-bg); color: var(--color-primary-dark); }
.hf-icon-green { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.hf-icon-navy { background: #E8F5FD; color: var(--color-brand-blue-dark); }

.hf-title { font-size: var(--font-size-sm); font-weight: var(--font-weight-bold); color: var(--color-text-primary); }
.hf-desc { font-size: var(--font-size-xs); color: var(--color-text-secondary); }

.hero-actions {
  display: flex;
  gap: var(--space-md);
}

/* 底部数据条：外层只做版心定位，内层才是可见卡片（880px，左缘与特性卡行对齐） */
.hero-stats {
  position: relative;
  z-index: 1;
  width: 100%;
  margin-top: 0;
  margin-bottom: var(--space-xl);
}

.hero-stats-inner {
  max-width: 880px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(8px);
  border: 1px solid var(--color-border);
  border-radius: 18px;
  box-shadow: 0 14px 34px rgba(124, 181, 24, .16);
  padding: 18px 28px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-md);
}

.stat-item { display: flex; align-items: center; gap: 12px; }
.stat-item + .stat-item { border-left: 1px solid var(--color-border-light); padding-left: var(--space-md); }

.stat-ico {
  width: 42px;
  height: 42px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.stat-ico-blue { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); }
.stat-ico-green { background: var(--color-secondary-bg); color: var(--color-secondary-dark); }
.stat-ico-orange { background: var(--color-primary-bg); color: var(--color-primary-dark); }
.stat-ico-navy { background: #E8F5FD; color: var(--color-brand-blue-dark); }

.stat-txt { display: flex; flex-direction: column; }
.stat-txt strong { font-size: var(--font-size-xl); font-weight: 900; color: var(--color-brand-ink); line-height: 1.2; }
.stat-txt span { font-size: var(--font-size-xs); color: var(--color-text-regular); }

/* ════ Buttons ════ */
.btn-primary, .btn-outline {
  display: inline-flex;
  align-items: center;
  padding: 14px 34px;
  border-radius: 999px;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
  text-decoration: none;
  transition: all var(--transition-fast);
}

.btn-primary {
  background: linear-gradient(120deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-text-inverse);
  box-shadow: 0 6px 18px rgba(255, 149, 0, 0.35);
}

.btn-primary:hover {
  transform: translateY(-3px);
  box-shadow: 0 10px 26px rgba(255, 149, 0, 0.45);
}

.btn-outline {
  background: rgba(255, 255, 255, 0.85);
  color: var(--color-brand-blue-dark);
  border: 1.5px solid var(--color-brand-blue);
}

.btn-outline:hover {
  background: var(--color-brand-blue-bg);
  transform: translateY(-2px);
}

/* ════ 七步流 ════ */
.step-flow-section { background: var(--color-bg); }

.steps {
  display: flex;
  justify-content: center;
  gap: var(--space-md);
  flex-wrap: wrap;
}

.step-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  min-width: 80px;
}

.step-icon {
  width: 56px;
  height: 56px;
  background: var(--color-primary-bg);
  border-radius: var(--radius-round);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-sm);
  transition: all var(--transition-normal);
  color: var(--color-primary-dark);
}

.step-item:hover .step-icon {
  background: var(--color-primary);
  color: #fff;
  transform: scale(1.1);
  box-shadow: var(--shadow-primary);
}

.step-label { font-size: var(--font-size-lg); font-weight: var(--font-weight-bold); color: var(--color-text-primary); margin-bottom: var(--space-xs); }
.step-desc { font-size: var(--font-size-xs); color: var(--color-text-secondary); text-align: center; max-width: 80px; }

.step-arrow {
  position: absolute;
  right: -16px;
  top: 16px;
}

/* ════ 优势 ════ */
.advantage-section { background: var(--color-bg-secondary); }
.advantage-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-xl); }

.advantage-card {
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  padding: var(--space-xl);
  text-align: center;
  border-top: 3px solid var(--color-primary);
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-normal);
}

.advantage-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-card-hover); }

.adv-icon { display: flex; justify-content: center; margin-bottom: var(--space-md); }
.adv-title { font-size: var(--font-size-xl); color: var(--color-text-primary); margin-bottom: var(--space-sm); }
.adv-desc { font-size: var(--font-size-sm); color: var(--color-text-secondary); line-height: 1.6; }

/* ════ 学段 ════ */
.grade-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-md); }

.grade-card {
  padding: 16px 28px;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--font-size-md);
  color: var(--color-text-regular);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.grade-card:hover { border-color: var(--color-primary); color: var(--color-primary); transform: translateY(-2px); box-shadow: var(--shadow-primary); }

/* ════ 家长好评 ════ */
.testimonial-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-xl); max-width: 800px; margin: 0 auto; }

.testimonial-card {
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  padding: var(--space-xl);
  border-left: 4px solid var(--color-primary);
  box-shadow: var(--shadow-sm);
}

.testi-stars { margin-bottom: var(--space-sm); }
.testi-text { font-size: var(--font-size-sm); color: var(--color-text-regular); line-height: 1.8; margin-bottom: var(--space-sm); font-style: italic; }
.testi-author { font-size: var(--font-size-xs); color: var(--color-text-secondary); text-align: right; }

/* ════ 底部 ════ */
.cta-section { text-align: center; background: linear-gradient(135deg, var(--color-primary-bg), var(--color-secondary-bg)); }

.cta-title {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-ink);
  margin-bottom: var(--space-xl);
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-cta { font-size: var(--font-size-lg) !important; padding: 16px 48px !important; }

/* ════ 公共样式 ════ */
.section { padding: var(--space-3xl) 0; }

.section-title {
  text-align: center;
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-ink);
  margin-bottom: var(--space-2xl);
  display: flex;
  align-items: center;
  justify-content: center;
}

.ornament-line { width: 60px; height: 3px; background: linear-gradient(90deg, var(--color-primary), var(--color-secondary)); border-radius: 2px; margin: var(--space-md) auto var(--space-2xl); }

/* ════ 动画 ════ */
@keyframes sway { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(6deg); } }

/* ════ 响应式 ════ */
@media (max-width: 768px) {
  .advantage-cards { grid-template-columns: 1fr; }
  .testimonial-cards { grid-template-columns: 1fr; }
  .hero-title { font-size: var(--font-size-3xl); }
  .hero-features { grid-template-columns: repeat(2, 1fr); }
  .hero-stats-inner { grid-template-columns: repeat(2, 1fr); row-gap: var(--space-lg); }
  .stat-item + .stat-item { border-left: 0; padding-left: 0; }
  .hero-bg-mask { background: linear-gradient(180deg, rgba(255,255,255,.85) 0%, rgba(255,255,255,.6) 60%, rgba(255,255,255,.2) 100%); }
  .step-arrow { display: none; }
}
</style>
