<template>
  <div class="report-page">
    <!-- ═══ 离线提示条 ═══ -->
    <div v-if="isOffline" class="offline-banner">
      <span class="offline-icon">📡</span>
      <span>当前网络已断开，部分数据可能无法显示</span>
    </div>

    <!-- ═══ 页面标题 ═══ -->
    <PageHeader title="成长档案" description="记录你的成长，发现你的变化" />

    <!-- ═══════════ Loading 骨架屏 ═══════════ -->
    <div v-if="pageState === 'loading'" class="skeleton-wrap">
      <!-- 概览骨架 -->
      <div class="sk-card sk-overview">
        <div class="sk-row">
          <div class="sk-circle"></div>
          <div class="sk-col">
            <div class="sk-line w-60"></div>
            <div class="sk-line w-80"></div>
            <div class="sk-line w-50"></div>
          </div>
          <div class="sk-col">
            <div class="sk-line w-70"></div>
            <div class="sk-line w-90"></div>
            <div class="sk-line w-60"></div>
          </div>
        </div>
        <div class="sk-line w-full" style="margin-top:12px"></div>
      </div>
      <!-- 并排行骨架 -->
      <div class="sk-row-2">
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-line w-90" v-for="i in 3" :key="'a'+i"></div></div>
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-line w-80" v-for="i in 4" :key="'b'+i"></div></div>
      </div>
      <!-- 第三行骨架 -->
      <div class="sk-row-2">
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-block" v-for="i in 2" :key="'c'+i"></div></div>
        <div class="sk-card"><div class="sk-line w-40"></div><div class="sk-block" v-for="i in 2" :key="'d'+i"></div></div>
      </div>
    </div>

    <!-- ═══════════ Error 状态 ═══════════ -->
    <div v-else-if="pageState === 'error'" class="error-state">
      <span class="error-icon">⚠️</span>
      <p class="error-text">数据加载失败，请稍后重试</p>
      <button class="retry-btn" @click="loadData">重新加载</button>
    </div>

    <!-- ═══════════ 正常内容 ═══════════ -->
    <template v-else>
      <!-- ════════════════════════════════════════════ -->
      <!-- 第一屏：Hero + 聊天 + Quest（V6 最终版） -->
<section class="v6" v-if="gv">
  <!-- ═══ 第1行：Hero(30%) + AI老师聊天(70%) ═══ -->
  <div class="v6-row1">
    <!-- Hero 身份卡 -->
    <div class="v6-hero">
      <div class="v6-hero-card" :style="{ background: v6Grad }">
        <span class="v6-hero-emoji">{{ gcLevelIcon }}</span>
        <span class="v6-hero-letter" style="color:#303133;text-shadow:none">{{ gv.level }}</span>
        <span class="v6-hero-name" style="color:rgba(48,49,51,0.85)">{{ gcLevelBrand }}</span>
        <span class="v6-hero-lv">Lv.{{ v6Lv }}</span>
        <div class="v6-hero-exp-bar"><div class="v6-hero-exp-fill" :style="{ width: gcGrowthPercent + '%' }"></div></div>
        <span class="v6-hero-exp-text" style="color:rgba(48,49,51,0.6)">{{ gcDisplayValue }} / 100 EXP</span>
      </div>
      <div class="v6-hero-footer">
        <span v-if="gv.nextLevel" class="v6-hero-target">🎯 距 {{ gcNextLevelBrand }} 还差 {{ gv.growthToNext }} EXP</span>
      </div>
    </div>

    <!-- AI 老师聊天 -->
    <div class="v6-chat">
      <div class="v6-chat-header">
        <span class="v6-chat-avatar">🙂</span>
        <div class="v6-chat-info">
          <span class="v6-chat-name">AI 老师</span>
          <span class="v6-chat-status">刚刚在线</span>
        </div>
      </div>
      <div class="v6-chat-bubble">
        <p class="v6-chat-msg" v-for="(line, i) in v6ChatLines" :key="i">{{ line }}</p>
      </div>
      <div class="v6-chat-today">📋 今日建议：完成练习 + {{ gv?.growthToNext || 0 }} EXP 即可升级</div>
      <div class="v6-chat-actions">
        <button class="v6-btn v6-btn-primary" @click="v6OnPractice">📖 开始今日学习</button>
        <button class="v6-btn v6-btn-secondary" @click="v6OnTasks">🎯 查看成长任务</button>
      </div>
    </div>
  </div>

  <!-- ═══ 第2行：Quest 晋级任务 ═══ -->
  <div class="v6-quests">
    <div class="v6-section-title">🎯 晋级任务</div>
    <div class="v6-quest-grid">
      <div v-for="(q, i) in v6Quests" :key="i" class="v6-quest" :class="{ 'v6-quest-done': q.done }">
        <div class="v6-quest-icon">{{ q.done ? '✅' : q.icon }}</div>
        <div class="v6-quest-body">
          <div class="v6-quest-name">{{ q.name }}</div>
          <div class="v6-quest-bar-w"><div class="v6-quest-bar" :style="{ width: q.pct + '%' }"></div></div>
          <div class="v6-quest-bottom">
            <span class="v6-quest-stat">{{ q.current }}{{ q.unit }} / {{ q.target }}{{ q.unit }}</span>
            <span class="v6-quest-reward">🎁 +{{ q.reward }} EXP</span>
          </div>
        </div>
      </div>
    </div>
    <!-- 升级奖励 -->
    <div class="v6-unlock" v-if="gv.nextLevel">
      <span class="v6-unlock-icon">{{ gcLevelIcons[gv.nextLevel] || '🌿' }}</span>
      <div class="v6-unlock-body"><div class="v6-unlock-progress"><div class="v6-unlock-bar" :style="{ width: gcGrowthPercent + '%' }"></div></div>
        <span class="v6-unlock-title">升级 <strong>{{ gcNextLevelBrand }}</strong> 解锁</span>
        <span class="v6-unlock-items">✓ 新徽章 · ✓ 新特权 · ✓ 更高上限</span>
      </div>
    </div>
  </div>
</section>
<section class="v6" v-else>
  <div class="v6-empty">开始学习后，这里将展示你的成长名片。</div>
