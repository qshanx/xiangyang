<template>
  <div class="landing-page">

    <!-- ════ HERO SECTION — SVG ILLUSTRATION STYLE ════ -->
    <section class="hero-section">
      <!-- Sky gradient background -->
      <div class="hero-sky-bg"></div>

      <!-- Sun (SVG) -->
      <div class="hero-sun-container">
        <svg viewBox="0 0 160 160" class="hero-sun-svg">
          <defs>
            <radialGradient id="sunGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFF2C9" />
              <stop offset="60%" stop-color="#FFD93D" />
              <stop offset="100%" stop-color="#FFB84D" stop-opacity="0" />
            </radialGradient>
          </defs>
          <!-- Rays -->
          <g opacity="0.2" class="sun-rays">
            <line x1="80" y1="5" x2="80" y2="25" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="80" y1="135" x2="80" y2="155" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="5" y1="80" x2="25" y2="80" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="135" y1="80" x2="155" y2="80" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="22" y1="22" x2="36" y2="36" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="124" y1="124" x2="138" y2="138" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="124" y1="22" x2="138" y2="36" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
            <line x1="22" y1="124" x2="36" y2="138" stroke="#FFB84D" stroke-width="3" stroke-linecap="round"/>
          </g>
          <!-- Sun body -->
          <circle cx="80" cy="80" r="40" fill="url(#sunGrad)" />
          <circle cx="80" cy="80" r="28" fill="#FFD93D" />
          <circle cx="70" cy="72" r="5" fill="#FFEDB3" opacity="0.6"/>
          <circle cx="88" cy="68" r="3" fill="#FFEDB3" opacity="0.5"/>
          <circle cx="82" cy="88" r="4" fill="#FFEDB3" opacity="0.4"/>
        </svg>
      </div>

      <!-- Clouds (SVG) -->
      <div class="hero-cloud cloud-1">
        <svg viewBox="0 0 120 60" width="120" height="60">
          <ellipse cx="40" cy="40" rx="35" ry="20" fill="white" opacity="0.8"/>
          <ellipse cx="65" cy="30" rx="30" ry="22" fill="white" opacity="0.85"/>
          <ellipse cx="85" cy="38" rx="28" ry="18" fill="white" opacity="0.8"/>
          <ellipse cx="55" cy="42" rx="40" ry="15" fill="#F0F8FF" opacity="0.5"/>
        </svg>
      </div>
      <div class="hero-cloud cloud-2">
        <svg viewBox="0 0 100 50" width="90" height="45">
          <ellipse cx="35" cy="33" rx="28" ry="16" fill="white" opacity="0.75"/>
          <ellipse cx="55" cy="25" rx="25" ry="18" fill="white" opacity="0.8"/>
          <ellipse cx="70" cy="32" rx="22" ry="14" fill="white" opacity="0.75"/>
        </svg>
      </div>

      <!-- Content -->
      <div class="hero-content">
        <!-- Children illustrations (SVG) -->
        <div class="hero-children">
          <!-- Child 1: Reading -->
          <div class="child-figure">
            <svg viewBox="0 0 50 60" width="40" height="48">
              <circle cx="25" cy="12" r="8" fill="#F5A623"/>
              <path d="M25 20c-8 0-15 6-15 14h30c0-8-7-14-15-14z" fill="#F5A623"/>
              <rect x="18" y="28" width="14" height="6" rx="1" fill="#6FCF97"/>
              <rect x="22" y="22" width="6" height="12" rx="1" fill="#FFB84D"/>
            </svg>
            <span class="child-label">阅读</span>
          </div>
          <!-- Child 2: Writing -->
          <div class="child-figure">
            <svg viewBox="0 0 50 60" width="40" height="48">
              <circle cx="25" cy="12" r="8" fill="#6FCF97"/>
              <path d="M25 20c-8 0-15 6-15 14h30c0-8-7-14-15-14z" fill="#6FCF97"/>
              <rect x="16" y="28" width="18" height="4" rx="1" fill="#fff"/>
              <rect x="18" y="27" width="3" height="6" rx="0.5" fill="#FFB84D"/>
            </svg>
            <span class="child-label">书写</span>
          </div>
          <!-- Child 3: Running -->
          <div class="child-figure">
            <svg viewBox="0 0 50 60" width="40" height="48">
              <circle cx="25" cy="12" r="8" fill="#409EFF"/>
              <path d="M25 22c-6 0-12 5-12 12h24c0-7-6-12-12-12z" fill="#409EFF"/>
              <path d="M20 32l-3 12h5l1-8 3 8h5l-3-12" fill="#409EFF" opacity="0.8"/>
            </svg>
            <span class="child-label">运动</span>
          </div>
          <!-- Child 4: Talking -->
          <div class="child-figure">
            <svg viewBox="0 0 50 60" width="40" height="48">
              <circle cx="25" cy="12" r="8" fill="#E6A23C"/>
              <path d="M25 20c-8 0-15 6-15 14h30c0-8-7-14-15-14z" fill="#E6A23C"/>
              <ellipse cx="25" cy="32" rx="10" ry="5" fill="#fff" opacity="0.6"/>
              <path d="M20 30l3 4 6-6" stroke="#E6A23C" stroke-width="1.5" fill="none"/>
            </svg>
            <span class="child-label">交流</span>
          </div>
        </div>

        <!-- Parents (SVG) -->
        <div class="hero-parents">
          <svg viewBox="0 0 120 40" width="120" height="40">
            <!-- Parent 1 -->
            <circle cx="35" cy="10" r="7" fill="#FFB84D"/>
            <path d="M35 18c-7 0-13 5-13 12h26c0-7-6-12-13-12z" fill="#FFB84D"/>
            <!-- Parent 2 -->
            <circle cx="85" cy="10" r="7" fill="#6FCF97"/>
            <path d="M85 18c-7 0-13 5-13 12h26c0-7-6-12-13-12z" fill="#6FCF97"/>
            <!-- Child in middle (small) -->
            <circle cx="60" cy="22" r="5" fill="#F5A623"/>
            <path d="M60 28c-4 0-7 3-7 7h14c0-4-3-7-7-7z" fill="#F5A623"/>
            <!-- Arms connecting (parental care) -->
            <path d="M35 24c5 3 15 3 20 0" stroke="#FFB84D" stroke-width="1.2" fill="none" opacity="0.5"/>
            <path d="M85 24c-5 3-15 3-20 0" stroke="#6FCF97" stroke-width="1.2" fill="none" opacity="0.5"/>
          </svg>
        </div>

        <h1 class="hero-title">让成绩向上，让少年向阳</h1>
        <p class="hero-desc">陪伴每一个孩子发现潜力，提升学力，快乐成长</p>
        <p class="hero-sub">小学三年级 — 九年级 · 智能学习成长平台</p>
        <div class="hero-actions">
          <router-link to="/register" class="btn-primary">
            <svg viewBox="0 0 20 20" width="18" height="18" style="vertical-align:middle;margin-right:6px"><path d="M10 2a1 1 0 011 1v6h6a1 1 0 110 2h-6v6a1 1 0 11-2 0v-6H3a1 1 0 010-2h6V3a1 1 0 011-1z" fill="currentColor"/></svg>
            开始使用
          </router-link>
          <a href="#features" class="btn-outline">
            <svg viewBox="0 0 20 20" width="18" height="18" style="vertical-align:middle;margin-right:6px"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 7a1 1 0 012 0v4a1 1 0 01-2 0V7zm1 8a1 1 0 100-2 1 1 0 000 2z" fill="currentColor"/></svg>
            了解更多
          </a>
        </div>
      </div>

      <!-- Grass -->
      <div class="hero-grass">
        <svg viewBox="0 0 1440 120" preserveAspectRatio="none" class="grass-svg">
          <path d="M0,80 Q240,20 480,60 T960,40 T1440,70 L1440,120 L0,120 Z" fill="#7ECBA1"/>
          <path d="M0,95 Q300,50 600,75 T1200,65 T1440,90 L1440,120 L0,120 Z" fill="#6FCF97" opacity="0.6"/>
        </svg>
      </div>

      <!-- Flowers (SVG) -->
      <div class="hero-flowers">
        <svg viewBox="0 0 30 30" width="28" height="28" class="flower">
          <circle cx="15" cy="20" r="3" fill="#6FCF97"/>
          <circle cx="12" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="18" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="15" cy="12" r="4" fill="#FFD89A"/>
          <circle cx="15" cy="15" r="2.5" fill="#E6A030"/>
        </svg>
        <svg viewBox="0 0 30 30" width="24" height="24" class="flower flower-offset">
          <circle cx="15" cy="20" r="2.5" fill="#6FCF97"/>
          <circle cx="12.5" cy="15.5" r="3.5" fill="#FF8A80"/>
          <circle cx="17.5" cy="15.5" r="3.5" fill="#FF8A80"/>
          <circle cx="15" cy="12.5" r="3.5" fill="#FFAB91"/>
          <circle cx="15" cy="15" r="2" fill="#E6A030"/>
        </svg>
        <svg viewBox="0 0 30 30" width="28" height="28" class="flower">
          <circle cx="15" cy="20" r="3" fill="#6FCF97"/>
          <circle cx="12" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="18" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="15" cy="12" r="4" fill="#FFD89A"/>
          <circle cx="15" cy="15" r="2.5" fill="#E6A030"/>
        </svg>
        <svg viewBox="0 0 30 30" width="22" height="22" class="flower flower-sm">
          <circle cx="15" cy="19" r="2" fill="#6FCF97"/>
          <circle cx="15" cy="15" r="6" fill="#FFB84D" opacity="0.8"/>
          <circle cx="15" cy="15" r="2.5" fill="#E6A030"/>
        </svg>
        <svg viewBox="0 0 30 30" width="28" height="28" class="flower">
          <circle cx="15" cy="20" r="3" fill="#6FCF97"/>
          <circle cx="12" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="18" cy="15" r="4" fill="#FFB84D"/>
          <circle cx="15" cy="12" r="4" fill="#FFD89A"/>
          <circle cx="15" cy="15" r="2.5" fill="#E6A030"/>
        </svg>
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
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFF5E6"/><path d="M16 20l8-6 8 6v10a2 2 0 01-2 2H18a2 2 0 01-2-2V20z" fill="#FFB84D"/><path d="M20 22h8M20 26h6M20 30h4" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>', title: '知识花园', desc: '汇集优质教学资源，贴合教材版本同步更新' },
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#F0FAF4"/><circle cx="24" cy="20" r="8" fill="#6FCF97"/><path d="M24 30l-8 12h16l-8-12z" fill="#6FCF97"/><path d="M24 10v4M24 26v2M18 16l3 3M27 16l-3 3" stroke="#6FCF97" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/></svg>', title: '专属向导', desc: '为每个孩子定制学习路径与方法，因材施教' },
  { icon: '<svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFF5E6"/><circle cx="24" cy="18" r="6" fill="#E6A030"/><ellipse cx="24" cy="32" rx="10" ry="6" fill="#FFB84D"/><rect x="19" y="28" width="10" height="2" rx="1" fill="#fff"/><line x1="24" y1="24" x2="24" y2="28" stroke="#E6A030" stroke-width="1.5"/></svg>', title: '成长大脑', desc: '智能分析学习数据，给出成长建议报告' },
]

