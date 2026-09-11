<template>
  <div class="landing-page">

    <section class="hero-section" aria-labelledby="hero-title">
      <img class="hero-bg" :src="heroSunrise" alt="两位少年走上通向阳光的书本阶梯" width="3840" height="2160" fetchpriority="high" />
      <div class="hero-content page-container">
        <div class="hero-copy">
          <span class="hero-badge">智慧学习 · 相伴成长</span>
          <h1 id="hero-title" class="hero-title"><span>让成绩向上，</span><span class="title-green">让少年</span><span class="title-orange">向阳<span class="title-sun" aria-hidden="true">☀</span></span></h1>
          <p class="hero-desc">陪伴每一个孩子发现潜力，提升学力，快乐成长</p>
          <p class="hero-sub">小初高 · 智能学习成长平台</p>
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
            <router-link to="/register" class="btn-primary"><span aria-hidden="true">＋</span> 开始使用 <span aria-hidden="true">→</span></router-link>
            <a href="#features" class="btn-outline"><span class="play-icon" aria-hidden="true">▶</span> 了解更多</a>
          </div>
        </div>
      </div>
      <p class="hero-art-motto">向阳而生 · 向上成长</p>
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
      <p class="hero-signature">向阳学力，<br /><span>与成长同行！</span></p>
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
    <section id="about" class="section cta-section">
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
import heroSunrise from '@/assets/brand/hero-sunrise-enhanced-4k.webp'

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
  { id: 1, name: '小学 3–5 年级' },
  { id: 2, name: '初中 1–4 年级' },
  { id: 3, name: '高中 1–3 年级' },
]

const stars = Array(5).fill('').map(() => '<svg viewBox="0 0 20 20" width="16" height="16" style="display:inline;color:#FF9500"><path d="M10 1l2.39 4.84L18 6.68l-4 3.88.94 5.5L10 13.43l-4.94 2.63.94-5.5-4-3.88 5.61-.84L10 1z" fill="currentColor"/></svg>').join('')

const stepArrow = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 12h14M13 5l7 7-7 7" stroke="#FF9500" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
</script>