</section>

      <!-- ════════════════════════════════════════════ -->
      <!-- 第二行并排：能力变化 55% + 成长档案 45%        -->
      <!-- ════════════════════════════════════════════ -->
      <div class="row-2col ability-row">
        <!-- ═══ 模块二：学习能力画像 ═══ -->
        <section class="module module-ability">
          <div class="ac-header">
            <h3 class="module-title" style="margin-bottom:2px">学习能力画像</h3>
            <span class="ac-subtitle">持续记录各学科成长趋势，帮助你发现优势与短板。</span>
          </div>

          <!-- 能力变化总结 -->
          <div v-if="data.abilityChanges.hasEnoughData && !selectedSubject" class="ac-summary">
            <div class="acs-row">
              <span class="acs-label">最近7天</span>
              <span class="acs-change" :class="overallChangeClassSafe">
                {{ overallChangeTextSafe }}
              </span>
            </div>
            <div v-if="data.abilityChanges?.highlights?.bestSubject" class="acs-detail">
              <span class="acs-dot acs-dot-best"></span>提升最快：<strong>{{ data.abilityChanges?.highlights?.improvedMost || '--' }}</strong>
            </div>
            <div v-if="data.abilityChanges?.highlights?.weakestSubject" class="acs-detail">
              <span class="acs-dot acs-dot-warn"></span>需重点关注：<strong>{{ data.abilityChanges?.highlights?.weakestSubject }}</strong>
            </div>
            <div class="acs-text">{{ data.abilityChanges?.summary?.text || '' }}</div>
          </div>
          <div v-if="!data.abilityChanges.hasEnoughData && !selectedSubject" class="ac-summary ac-summary-empty">
            暂无历史数据，继续学习后系统将自动生成能力变化分析。
          </div>

          <!-- 雷达图（放大，占主体） -->
          <div class="radar-main">
            <!-- 有数据时 -->
            <template v-if="data.abilityChanges.radarCurrent && data.abilityChanges.radarCurrent.length >= 2">
              <div class="radar-chart-wrap radar-chart-lg" @mouseleave="onRadarLeave">
                <svg :viewBox="'0 0 ' + rSizeLg + ' ' + rSizeLg" width="100%" :height="rSizeLg" class="radar-svg">
                  <!-- 网格 -->
                  <polygon v-for="lv in [0.2,0.4,0.6,0.8,1]" :key="lv"
                    :points="rGridLg(lv, radarLabelsLg)" fill="none" stroke="#F0F0F0" stroke-width="1" />
                  <!-- 轴线 -->
                  <line v-for="(_, i) in radarLabelsLg" :key="'ax'+i"
                    :x1="rCxLg" :y1="rCyLg" :x2="rPointLg(i, 1, radarLabelsLg).x" :y2="rPointLg(i, 1, radarLabelsLg).y"
                    stroke="#ECECEC" stroke-width="1" stroke-dasharray="3,2" :class="{ 'axis-highlight': hoveredSubject === i }" />
                  <!-- 历史能力（可切换） -->
                  <polygon v-if="showHistory && hasRadarHistory" :points="rDataPolyLg(historyValsLg)" fill="rgba(192,196,204,0.2)" stroke="#C0C4CC" stroke-width="1.5" stroke-dasharray="4,2" class="poly-history" />
                  <!-- 最近能力（可切换） -->
                  <polygon v-if="showCurrent" :points="rDataPolyLg(currentValsLg)" fill="rgba(255,184,77,0.25)" stroke="#FFB84D" stroke-width="2" class="poly-current" />
                  <!-- 历史能力节点 -->
                  <circle v-for="(v, i) in historyValsLg" :key="'h'+i"
                    v-if="showHistory && hasRadarHistory"
                    :cx="rPointLg(i, Math.max(v / 100, 0.02), radarLabelsLg).x"
                    :cy="rPointLg(i, Math.max(v / 100, 0.02), radarLabelsLg).y"
                    r="4" fill="#C0C4CC" stroke="#fff" stroke-width="1.5" class="node-history"
                    @mouseenter="hoveredSubject=i;hoveredIsHistory=true;tooltipVisible=true" @mouseleave="onNodeLeave()" @click="selectSubject(i)" />
                  <!-- 最近能力节点 -->
                  <circle v-for="(v, i) in currentValsLg" :key="'c'+i"
                    v-if="showCurrent"
                    :cx="rPointLg(i, Math.max(v / 100, 0.02), radarLabelsLg).x"
                    :cy="rPointLg(i, Math.max(v / 100, 0.02), radarLabelsLg).y"
                    r="6" fill="#FFB84D" stroke="#fff" stroke-width="2" class="node-current"
                    :class="{ 'node-hover': hoveredSubject === i, 'node-selected': selectedSubjectIdx === i }"
                    @mouseenter="onNodeEnter(i)" @mouseleave="onNodeLeave()" @click="selectSubject(i)" />
                  <!-- 标签 -->
                  <text v-for="(lbl, i) in radarLabelsLg" :key="'lb'+i"
                    :x="rPointLg(i, 1.22, radarLabelsLg).x" :y="rPointLg(i, 1.22, radarLabelsLg).y"
                    text-anchor="middle" dominant-baseline="middle" font-size="11" fill="#606266" font-weight="500"
                    :class="{ 'label-active': hoveredSubject === i || selectedSubjectIdx === i }"
                    @mouseenter="onNodeEnter(i)" @click="selectSubject(i)" style="cursor:pointer">{{ lbl }}</text>
                </svg>
              </div>

              <!-- Hover Tooltip — 产品级信息卡 -->
              <transition name="tooltip-fade">
                <div v-if="hoveredSubject >= 0 && hoveredSubject < subjectDetails.length" class="radar-tooltip"
                  :style="tooltipPos">
                  <div class="rt-hdr">{{ subjectDetails[hoveredSubject]?.subject }}</div>
                  <div class="rt-r"><span class="rt-l">当前能力</span><span class="rt-v rt-cur">{{ currentValsLg[hoveredSubject] }}分</span></div>
                  <div v-if="hasRadarHistory" class="rt-r"><span class="rt-l">历史能力</span><span class="rt-v rt-his">{{ historyValsLg[hoveredSubject] }}分</span></div>
                  <div v-if="hasRadarHistory" class="rt-r">
                    <span class="rt-l">能力变化</span>
                    <span class="rt-v" :class="changeClass(subjectDetails[hoveredSubject])">{{ changeTextShort(subjectDetails[hoveredSubject]) }}</span>
                  </div>
                  <div class="rt-r"><span class="rt-l">完成练习</span><span class="rt-v rt-cnt">{{ subjectDetails[hoveredSubject]?.practiceCount }} 题</span></div>
                  <div class="rt-r"><span class="rt-l">正确率</span><span class="rt-v rt-acc">{{ subjectDetails[hoveredSubject]?.accuracy }}%</span></div>
                  <div class="rt-r"><span class="rt-l">最近学习</span><span class="rt-v rt-dt">{{ subjectDetails[hoveredSubject]?.lastStudyDate }}</span></div>
                </div>
              </transition>

              <!-- 图例（可点击切换） -->
              <div class="radar-legend">
                <span v-if="hasRadarHistory" class="legend-item" :class="{ 'legend-dim': !showHistory }" @click="showHistory = !showHistory">
                  <span class="legend-dot dot-early" :class="{ 'dot-dim': !showHistory }"></span>历史能力
                </span>
                <span class="legend-item" :class="{ 'legend-dim': !showCurrent }" @click="showCurrent = !showCurrent">
                  <span class="legend-dot dot-recent" :class="{ 'dot-dim': !showCurrent }"></span>最近能力
                </span>
              </div>
              <p class="radar-note">用于对比不同学科当前掌握情况，数据来自最近学习与练习记录，不作为成绩排名。</p>
            </template>

            <!-- 空状态（数据不足） -->
            <template v-else>
              <div class="radar-chart-wrap radar-chart-lg rc-empty-state">
                <svg :viewBox="'0 0 ' + rSizeLg + ' ' + rSizeLg" width="100%" :height="rSizeLg" class="radar-svg">
                  <polygon v-for="lv in [0.2,0.4,0.6,0.8,1]" :key="lv"
                    :points="rGridLg(lv, ['语文','数学','英语'])" fill="none" stroke="#F5F5F5" stroke-width="1" />
                  <line v-for="(_, i) in ['语文','数学','英语']" :key="'ax'+i"
                    :x1="rCxLg" :y1="rCyLg" :x2="rPointLg(i, 1, ['语文','数学','英语']).x" :y2="rPointLg(i, 1, ['语文','数学','英语']).y"
                    stroke="#F5F5F5" stroke-width="1" />
                  <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-size="13" fill="#C0C4CC">暂无能力成长画像</text>
                </svg>
              </div>
              <p class="rc-empty-text">完成至少两次学习记录后，系统将自动生成你的学习能力画像。</p>
            </template>
          </div>

          <!-- 学科详情卡（点击展开） -->
          <transition name="fade-slide">
            <div v-if="selectedSubject" class="ac-detail-card">
              <div class="acd-top">
                <div class="acd-hdr">
                  <span class="acd-t">{{ selectedSubject.subject }}</span>
                  <span class="acd-lvl" :class="'lvl-'+selectedSubject.levelLabel">{{ selectedSubject.levelLabel }}</span>
                </div>
                <button class="acd-x" @click="closeDetail">✕</button>
              </div>
              <div class="acd-grid">
                <div class="acd-cell"><span class="acd-cl">当前能力</span><span class="acd-cv acd-orange">{{ selectedSubject.currentScore }}分</span><span class="acd-g" :class="'g-'+scoreGrade(selectedSubject.currentScore)">{{ scoreGrade(selectedSubject.currentScore) }}</span></div>
                <div class="acd-cell"><span class="acd-cl">历史能力</span><span class="acd-cv acd-gray">{{ selectedSubject.historyScore != null ? selectedSubject.historyScore + '分' : '--' }}</span></div>
                <div class="acd-cell"><span class="acd-cl">能力变化</span><span class="acd-cv" :class="changeClass(selectedSubject)">{{ changeTextShort(selectedSubject) }}</span></div>
                <div class="acd-cell"><span class="acd-cl">正确率</span><span class="acd-cv">{{ selectedSubject.accuracy }}%</span></div>
                <div class="acd-cell"><span class="acd-cl">完成练习</span><span class="acd-cv">{{ selectedSubject.practiceCount }} 题</span></div>
                <div class="acd-cell"><span class="acd-cl">最近学习</span><span class="acd-cv">{{ selectedSubject.lastStudyDate }}</span></div>
              </div>
              <div class="acd-sug">
                <span class="acd-sg-l">💡 成长建议</span>
                <p class="acd-sg-t">{{ buildSuggestion(selectedSubject) }}</p>
              </div>
            </div>
          </transition>
        </section>

        <!-- ═══ 模块三：成长档案 ═══ -->
        <section class="module module-archive">
          <h3 class="module-title">成长档案</h3>

          <!-- 统计摘要 -->
          <div v-if="hasArchiveData" class="archive-stats">
            <div class="as-grid">
              <div class="as-item">
                <span class="as-val">{{ data.archive.firstStudyDate || '--' }}</span>
                <span class="as-label">首次学习</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.totalDays || '--' }}</span>
                <span class="as-label">累计天数</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.totalQuestions || '--' }}</span>
                <span class="as-label">累计练习</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.completedLessons || '--' }}</span>
                <span class="as-label">完成课时</span>
              </div>
              <div class="as-item">
                <span class="as-val">{{ data.archive.consecutiveDays || '--' }}</span>
                <span class="as-label">连续学习</span>
              </div>
            </div>
          </div>
          <div v-else class="archive-empty-grid">
            <div class="as-item" v-for="(_, i) in 5" :key="i">
              <span class="as-val">--</span>
              <span class="as-label">{{ ['首次学习','累计天数','累计练习','完成课时','连续学习'][i] }}</span>
            </div>
          </div>

          <!-- 等级路径 D→C→B→A→S -->
          <div class="level-path">
            <span v-for="(lv, i) in levelList" :key="lv" class="lp-dot"
              :class="{ active: data.overview.level === lv, passed: levelOrder.indexOf(lv) < currentLevelIdx, future: levelOrder.indexOf(lv) > currentLevelIdx }">
              {{ lv }}
            </span>
            <span v-for="(_, i) in levelList.length - 1" :key="'conn'+i" class="lp-conn"
              :class="{ 'conn-passed': i < currentLevelIdx }"></span>
          </div>

          <!-- 成长足迹 V2.0 — 成长中心 -->
          <div class="badge-center">

            <!-- 已获得徽章 -->
            <div class="bc-section">
              <div class="bc-section-header">
                <span class="bc-section-title">已获得徽章</span>
                <span class="bc-section-count">{{ earnedBadgeCount }} / {{ BADGE_TIERS.length }}</span>
              </div>
              <div v-if="hasEarnedBadges" class="bc-badge-grid">
                <div v-for="(b, i) in data.archive.badges" :key="i" class="bc-badge-card">
                  <span class="bc-badge-icon">{{ b.icon }}</span>
                  <span class="bc-badge-name">{{ b.text }}</span>
                  <span class="bc-badge-status">已获得</span>
                  <span v-if="b.achievedAt" class="bc-badge-date">{{ b.achievedAt }}</span>
                  <span v-else class="bc-badge-date bc-date-pending">获得时间待补充</span>
                </div>
              </div>
              <div v-else class="bc-empty">
                <span class="bc-empty-icon">🏆</span>
                <p class="bc-empty-text">完成学习后，这里会记录你的成长足迹。</p>
              </div>
            </div>

            <!-- 下一枚徽章 -->
            <div v-if="hasNextBadge" class="bc-section bc-next-section">
              <span class="bc-section-title">下一目标</span>
              <div class="bc-next-card">
                <span class="bc-next-icon">{{ nextBadge.icon }}</span>
                <div class="bc-next-info">
                  <span class="bc-next-name">{{ nextBadge.name }}</span>
                  <span class="bc-next-progress-text">{{ nextBadgeProgressText }}</span>
                  <div class="bc-next-bar-wrap">
                    <div class="bc-next-bar" :style="{ width: nextBadgePercent + '%' }"></div>
                  </div>
                  <span class="bc-next-percent">{{ nextBadgePercent }}%</span>
                </div>
              </div>
            </div>
            <div v-else class="bc-section bc-next-section">
              <span class="bc-section-title">下一目标</span>
              <div class="bc-next-card bc-next-done">
                <span class="bc-next-icon">🎉</span>
                <div class="bc-next-info">
                  <span class="bc-next-name">所有徽章已集齐</span>
                  <span class="bc-next-progress-text">继续保持学习，后续将推出更多徽章！</span>
                </div>
              </div>
            </div>

            <!-- 成长进度 -->
            <div class="bc-section">
              <span class="bc-section-title">成长进度</span>
              <div class="bc-progress-row">
                <div class="bc-progress-bar-wrap">
                  <div class="bc-progress-bar" :style="{ width: overallBadgePercent + '%' }"></div>
                </div>
                <span class="bc-progress-text">{{ overallBadgePercent }}%</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- ════════════════════════════════════════════ -->
      <!-- 第三行并排：知识诊断 60% + 成长建议 40%        -->
      <!-- ════════════════════════════════════════════ -->
      <div class="row-2col row-2col-2">
        <!-- ═══ 模块四：知识诊断 ═══ -->
        <section class="module module-diagnosis">
          <h3 class="module-title">知识诊断</h3>

          <div v-if="data.diagnosis.weakPoints.length > 0" class="wp-list">
            <div v-for="(wp, i) in data.diagnosis.weakPoints.slice(0, 3)" :key="i" class="wp-card">
              <div class="wp-header" :style="{ borderLeftColor: subjectColor(wp.subject) }">
                <span class="wp-subject">{{ wp.subject }}</span>
                <span class="wp-name">{{ wp.knowledgePoint }}</span>
                <span v-if="wp.diagnosisLevel === 'chapter'" class="wp-level-tag">章节级</span>
              </div>
              <div class="wp-metrics">
                <span class="wp-metric">错误次数：<strong style="color:#F56C6C">{{ wp.errorCount }} 次</strong></span>
                <span class="wp-metric">错误率：<strong style="color:#F56C6C">{{ wp.errorRate != null ? wp.errorRate + '%' : '--' }}</strong></span>
              </div>
              <p class="wp-analysis">{{ wp.analysis }}</p>
              <div class="wp-path">
                <span class="wp-path-label">建议巩固路径：</span>
                <span class="wp-path-text">{{ wp.suggestionPath }}</span>
                <router-link v-if="wp.lessonId" :to="'/student/lesson/' + wp.lessonId" class="wp-link">→ 查看对应课时</router-link>
              </div>
            </div>
            <div class="diag-footnote">基于最近 7 天学习数据分析</div>
          </div>
          <p v-else class="module-empty">目前还没有明显薄弱知识点，继续保持学习记录后，这里会自动生成诊断。</p>
        </section>

        <!-- ═══ 模块五：成长建议 ═══ -->
        <section class="module module-suggestion">
          <h3 class="module-title">成长建议</h3>

          <div v-if="data.suggestions.length > 0" class="sg-list">
            <div v-for="(sg, i) in data.suggestions" :key="i" class="sg-card" :class="'sg-' + sg.type">
              <div class="sg-header">
                <span class="sg-icon">{{ sg.type === 'positive' ? '📈' : sg.type === 'reminder' ? '💡' : 'ℹ️' }}</span>
                <span class="sg-title">{{ sg.title }}</span>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">原因说明</span>
                <p class="sg-reason">{{ sg.reason }}</p>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">行动计划</span>
                <div v-for="(step, si) in sg.plan" :key="si" class="sg-step">
                  <span class="sg-step-dot">{{ si + 1 }}</span>
                  <span>{{ step }}</span>
                </div>
              </div>
              <div class="sg-section">
                <span class="sg-section-title">预期结果</span>
                <p class="sg-expected">{{ sg.expectedResult }}</p>
              </div>
              <div v-if="sg.lessonId" class="sg-link-row">
                <router-link :to="'/student/lesson/' + sg.lessonId" class="sg-link">→ 查看对应课时</router-link>
              </div>
            </div>
          </div>
          <p v-else class="module-empty">当前暂无明确成长建议，继续保持学习记录后，这里会自动生成建议。</p>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { subjectColor } from '@/config/subjectColors'