const grades = [
  { id: 1, name: '三年级' }, { id: 2, name: '四年级' }, { id: 3, name: '五年级' },
  { id: 4, name: '六年级' }, { id: 5, name: '七年级' }, { id: 6, name: '八年级' }, { id: 7, name: '九年级' },
]

const stars = Array(5).fill('').map(() => '<svg viewBox="0 0 20 20" width="16" height="16" style="display:inline;color:#FFB84D"><path d="M10 1l2.39 4.84L18 6.68l-4 3.88.94 5.5L10 13.43l-4.94 2.63.94-5.5-4-3.88 5.61-.84L10 1z" fill="currentColor"/></svg>').join('')

const stepArrow = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 12h14M13 5l7 7-7 7" stroke="#FFB84D" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
</script>

<style scoped>
/* ════ HERO ════ */
.hero-section {
  position: relative;
  min-height: 85vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.hero-sky-bg {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #E8F4FD 0%, #FEF9E7 50%, #FFFDF8 100%);
  pointer-events: none;
}

.hero-sun-container {
  position: absolute;
  top: 5%;
  right: 12%;
  width: 140px;
  height: 140px;
  pointer-events: none;
  animation: sun-pulse 4s ease-in-out infinite;
}

.hero-sun-svg { width: 100%; height: 100%; }

.sun-rays { animation: sun-rotate 8s linear infinite; transform-origin: 80px 80px; }

.hero-cloud { position: absolute; pointer-events: none; opacity: 0.85; }

.cloud-1 { top: 10%; left: 8%; animation: cloud-drift 7s ease-in-out infinite; }

.cloud-2 { top: 22%; left: 35%; animation: cloud-drift 9s ease-in-out infinite 2s; }

.hero-content {
  position: relative;
  z-index: 1;
  text-align: center;
  padding: var(--space-xl);
  max-width: 700px;
}

.hero-children {
  display: flex;
  justify-content: center;
  gap: 28px;
  margin-bottom: var(--space-lg);
}

.child-figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  animation: child-bob 3s ease-in-out infinite;
}