<style scoped>
.landing-page { color: #14366b; }
.hero-section { position: relative; min-height: 730px; height: min(950px, 56.25vw); overflow: hidden; background: #bde4ff; }
.hero-bg { position: absolute; width: 100%; height: 100%; object-fit: cover; object-position: center; inset: 0; pointer-events: none; }
.hero-content { position: relative; width: min(1440px, 100%); max-width: none; padding: 150px 7.5% 165px; }
.hero-copy { width: 57%; text-align: center; animation: hero-enter .65s ease-out both; }
.hero-badge { display: inline-block; color: #006ce5; background: #bce1ffb3; border-radius: 30px; padding: 5px 22px; font-size: 15px; font-weight: 650; margin-bottom: 21px; letter-spacing: 1px; }
.hero-title { scroll-margin-top: 160px; color: #082f72; white-space: nowrap; font-size: clamp(35px, 3.75vw, 60px); font-weight: 900; font-style: italic; line-height: 1.35; letter-spacing: -2px; margin: 0 0 20px; text-shadow: 0 3px 0 #ffffffa3; }
.title-green { color: #29ad42; }.title-orange { color: #ff9900; position: relative; }.title-sun { position: absolute; font-size: .65em; top: -.65em; right: -.55em; color: #ffb400; font-style: normal; }
.hero-desc { color: #354974; font-size: clamp(14px, 1.4vw, 21px); letter-spacing: .5px; margin-bottom: 12px; }
.hero-sub { font-size: 13px; color: #41547a; letter-spacing: 2px; margin-bottom: 28px; }
.hero-features { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 20px 8px; background: #ffffffed; border: 1px solid #f0f5fc; border-radius: 26px; box-shadow: 0 7px 28px #2b66930b; margin-bottom: 26px; }
.hero-feature { display: flex; flex-direction: column; align-items: center; position: relative; gap: 5px; }
.hero-feature + .hero-feature::before { content: ''; position: absolute; left: 0; top: 20%; height: 66%; width: 1px; background: #e6edf7; }
.hf-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; color: #fff; margin-bottom: 4px; box-shadow: inset 0 2px 3px #ffffff6b; }
.hf-icon-blue { background: linear-gradient(140deg,#57baff,#0070f2); }.hf-icon-orange { background: linear-gradient(140deg,#ffc82a,#ff8000); }.hf-icon-green { background: linear-gradient(140deg,#79db80,#1ca744); }.hf-icon-navy { background: linear-gradient(140deg,#ca84ff,#8b32f4); }
.hf-title { font-size: 14px; font-weight: 700; color: #18335f; }.hf-desc { font-size: 11px; color: #52617b; }
.hero-actions { display: flex; align-items: center; justify-content: center; gap: 24px; }
.btn-primary, .btn-outline { display: inline-flex; align-items: center; justify-content: center; gap: 12px; padding: 13px 28px; border-radius: 999px; font-size: 16px; font-weight: 650; line-height: 1.5; transition: transform .2s, box-shadow .2s; }
.btn-primary { background: linear-gradient(105deg,#ffb400,#ff6b00); color: #fff; box-shadow: 0 5px 14px #ff970029; }.btn-primary:hover { transform: translateY(-3px); box-shadow: 0 9px 20px #ff970045; }.btn-primary:active,.btn-outline:active { transform: translateY(0); }
.btn-outline { color: #163667; background: #ffffffef; border: 1px solid #e0e8f2; box-shadow: 0 3px 9px #3877b40c; }.btn-outline:hover { transform: translateY(-2px); box-shadow: 0 6px 18px #3877b425; }.play-icon { background: #087af4; color: white; border-radius: 50%; width: 23px; height: 23px; display: grid; place-items: center; font-size: 10px; }
.hero-art-motto { position: absolute; right: 11%; top: 18%; color: #078bdd; font-size: 19px; letter-spacing: 6px; transform: rotate(-8deg); }
.hero-stats { position: absolute; bottom: 35px; left: 20%; width: 59%; padding: 0; max-width: none; }
.hero-stats-inner { display: grid; grid-template-columns: repeat(4, 1fr); align-items: center; background: #fffffff0; border: 1px solid #fff; border-radius: 22px; padding: 24px 22px; box-shadow: 0 6px 25px #2585bc1c; }
.stat-item { display: flex; align-items: center; justify-content: center; gap: 10px; }.stat-item + .stat-item { border-left: 1px solid #dce5ef; }
.stat-ico { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0; }
.stat-ico-blue { background: #e5f5ff; color: #0582f6; }.stat-ico-green { background: #eaffef; color: #30b955; }.stat-ico-orange { background: #fff5e3; color: #ff9800; }.stat-ico-navy { background: #f5eaff; color: #a54bff; }
.stat-txt { display: flex; flex-direction: column; }.stat-txt strong { font-size: 20px; font-weight: 800; line-height: 1.3; color: #132c5a; }.stat-txt span { font-size: 11px; color: #4a5b77; }
.hero-signature { position: absolute; right: 2%; bottom: 54px; color: #fff; font-family: 'Kaiti SC','STKaiti',serif; font-size: 23px; line-height: 1.5; letter-spacing: 2px; transform: rotate(-8deg); text-shadow: 0 2px 5px #067d8877; }.hero-signature span { padding-left: 28px; }
.section { padding: 70px 24px; background: linear-gradient(#edf8ff80,#ffffffbc), url('@/assets/brand/hero-meadow.png') center / cover; }.section:nth-child(odd) { background-position: center bottom; }
.section-title { display: flex; justify-content: center; align-items: center; color: #0d3675; font-size: 30px; margin: 0 0 18px; }.ornament-line { width: 64px; height: 3px; border-radius: 3px; background: linear-gradient(90deg,#ffb94c,#62cfa6); margin: 0 auto 40px; }
.steps { display: grid; grid-template-columns: repeat(7,1fr); gap: 20px; }.step-item { position: relative; text-align: center; }.step-icon { display: grid; place-items: center; width: 65px; height: 65px; margin: 0 auto 15px; border-radius: 20px; color: #167dec; background: #fff; box-shadow: 0 5px 18px #0d76c315; }.step-label { font-size: 20px; font-weight: 700; margin-bottom: 6px; }.step-desc { font-size: 13px; color: #536786; }.step-arrow { position: absolute; right: -17px; top: 24px; }
.advantage-cards { display: grid; grid-template-columns: repeat(3,1fr); gap: 24px; }.advantage-card { background: #ffffffed; padding: 30px 24px; text-align: center; border-radius: 22px; border: 1px solid #e0edfa; }.adv-icon { display: flex; justify-content: center; margin-bottom: 16px; }.adv-title { color: #173869; font-size: 21px; margin-bottom: 12px; }.adv-desc { color: #556985; font-size: 14px; line-height: 1.8; }
.grade-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 22px; }.grade-card { padding: 24px 40px; border: 1px solid #dce8f5; background: #fff; border-radius: 17px; font-size: 20px; color: #244573; }
.testimonial-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; max-width: 860px; margin: auto; }.testimonial-card { background: #fffffff2; border: 1px solid #e0eafa; border-radius: 22px; padding: 25px; }.testi-stars { margin-bottom: 14px; }.testi-text { color: #3b5278; line-height: 1.8; }.testi-author { text-align: right; color: #6b7a92; font-size: 13px; margin-top: 12px; }
.cta-section { text-align: center; }.cta-title { color: #123e7b; font-size: 28px; margin-bottom: 26px; }.cta-title svg { display: inline; }.btn-cta { padding-inline: 45px; }
section[id] { scroll-margin-top: 130px; }a:focus-visible { outline: 3px solid #076bed; outline-offset: 5px; }
@keyframes hero-enter { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@media (min-width: 1600px) { .hero-content { padding-top: 170px; }.hero-badge { margin-bottom: 25px; }.hero-sub { margin-bottom: 40px; }.hero-features { padding-block: 27px; margin-bottom: 36px; } }
@media (max-width: 1100px) { .hero-section { min-height: 730px; }.hero-content { padding: 145px 5% 160px; }.hero-copy { width: 58%; }.hero-title { font-size: 37px; }.hero-desc { font-size: 14px; }.hero-art-motto { font-size: 15px; top: 20%; right: 7%; }.hero-stats { width: 74%; left: 13%; bottom: 28px; }.hero-signature { display: none; }.hf-title { font-size: 12px; }.hero-features { padding-inline: 4px; }.hero-actions { gap: 14px; }.btn-primary,.btn-outline { padding: 12px 23px; font-size: 14px; } }
@media (max-width: 900px) { .hero-section { height: auto; min-height: 970px; display: flex; flex-direction: column; }.hero-bg { height: 410px; top: auto; bottom: 125px; object-fit: cover; object-position: right center; mask-image: linear-gradient(to bottom, transparent, #000 15%); }.hero-section::before { content: ''; position: absolute; inset: 0; background: linear-gradient(#a4daff,#f0faff 40%,#edfbff 80%,#0d9edd); }.hero-content { padding: 144px 20px 380px; }.hero-copy { width: 100%; }.hero-title { font-size: clamp(24px,6.6vw,40px); letter-spacing: -1px; margin-bottom: 14px; }.hero-badge { font-size: 12px; margin-bottom: 20px; }.hero-desc { font-size: 13px; }.hero-sub { font-size: 11px; margin-bottom: 23px; }.hero-features { border-radius: 20px; padding: 16px 2px; margin-bottom: 20px; }.hf-title { font-size: 12px; }.hf-desc { font-size: 10px; }.hf-icon { width: 31px; height: 31px; }.hf-icon svg { width: 20px; height: 20px; }.hero-art-motto { display: none; }.hero-actions { gap: 10px; }.btn-primary,.btn-outline { padding: 12px 18px; font-size: 13px; gap: 8px; white-space: nowrap; }.hero-stats { left: 16px; width: calc(100% - 32px); bottom: 22px; }.hero-stats-inner { grid-template-columns: 1fr 1fr; gap: 22px 0; padding: 20px 10px; border-radius: 20px; }.stat-item { justify-content: flex-start; padding-left: 12px; }.stat-item:nth-child(3) { border-left: 0; }.stat-txt strong { font-size: 18px; }.stat-txt span { font-size: 10px; }.stat-ico { width: 31px; height: 31px; }.section { padding: 48px 0; }.section-title { font-size: 24px; }.steps { grid-template-columns: repeat(4,1fr); gap: 24px 12px; }.step-icon { width: 52px; height: 52px; }.step-arrow { display: none; }.step-desc { font-size: 12px; }.advantage-cards,.testimonial-cards { grid-template-columns: 1fr; }.grade-grid { gap: 12px; }.grade-card { font-size: 16px; padding: 18px 22px; }.cta-title { font-size: 22px; }.cta-title svg { display: none; } }
@media (prefers-reduced-motion: reduce) { .hero-copy { animation: none; } a { transition: none; } }
</style>