import PageHeader from '@/components/PageHeader.vue'
import { LEVEL_ORDER } from '@/mock/reportMock'
import type { ReportMockData } from '@/mock/reportMock'
import request from '@/api/request'

// ═══════════════════════════════════════════════════
// 状态管理
// ═══════════════════════════════════════════════════

const route = useRoute()
const pageState = ref<'loading' | 'loaded' | 'error'>('loading')
const isOffline = ref(false)
const radarOpen = ref(true)


/** URL 参数 mock=empty/error/loading 仅用于 Mock 验收调试 */
const mockParam = route.query.mock as string | undefined

/** Mock 数据容器 */
const data = reactive<ReportMockData>({
  overview: { level: '', changes: [], weeklyStory: '', summary: '' },
  abilityChanges: { subjects: [], radarData: null },
  archive: { firstStudyDate: '', totalDays: 0, totalQuestions: 0, completedLessons: 0, consecutiveDays: 0, badges: [] },
  diagnosis: { weakPoints: [] },
  suggestions: [],
})

// ═══════════════════════════════════════════════════
// 成长名片 Growth Card 计算属性
// ═══════════════════════════════════════════════════

const gv = computed(() =>  data.growthOverview || null)

const gcLevel = computed(() => gv.value?.level || '')
const gcLevelIcon = computed(() => ({ D:'🌱',C:'🌿',B:'🌳',A:'⭐',S:'👑' } as any)[gcLevel.value] || '🌱')
const gcLevelBrand = computed(() => ({ D:'萌芽学员',C:'成长学员',B:'进步学员',A:'卓越学员',S:'学霸大师' } as any)[gcLevel.value] || '')
const gcLevelBrands: any = { D:'萌芽学员',C:'成长学员',B:'进步学员',A:'卓越学员',S:'学霸大师' }
const gcLevelIcons: any = { D:'🌱',C:'🌿',B:'🌳',A:'⭐',S:'👑' }
const gcGrowthValue = computed(() => gv.value?.growthValue ?? 0)
const gcGrowthPercent = computed(() => Math.min(100, Math.round((gcGrowthValue.value / 100) * 100)))
const gcGrowthToNext = computed(() => gv.value?.growthToNext ?? 0)
const gcNextLevel = computed(() => gv.value?.nextLevel || null)
const gcNextLevelBrand = computed(() => (gv.value?.nextLevel ? ((gcLevelBrands as any)[gv.value.nextLevel] || gv.value.nextLevel) : ''))
const gcAiComment = computed(() => gv.value?.aiComment || '')
const gcLevelColor = computed((): any => ({ S:'#FFB84D',A:'#52B87A',B:'#409EFF',C:'#E6A23C',D:'#F56C6C' } as any)[gcLevel.value] || '#C0C4CC')