.child-figure:nth-child(2) { animation-delay: 0.4s; }
.child-figure:nth-child(3) { animation-delay: 0.8s; }
.child-figure:nth-child(4) { animation-delay: 1.2s; }

.child-label {
  font-size: 11px;
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

.hero-parents {
  margin-bottom: var(--space-lg);
  opacity: 0.7;
  display: flex;
  justify-content: center;
}

.hero-title {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  margin-bottom: var(--space-md);
  line-height: 1.3;
}

.hero-desc {
  font-size: var(--font-size-lg);
  color: var(--color-text-regular);
  margin-bottom: var(--space-sm);
}

.hero-sub {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-xl);
}

.hero-actions {
  display: flex;
  gap: var(--space-md);
  justify-content: center;
}

/* Grass */
.hero-grass {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 120px;
  pointer-events: none;
}

.grass-svg { width: 100%; height: 100%; }

/* Flowers */
.hero-flowers {
  position: absolute;
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 18px;
  pointer-events: none;
  z-index: 2;
}

.flower { animation: sway 3s ease-in-out infinite; }
.flower-offset { animation-delay: 0.5s; }
.flower-sm { animation-delay: 1s; }

/* ════ Buttons ════ */
.btn-primary, .btn-outline {
  display: inline-flex;
  align-items: center;
  padding: 12px 32px;
  border-radius: var(--radius-button);
  font-size: var(--font-size-md);
  text-decoration: none;
  transition: all var(--transition-fast);
}