// 成长值动画
const gcDisplayValue = ref(0)
watch(gcGrowthValue, (nv: number) => {
  if (gcDisplayValue.value !== nv) {
    const start = gcDisplayValue.value; const dur = 600; const st = Date.now()
    function tick() { const p = Math.min((Date.now()-st)/dur,1); gcDisplayValue.value = Math.round(start+(nv-start)*p); if(p<1) requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }
}, { immediate: true })

// V6 computed
const v6Lv = computed(() => { const o = ['D','C','B','A','S']; const i = o.indexOf(gcLevel.value); return i>=0?i+1:1 })
const v6Grad = computed(() => ({ S:'linear-gradient(135deg,#FFD89A,#FFB84D)',A:'linear-gradient(135deg,#A5D6A7,#66BB6A)',B:'linear-gradient(135deg,#90CAF9,#42A5F5)',C:'linear-gradient(135deg,#FFCC80,#FFA726)',D:'linear-gradient(135deg,#FFCCBC,#FF8A65)' } as any)[gcLevel.value] || 'linear-gradient(135deg,#B0BEC5,#78909C)')

const v6ChatLines = computed(() => {
  const c = gcAiComment.value; if (!c || c.length < 5) return ['同学你好！我是你的 AI 成长老师。完成首次学习后，我会为你生成个性化成长点评。']
  const text = c.replace(/[。！？]$/, '').replace(/[。！？]/g, '~').split('~').filter((s: string) => s.trim().length > 0)
  if (text.length <= 1) return ['同学你好！', text[0] || '继续加油！']
  const result = ['同学你好！' + text[0]]
  const rest = text.slice(1).join('，')
  if (rest) result.push(rest)
  return result
})

function v6OnPractice() {}
function v6OnTasks() {}

const v6Quests = computed(() => {
  const raw: any[] = gv.value?.nextLevelTargets || []
  const totalQ = data.archive?.totalQuestions || 0
  const acc = (data as any).overallAccuracy || 0
  const consec = data.archive?.consecutiveDays || 0
  const icons = ['📝','🔥','⭐']; const rewards = [20,15,10]; const names = ['累计完成150题','连续学习5天','正确率达到60%']
  const units = ['题','天','%']; const targets = [150,5,60]
  return raw.map((t: any, idx: number) => {
    let current = 0, target = 1, unit = ''
    if (idx === 0) { current = Math.min(totalQ,150); target = 150; unit = '题' }
    else if (idx === 1) { current = Math.min(consec,5); target = 5; unit = '天' }
    else if (idx === 2) { current = Math.min(acc,60); target = 60; unit = '%' }
    else { current = t.done?1:0; target = 1; unit = '' }
    return { name: names[idx]||'任务', icon: icons[idx]||'⭐', current, target, unit, reward: rewards[idx]||10, pct: target>0?Math.round(current/target*100):0, done: current>=target }
  })
})

const gcWeeklyConsecutive = computed(() => data.archive?.consecutiveDays || 0)
const gcWeeklyTotalQ = computed(() => gv.value?.weeklyStats?.totalQuestions || 0)
const gcBestSubj = computed(() => data.abilityChanges?.highlights?.improvedMost || data.abilityChanges?.highlights?.bestSubject || null)
const gcWeakSubj = computed(() => data.abilityChanges?.highlights?.declineMost || data.abilityChanges?.highlights?.weakestSubject || null)

/** 成长档案等级路径 */
const levelOrder = LEVEL_ORDER
const levelList = ['D', 'C', 'B', 'A', 'S']
const currentLevelIdx = computed(() => { const idx = levelOrder.indexOf(data.overview.level); return idx >= 0 ? idx : -1 })// 雷达图
// ═══════════════════════════════════════════════════

// ═══════════════════════════════════════════════════
// ═══════════════════════════════════════════════════
// 学习能力画像 — Phase 2 交互
// ═══════════════════════════════════════════════════

const hoveredSubject = ref(-1)
const hoveredIsHistory = ref(false)
const selectedSubject: any = ref(null)
const selectedSubjectIdx = ref(-1)
const showHistory = ref(true)
const showCurrent = ref(true)
const tooltipVisible = ref(false)

/** 学科详情列表（供 tooltip 使用） */
const subjectDetails = computed(() =>  data.abilityChanges.subjects || [])

/** Tooltip 位置 — 智能定位 */
const tooltipPos = computed((): any => {
  const idx = hoveredSubject.value
  if (idx < 0) return { display: 'none' }
  const TW = 185
  const p = rPointLg(idx, 1.2, radarLabelsLg.value)
  const isLeft = p.x < rCxLg
  let left = isLeft ? Math.round(p.x + 18) : Math.round(p.x - TW - 18)
  let top = Math.round(p.y - 50)
  const M = 6
  if (left < M) left = M
  if (left + TW > rSizeLg - M) left = rSizeLg - TW - M
  if (top < M) top = M
  if (top + 160 > rSizeLg - M) top = rSizeLg - 166
  return { left: left + 'px', top: top + 'px' }
})

function onNodeEnter(idx: number) {
  hoveredSubject.value = idx
  tooltipVisible.value = true
}
function onNodeLeave() {
  hoveredSubject.value = -1
  tooltipVisible.value = false
}
function onRadarLeave() {
  hoveredSubject.value = -1
  tooltipVisible.value = false
}

function selectSubject(idx: any) {
  const details = subjectDetails.value
  if (idx >= 0 && idx < details.length) {
    if (selectedSubjectIdx.value === idx) {
      closeDetail()
    } else {
      selectedSubject.value = details[idx]
      selectedSubjectIdx.value = idx
    }
  }
}
function closeDetail() {
  selectedSubject.value = null
  selectedSubjectIdx.value = -1
}

function changeTextShort(s: any) {
  if (!s) return '--'
  if (s.change == null) return '新增'
  if (s.change > 0) return '↑ +' + s.change
  if (s.change < 0) return '↓ ' + s.change
  return '→ 0'
}

function scoreGrade(score: any): string { if (score >= 90) return "S"; if (score >= 80) return "A"; if (score >= 60) return "B"; if (score >= 40) return "C"; return "D"; }

function changeClass(s: any) {
  if (!s || s.change == null) return 'ch-flat'
  if (s.change > 0) return 'ch-up'
  if (s.change < 0) return 'ch-down'
  return 'ch-flat'
}

function buildSuggestion(s: any): string {
  if (!s) return ''
  if (s.suggestion && s.suggestion.length > 10) return s.suggestion
  if (s.change != null && s.change < -5) return '该学科近期能力有所下降。建议每周至少完成 2 次练习，回顾错题本中的相关题目，重点关注薄弱题型。持续 2 周预计可回升 5~8 分。'
  if (s.currentScore < 40) return '该学科当前较为薄弱。建议从基础课时开始重新学习，每完成一课时后做对应的练习题巩固。持续投入 1~2 周预计可提升 10~15 分。'
  if (s.currentScore < 60) return '该学科还有提升空间。建议每周安排固定时间练习，配合错题本复盘。持续 2 周预计可提升 5~10 分。'
  if (s.currentScore < 80) return '该学科掌握情况良好。建议保持现有学习节奏，适当增加专项练习突破难点。持续巩固有助于进入优秀等级。'
  return '该学科能力较稳定，继续保持即可。建议适当关注其他薄弱学科，做到均衡发展。'
}

// ═══════════════════════════════════════════════════
// 学习能力画像 — 雷达图（放大版）
// ═══════════════════════════════════════════════════
// ═══════════════════════════════════════════════════

const rSizeLg = 280
const rCxLg = rSizeLg / 2
const rCyLg = rSizeLg / 2
const rRadiusLg = rSizeLg / 2 - 34

const radarLabelsLg = computed(() =>  {
  const rc = data.abilityChanges.radarCurrent
  return rc ? rc.map((r: any) => r.subject) : []
})

const currentValsLg = computed(() =>  {
  const rc = data.abilityChanges.radarCurrent
  return rc ? rc.map((r: any) => r.score) : []
})

const historyValsLg = computed(() =>  {
  const rh = data.abilityChanges.radarHistory
  return rh ? rh.map((r: any) => r.score) : []
})

const hasRadarHistory = computed(() =>  historyValsLg.value.some(v => v > 0))

function rPointLg(index: number, ratio: number, labels: string[]) {
  const count = labels.length
  if (count === 0) return { x: rCxLg, y: rCyLg }
  const angle = (Math.PI * 2 / count) * index - Math.PI / 2
  return { x: rCxLg + rRadiusLg * ratio * Math.cos(angle), y: rCyLg + rRadiusLg * ratio * Math.sin(angle) }
}

function rGridLg(ratio: number, labels: string[]) {
  return labels.map((_, i) => { const p = rPointLg(i, ratio, labels); return `${p.x},${p.y}` }).join(' ')
}

function rDataPolyLg(vals: number[]) {
  const labels = radarLabelsLg.value
  return labels.map((_, i) => {
    const ratio = Math.max((vals[i] || 0) / 100, 0.02)
    const p = rPointLg(i, ratio, labels)
    return `${p.x},${p.y}`
  }).join(' ')
}

/** 能力总结 — 安全访问 */
const overallChangeSafe = computed(() =>  data.abilityChanges?.summary?.overallChange ?? 0)
const overallChangeClassSafe = computed(() =>  {
  const v = overallChangeSafe.value
  if (v > 0) return 'ch-up'
  if (v < 0) return 'ch-down'
  return 'ch-flat'
})
const overallChangeTextSafe = computed(() =>  {
  const v = overallChangeSafe.value
  if (v > 0) return '↑ +' + v + '%'
  if (v < 0) return '↓ ' + v + '%'
  return '→ 0%'
})

// ═══════════════════════════════════════════════════
// 成长档案辅助
// ═══════════════════════════════════════════════════

const hasArchiveData = computed(() =>  data.archive.totalDays > 0)

const isEmptyData = computed(() =>  data.archive.totalDays === 0)

// ═══════════════════════════════════════════════════
// 成长足迹 V2.0 — 徽章体系定义
// ═══════════════════════════════════════════════════

/** 所有可能的徽章阶梯定义（按类别升序，低→高） */
const BADGE_TIERS = [
  // 启动
  { key: 'firstDay', icon: '🏅', name: '首次学习', field: 'totalDays', threshold: 1 },
  // 练习 — 递进
  { key: 'firstPractice', icon: '✍️', name: '第一次练习', field: 'totalQuestions', threshold: 1 },
  { key: 'practice50', icon: '📝', name: '完成 50 题', field: 'totalQuestions', threshold: 50 },
  { key: 'practice100', icon: '📝', name: '完成 100 题', field: 'totalQuestions', threshold: 100 },
  { key: 'practice200', icon: '📝', name: '完成 200 题', field: 'totalQuestions', threshold: 200 },
  // 连续 — 递进
  { key: 'streak3', icon: '🔥', name: '连续 3 天', field: 'consecutiveDays', threshold: 3 },
  { key: 'streak7', icon: '🔥', name: '连续 7 天', field: 'consecutiveDays', threshold: 7 },
  { key: 'streak14', icon: '🔥', name: '连续 14 天', field: 'consecutiveDays', threshold: 14 },
  // 课时 — 递进
  { key: 'firstLesson', icon: '📖', name: '首次课时', field: 'completedLessons', threshold: 1 },
  { key: 'lesson5', icon: '📚', name: '完成 5 课时', field: 'completedLessons', threshold: 5 },
  { key: 'lesson10', icon: '📚', name: '完成 10 课时', field: 'completedLessons', threshold: 10 },
  // 正确率 — 递进
  { key: 'accuracy60', icon: '⭐', name: '正确率 60%', field: 'overallAccuracy', threshold: 60 },
  { key: 'accuracy80', icon: '⭐', name: '正确率 80%', field: 'overallAccuracy', threshold: 80 },
  // 错题攻克 — 递进
  { key: 'firstMastered', icon: '✅', name: '首次攻克', field: 'masteredCount', threshold: 1 },
  { key: 'mastered10', icon: '✅', name: '攻克 10 题', field: 'masteredCount', threshold: 10 },
]

/** 当前已获得的徽章名称集合 */
const earnedBadgeNames = computed(() =>  new Set(data.archive.badges.map(b => b.text)))

/** 从已有徽章推导 masteredCount */
const derivedMasteredCount = computed(() =>  {
  const names = earnedBadgeNames.value
  if (names.has("攻克 10 题")) return 10
  if (names.has("首次攻克")) return 1
  return 0
})

/** 获取当前字段值 */
function fieldValue(field: string) {
  if (field === 'totalQuestions') return data.archive.totalQuestions
  if (field === 'consecutiveDays') return data.archive.consecutiveDays
  if (field === 'completedLessons') return data.archive.completedLessons
  if (field === 'totalDays') return data.archive.totalDays
  if (field === 'overallAccuracy') return overallAccuracy.value || 0
  if (field === 'masteredCount') return derivedMasteredCount.value
  return 0
}

/** 某徽章是否已获得（含递进覆盖） */
function isEarned(tier: any) {
  if (earnedBadgeNames.value.has(tier.name)) return true
  // 递进：如果更高等级的同类徽章已获得，则此低等级也算已获得
  const higher = BADGE_TIERS.filter(t => t.field === tier.field && t.threshold > tier.threshold)
  return higher.some(t => earnedBadgeNames.value.has(t.name))
}

/** 获取某徽章的当前进度百分比 */
function badgeProgress(tier: any) {
  const val = fieldValue(tier.field)
  if (tier.threshold === 0) return 0
  // 对于已获得的徽章，进度 100%
  if (isEarned(tier)) return 100
  if (val === 0) return 0
  return Math.min(100, Math.round(val / tier.threshold * 100))
}

/** 下一枚徽章 */
const nextBadge: any = computed(() =>  {
  // 从全部 15 条规则中筛选未获得且进度最高的徽章
  const unearned = BADGE_TIERS.filter(t => !isEarned(t))
  if (unearned.length === 0) return null
  unearned.sort((a, b) => badgeProgress(b) - badgeProgress(a))
  return unearned[0]
})

/** 下一徽章进度百分比 */
const nextBadgePercent = computed(() =>  {
  if (!nextBadge.value) return 0
  return badgeProgress(nextBadge.value)
})

/** 整体徽章完成度 */
const overallBadgePercent = computed(() =>  {
  const earned = BADGE_TIERS.filter(t => isEarned(t)).length
  return BADGE_TIERS.length > 0 ? Math.round(earned / BADGE_TIERS.length * 100) : 0
})

/** 已获得徽章数量（完整口径） */
const earnedBadgeCount = computed(() =>  BADGE_TIERS.filter(t => isEarned(t)).length)

const hasNextBadge = computed(() =>  nextBadge.value !== null)
const hasEarnedBadges = computed(() =>  data.archive.badges.length > 0)

/** 下一目标进度描述 */
const nextBadgeProgressText = computed(() =>  {
  if (!nextBadge.value) return ''
  if (nextBadge.value.field === 'overallAccuracy') {
    const cur = fieldValue('overallAccuracy')
    return cur + '% / ' + nextBadge.value.threshold + '%'
  }
  if (nextBadge.value.field === 'masteredCount') {
    return fieldValue('masteredCount') + ' / ' + nextBadge.value.threshold
  }
  const val = fieldValue(nextBadge.value.field)
  const remain = nextBadge.value.threshold - val
  if (remain <= 0) return '即将达成！'
  if (nextBadge.value.field === 'totalQuestions') return '还差 ' + remain + ' 题'
  if (nextBadge.value.field === 'totalDays') return '还差 ' + remain + ' 天'
  if (nextBadge.value.field === 'consecutiveDays') return '还差 ' + remain + ' 天'
  if (nextBadge.value.field === 'completedLessons') return '还差 ' + remain + ' 课时'
  return '还差 ' + remain
})

const overallAccuracy = ref(0)

// ═══════════════════════════════════════════════════
// 数据加载
// ═══════════════════════════════════════════════════

async function loadData() {
  pageState.value = 'loading'

  // URL 参数 mock=error 直接进入错误状态
  if (mockParam === 'error') {
    await new Promise((resolve) => setTimeout(resolve, 800))
    pageState.value = 'error'
    return
  }

  // URL 参数 mock=loading 持续展示骨架屏（用于验收截图）
  if (mockParam === 'loading') {
    await new Promise(() => {}) // never resolves
    return
  }

  // 初始化所有模块为空（无 Mock fallback）
  data.archive = { firstStudyDate: '', totalDays: 0, totalQuestions: 0, completedLessons: 0, consecutiveDays: 0, badges: [] }
  data.abilityChanges = { subjects: [], radarData: null }
  data.diagnosis = { weakPoints: [] }
  data.overview = { level: '', levelText: '', levelReason: '', nextLevel: null, nextLevelTargets: [], changes: [], weeklyStory: '', summary: '' }
  data.suggestions = []
  const overallAccuracy = ref(0)

  try {
    // 异步延迟，让骨架屏可见
    await new Promise((resolve) => setTimeout(resolve, 600))

    // 全部 5 个模块均使用真实 API 数据
    if (mockParam !== 'empty') {
      try {
        const res = await request.get('/student/report')
        const reportData = res.data || res
        if (!reportData) throw new Error('no data')

        // archive
        if (reportData.archive && reportData.archive.totalDays > 0) {
          const archive = { ...reportData.archive }
          if (archive.firstStudyDate && archive.firstStudyDate.includes('-')) {
            const [y, m, d] = archive.firstStudyDate.split('-')
            archive.firstStudyDate = `${y}年${m}月${d}日`
          }
          data.archive = archive
        }

        // abilityChanges — 学习能力画像
        if (reportData.abilityChanges) {
          const ac = reportData.abilityChanges
          const subjects = Array.isArray(ac.subjects) ? ac.subjects : []
          data.abilityChanges = {
            title: ac.title || '学习能力画像',
            subtitle: ac.subtitle || '',
            hasEnoughData: !!ac.hasEnoughData,
            hasHistory: !!ac.hasHistory,
            summary: ac.summary || { text: '', overallChange: 0, bestSubject: null, weakestSubject: null },
            subjects: subjects.map((s: any) => ({
              subject: s.subject || '',
              accuracy: s.accuracy ?? 0,
              currentScore: s.currentScore ?? 0,
              historyScore: s.historyScore,
              change: s.change,
              practiceCount: s.practiceCount ?? 0,
              lastStudyDate: s.lastStudyDate || '',
              levelLabel: s.levelLabel || '',
              suggestion: s.suggestion || '',
              metricLabel: s.metricLabel || '练习正确率',
            })),
            radarData: ac.radarData && Array.isArray(ac.radarData.labels) && ac.radarData.labels.length >= 3
              ? { labels: ac.radarData.labels, early: ac.radarData.early || [], recent: ac.radarData.recent || [] }
              : null,
            radarCurrent: Array.isArray(ac.radarCurrent) ? ac.radarCurrent : [],
            radarHistory: Array.isArray(ac.radarHistory) ? ac.radarHistory : [],
            highlights: ac.highlights || { bestSubject: null, weakestSubject: null },
          }
        }

        // diagnosis
        if (reportData.diagnosis && Array.isArray(reportData.diagnosis.weakPoints)) {
          data.diagnosis = {
            weakPoints: reportData.diagnosis.weakPoints.slice(0, 3).map((wp: any) => ({
              subject: wp.subject || '',
              knowledgePoint: wp.knowledgePoint || '',
              diagnosisLevel: wp.diagnosisLevel || 'knowledgePoint',
              errorCount: wp.errorCount ?? 0,
              errorRate: wp.errorRate,
              analysis: wp.analysis || '',
              suggestionPath: wp.suggestionPath || '',
              lessonId: wp.lessonId || null,
            })),
          }
        }

        // overview
                // Capture overallAccuracy from profile
        if (reportData.profile && reportData.profile.overallAccuracy != null) {
          overallAccuracy.value = reportData.profile.overallAccuracy
        }

        if (reportData.overview) {
          const ov = reportData.overview
          const changes: { label: string; value: string; direction: 'up' | 'down' | 'flat' }[] = []
          function dir(v: string): 'up' | 'down' | 'flat' {
            if (v.startsWith('+')) return 'up'
            if (v.startsWith('-')) return 'down'
            return 'flat'
          }
          if (ov.changes?.studyDays && ov.changes.studyDays !== '暂无对比') {
            changes.push({ label: '学习天数', value: ov.changes.studyDays, direction: dir(ov.changes.studyDays) })
          }
          if (ov.changes?.accuracy && ov.changes.accuracy !== '暂无对比') {
            changes.push({ label: '平均正确率', value: ov.changes.accuracy, direction: dir(ov.changes.accuracy) })
          }
          if (ov.changes?.weakSubjects && ov.changes.weakSubjects !== '暂无对比') {
            changes.push({ label: '薄弱学科数', value: ov.changes.weakSubjects, direction: dir(ov.changes.weakSubjects) })
          }
          data.overview = {
            level: ov.level || '',
            levelText: ov.levelText || '',
            levelReason: ov.levelReason || '',
            nextLevel: ov.nextLevel || null,
            nextLevelTargets: Array.isArray(ov.nextLevelTargets) ? ov.nextLevelTargets : [],
            changes,
            weeklyStory: ov.weeklyStory || '',
            summary: ov.summary || '',
          }
        }

        // growthOverview — 成长名片
        if (reportData.growthOverview) {
          data.growthOverview = { ...reportData.growthOverview }
        }

                // dailyTasks — 今日成长任务
        if (reportData.dailyTasks) {
          data.dailyTasks = reportData.dailyTasks
        }

        // growthPrediction — 成长预测
        if (reportData.growthPrediction) {
          data.growthPrediction = reportData.growthPrediction
        }

        // timeline — 成长历程
        if (reportData.timeline) {
          data.timeline = reportData.timeline
        }

        // suggestions
        if (reportData.suggestions && Array.isArray(reportData.suggestions)) {
          data.suggestions = reportData.suggestions.map((sg: any) => ({
            type: sg.type || 'info',
            title: sg.title || '',
            reason: sg.reason || '',
            plan: Array.isArray(sg.plan) ? sg.plan : [],
            expectedResult: sg.expectedResult || '',
            path: sg.path || undefined,
            lessonId: sg.lessonId || undefined,
          }))
        }
      } catch {
        console.warn('[成长档案] API 调用失败，显示空状态')
      }
    }

    pageState.value = 'loaded'
  } catch {
    pageState.value = 'error'
  }
}

/** 当前是否有能力变化数据 */
const hasAbilityData = computed(() =>  data.abilityChanges.subjects.length > 0)

// ═══════════════════════════════════════════════════
// 离线检测
// ═══════════════════════════════════════════════════

function onOnline() { isOffline.value = false }
function onOffline() { isOffline.value = true }

onMounted(() => {
  isOffline.value = !navigator.onLine
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  loadData()
})

onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
})
</script>

<style scoped>
/* ═══════════════════════════════════════════════
   页面基础
   ═══════════════════════════════════════════════ */
.report-page {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 0 24px 40px;
}

/* ═══ 离线提示条 ═══ */
.offline-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: #FFF5E6;
  border-left: 3px solid #E6A23C;
  border-radius: 6px;
  font-size: 13px;
  color: #606266;
}
.offline-icon { font-size: 16px; }

/* ═══ 模块标题 ═══ */
.module-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin: 0 0 16px;
}

/* ═══ 模块容器 ═══ */
.module {
  background: #fff;
  border-radius: 14px;
  padding: 20px 22px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
  transition: box-shadow 0.2s ease;
}
.module:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.08); }

.module-empty {
  text-align: center;
  padding: 24px 0;
  color: #C0C4CC;
  font-size: 13px;
  line-height: 1.6;
}

/* ═══════════════════════════════════════════════
   模块 1：成长概览
   ═══════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════
   成长名片 Growth Card
   ═══════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════
   成长名片 V5 — 视觉品质升级
   ═══════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════
   成长档案 V6 — 最终版
   ═══════════════════════════════════════════════ */
:root { --v6-o: #FFB84D; --v6-g: #52B87A; --v6-og: #E6A23C; }
.v6 {
  background:#fff; border-radius:16px; padding:24px 28px;
  box-shadow:0 2px 12px rgba(0,0,0,0.04);
  display:flex; flex-direction:column; gap:28px;
  animation:v6in 0.4s ease;
}
@keyframes v6in { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
.v6-empty { text-align:center; padding:40px; color:#C0C4CC; font-size:14px; }
.v6-section-title { font-size:16px; font-weight:600; color:#303133; margin-bottom:2px; }

/* 行1 布局 */
.v6-row1 { display:grid; grid-template-columns:220px 1fr; gap:24px; align-items:stretch; }

/* ═══ Hero 身份卡 ═══ */
.v6-hero { display:flex; flex-direction:column; gap:10px; }
.v6-hero-card {
  width:100%; padding:28px 16px 22px; border-radius:16px;
  display:flex; flex-direction:column; align-items:center; gap:4px;
  box-shadow:0 4px 24px rgba(0,0,0,0.08);
  animation:v6pop 0.5s ease 0.05s both;
}
@keyframes v6pop { from{transform:scale(0.7);opacity:0} to{transform:scale(1);opacity:1} }
.v6-hero-emoji { font-size:28px; }
.v6-hero-letter { font-size:48px; font-weight:800; line-height:1; color:#fff; text-shadow:0 2px 8px rgba(0,0,0,0.1); }
.v6-hero-name { font-size:16px; font-weight:600; color:rgba(255,255,255,0.92); margin-top:2px; }
.v6-hero-lv { font-size:11px; padding:2px 10px; border-radius:6px; background:rgba(255,255,255,0.2); color:rgba(255,255,255,0.85); margin-top:4px; }
.v6-hero-exp-bar { width:100%; height:4px; background:rgba(255,255,255,0.25); border-radius:2px; overflow:hidden; margin-top:8px; }
.v6-hero-exp-fill { height:100%; border-radius:2px; background:#fff; transition:width 0.8s ease; }
.v6-hero-exp-text { font-size:11px; color:rgba(255,255,255,0.8); margin-top:2px; }
.v6-hero-footer { text-align:center; padding:2px 0; }
.v6-hero-target { font-size:12px; color:var(--v6-og); font-weight:500; }

/* ═══ AI 聊天 ═══ */
.v6-chat {
  display:flex; flex-direction:column; gap:12px;
  padding:16px 20px; background:#F9FAFB; border:1px solid #F0F0F0;
  border-radius:14px;
}
.v6-chat-header { display:flex; align-items:center; gap:8px; }
.v6-chat-avatar { font-size:20px; }
.v6-chat-info { display:flex; flex-direction:column; gap:0; }
.v6-chat-name { font-size:15px; font-weight:600; color:#303133; }
.v6-chat-status { font-size:10px; color:#C0C4CC; }
.v6-chat-bubble {
  background:#fff; border:1px solid #E8E8E8; border-radius:12px;
  border-bottom-left-radius:4px; padding:12px 16px;
  display:flex; flex-direction:column; gap:4px;
  animation:v6bub 0.35s ease both;
}
@keyframes v6bub { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
.v6-chat-msg { font-size:13px; color:#606266; line-height:1.7; margin:0; }
.v6-chat-actions { display:flex; gap:10px; }
.v6-btn {
  flex:1; padding:10px; border:none; border-radius:10px;
  font-size:13px; font-weight:600; cursor:pointer; transition:all 0.15s;
}
.v6-btn-primary { background:var(--v6-o); color:#fff; }
.v6-btn-primary:hover { filter:brightness(1.05); }
.v6-btn-secondary { background:#fff; color:#303133; border:1px solid #E0E0E0; }
.v6-btn-secondary:hover { background:#F5F5F5; }

/* ═══ Quest 晋级任务 ═══ */
.v6-quests { display:flex; flex-direction:column; gap:14px; }
.v6-quest-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.v6-quest {
  border:1px solid #F0F0F0; border-radius:12px; padding:14px 16px;
  display:flex; gap:12px; align-items:flex-start;
  transition:all 0.2s; animation:v6in 0.35s ease both;
}
.v6-quest-done { border-color:#C8E6D0; background:#F0FAF4; }
.v6-quest-icon { font-size:18px; margin-top:1px; }
.v6-quest-body { flex:1; display:flex; flex-direction:column; gap:6px; }
.v6-quest-name { font-size:13px; font-weight:600; color:#303133; }
.v6-quest-bar-w { height:5px; background:#F0F0F0; border-radius:3px; overflow:hidden; }
.v6-quest-bar { height:100%; border-radius:3px; background:var(--v6-o); transition:width 0.6s; }
.v6-quest-done .v6-quest-bar { background:var(--v6-g); }
.v6-quest-bottom { display:flex; justify-content:space-between; align-items:center; }
.v6-quest-stat { font-size:11px; color:#909399; }
.v6-quest-reward { font-size:11px; color:var(--v6-og); font-weight:600; }
.v6-quest-done .v6-quest-reward { color:var(--v6-g); }

/* 升级解锁 */
.v6-unlock-progress { height:4px; background:#F5F5F5; border-radius:2px; overflow:hidden; margin-bottom:4px; }
.v6-unlock-bar { height:100%; border-radius:2px; background:var(--v6-o); transition:width 0.6s; }
.v6-chat-today { font-size:12px; color:var(--v6-og); font-weight:500; padding:8px 12px; background:#FFFBF5; border-radius:8px; }
.v6-unlock {
  display:flex; align-items:center; gap:10px;
  padding:10px 16px; background:#FFFBF5; border:1px solid #FFE8C2; border-radius:10px;
}
.v6-unlock-icon { font-size:20px; }
.v6-unlock-body { display:flex; flex-direction:column; gap:1px; }
.v6-unlock-title { font-size:13px; color:#303133; }
.v6-unlock-items { font-size:11px; color:#909399; }

@media(max-width:1023px){.v6-row1{grid-template-columns:1fr}.v6-hero-card{flex-direction:row;flex-wrap:wrap;padding:20px}.v6-quest-grid{grid-template-columns:1fr 1fr}}
@media(max-width:767px){.v6{padding:16px}.v6-quest-grid{grid-template-columns:1fr}.v6-chat-actions{flex-direction:column}}
/* ═══════════════════════════════════════════════
   并排行容器
   ═══════════════════════════════════════════════ */
.row-2col.ability-row { overflow:visible; }
.row-2col {
  display: grid;
  grid-template-columns: 55% 45%;
  gap: 20px;
  align-items: flex-start;
}
.row-2col-2 {
  grid-template-columns: 60% 40%;
}

/* ═══════════════════════════════════════════════
   模块 2：能力变化
   ═══════════════════════════════════════════════ */
.module-ability {}
.module-archive {}

/* 学科排行 */
.subject-rank { margin-bottom: 12px; }
.sr-row {
  display: flex;
  align-items: center;
  padding: 8px 4px;
  border-bottom: 1px solid #F5F5F5;
  transition: background 0.15s;
  cursor: default;
}
.sr-row:hover { background: #F5F6FA; }
.sr-subject {
  font-size: 14px;
  font-weight: 600;
  width: 60px;
  flex-shrink: 0;
}
.sr-metric {
  font-size: 11px;
  color: #909399;
  margin: 0 4px;
  white-space: nowrap;
}
/* 学习能力画像 - 头部 */
.ac-header { margin-bottom: 12px; }
.ac-subtitle { font-size: 12px; color: #909399; display: block; line-height: 1.5; }

/* 能力变化总结 */
.ac-summary {
  background: #FFFBF5;
  border: 1px solid #FFE8C2;
  border-radius: 10px;
  padding: 12px 16px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ac-summary-empty {
  text-align: center;
  color: #C0C4CC;
  font-size: 13px;
  padding: 20px 16px;
}
.acs-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.acs-label {
  font-size: 13px;
  color: #909399;
  font-weight: 500;
}
.acs-change {
  font-size: 18px;
  font-weight: 700;
}
.acs-change.ch-up { color: #52B87A; }
.acs-change.ch-down { color: #F56C6C; }
.acs-change.ch-flat { color: #909399; }
.acs-detail {
  font-size: 13px;
  color: #606266;
  display: flex;
  align-items: center;
  gap: 6px;
}
.acs-detail strong { font-weight: 600; color: #303133; }
.acs-dot {
  width: 8px; height: 8px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}
.acs-dot-best { background: #52B87A; }
.acs-dot-warn { background: #E6A23C; }
.acs-text {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
  border-top: 1px solid #FFE8C2;
  padding-top: 6px;
}

/* 雷达图主体（放大） */
.radar-main { position:relative; }
.radar-chart-lg { margin: 0; padding: 4px 0; position:relative; overflow:visible; }
.radar-svg { display: block; }

.radar-legend {
  display: flex;
  gap: 16px;
  justify-content: center;
  margin-top: 6px;
}
.legend-item {
  font-size: 12px;
  color: #909399;
  display: flex;
  align-items: center;
  gap: 4px;
}
.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}
.dot-early { background: #C0C4CC; }
.dot-recent { background: #FFB84D; }

/* Phase 2.5 — Tooltip（正式产品级） */
.radar-tooltip {
position:absolute; z-index:100; background:#fff;
border:1px solid #E8E8E8; border-radius:12px;
padding:12px 14px; box-shadow:0 6px 24px rgba(0,0,0,0.1);
min-width:180px; max-width:210px;
pointer-events:none; font-family:"PingFang SC","Microsoft YaHei",sans-serif;
}
.rt-hdr { font-size:14px; font-weight:700; color:#303133; margin-bottom:8px;
border-bottom:1px solid #F0F0F0; padding-bottom:6px; letter-spacing:0.5px; }
.rt-r { display:flex; justify-content:space-between; align-items:center;
padding:3px 0; font-size:12px; line-height:1.6; }
.rt-l { color:#909399; font-size:11px; white-space:nowrap; }
.rt-v { font-weight:600; font-size:13px; text-align:right; }
.rt-v.rt-cur { color:#FFB84D; font-size:15px; }
.rt-v.rt-his { color:#C0C4CC; }
.rt-v.rt-cnt { color:#303133; }
.rt-v.rt-acc { color:#409EFF; }
.rt-v.rt-dt { color:#C0C4CC; font-weight:400; font-size:11px; }
.rt-v.ch-up { color:#52B87A; }
.rt-v.ch-down { color:#F56C6C; }
.rt-v.ch-flat { color:#909399; }
.rt-v.ch-new { color:#909399; }
.radar-chart-lg { overflow:visible; }
.tooltip-fade-enter-active { transition:all 0.15s ease-out; }
.tooltip-fade-leave-active { transition:all 0.1s ease-in; }
.tooltip-fade-enter-from { opacity:0; transform:translateY(3px); }
.tooltip-fade-leave-to { opacity:0; }

/* Phase 2.5 — 详情卡（替换Summary区域） */
.ac-detail-card {
  background:#FFFBF5; border:1px solid #FFE8C2; border-radius:12px; padding:14px 16px; margin-bottom:10px;
}
.acd-top { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.acd-hdr { flex:1; display:flex; align-items:center; gap:8px; }
.acd-t { font-size:15px; font-weight:700; color:#303133; }
.acd-lvl { font-size:11px; padding:2px 10px; border-radius:6px; font-weight:600; }
.acd-x { width:22px;height:22px;border:none;background:#F5F5F5;border-radius:50%;cursor:pointer;font-size:11px;color:#909399;flex-shrink:0;line-height:1; }
.acd-x:hover { background:#E8E8E8; }
.acd-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px; }
.acd-cell { background:#fff; border-radius:8px; padding:6px 8px; display:flex; flex-direction:column; gap:1px; }
.acd-cl { font-size:10px; color:#909399; }
.acd-cv { font-size:15px; font-weight:700; color:#303133; }
.acd-cv.acd-orange { color:#FFB84D; }
.acd-cv.acd-gray { color:#C0C4CC; }
.acd-g { display:inline-block; font-size:10px; font-weight:700; padding:1px 8px; border-radius:4px; margin-left:6px; vertical-align:middle; background:#F5F5F5; color:#909399; }
.g-S { background:#FFB84D; color:#fff; }
.g-A { background:#52B87A; color:#fff; }
.g-B { background:#409EFF; color:#fff; }
.g-C { background:#E6A23C; color:#fff; }
.g-D { background:#F56C6C; color:#fff; }

.acd-cv.ch-up { color:#52B87A; }
.acd-cv.ch-down { color:#F56C6C; }
.acd-cv.ch-flat { color:#909399; }
.acd-sug { background:#fff; border-radius:8px; padding:8px 10px; border:1px solid #F0F0F0; }
.acd-sg-l { font-size:11px; font-weight:600; color:#909399; display:block; margin-bottom:2px; }
.acd-sg-t { font-size:12px; color:#606266; line-height:1.6; margin:0; }
.fade-slide-enter-active { transition:all 0.2s ease-out; overflow:hidden; }
.fade-slide-leave-active { transition:all 0.12s ease-in; overflow:hidden; }
.fade-slide-enter-from { max-height:0; opacity:0; }
.fade-slide-leave-to { max-height:0; opacity:0; }

/* Phase 2.5 — 图例+节点+动画 */
.legend-item,.lg-item { cursor:pointer; transition:all 0.2s ease; user-select:none; display:flex; align-items:center; gap:4px; }
.lg-item:hover { opacity:0.75; }
.lg-dim { opacity:0.35; text-decoration:line-through; }
.lg-dot { width:10px;height:10px;border-radius:50%;display:inline-block;transition:opacity 0.2s; }
.lg-early { background:#C0C4CC; }
.lg-recent { background:#FFB84D; }
.lg-dot-dim { opacity:0.25; }

circle.node-history,circle.node-current,circle { transition: r 0.18s ease, fill 0.18s ease, stroke-width 0.18s ease; cursor:pointer; }
/* Compatibility: old class names point to same styles */
.node-hover { r:6; fill:#FFB84D; stroke-width:2.5; }
.node-selected { r:6; fill:#E6A030; stroke-width:3; stroke:#FFB84D; }
.label-active { fill:#FFB84D !important; font-weight:700 !important; font-size:12px !important; }
.axis-highlight { stroke:#FFD89A !important; stroke-width:1.5 !important; }

.n-hv { r:6; fill:#FFB84D; stroke-width:2.5; }
circle.n-sl { r:6; fill:#E6A030; stroke-width:3; stroke:#FFB84D; }
text { transition: fill 0.15s ease, font-size 0.15s ease; }
.lb-hl { fill:#FFB84D !important; font-weight:700 !important; font-size:12px !important; }
line { transition: stroke 0.15s ease, stroke-width 0.15s ease; }
.ax-hl { stroke:#FFD89A !important; stroke-width:1.5 !important; }
polygon { transition: fill-opacity 0.25s ease; }

.lvl-优秀 { background:#F0FAF4; color:#52B87A; }
.lvl-良好 { background:#F0F9FF; color:#409EFF; }
.lvl-一般 { background:#FFF5E6; color:#E6A23C; }
.lvl-待加强 { background:#FFF0F0; color:#F56C6C; }
.lvl-薄弱 { background:#FEF0F0; color:#F56C6C; }

.radar-note {
  font-size: 11px;
  color: #C0C4CC;
  text-align: center;
  margin: 6px 0 0;
  padding: 0 8px;
  line-height: 1.5;
}

/* 空状态 */
.rc-empty-state { opacity: 0.5; }
.rc-empty-text {
  font-size: 13px;
  color: #C0C4CC;
  text-align: center;
  padding: 12px 0 4px;
  margin: 0;
  line-height: 1.6;
}

/* ═══════════════════════════════════════════════
   模块 3：成长档案
   ═══════════════════════════════════════════════ */
.module-archive { }

/* 统计摘要 */
.archive-stats { margin-bottom: 16px; }
.archive-empty-grid { margin-bottom: 16px; }

.as-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.as-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px;
  background: #F9FAFB;
  border-radius: 8px;
}
.as-val {
  font-size: 18px;
  font-weight: 700;
  color: #303133;
  line-height: 1.2;
}
.as-label {
  font-size: 11px;
  color: #909399;
  margin-top: 2px;
}

/* 等级路径 */


.lp-dot.passed { background: #52B87A; color: #fff; }
.lp-dot.active { background: #FFB84D; color: #fff; box-shadow: 0 2px 8px rgba(255,184,77,0.4); }
.lp-dot.future { background: #F0F0F0; color: #C0C4CC; }


.lp-conn.conn-passed { background: #52B87A; }

/* 成长足迹 V2.0 — 成长中心 */
.badge-center {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.bc-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bc-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.bc-section-title {
  font-size: 13px;
  font-weight: 600;
  color: #909399;
}
.bc-section-count {
  font-size: 11px;
  color: #C0C4CC;
}
.bc-badge-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.bc-badge-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 6px;
  background: #F9FAFB;
  border: 1px solid #F0F0F0;
  border-radius: 10px;
  text-align: center;
}
.bc-badge-icon {
  font-size: 22px;
  line-height: 1.2;
}
.bc-badge-name {
  font-size: 11px;
  color: #303133;
  font-weight: 500;
  line-height: 1.3;
}
.bc-badge-date {
  font-size: 10px;
  color: #C0C4CC;
  line-height: 1.2;
}
.bc-date-pending {
  color: #E0E0E0;
  font-style: italic;
}
.bc-badge-status {
  font-size: 10px;
  color: #52B87A;
  font-weight: 500;
  background: #F0FAF4;
  padding: 1px 8px;
  border-radius: 6px;
}
.bc-empty {
  text-align: center;
  padding: 20px 0;
}
.bc-empty-icon {
  font-size: 32px;
  display: block;
  margin-bottom: 8px;
}
.bc-empty-text {
  font-size: 12px;
  color: #C0C4CC;
  margin: 0;
}

/* 下一目标 */
.bc-next-section { }
.bc-next-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  background: #FFFBF5;
  border: 1px solid #FFE8C2;
  border-radius: 12px;
}
.bc-next-done {
  background: #F0FAF4;
  border-color: #C8E6D0;
}
.bc-next-icon {
  font-size: 32px;
  flex-shrink: 0;
}
.bc-next-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bc-next-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.bc-next-progress-text {
  font-size: 12px;
  color: #E6A23C;
}
.bc-next-bar-wrap {
  height: 6px;
  background: #FFF5E6;
  border-radius: 3px;
  overflow: hidden;
  margin-top: 2px;
}
.bc-next-bar {
  height: 100%;
  background: linear-gradient(90deg, #FFB84D, #FF9A3C);
  border-radius: 3px;
  transition: width 0.4s ease;
}
.bc-next-percent {
  font-size: 11px;
  color: #909399;
  text-align: right;
}

/* 成长进度条 */
.bc-progress-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.bc-progress-bar-wrap {
  flex: 1;
  height: 8px;
  background: #F0F0F0;
  border-radius: 4px;
  overflow: hidden;
}
.bc-progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #FFB84D, #FF9A3C);
  border-radius: 4px;
  transition: width 0.6s ease;
}
.bc-progress-text {
  font-size: 13px;
  font-weight: 600;
  color: #FFB84D;
  min-width: 40px;
  text-align: right;
}

/* ═══════════════════════════════════════════════
   模块 4：知识诊断
   ═══════════════════════════════════════════════ */
.module-diagnosis { min-height: 200px; }

.wp-list { display: flex; flex-direction: column; gap: 10px; }

.wp-card {
  background: #fff;
  border: 1px solid #F0F0F0;
  border-radius: 10px;
  padding: 14px 16px;
  transition: box-shadow 0.2s;
}
.wp-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }

.wp-header {
  border-left: 3px solid #FFB84D;
  padding-left: 10px;
  margin-bottom: 8px;
}
.wp-subject {
  font-size: 12px;
  color: #909399;
  display: block;
  margin-bottom: 2px;
}
.wp-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.wp-level-tag {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 500;
  background: #FFF5E6;
  color: #E6A23C;
  vertical-align: middle;
}

.wp-metrics {
  display: flex;
  gap: 16px;
  margin-bottom: 8px;
}
.wp-metric {
  font-size: 12px;
  color: #909399;
}

.wp-analysis {
  font-size: 13px;
  color: #606266;
  line-height: 1.6;
  margin: 0 0 8px;
}

.wp-path {
  font-size: 12px;
  color: #909399;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.wp-path-label { color: #909399; }
.wp-path-text { color: #606266; }

.wp-link,
.sg-link {
  color: #FFB84D;
  text-decoration: none;
  font-weight: 500;
  transition: color 0.15s;
  white-space: nowrap;
}
.wp-link:hover,
.sg-link:hover { color: #E6A030; text-decoration: underline; }

.diag-footnote {
  font-size: 11px;
  color: #C0C4CC;
  margin-top: 8px;
  text-align: right;
}

/* ═══════════════════════════════════════════════
   模块 5：成长建议
   ═══════════════════════════════════════════════ */
.module-suggestion { min-height: 200px; }

.sg-list { display: flex; flex-direction: column; gap: 10px; }

.sg-card {
  background: #fff;
  border: 1px solid #F0F0F0;
  border-radius: 10px;
  padding: 14px 16px;
  border-left: 3px solid #C0C4CC;
  transition: box-shadow 0.2s;
}
.sg-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }

.sg-positive { border-left-color: #52B87A; }
.sg-reminder { border-left-color: #E6A23C; }
.sg-info { border-left-color: #409EFF; }

.sg-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.sg-icon { font-size: 18px; }
.sg-title { font-size: 14px; font-weight: 600; color: #303133; }

.sg-content {
  font-size: 13px;
  color: #606266;
  line-height: 1.6;
  margin: 0 0 8px;
}


/* 成长建议行动计划样式 */
.sg-section { margin-bottom: 10px; }
.sg-section:last-child { margin-bottom: 0; }
.sg-section-title {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: #909399;
  margin-bottom: 4px;
  letter-spacing: 0.3px;
}
.sg-reason {
  font-size: 13px;
  color: #606266;
  line-height: 1.6;
  margin: 0;
}
.sg-step {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  color: #606266;
  line-height: 1.6;
  padding: 2px 0;
}
.sg-step-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #FFB84D;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.sg-expected {
  font-size: 12px;
  color: #52B87A;
  line-height: 1.5;
  margin: 0;
  padding: 4px 8px;
  background: #F0FAF4;
  border-radius: 6px;
}
.sg-link-row {
  margin-top: 8px;
}
.sg-path {
  font-size: 12px;
  color: #909399;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.sg-path-label { color: #909399; }
.sg-path-text { color: #606266; }

.sg-source {
  font-size: 11px;
  color: #C0C4CC;
  font-style: italic;
}

/* ═══════════════════════════════════════════════
   Error 状态
   ═══════════════════════════════════════════════ */
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 20px;
  gap: 12px;
}
.error-icon { font-size: 48px; }
.error-text {
  font-size: 15px;
  color: #606266;
  margin: 0;
}
.retry-btn {
  padding: 10px 32px;
  background: #FFB84D;
  color: #fff;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}
.retry-btn:hover { background: #E6A030; }

/* ═══════════════════════════════════════════════
   骨架屏
   ═══════════════════════════════════════════════ */
.skeleton-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sk-card {
  background: #fff;
  border-radius: 14px;
  padding: 20px 22px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
}
.sk-row { display: flex; gap: 20px; }
.sk-row-2 { display: grid; grid-template-columns: 55% 45%; gap: 20px; }
.sk-circle {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: #F0F0F0;
  flex-shrink: 0;
}
.sk-col { flex: 1; display: flex; flex-direction: column; gap: 10px; }
.sk-line {
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(90deg, #F0F0F0 25%, #F8F8F8 50%, #F0F0F0 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}
.sk-block {
  height: 60px;
  border-radius: 8px;
  background: linear-gradient(90deg, #F0F0F0 25%, #F8F8F8 50%, #F0F0F0 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}
.w-40 { width: 40%; }
.w-50 { width: 50%; }
.w-60 { width: 60%; }
.w-70 { width: 70%; }
.w-80 { width: 80%; }
.w-90 { width: 90%; }
.w-full { width: 100%; }

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* ═══════════════════════════════════════════════
   Pad 响应式（768px ~ 1023px）
   ═══════════════════════════════════════════════ */
@media (max-width: 1023px) {
  .ability-row { overflow:visible; }
  .report-page {
    padding: 0 20px 32px;
    gap: 16px;
  }
  .row-2col {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .row-2col-2 {
    grid-template-columns: 1fr;
  }
  .ov-row { gap: 20px; }
  
  
  .sk-row-2 { grid-template-columns: 1fr; }
}

/* ═══════════════════════════════════════════════
   Mobile 响应式（<768px）
   ═══════════════════════════════════════════════ */
@media (max-width: 767px) {
  .ability-row { overflow:visible; }
  .report-page {
    padding: 0 16px 24px;
    gap: 12px;
  }
  .ov-row {
    flex-direction: column;
    gap: 16px;
  }
  .ov-level {
    flex-direction: row;
    gap: 16px;
    min-width: auto;
  }
  .level-ring { width: 72px; height: 72px; }
  .level-letter { font-size: 28px; }
  .module { padding: 16px 14px; }
  .module-title { font-size: 15px; margin-bottom: 12px; }
  .as-grid { grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .as-val { font-size: 16px; }
  .sr-subject { width: 48px; font-size: 13px; }
  .sr-accuracy { font-size: 13px; }
  .sr-change { font-size: 12px; min-width: 48px; }
  .wp-metrics { flex-direction: column; gap: 4px; }
  .sg-path, .wp-path { flex-wrap: wrap; }
  .story-text { font-size: 13px; }
  .level-path { padding: 8px 0; }
  .lp-dot { width: 24px; height: 24px; font-size: 11px; }
  .lp-conn { width: 16px; }
  .sk-row { flex-direction: column; }
  .sk-row-2 { grid-template-columns: 1fr; }
}
</style>