.btn-primary {
  background: var(--color-primary);
  color: var(--color-text-inverse);
}

.btn-primary:hover {
  background: var(--color-primary-dark);
  transform: translateY(-3px);
  box-shadow: var(--shadow-primary);
}

.btn-outline {
  background: transparent;
  color: var(--color-text-regular);
  border: 1px solid var(--color-border);
}

.btn-outline:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
  background: var(--color-primary-bg);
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
  font-size: var(--font-size-2xl);
  color: var(--color-text-primary);
  margin-bottom: var(--space-xl);
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-cta { font-size: var(--font-size-lg) !important; padding: 16px 48px !important; }

/* ════ 公共样式 ════ */
.section { padding: var(--space-3xl) 0; }
.page-container { max-width: var(--max-content-width); margin: 0 auto; padding: 0 var(--space-lg); }

.section-title {
  text-align: center;
  font-size: var(--font-size-2xl);
  color: var(--color-text-primary);
  margin-bottom: var(--space-2xl);
  display: flex;
  align-items: center;
  justify-content: center;
}

.ornament-line { width: 60px; height: 3px; background: linear-gradient(90deg, var(--color-primary), var(--color-secondary)); border-radius: 2px; margin: var(--space-md) auto var(--space-2xl); }

/* ════ 动画 ════ */
@keyframes sun-pulse { 0%, 100% { transform: scale(1) translateY(0); } 50% { transform: scale(1.03) translateY(-4px); } }
@keyframes sun-rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes cloud-drift { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(18px); } }
@keyframes child-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes sway { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(6deg); } }

/* ════ 响应式 ════ */
@media (max-width: 768px) {
  .advantage-cards { grid-template-columns: 1fr; }
  .testimonial-cards { grid-template-columns: 1fr; }
  .hero-title { font-size: var(--font-size-2xl); }
  .hero-children { gap: 16px; }
  .step-arrow { display: none; }
  .hero-sun-container { width: 100px; height: 100px; top: 3%; right: 5%; }
}
</style>
