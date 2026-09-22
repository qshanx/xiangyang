<template>
<div class="teacher-page">

    <!-- ═══ List View ═══ -->
    <template v-if="!detailCourse">
      <el-card class="search-bar">
        <el-form :inline="true">
          <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="课程模板名称" clearable @keyup.enter="fetchData" style="width:160px" /></el-form-item>
          <el-form-item label="模板类型"><el-select v-model="search.templateType" clearable placeholder="全部" @change="fetchData" style="width:140px"><el-option label="整册教材" value="whole_book" /><el-option label="单元课程" value="unit_course" /><el-option label="专题课程" value="topic_course" /><el-option label="自定义" value="custom" /></el-select></el-form-item>
          <el-form-item label="年级"><el-select v-model="search.gradeId" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item>
          <el-form-item label="学科"><el-select v-model="search.subjectId" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option v-for="s in subjectOptions" :key="s.id" :label="s.name" :value="s.id" /></el-select></el-form-item>
          <el-form-item label="状态"><el-select v-model="search.status" clearable placeholder="全部" @change="fetchData" style="width:100px"><el-option label="草稿" value="draft" /><el-option label="已发布" value="published" /><el-option label="已归档/已删除" value="archived" /></el-select></el-form-item>
          <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
        </el-form>
      <div class="action-bar">
        <el-button type="primary" @click="openCreateDialog">+ 新建课程模板</el-button>
        <el-button type="success" @click="openAiGenerateDialog">🤖 AI 一键生成课程模板</el-button>
        <el-popconfirm title="确定批量删除所选课程模板？" @confirm="batchDeleteCourses" v-if="selectedIds.length > 0">
          <template #reference><el-button type="danger" :disabled="selectedIds.length===0">🗑️ 批量删除（{{ selectedIds.length }}）</el-button></template>
        </el-popconfirm>
        <span class="action-hint">课程模板是教学项目选择课程的唯一来源</span>
      </div>
      </el-card>

      <el-card>
        <el-table :data="list" v-loading="loading" border stripe style="width:100%" @selection-change="onSelectionChange">
          <el-table-column type="selection" width="45" align="center" />
          <el-table-column prop="id" label="ID" width="55" align="center" />
          <el-table-column prop="name" label="模板名称" min-width="180" show-overflow-tooltip />
          <el-table-column label="模板类型" width="100" align="center"><template #default="{ row }"><el-tag :type="typeTagType(row.templateType)" size="small">{{ typeLabel(row.templateType) }}</el-tag></template></el-table-column>
          <el-table-column prop="gradeName" label="年级" width="80" align="center" />
          <el-table-column prop="subjectName" label="学科" width="80" align="center" />
          <el-table-column label="章节" width="60" align="center"><template #default="{ row }">{{ row.unitCount }}</template></el-table-column>
          <el-table-column label="课时" width="60" align="center"><template #default="{ row }">{{ row.lessonCount }}</template></el-table-column>
          <el-table-column label="状态" width="80" align="center"><template #default="{ row }"><el-tag v-if="row.status===0" type="info" size="small">草稿</el-tag><el-tag v-else-if="row.status===1" type="success" size="small">已发布</el-tag><el-tag v-else type="danger" size="small">已归档</el-tag></template></el-table-column>
          <el-table-column label="创建时间" width="90" align="center"><template #default="{ row }">{{ formatDate(row.createdAt) }}</template></el-table-column>
          <el-table-column label="操作" width="360" align="center" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link size="small" @click="openDetail(row)">查看</el-button>
              <el-button type="primary" link size="small" @click="openEditDialog(row)">编辑</el-button>
              <el-button v-if="row.status===0" type="success" link size="small" @click="publishCourse(row)">发布</el-button>
              <el-button v-if="row.status===1" type="warning" link size="small" @click="archiveCourse(row)">禁用</el-button>
              <el-button v-if="row.status===2" type="info" link size="small" @click="restoreDraft(row)">恢复</el-button>
              <el-popconfirm title="确定删除此课程模板？" @confirm="deleteCourse(row)"><template #reference><el-button type="danger" link size="small">删除</el-button></template></el-popconfirm>
              <el-button type="primary" link size="small" @click="openCreateProjectDialog(row)">发布给学生</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-model:current-page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
      </el-card>
    </template>

    <!-- ═══ 5 Tab Detail View ═══ -->
    <template v-else>
      <div class="detail-page">
        <div class="detail-topbar">
          <button class="back-btn" @click="closeDetail">← 返回列表</button>
          <div class="detail-actions">
            <el-button type="primary" size="small" @click="openEditDialog(detailCourse)">编辑</el-button>
            <el-button v-if="detailCourse.status===0" type="success" size="small" @click="publishCourse(detailCourse)">发布</el-button>
            <el-tag v-if="detailCourse.status===0" type="info">草稿</el-tag>
            <el-tag v-else-if="detailCourse.status===1" type="success">已发布</el-tag>
            <el-tag v-else type="danger">已归档</el-tag>
          </div>
        </div>
        <div class="detail-tabs">
          <span class="detail-tab" :class="{active:detailTab==='basic'}" @click="detailTab='basic'">📋 基础信息</span>
          <span class="detail-tab" :class="{active:detailTab==='structure'}" @click="detailTab='structure'">📖 学习结构</span>
          <span class="detail-tab" :class="{active:detailTab==='ai-plan'}" @click="detailTab='ai-plan'">🎯 AI 教学方案</span>
          <span class="detail-tab" :class="{active:detailTab==='ai-config'}" @click="detailTab='ai-config'">🤖 AI 配置</span>
          <span class="detail-tab" :class="{active:detailTab==='usage'}" @click="detailTab='usage'">🔗 使用情况</span>
        </div>
        <div v-if="detailTab==='basic'" class="tab-content">
          <el-card class="section-card">
            <div class="info-grid">
              <div class="info-item"><span class="info-label">课程名称</span><span class="info-value">{{ detailCourse.name }}</span></div>
              <div class="info-item"><span class="info-label">模板类型</span><span class="info-value">{{ typeLabel(detailCourse.templateType) }}</span></div>
              <div class="info-item"><span class="info-label">年级</span><span class="info-value">{{ detailCourse.gradeName || "暂无" }}</span></div>
              <div class="info-item"><span class="info-label">学科</span><span class="info-value">{{ detailCourse.subjectName || "暂无" }}</span></div>
              <div class="info-item"><span class="info-label">教材版本</span><span class="info-value">{{ detailCourse.textbookName || "暂无" }}</span></div>
              <div class="info-item"><span class="info-label">状态</span><span class="info-value"><el-tag v-if="detailCourse.status===0" type="info" size="small">草稿</el-tag><el-tag v-else-if="detailCourse.status===1" type="success" size="small">已发布</el-tag><el-tag v-else type="danger">已归档</el-tag></span></div>
              <div class="info-item"><span class="info-label">课时数</span><span class="info-value">{{ detailCourse.totalLessons || 0 }} 课时</span></div>
              <div class="info-item"><span class="info-label">创建时间</span><span class="info-value">{{ formatDate(detailCourse.createdAt) }}</span></div>
              <div class="info-item"><span class="info-label">生成来源</span><span class="info-value">{{ detailCourse.aiGeneratedPlan ? '🤖 AI 生成' : '📝 人工创建' }}</span></div>
            </div>
            <div v-if="detailCourse.description" class="info-desc"><span class="info-label">课程描述</span><p>{{ detailCourse.description }}</p></div>
          </el-card>
        </div>
        <div v-if="detailTab==='structure'" class="tab-content">
          <div class="tab-bar"><span style="font-size:14px;font-weight:500">共 {{ detailCourse.chapters?.length||0 }} 章 · {{ totalLessonsCount }} 课时</span><el-button type="primary" size="small" style="margin-left:12px" @click="openBatchDialog">🤖 批量生成课时内容</el-button></div>
          <div v-if="!(detailCourse.chapters&&detailCourse.chapters.length)" class="empty-minor">暂无章节数据</div>
          <div v-else class="structure-list">
            <div v-for="(unit,ui) in detailCourse.chapters" :key="unit.id" class="struct-unit">
              <div class="su-head" @click="toggleUnit(unit.id)" style="cursor:pointer">
                <span class="su-icon">{{ expandedUnits.has(unit.id) ? '📂' : '📁' }}</span>
                <span class="su-name">{{ unit.title }}</span>
                <span class="su-meta">{{ unit.durationMinutes||'—' }}min</span>
                <span class="unit-lesson-count">{{ (unit.children||[]).length }}课时 · {{ (unit.children||[]).filter((l:any)=>l.lessonContent).length }}/{{ (unit.children||[]).length }}已生成</span>
                <span class="collapse-icon">{{ expandedUnits.has(unit.id) ? '▲' : '▼' }}</span>
              </div>
              <div class="su-lessons" v-if="expandedUnits.has(unit.id)">
                <div v-for="(lesson,li) in (unit.children||[])" :key="lesson.id" class="su-lesson" style="flex-wrap:wrap">
                  <span class="su-li">📖</span>
                  <span class="su-ln">{{ lesson.title }}</span>
                  <span class="su-lm">{{ lesson.durationMinutes||'—' }}min</span>
                  <span class="su-lk">{{ (lesson.knowledgePoints||[]).length }} 个知识点</span>
                  <span class="gen-status-tip">{{ lessonStatus[lesson.id]?.message || '' }}</span>
                  <el-button type="primary" link size="small" style="margin-left:auto" @click="generateLessonContentV2(lesson)" :loading="generatingLessons.has(lesson.id)" :disabled="generatingLessons.has(lesson.id)">{{ generatingLessons.has(lesson.id) ? '生成中...' : (lesson.lessonContent ? '🔄 重新生成' : '🤖 生成课时内容') }}</el-button>
                  <div v-if="lesson.lessonContent || lesson.content" class="lesson-content-summary" style="width:100%">
                    <div class="lc-collapse" @click="toggleLessonContent(lesson.id)">
                      <span>{{ expandedLessons.has(lesson.id) ? '▼' : '▶' }}</span>
                      <span style="font-weight:500;font-size:13px"> 📄 {{ lesson.title }} — 课时内容</span>
                      <span style="font-size:11px;color:var(--color-text-secondary)">{{ (lesson.lessonContent?.knowledgePoints?.length ?? lesson._parsedContent?.knowledgePoints?.length) || 0 }} 个知识点 · {{ (lesson.lessonContent?.examples?.length ?? lesson._parsedContent?.examples?.length) || 0 }} 个例题</span>
                    </div>
                    <!-- V2 完整 11 板块展示 -->
                    <div v-if="expandedLessons.has(lesson.id) && lesson.lessonContent" class="lc-body">
                      <div class="lc-section"><h5>📌 课程导入</h5><p class="lc-text-content">{{ lesson.lessonContent.introduction }}</p></div>
                      <div class="lc-section"><h5>🎯 学习目标</h5><ul><li v-for="g in (lesson.lessonContent.learningGoals||[])" :key="g">{{ g }}</li></ul></div>
                      <div class="lc-section"><h5>📖 知识讲解</h5><div v-for="kp in (lesson.lessonContent.knowledgePoints||[])" :key="kp.title" class="lc-kp"><strong>{{ kp.title }}</strong><p style="white-space:pre-wrap">{{ kp.content }}</p></div></div>
                      <div class="lc-section" v-if="lesson.lessonContent.examples?.length"><h5>💡 示例/案例</h5><div v-for="ex in lesson.lessonContent.examples" :key="ex.title" class="lc-example"><strong>{{ ex.title }}</strong><p>{{ ex.content }}</p><p class="lc-analysis">分析：{{ ex.analysis }}</p></div></div>
                      <div class="lc-section" v-if="lesson.lessonContent.aiInteraction"><h5>🤖 AI 互动</h5><p><strong>问题：</strong>{{ lesson.lessonContent.aiInteraction.question }}</p><p v-if="lesson.lessonContent.aiInteraction.guidance" class="lc-hint">💡 {{ lesson.lessonContent.aiInteraction.guidance }}</p></div>
                      <div class="lc-section" v-if="lesson.lessonContent.classExercises?.length"><h5>✏️ 课堂例题</h5><div v-for="ex in lesson.lessonContent.classExercises" :key="ex.id" class="lc-question"><strong>题{{ ex.id }}（{{ ex.type==='choice'?'选择题':ex.type==='fill'?'填空题':'解答题' }}）</strong><p>{{ ex.content }}</p><div v-if="ex.options?.length" class="lc-options"><span v-for="opt in ex.options" :key="opt.label" class="lc-opt" :class="{ 'lc-opt-correct': opt.label===ex.answer }">{{ opt.label }}. {{ opt.content }}</span></div><p class="lc-answer">答案：{{ ex.answer }}</p><p class="lc-analysis">解析：{{ ex.analysis }}</p></div></div>
                      <div class="lc-section" v-if="lesson.lessonContent.homeworkQuestions?.length"><h5>📝 课后练习</h5><div v-for="q in lesson.lessonContent.homeworkQuestions" :key="q.id" class="lc-question"><strong>题{{ q.id }}（{{ q.type==='choice'?'选择题':q.type==='fill'?'填空题':'解答题' }}）</strong><p>{{ q.content }}</p><div v-if="q.options?.length" class="lc-options"><span v-for="opt in q.options" :key="opt.label" class="lc-opt" :class="{ 'lc-opt-correct': opt.label===q.answer }">{{ opt.label }}. {{ opt.content }}</span></div><p class="lc-answer">答案：{{ q.answer }}</p><p class="lc-analysis">解析：{{ q.analysis }}</p></div></div>
                      <div class="lc-section"><h5>📌 本课总结</h5><p>{{ lesson.lessonContent.summary }}</p></div>
                      <div class="lc-section" v-if="lesson.lessonContent.nextLessonGuide"><h5>👉 下一课引导</h5><p>{{ lesson.lessonContent.nextLessonGuide }}</p></div>
                    </div>
                    <!-- V1 旧版回退展示 -->
                    <div v-else-if="expandedLessons.has(lesson.id) && lesson._parsedContent" class="lc-body">
                      <div class="lc-section"><h5>🎯 学习目标</h5><ul><li v-for="g in (lesson._parsedContent.learningGoals||[])" :key="g">{{ g }}</li></ul></div>
                      <div class="lc-section"><h5>📖 知识点</h5><div v-for="kp in (lesson._parsedContent.knowledgePoints||[])" :key="kp.title" class="lc-kp"><strong>{{ kp.title }}</strong><p>{{ kp.content }}</p></div></div>
                      <div class="lc-section" v-if="lesson._parsedContent.examples?.length"><h5>📝 例题</h5><div v-for="ex in lesson._parsedContent.examples" :key="ex.title" class="lc-example"><strong>{{ ex.title }}</strong><p>{{ ex.content }}</p><p class="lc-analysis">解析：{{ ex.analysis }}</p></div></div>
                      <div class="lc-section" v-if="lesson._parsedContent.practiceQuestions?.length"><h5>✏️ 练习题</h5><div v-for="pq in lesson._parsedContent.practiceQuestions" :key="pq.title" class="lc-pq"><strong>{{ pq.title }}</strong><p>{{ pq.content }}</p><p class="lc-answer">答案：{{ pq.answer }}</p></div></div>
                      <div class="lc-section" v-if="lesson._parsedContent.summary"><h5>📌 小结</h5><p>{{ lesson._parsedContent.summary }}</p></div>
                    </div>
                  </div>
                </div>
                <div v-if="!(unit.children&&unit.children.length)" class="empty-minor" style="padding:8px 0 8px 24px">暂无课时</div>
              </div>
            </div>
          </div>
        </div>
<div v-if="detailTab==='ai-plan'" class="tab-content">
          <div v-if="!detailCourse.teachingGoals && !detailCourse.aiGeneratedPlan" class="empty-minor">当前课程模板未生成 AI 教学方案</div>
          <div v-else>
            <el-card class="section-card" v-if="detailCourse.teachingGoals"><h4>教学目标</h4><p class="ap-text">{{ detailCourse.teachingGoals }}</p></el-card>
            <el-card class="section-card" v-if="detailCourse.teachingFocus"><h4>教学重点</h4><p class="ap-text">{{ detailCourse.teachingFocus }}</p></el-card>
            <el-card class="section-card" v-if="detailCourse.teachingDifficulties"><h4>教学难点</h4><p class="ap-text">{{ detailCourse.teachingDifficulties }}</p></el-card>
            <div class="ap-stats">
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.suggestedHours||'—' }}</span><span class="ap-lbl">建议课时</span></div>
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.suggestedWeeks||'—' }}</span><span class="ap-lbl">周期(周)</span></div>
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.difficultyLevel||'—' }}</span><span class="ap-lbl">难度</span></div>
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.suggestedPracticeCount||'—' }}</span><span class="ap-lbl">建议练习</span></div>
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.suggestedExamCount||'—' }}</span><span class="ap-lbl">建议考试</span></div>
              <div class="ap-stat"><span class="ap-num">{{ detailCourse.estimatedStudyHours||'—' }}</span><span class="ap-lbl">预计学时</span></div>
            </div>
            <el-card class="section-card" v-if="detailCourse.suggestedLearningPath"><h4>学习路径</h4><p class="ap-text">{{ detailCourse.suggestedLearningPath }}</p></el-card>
          </div>
        </div>
        <div v-if="detailTab==='ai-config'" class="tab-content">
          <el-card class="section-card">
            <div class="info-grid">
              <div class="info-item"><span class="info-label">知识库</span><span class="info-value">{{ detailCourse.defaultKnowledgeBaseName||"暂无" }}</span></div>
              <div class="info-item"><span class="info-label">AI 模型</span><span class="info-value">{{ detailCourse.defaultAiModelName||"暂无" }}</span></div>
              <div class="info-item"><span class="info-label">课程生成策略</span><span class="info-value">{{ detailCourse.courseTypePromptName ? ('Course Type: ' + detailCourse.courseTypePromptName + (detailCourse.courseTypePromptVersion ? ' ' + detailCourse.courseTypePromptVersion : '')) : (detailCourse.aiGeneratedPlan ? 'AI自动匹配' : '—') }}</span></div>
              <div class="info-item"><span class="info-label">学科规则 Prompt</span><span class="info-value">{{ detailCourse.subjectPromptName ? (detailCourse.subjectPromptName + (detailCourse.subjectPromptVersion ? ' ' + detailCourse.subjectPromptVersion : '')) : '—' }}</span></div>
              <div class="info-item"><span class="info-label">输出格式 Prompt</span><span class="info-value">{{ detailCourse.outputFormatPromptName ? (detailCourse.outputFormatPromptName + (detailCourse.outputFormatPromptVersion ? ' ' + detailCourse.outputFormatPromptVersion : '')) : '—' }}</span></div>
              <div class="info-item"><span class="info-label">Prompt 版本</span><span class="info-value">{{ detailCourse.promptVersion || '—' }}</span></div>
              <div class="info-item"><span class="info-label">年级</span><span class="info-value">{{ detailCourse.gradeName||"暂无" }}</span></div>
              <div class="info-item"><span class="info-label">学科</span><span class="info-value">{{ detailCourse.subjectName||"暂无" }}</span></div>
              <div class="info-item"><span class="info-label">教材版本</span><span class="info-value">{{ detailCourse.textbookName||"暂无" }}</span></div>
              <div class="info-item"><span class="info-label">生成来源</span><span class="info-value">{{ detailCourse.aiGeneratedPlan ? '🤖 AI 生成' : '📝 人工创建' }}</span></div>
              <div class="info-item" v-if="detailCourse.aiPlanGeneratedAt"><span class="info-label">AI 生成时间</span><span class="info-value">{{ formatDate(detailCourse.aiPlanGeneratedAt) }}</span></div>
            </div>
          </el-card>
        </div>
        <div v-if="detailTab==='usage'" class="tab-content">
          <div v-if="!(relatedProjects&&relatedProjects.length)" class="empty-minor">暂无教学项目引用此课程模板</div>
          <div v-else>
            <p style="margin-bottom:8px">被 {{ relatedProjects.length }} 个教学项目引用</p>
            <div v-for="p in relatedProjects" :key="p.id" class="usage-item"><span>📋 {{ p.name }}</span><el-tag :type="p.status===1?'success':'info'" size="small">{{ p.status===1?'已发布':'草稿' }}</el-tag></div>
          </div>
        </div>
      </div>
    </template>

    <!-- ═══ AI 一键生成 Dialog ═══ -->
    <el-dialog v-model="aiDialogVisible" title="🤖 AI 一键生成课程模板" width="720px" :close-on-click-modal="false" top="8vh">
      <!-- Step 1: 生成条件 -->
      <div v-show="aiStep===1">
        <el-form ref="aiFormRef" :model="aiForm" :rules="aiRules" label-width="100px">
          <el-form-item label="课程名称" prop="name"><el-input v-model="aiForm.name" :placeholder="courseNamePlaceholder" /></el-form-item>
          <el-row :gutter="16">
            <el-col :span="8"><el-form-item label="年级" prop="gradeId"><el-select v-model="aiForm.gradeId" style="width:100%"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item></el-col>
            <el-col :span="8"><el-form-item label="学科" prop="subjectId"><el-select v-model="aiForm.subjectId" style="width:100%"><el-option v-for="s in subjectOptions" :key="s.id" :label="s.name" :value="s.id" /></el-select></el-form-item></el-col>
            <el-col :span="8"><el-form-item label="教材"><el-select v-model="aiForm.textbookId" clearable style="width:100%"><el-option v-for="t in textbookOptions" :key="t.id" :label="t.name" :value="t.id" /></el-select></el-form-item></el-col>
          </el-row>
          <el-form-item label="知识库"><el-select v-model="aiForm.knowledgeBaseId" clearable style="width:100%"><el-option v-for="kb in kbOptions" :key="kb.id" :label="kb.name" :value="kb.id" /></el-select></el-form-item>
          <el-form-item label="AI 模型"><el-select v-model="aiForm.aiModelId" clearable style="width:100%"><el-option v-for="m in aiModelOptions" :key="m.id" :label="m.displayName||m.name" :value="m.id" /></el-select></el-form-item>
          <el-form-item label="引用文件章节" style="margin-bottom:0"><div style="font-size:13px;color:#666;line-height:32px;padding:0 4px">✅ AI将根据引用知识库文件的章节目录自动生成完整课程结构，章节名称保持与知识库一致。</div></el-form-item>
        </el-form>
      </div>
      <!-- Step 2: 预览 -->
      <div v-if="aiStep===2 && aiResult" class="ai-preview-scroll">
        <h4 style="margin:0 0 6px">📋 基础信息</h4>
        <div class="ai-field"><span class="ai-label">课程名称</span><span>{{ aiResult.basicInfo?.name }}</span></div>
        <div class="ai-field"><span class="ai-label">课程描述</span><span>{{ (aiResult.basicInfo?.description||'').substring(0,120) }}</span></div>
        <h4 style="margin:10px 0 6px">🎯 AI 教学方案</h4>
        <div class="ai-field"><span class="ai-label">教学目标</span><span>{{ ((aiResult.aiPlan?.teachingGoals||[])||[]).join('；') }}</span></div>
        <div class="ai-field"><span class="ai-label">教学重个知识点</span><span>{{ ((aiResult.aiPlan?.teachingFocus||[])||[]).join('；') }}</span></div>
        <div class="ai-field"><span class="ai-label">教学难个知识点</span><span>{{ ((aiResult.aiPlan?.teachingDifficulties||[])||[]).join('；') }}</span></div>
        <div class="ai-field"><span class="ai-label">建议课时</span><span>{{ aiResult.aiPlan?.suggestedHours||'—' }} 课时 / {{ aiResult.aiPlan?.suggestedWeeks||'—' }} 周</span></div>
        <div class="ai-field"><span class="ai-label">难度</span><span>{{ aiResult.aiPlan?.difficultyLevel||'—' }}</span></div>
        <h4 style="margin:10px 0 6px">📖 学习结构（{{ totalLessons }} 课时）</h4>
        <div v-for="(ch, ci) in (aiResult?.structure||[])" :key="ci" class="ai-chapter">
          <div class="ai-ch-title">第{{ ci+1 }}章：{{ ch.title }}</div>
          <div v-for="(le, li) in (ch.lessons||[])" :key="li" class="ai-lesson">
            <span class="ai-ls-badge">{{ ci+1 }}-{{ li+1 }}</span> {{ le.title }} <span class="ai-ls-kp">{{ (le.knowledgePoints||[]).length }}个知识个知识点</span>
          </div>
        </div>
        <h4 style="margin:10px 0 6px">⚙️ 策略</h4>
        <div class="ai-field"><span class="ai-label">练习</span><span>每题 {{ aiResult.practiceStrategy?.perLessonQuestionCount||5 }} 题 · 通过率 {{ aiResult.practiceStrategy?.passRate||80 }}%</span></div>
        <div class="ai-field"><span class="ai-label">考试</span><span>{{ ((aiResult.examStrategy?.examNodes||[])||[]).join('、') }}</span></div>
      </div>
      <!-- Step 3: 成功 -->
      <div v-if="aiStep===3" style="text-align:center;padding:30px">
        <div style="font-size:48px">✅</div>
        <h3>保存成功</h3>
        <p>课程模板 ID：{{ aiSavedId }} · 状态：草稿</p>
      </div>
      <template #footer>
        <span v-if="aiStep===1"><el-button @click="aiDialogVisible=false">取消</el-button><el-button type="primary" @click="startAiGenerate" :loading="aiGenerating">开始生成</el-button></span>
        <span v-if="aiStep===2"><el-button @click="aiDialogVisible=false">取消</el-button><el-button type="primary" @click="saveAiGeneratedTemplate" :loading="aiSaving">💾 保存为课程模板草稿</el-button></span>
        <span v-if="aiStep===3"><el-button @click="viewAiResult">📋 查看课程模板</el-button><el-button @click="aiDialogVisible=false;resetFilters();fetchData()">关闭</el-button><el-button @click="resetAiDialog">继续生成</el-button></span>
      </template>
    </el-dialog>

    <!-- ═══ Create/Edit Dialog ═══ -->
    <el-dialog v-model="courseDialogVisible" :title="isEditCourse?'编辑课程模板':'新建课程模板'" width="500px">
      <el-form ref="courseFormRef" :model="courseForm" :rules="courseRules" label-width="100px">
        <el-form-item label="模板名称" prop="name"><el-input v-model="courseForm.name" /></el-form-item>
        <el-form-item label="年级" prop="gradeId"><el-select v-model="courseForm.gradeId" style="width:100%"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item>
        <el-form-item label="学科" prop="subjectId"><el-select v-model="courseForm.subjectId" style="width:100%"><el-option v-for="s in subjectOptions" :key="s.id" :label="s.name" :value="s.id" /></el-select></el-form-item>
        <el-form-item label="教材"><el-select v-model="courseForm.textbookId" clearable style="width:100%"><el-option v-for="t in textbookOptions" :key="t.id" :label="t.name" :value="t.id" /></el-select></el-form-item>
        <el-form-item label="描述"><el-input v-model="courseForm.description" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="courseDialogVisible=false">取消</el-button><el-button type="primary" @click="submitCourse" :loading="courseSubmitting">确认</el-button></template>
    </el-dialog>

    <!-- 💡 发布给学生 Dialog -->
    <el-dialog v-model="projectDialogVisible" title="发布给学生" width="560px" :close-on-click-modal="false">
      <el-form ref="projectFormRef" :model="projectForm" :rules="projectRules" label-width="100px">
        <el-form-item label="课程模板"><el-input :value="selectedCourse?.name || ''" disabled /></el-form-item>
        <el-form-item label="发布年级" prop="gradeIds">
          <el-select v-model="projectForm.gradeIds" multiple style="width:100%" placeholder="选择年级">
            <el-option v-for="g in gradeOptionsForPublish" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
          <div style="font-size:12px;color:var(--color-text-secondary);margin-top:4px">选择后，所选年级下已配置的全部班级学生将在学生端看到该课程</div>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12"><el-form-item label="开始时间" prop="startDate"><el-date-picker v-model="projectForm.startDate" type="date" placeholder="选择开始日期" style="width:100%" value-format="YYYY-MM-DD" /></el-form-item></el-col>
          <el-col :span="12"><el-form-item label="结束时间" prop="endDate"><el-date-picker v-model="projectForm.endDate" type="date" placeholder="选择结束日期" style="width:100%" value-format="YYYY-MM-DD" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="项目说明"><el-input v-model="projectForm.description" type="textarea" :rows="2" /></el-form-item>
        <el-form-item><div style="font-size:13px;color:var(--color-text-secondary);padding:8px 12px;background:var(--color-brand-blue-bg);border-radius:6px;line-height:1.6">💡 发布后，所选年级下全部学生将在学生端【我的课程】看到该课程。</div></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="projectDialogVisible=false">取消</el-button>
        <el-popconfirm title="确认发布后，学生将在学生端立即收到该课程。是否继续？" @confirm="submitProjectPublish">
          <template #reference><el-button type="primary" :loading="projectSubmitting">确认发布</el-button></template>
        </el-popconfirm>
      </template>
    </el-dialog>

    <!-- ✏️ 编辑板块 Dialog -->
    <el-dialog :visible="editingSection !== null" title="✏️ 编辑板块" width="720px" :close-on-click-modal="false" @close="cancelEditSection">
      <div v-if="editingSection">
        <p style="font-size:13px;color:var(--color-text-secondary);margin-bottom:8px">板块: <strong>{{ editingSection.key }}</strong></p>
        <el-input type="textarea" v-model="editingSection.value" :rows="12" />
      </div>
      <template #footer>
        <el-button @click="cancelEditSection">取消</el-button>
        <el-button type="primary" @click="saveEditedSection">保存</el-button>
      </template>
    </el-dialog>

    <!-- 🤖 批量生成选择 Dialog -->
    <el-dialog v-model="batchDialogVisible" title="🤖 批量生成课时内容" width="680px" :close-on-click-modal="false" @close="batchDialogVisible=false">
      <div v-if="detailCourse?.chapters">
        <p style="font-size:13px;color:var(--color-text-secondary);margin-bottom:12px">
          <el-checkbox :indeterminate="batchIndeterminate" v-model="batchSelectAll" @change="onBatchSelectAllChange">全选</el-checkbox>
          <span style="margin-left:16px">已选 <strong>{{ batchSelectedLessons.size }}</strong> 个课时</span>
          <span style="margin-left:8px;color:var(--color-text-secondary)">（未生成 {{ batchUngeneratedCount }} 个，将重新生成 {{ batchRegenCount }} 个）</span>
        </p>
        <div v-for="unit in detailCourse.chapters" :key="unit.id" class="batch-unit">
          <div class="batch-unit-header">
            <el-checkbox :indeterminate="batchUnitIndeterminate(unit)" :model-value="batchUnitAllSelected(unit)" @change="(val: boolean) => onBatchUnitChange(unit, val)">
              <strong>{{ unit.title }}</strong>
              <span style="font-size:12px;color:var(--color-text-secondary);margin-left:8px">（{{ (unit.children||[]).length }} 课时）</span>
            </el-checkbox>
          </div>
          <div class="batch-lessons">
            <div v-for="lesson in (unit.children||[])" :key="lesson.id" class="batch-lesson-item">
              <el-checkbox :model-value="batchSelectedLessons.has(lesson.id)" @change="(val: boolean) => onBatchLessonToggle(lesson.id, val)">
                <span>{{ lesson.title }}</span>
                <span v-if="lesson.lessonContent" class="batch-tag-exists">已生成</span>
                <span v-else class="batch-tag-new">未生成</span>
              </el-checkbox>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="batchDialogVisible=false">取消</el-button>
        <el-button type="primary" @click="startBatchGenerate" :disabled="batchSelectedLessons.size===0">确认生成（{{ batchSelectedLessons.size }} 个）</el-button>
      </template>
    </el-dialog>

    <!-- 📊 批量生成进度 Dialog -->
    <el-dialog v-model="batchProgressVisible" title="📊 批量生成进度" width="600px" :close-on-click-modal="false" :closeable="false">
      <template #header="{ title }">
        <div class="batch-dialog-header">
          <span>{{ title }}</span>
          <el-button v-if="batchStore.isRunning" text size="small" @click="minimizeBatchProgress" style="margin-left:auto">
            ⏬ 缩小
          </el-button>
        </div>
      </template>
      <div style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:8px">
          <span>进度：{{ batchStore.progress.completed + batchStore.progress.failed }} / {{ batchStore.progress.total }}</span>
          <span v-if="batchStore.isRunning && batchStore.progress.current">正在生成：{{ batchStore.progress.current }}</span>
        </div>
        <el-progress :percentage="batchStore.percentage" :status="batchStore.isRunning ? '' : 'success'" />
      </div>
      <div class="batch-progress-list">
        <div v-for="r in batchStore.progress.results" :key="r.lessonId" class="batch-progress-item" :class="'bp-' + r.status">
          <span class="bp-icon">{{ r.status === 'completed' ? '✅' : (r.status === 'failed' ? '❌' : (r.status === 'generating' ? '⏳' : '⏸️')) }}</span>
          <span class="bp-title">{{ r.title }}</span>
          <span class="bp-status">{{ r.status === 'completed' ? '已完成' : (r.status === 'failed' ? r.error||'失败' : (r.status === 'generating' ? '生成中...' : '等待中')) }}</span>
        </div>
      </div>
      <template #footer>
        <el-button v-if="!batchStore.isRunning" @click="batchProgressVisible=false; batchStore.reset()">关闭</el-button>
        <el-button v-if="!batchStore.isRunning && batchStore.progress.failed > 0" type="primary" @click="retryFailedLessons">重试失败课时</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'
import { useBatchGenerateStore } from '@/stores/batchGenerate'
import { subjectColor } from '@/config/subjectColors'

const batchStore = useBatchGenerateStore()

// ─── State ───
const list = ref<any[]>([]); const loading = ref(false)
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const search = reactive({ keyword: '', templateType: '', gradeId: undefined as number | undefined, subjectId: undefined as number | undefined, status: '' })
const gradeOptions = ref<any[]>([]); const subjectOptions = ref<any[]>([]); const textbookOptions = ref<any[]>([])
const kbOptions = ref<any[]>([]); const promptOptions = ref<any[]>([]); const aiModelOptions = ref<any[]>([])
const selectedIds = ref<number[]>([])

function onSelectionChange(rows: any[]) { selectedIds.value = rows.map(r => r.id) }

// Detail
const detailCourse = ref<any>(null); const chapters = ref<any[]>([]); const expandedUnits = ref<Set<number>>(new Set())
const expandedLessons = ref<Set<number>>(new Set())
const generatingLessons = ref<Set<number>>(new Set()) // 当前正在生成的 lesson ID 集合
const lessonStatus = ref<Record<number, { status: string; message?: string }>>({}) // idle/generating/completed/failed
const editingSection = ref<{ lessonId: number; key: string; value: string } | null>(null)
const detailTab = ref('basic'); const relatedProjects = ref<any[]>([])

// Course dialog
const courseDialogVisible = ref(false); const isEditCourse = ref(false); const courseSubmitting = ref(false)
const courseFormRef = ref<any>(null)
const courseForm = reactive({ name: '', templateType: 'whole_book', description: '', gradeId: undefined as number | undefined, subjectId: undefined as number | undefined, textbookId: undefined as number | undefined })
const courseRules = { name: [{ required: true, message: '请输入模板名称' }], gradeId: [{ required: true, message: '请选择年级' }], subjectId: [{ required: true, message: '请选择学科' }] }
let editingCourseId: number | null = null

// ─── 批量生成课时内容 ───
const batchDialogVisible = ref(false)
const batchSelectedLessons = ref<Set<number>>(new Set())
const batchProgressVisible = ref(false)

function getUngeneratedLessonIds(): number[] {
  if (!detailCourse.value?.chapters) return []
  const ids: number[] = []
  for (const u of detailCourse.value.chapters) {
    for (const l of (u.children || [])) {
      if (!l.lessonContent) ids.push(l.id)
    }
  }
  return ids
}

function flattenAllLessonIds(): { id: number; title: string; unitTitle: string; hasContent: boolean }[] {
  if (!detailCourse.value?.chapters) return []
  const list: { id: number; title: string; unitTitle: string; hasContent: boolean }[] = []
  for (const u of detailCourse.value.chapters) {
    for (const l of (u.children || [])) {
      list.push({ id: l.id, title: l.title, unitTitle: u.title, hasContent: !!l.lessonContent })
    }
  }
  return list
}

// ─── 创建教学项目 ───
const router = useRouter()
const projectDialogVisible = ref(false)
const projectSubmitting = ref(false)
const projectFormRef = ref<any>(null)
const selectedCourse = ref<any>(null)
const gradeOptionsForPublish = ref<any[]>([])
let currentUserId = 0
let currentUserName = ''
const projectForm = reactive({
  courseTemplateId: undefined as number | undefined,
  gradeIds: [] as number[],
  startDate: undefined as string | undefined,
  endDate: undefined as string | undefined,
  description: '',
})
const projectRules: Record<string, any> = {
  gradeIds: [{ required: true, message: '请选择发布年级', trigger: 'change' }],
  startDate: [{ required: true, message: '请选择开始时间', trigger: 'change' }],
  endDate: [{ required: true, message: '请选择结束时间', trigger: 'change' }],
}

// ─── AI 一键生成 ───
const aiDialogVisible = ref(false); const aiGenerating = ref(false); const aiSaving = ref(false)
const aiStep = ref(1); const aiSavedId = ref(0); const aiResult = ref<any>(null)
const aiFormRef = ref<any>(null)
const aiForm = reactive({ name: '', gradeId: undefined as number | undefined, subjectId: undefined as number | undefined, textbookId: undefined as number | undefined, knowledgeBaseId: undefined as number | undefined, promptId: undefined as number | undefined, aiModelId: undefined as number | undefined, templateType: 'unit_course' })
const aiRules = { name: [{ required: true, message: '请输入课程名称' }], gradeId: [{ required: true, message: '请选择年级' }], subjectId: [{ required: true, message: '请选择学科' }] }

const courseNamePlaceholder = computed(() => {
  const t = aiForm.templateType
  if (t === 'unit_course') return '请输入单元/章节名称，例如：空间向量与立体几何'
  if (t === 'topic_course') return '请输入专题名称，例如：空间向量解立体几何'
  if (t === 'whole_book') return '请输入教材名称，例如：高中数学必修二'
  return '请输入课程名称'
})

const totalLessons = computed(() => {
  const s = aiResult.value?.structure || []; let n = 0
  for (const ch of s) { n += (ch.lessons?.length || 0) }
  return n
})

// 选择知识库后自动填充年级、学科、教材
watch(() => aiForm.knowledgeBaseId, (kbId: number | undefined) => {
  if (!kbId) return
  const kb = kbOptions.value.find(k => k.id === kbId)
  if (!kb) return
  if (kb.gradeId) aiForm.gradeId = kb.gradeId
  if (kb.subjectId) aiForm.subjectId = kb.subjectId
  if (kb.textbookId) aiForm.textbookId = kb.textbookId
}, { immediate: true })

function onTemplateTypeChange(val: string) {
  // placeholder update handled by computed
}

// ─── Helpers ───
function dv(val: any) { if (val===null||val===undefined||val===""||val==="—") return "暂无"; return String(val) }
function typeLabel(t: string) { const m: Record<string,string>={'whole_book':'整册教材','unit_course':'单元课程','topic_course':'专题课程','custom':'自定义'}; return m[t]||'整册教材' }
function typeTagType(t: string) { const m: Record<string,string>={'whole_book':'','unit_course':'success','topic_course':'warning','custom':'info'}; return m[t]||'' }
function formatDate(d: string | Date) { if (!d) return '—'; const dt = typeof d === 'string' ? new Date(d) : d; return dt.toISOString().slice(0, 10) }

// ─── Data ───
async function fetchLookups() {
  try {
    const [g, s, t, kb, p, am] = await Promise.allSettled([
      request.get('/courses-admin/lookups/grades'), request.get('/courses-admin/lookups/subjects'),
      request.get('/courses-admin/lookups/textbooks'), request.get('/courses-admin/lookups/knowledge-bases'),
      request.get('/courses-admin/lookups/prompts'), request.get('/courses-admin/lookups/ai-models'),
    ])
    if (g.status==='fulfilled') gradeOptions.value = (g.value as any).data || []
    if (s.status==='fulfilled') subjectOptions.value = (s.value as any).data || []
    if (t.status==='fulfilled') textbookOptions.value = (t.value as any).data || []
    if (kb.status==='fulfilled') kbOptions.value = (kb.value as any).data || []
    if (p.status==='fulfilled') promptOptions.value = (p.value as any).data || []; if (am.status==='fulfilled') aiModelOptions.value = (am.value as any).data || []
  } catch {}
}
async function fetchData() { loading.value = true; try { const res: any = await request.get('/courses-admin', { params: { ...p, ...search } }); const d = res.data || res; list.value = d.list || []; p.total = d.total || 0 } catch { list.value = []; p.total = 0 }; loading.value = false }

function openCreateDialog() { isEditCourse.value=false; editingCourseId=null; Object.assign(courseForm,{name:'',templateType:'whole_book',description:'',gradeId:undefined,subjectId:undefined,textbookId:undefined}); fetchLookups(); courseDialogVisible.value=true }
function openEditDialog(row: any) { isEditCourse.value=true; editingCourseId=row.id; Object.assign(courseForm,{name:row.name,templateType:row.templateType||'whole_book',description:row.description||'',gradeId:row.gradeId,subjectId:row.subjectId,textbookId:row.textbookId??undefined}); fetchLookups(); courseDialogVisible.value=true }

async function submitCourse() {
  const valid = await courseFormRef.value.validate().catch(() => false); if (!valid) return; courseSubmitting.value = true
  try {
    if (isEditCourse.value && editingCourseId) { await request.patch('/courses-admin/'+editingCourseId, courseForm); ElMessage.success('已更新'); courseDialogVisible.value=false; if (detailCourse.value?.id===editingCourseId) await openDetail(detailCourse.value) }
    else { await request.post('/courses-admin', courseForm); ElMessage.success('已创建'); courseDialogVisible.value=false }
    await fetchData()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message||'操作失败') }; courseSubmitting.value=false
}

async function publishCourse(row: any) {
  try {
    const rr: any = await request.get('/courses-admin/' + row.id);
    const c = rr.data || rr;
    if (!c.name || !c.name.trim()) { ElMessage.error('发布失败：课程名称不能为空'); return }
    if (!c.gradeId) { ElMessage.error('发布失败：年级不能为空'); return }
    if (!c.subjectId) { ElMessage.error('发布失败：学科不能为空'); return }
    const chs = c.chapters || [];
    if (chs.length === 0) { ElMessage.error('发布失败：至少需要 1 个章节'); return }
    var hasLesson = false;
    for (var ui = 0; ui < chs.length; ui++) {
      if (chs[ui].children && chs[ui].children.length > 0) { hasLesson = true; break }
    }
    if (!hasLesson) { ElMessage.error('发布失败：至少需要 1 个课时'); return }
    await request.patch('/courses-admin/' + row.id + '/status', {status:1});
    ElMessage.success('已发布');
    if (detailCourse.value?.id === row.id) await openDetail(row);
    await fetchData();
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '发布失败') }
}
async function archiveCourse(row: any) { try { await request.patch('/courses-admin/'+row.id+'/status', {status:2}); ElMessage.success('已禁用'); if (detailCourse.value?.id===row.id) await openDetail(row); await fetchData() } catch { ElMessage.error('禁用失败') } }
async function restoreDraft(row: any) { try { await request.patch('/courses-admin/'+row.id+'/status', {status:0}); ElMessage.success('已恢复'); await fetchData() } catch { ElMessage.error('恢复失败') } }

async function deleteCourse(row: any) {
  try {
    const res: any = await request.delete('/courses-admin/' + row.id);
    const rd = res.data || res;
    ElMessage.success(rd.message || '已删除');
    if (detailCourse.value?.id === row.id) closeDetail();
    else await fetchData();
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '删除失败';
    console.error('[删除失败]', e?.response?.data || e);
    // 如果是引用导致的删除失败，提供强制删除选项
    if (msg.includes('引用') || msg.includes('项目引用')) {
      ElMessageBox.confirm(
        msg + '\n\n强制删除将自动解除该项目绑定，确定要继续吗？',
        '强制删除',
        { confirmButtonText: '强制删除', cancelButtonText: '取消', type: 'warning' }
      ).then(async () => {
        try {
          const res2: any = await request.delete('/courses-admin/' + row.id + '?force=true');
          const rd2 = res2.data || res2;
          ElMessage.success(rd2.message || '已强制删除');
          if (detailCourse.value?.id === row.id) closeDetail();
          else await fetchData();
        } catch (e2: any) {
          ElMessage.error(e2?.response?.data?.message || '强制删除失败');
        }
      }).catch(() => {});
    } else {
      ElMessage.error(msg);
    }
  }
}

async function batchDeleteCourses() {
  if (selectedIds.value.length === 0) return;
  try {
    // 先尝试普通删除
    const results = await Promise.allSettled(
      selectedIds.value.map(id => request.delete('/courses-admin/' + id))
    );
    const successCount = results.filter(r => r.status === 'fulfilled').length;
    const failResults = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    const failCount = failResults.length;
    const failDetails: string[] = [];
    const forceRetryIds: number[] = [];
    failResults.forEach((r, i) => {
      const realIdx = results.indexOf(r);
      const courseId = selectedIds.value[realIdx];
      const errMsg = (r.reason as any)?.response?.data?.message || (r.reason as any)?.message || '未知错误';
      const course = list.value.find(c => c.id === courseId);
      const courseName = course ? (course.name || '#' + courseId) : '#' + courseId;
      failDetails.push(courseName + ': ' + errMsg);
      if (errMsg.includes('引用') || errMsg.includes('项目引用')) {
        forceRetryIds.push(courseId);
      }
    });
    selectedIds.value = [];
    if (successCount > 0) ElMessage.success('已删除 ' + successCount + ' 个课程模板' + (failCount > 0 ? '，' + failCount + ' 个失败' : ''));
    if (failCount > 0) {
      if (forceRetryIds.length > 0) {
        // 有引用冲突，询问是否强制删除
        ElMessageBox.confirm(
          failDetails.join(';\n') + '\n\n是否强制删除这些课程？强制删除将自动解除项目绑定。',
          '强制删除',
          { confirmButtonText: '强制删除', cancelButtonText: '取消', type: 'warning' }
        ).then(async () => {
          const retryResults = await Promise.allSettled(
            forceRetryIds.map(id => request.delete('/courses-admin/' + id + '?force=true'))
          );
          const retryOk = retryResults.filter(r => r.status === 'fulfilled').length;
          ElMessage.success('已强制删除 ' + retryOk + ' 个课程模板' + (forceRetryIds.length - retryOk > 0 ? '，' + (forceRetryIds.length - retryOk) + ' 个仍失败' : ''));
          await fetchData();
        }).catch(() => {});
      } else {
        console.warn('[批量删除失败详情]', failDetails);
        ElMessage.warning(failDetails.join('; '));
      }
    }
    await fetchData();
  } catch (e: any) {
    console.error('[批量删除失败]', e);
    ElMessage.error(e?.response?.data?.message || '批量删除失败');
  }
}

async function openDetail(row: any) { try { const res: any = await request.get('/courses-admin/'+row.id); detailCourse.value = res.data||res; chapters.value = detailCourse.value.chapters||[]; expandedUnits.value = new Set(chapters.value.length>0?[chapters.value[0].id]:[]); detailTab.value='basic'; loadRelatedProjects2(row.id) } catch { ElMessage.error('加载失败') } }
function closeDetail() { detailCourse.value=null; chapters.value=[]; fetchData() }
const totalLessonsCount = computed(() => { const c = detailCourse.value?.chapters||[]; let n=0; for(const u of c){n+=(u.children?.length||0)} return n })

function toggleUnit(id: number) { const s = new Set(expandedUnits.value); s.has(id)?s.delete(id):s.add(id); expandedUnits.value = s }

// ─── AI 生成 ───
function openAiGenerateDialog() {
  aiStep.value=1; aiResult.value=null; aiSavedId.value=0
  aiForm.name=''; aiForm.gradeId=undefined; aiForm.subjectId=undefined; aiForm.textbookId=undefined; aiForm.knowledgeBaseId=undefined; aiForm.promptId=undefined; aiForm.aiModelId=undefined; aiForm.templateType='unit_course'
  aiDialogVisible.value=true
}
function resetAiDialog() { aiStep.value=1; aiResult.value=null; aiSavedId.value=0 }
function resetFilters() { search.keyword=''; search.templateType=''; search.gradeId=undefined; search.subjectId=undefined; search.status=''; p.page=1 }

async function startAiGenerate() {
  if (!aiForm.name || !aiForm.gradeId || !aiForm.subjectId) { ElMessage.warning('请填写完整信息'); return }
  // 防重复提交
  if (aiGenerating.value) { ElMessage.warning('正在生成中，请等待…'); return }
  aiGenerating.value = true;
  console.log('[AI Gen] 请求参数:', JSON.stringify({name: aiForm.name, gradeId: aiForm.gradeId, subjectId: aiForm.subjectId}));
  try {
    const res: any = await request.post('/courses-admin/ai-generate-template', {
      name: aiForm.name, gradeId: aiForm.gradeId, subjectId: aiForm.subjectId,
      textbookId: aiForm.textbookId || null, knowledgeBaseId: aiForm.knowledgeBaseId || null,
      promptId: aiForm.promptId || null, aiModelId: aiForm.aiModelId || null,
      templateType: aiForm.templateType || 'unit_course',
    });
    const data = res.data || res;
    console.log('[AI Gen] 响应成功:', data);
    aiResult.value = data; aiStep.value = 2;
  } catch (e: any) {
    const errMsg = e?.response?.data?.message || e?.message || '未知错误';
    console.error('[AI Gen] 失败:', e?.response?.data || e);
    ElMessage.error(errMsg);
  }
  aiGenerating.value = false;
}

async function saveAiGeneratedTemplate() {
  if (!aiResult.value) return; const plan = aiResult.value
  if (!plan.structure || plan.structure.length < 2) { ElMessage.error('章节数不足 2 个'); return }
  for (const ch of plan.structure) {
    if (!ch.lessons || ch.lessons.length < 1) { ElMessage.error('章节课时不足'); return }
    for (const le of ch.lessons) { /* 知识点数量已不限制 */ }
  }
  aiSaving.value = true
  try {
    const join = (arr: any[]) => Array.isArray(arr) ? arr.join('\n') : (arr || '')
    const body: any = {
      name: plan.basicInfo?.name || aiForm.name,
      description: plan.basicInfo?.description || '',
      templateType: plan.basicInfo?.templateType || 'unit_course',
      gradeId: plan.basicInfo?.gradeId || aiForm.gradeId,
      subjectId: plan.basicInfo?.subjectId || aiForm.subjectId,
      textbookId: plan.basicInfo?.textbookId ?? aiForm.textbookId ?? null,
      knowledgeBaseId: aiForm.knowledgeBaseId || null, aiModelId: aiForm.aiModelId || null,
      teachingGoals: join(plan.aiPlan?.teachingGoals), teachingFocus: join(plan.aiPlan?.teachingFocus),
      teachingDifficulties: join(plan.aiPlan?.teachingDifficulties),
      suggestedHours: plan.aiPlan?.suggestedHours || null, suggestedWeeks: plan.aiPlan?.suggestedWeeks || null,
      suggestedLearningPath: join(plan.aiPlan?.suggestedLearningPath),
      suggestedPracticeCount: plan.aiPlan?.suggestedPracticeCount || null, suggestedExamCount: plan.aiPlan?.suggestedExamCount || null,
      estimatedStudyHours: plan.aiPlan?.estimatedStudyHours || null, difficultyLevel: plan.aiPlan?.difficultyLevel || null,
      chapters: plan.structure, aiGeneratedPlanJson: JSON.stringify(plan),
    }
    // 映射 _promptMeta → 后端独立字段，不将临时元数据原样提交
    const pm = plan._promptMeta || {};
    if (pm.courseTypePromptId) body.courseTypePromptId = pm.courseTypePromptId;
    if (pm.subjectPromptId) body.subjectPromptId = pm.subjectPromptId;
    if (pm.outputFormatPromptId) body.outputFormatPromptId = pm.outputFormatPromptId;
    if (pm.promptVersion) body.promptVersion = pm.promptVersion;
    console.log('[AI Save] 提交请求体:', JSON.stringify(body, null, 2));
    const res: any = await request.post('/courses-admin/ai-save-template', body)
    const d = res.data || res; aiSavedId.value = d.id || 0;
    // 保存后自动发布，确保课程在列表默认筛选中可见
    try { await request.patch('/courses-admin/' + (d.id) + '/status', { status: 1 }) } catch {}
    aiStep.value = 3
  } catch (e: any) {
    const errData = e?.response?.data || e;
    console.error('[AI Save] 失败详情:', JSON.stringify(errData, null, 2));
    if (errData?.errors && Array.isArray(errData.errors)) {
      console.error('[AI Save] 校验错误明细:', errData.errors.join(' | '));
      ElMessage.error(errData.errors[0] || errData.message || '保存失败');
    } else {
      ElMessage.error(errData?.message || '保存失败');
    }
  }
  aiSaving.value = false
}

function viewAiResult() {
  aiDialogVisible.value = false; if (aiSavedId.value) openDetail({ id: aiSavedId.value })
}

async function openCreateProjectDialog(row: any) {
  selectedCourse.value = row;
  projectForm.courseTemplateId = row.id;
  projectForm.gradeIds = [];
  projectForm.startDate = undefined;
  projectForm.endDate = undefined;
  projectForm.description = '';
  try {
    const res: any = await request.get('/courses-admin/lookups/grades');
    const d = res.data || res;
    gradeOptionsForPublish.value = d || [];
  } catch {}
  projectDialogVisible.value = true;
}

async function submitProjectPublish() {
  if (projectForm.startDate && projectForm.endDate && projectForm.startDate > projectForm.endDate) {
    ElMessage.error('开始时间不能晚于结束时间');
    return;
  }
  const valid = await projectFormRef.value.validate().catch(() => false);
  if (!valid) return;
  projectSubmitting.value = true;
  try {
    // 根据选择的年级查找对应班级
    let classIds: number[] = []
    if (projectForm.gradeIds.length > 0) {
      try {
        const clsRes: any = await request.get('/classes', { params: { gradeIds: projectForm.gradeIds.join(','), pageSize: 200 } })
        const clsData = clsRes.data || clsRes
        classIds = (clsData.list || []).map((c: any) => c.id)
      } catch {}
    }

    const body: any = {
      name: (selectedCourse.value?.name || '') + ' 教学项目',
      courseTemplateId: projectForm.courseTemplateId,
      gradeIds: projectForm.gradeIds,
      classIds: classIds,
      description: projectForm.description || null,
      startDate: projectForm.startDate || null,
      endDate: projectForm.endDate || null,
      status: 1,
    };
    const pres: any = await request.post('/projects', body);
    const pdata = pres.data || pres;
    const newProjectId = pdata.id || 0;
    ElMessage.success('已发布，学生可在学生端看到该课程');
    projectDialogVisible.value = false;
    router.push('/teacher/projects?openProjectId=' + newProjectId);
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '操作失败');
  }
  projectSubmitting.value = false;
}

async function toggleLessonContent(id: number) {
  const s = new Set(expandedLessons.value);
  s.has(id) ? s.delete(id) : s.add(id);
  expandedLessons.value = s;
}

async function generateLessonContentV2(lesson: any) {
  if (!lesson || !lesson.id) return;
  if (generatingLessons.value.has(lesson.id)) return;
  generatingLessons.value = new Set([...generatingLessons.value, lesson.id]);
  lessonStatus.value = { ...lessonStatus.value, [lesson.id]: { status: 'generating', message: 'AI正在生成课时内容，请稍候' } };
  try {
    const genRes: any = await request.post('/courses-admin/chapters/' + lesson.id + '/generate-lesson-v2');
    const genData = genRes.data || genRes;
    const content = genData.content || genData;
    await request.post('/courses-admin/chapters/' + lesson.id + '/save-lesson-v2', { content });
    lessonStatus.value = { ...lessonStatus.value, [lesson.id]: { status: 'completed', message: '已生成' } };
    // 自动展开
    const s = new Set(expandedLessons.value);
    s.add(lesson.id);
    expandedLessons.value = s;
    // 刷新当前课时数据
    if (detailCourse.value?.id) {
      await openDetail({ id: detailCourse.value.id });
    }
    ElMessage.success('课时内容已生成');
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '生成失败';
    lessonStatus.value = { ...lessonStatus.value, [lesson.id]: { status: 'failed', message: '生成失败' } };
    console.error('[LessonGenV2] 失败:', e?.response?.data || e);
    ElMessage.error(msg);
  }
  const nextSet = new Set(generatingLessons.value);
  nextSet.delete(lesson.id);
  generatingLessons.value = nextSet;
}

async function regenerateExercises(lesson: any) {
  if (!lesson || !lesson.id) return;
  try {
    await request.post('/courses-admin/chapters/' + lesson.id + '/regenerate-exercises');
    ElMessage.success('练习已重新生成');
    if (detailCourse.value?.id) {
      await openDetail({ id: detailCourse.value.id });
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '重新生成失败');
  }
}

// ─── 批量生成选择 ───

const batchSelectAll = ref(false)
const batchIndeterminate = ref(false)

const batchUngeneratedCount = computed(() => {
  const all = flattenAllLessonIds()
  return all.filter(l => !l.hasContent).length
})

const batchRegenCount = computed(() => {
  const all = flattenAllLessonIds()
  return all.filter(l => l.hasContent && batchSelectedLessons.value.has(l.id)).length
})

function openBatchDialog() {
  // 默认：未生成课时勾选，已生成不勾选
  const ids = new Set<number>(getUngeneratedLessonIds())
  batchSelectedLessons.value = ids
  batchDialogVisible.value = true
  updateBatchSelectAll()
}

function updateBatchSelectAll() {
  const all = flattenAllLessonIds()
  if (batchSelectedLessons.value.size === 0) {
    batchSelectAll.value = false
    batchIndeterminate.value = false
  } else if (batchSelectedLessons.value.size >= all.length) {
    batchSelectAll.value = true
    batchIndeterminate.value = false
  } else {
    batchSelectAll.value = false
    batchIndeterminate.value = true
  }
}

function onBatchSelectAllChange(val: boolean) {
  const all = flattenAllLessonIds()
  if (val) {
    batchSelectedLessons.value = new Set(all.map(l => l.id))
  } else {
    batchSelectedLessons.value = new Set()
  }
  batchSelectAll.value = val
  batchIndeterminate.value = false
}

function batchUnitAllSelected(unit: any): boolean {
  const lessonIds = (unit.children || []).map((l: any) => l.id)
  return lessonIds.length > 0 && lessonIds.every((id: number) => batchSelectedLessons.value.has(id))
}

function batchUnitIndeterminate(unit: any): boolean {
  const lessonIds = (unit.children || []).map((l: any) => l.id)
  const selected = lessonIds.filter((id: number) => batchSelectedLessons.value.has(id))
  return selected.length > 0 && selected.length < lessonIds.length
}

function onBatchUnitChange(unit: any, val: boolean) {
  const ids = (unit.children || []).map((l: any) => l.id)
  const next = new Set(batchSelectedLessons.value)
  for (const id of ids) {
    if (val) next.add(id); else next.delete(id)
  }
  batchSelectedLessons.value = next
  updateBatchSelectAll()
}

function onBatchLessonToggle(id: number, val: boolean) {
  const next = new Set(batchSelectedLessons.value)
  if (val) next.add(id); else next.delete(id)
  batchSelectedLessons.value = next
  updateBatchSelectAll()
}

async function startBatchGenerate() {
  const selectedIds = [...batchSelectedLessons.value]
  if (selectedIds.length === 0) { ElMessage.warning('请选择至少一个课时'); return }
  batchDialogVisible.value = false

  // 获取课时标题映射
  const allLessons = flattenAllLessonIds()
  const titleMap = new Map(allLessons.map(l => [l.id, l]))

  // 使用 store 初始化
  batchStore.init(selectedIds.length, detailCourse.value?.id || 0)
  for (let i = 0; i < selectedIds.length; i++) {
    batchStore.updateResult(i, { status: 'waiting', title: titleMap.get(selectedIds[i])?.title || '课时' + selectedIds[i], lessonId: selectedIds[i] })
  }
  batchProgressVisible.value = true

  // 逐课时生成
  for (let i = 0; i < selectedIds.length; i++) {
    const lessonId = selectedIds[i]
    const lessonTitle = titleMap.get(lessonId)?.title || '课时' + lessonId

    batchStore.setCurrent(lessonTitle)
    batchStore.updateResult(i, { status: 'generating' })

    try {
      const genRes: any = await request.post('/courses-admin/chapters/' + lessonId + '/generate-lesson-v2')
      const genData = genRes.data || genRes
      const content = genData.content || genData
      await request.post('/courses-admin/chapters/' + lessonId + '/save-lesson-v2', { content })
      batchStore.updateResult(i, { status: 'completed', lessonId })
    } catch (e: any) {
      const errMsg = e?.response?.data?.message || e?.message || '生成失败'
      batchStore.updateResult(i, { status: 'failed', error: errMsg, lessonId })
    }
  }

  batchStore.complete()

  // 刷新课程详情
  if (detailCourse.value?.id) {
    await openDetail({ id: detailCourse.value.id })
  }

  const total = batchStore.progress.total
  const completed = batchStore.progress.completed
  const failed = batchStore.progress.failed
  if (failed === 0) {
    ElMessage.success('全部 ' + completed + ' 个课时生成成功')
  } else {
    ElMessage.warning(completed + '/' + total + ' 成功，' + failed + ' 个失败。失败课时可单独重试。')
  }
}

function minimizeBatchProgress() {
  batchStore.minimize()
  batchProgressVisible.value = false
}

function restoreBatchProgress() {
  batchProgressVisible.value = true
}

async function retryFailedLessons() {
  const failed = batchStore.progress.results.filter(r => r.status === 'failed')
  if (failed.length === 0) return
  batchSelectedLessons.value = new Set(failed.map(r => r.lessonId))
  batchProgressVisible.value = false
  await startBatchGenerate()
}

function editSection(lesson: any, key: string) {
  const val = lesson.lessonContent?.[key];
  const strVal = typeof val === 'string' ? val : (Array.isArray(val) ? JSON.stringify(val, null, 2) : JSON.stringify(val, null, 2));
  editingSection.value = { lessonId: lesson.id, key, value: strVal };
}

async function saveEditedSection() {
  if (!editingSection.value) return;
  const { lessonId, key, value } = editingSection.value;
  let parsed: any;
  try {
    // Try to parse as JSON (for arrays/objects), fallback to string
    try { parsed = JSON.parse(value); } catch { parsed = value; }
    await request.patch('/courses-admin/chapters/' + lessonId + '/lesson-section', { section: key, data: parsed });
    ElMessage.success('板块已更新');
    editingSection.value = null;
    if (detailCourse.value?.id) {
      await openDetail({ id: detailCourse.value.id });
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '保存失败');
  }
}

function cancelEditSection() {
  editingSection.value = null;
}

async function loadRelatedProjects2(courseId: number) { try { const res: any = await request.get("/projects",{params:{pageSize:100}}); const d = res.data || res; const all = d.list || []; relatedProjects.value = all.filter(function(p: any) { return p.courseTemplateId === courseId }) } catch {} }

// 监听 store 的 minimized 变化，被全局卡片展开时恢复弹窗
watch(() => batchStore.minimized, (val) => {
  if (!val && batchStore.isRunning) {
    // 从缩小状态恢复 → 显示完整弹窗
    batchProgressVisible.value = true
  }
})

onMounted(async () => {
  await fetchLookups()
  await fetchData()
  // 从全局卡片跳转回来：自动恢复进度弹窗
  if (batchStore.isRunning) {
    if (batchStore.minimized) batchStore.restore()
    batchProgressVisible.value = true
  }
})
</script>

<style scoped>
.course-library-page {  }
.search-bar { margin-bottom: 12px; }
.action-bar { margin-bottom: 12px; display: flex; align-items: center; gap: var(--space-md); }
.action-hint { font-size: var(--font-size-xs); color: var(--color-text-secondary); }
.detail-page { max-width: 960px; }
.detail-topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 8px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.detail-actions { display: flex; align-items: center; gap: 8px; }
.detail-tabs { display: flex; gap: 0; margin-bottom: 12px; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 4px; box-shadow: var(--shadow-sm); }
.detail-tab { flex: 1; text-align: center; padding: 8px 12px; border-radius: var(--radius-md); cursor: pointer; font-size: 13px; color: var(--color-text-secondary); white-space: nowrap; }
.detail-tab.active { background: var(--color-primary); color: #fff; font-weight: 500; }
.section-card { margin-bottom: 12px; }
.section-card h4 { font-size: 14px; margin: 0 0 8px; }
.info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.info-item { display: flex; flex-direction: column; gap: 2px; padding: 6px 0; }
.info-label { font-size: 12px; color: var(--color-text-secondary); }
.info-value { font-size: 14px; color: var(--color-text-primary); }
.info-desc { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border-light); }
.info-desc p { font-size: 14px; line-height: 1.6; white-space: pre-wrap; }
.structure-list { display: flex; flex-direction: column; gap: 8px; }
.struct-unit { background: var(--color-bg-card); border-radius: 8px; overflow: hidden; box-shadow: var(--shadow-sm); }
.su-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; transition: background 0.15s; }
.su-head:hover { background: var(--color-secondary-bg); }
.unit-lesson-count { font-size: 11px; color: var(--color-text-secondary); margin-left: auto; }
.collapse-icon { font-size: 10px; color: var(--color-text-secondary); width: 14px; text-align: center; }
.su-icon { font-size: 16px; }
.su-name { flex: 1; font-size: 14px; font-weight: 600; }
.su-meta { font-size: 12px; color: var(--color-text-secondary); }
.su-lessons { border-top: 1px solid var(--color-border-light); }
.su-lesson { display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 28px; }
.su-li { font-size: 14px; }
.su-ln { flex: 1; font-size: 13px; }
.su-lm { font-size: 12px; color: var(--color-text-secondary); width: 40px; }
.su-lk { font-size: 11px; color: var(--color-primary); background: var(--color-brand-blue-bg); padding: 1px 8px; border-radius: 8px; }
.ap-text { font-size: 14px; line-height: 1.6; white-space: pre-wrap; margin: 0; }
.ap-stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 12px 0; }
.ap-stat { background: var(--color-bg-card); border-radius: 8px; padding: 12px; text-align: center; box-shadow: var(--shadow-sm); }
.ap-num { display: block; font-size: 20px; font-weight: 700; color: var(--color-primary); }
.ap-lbl { font-size: 11px; color: var(--color-text-secondary); }
.usage-item { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--color-border-light); }
.usage-item:last-child { border-bottom: none; }
.lesson-content-preview { width:100%;margin:4px 0;padding:6px 10px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border-light); }
.lc-collapse { cursor:pointer;display:flex;align-items:center;gap:6px;font-size:13px;padding:4px 0; }
.lc-body { padding:8px 0 0 16px; }
.lc-section { margin-bottom:12px;padding:6px 0;border-bottom:1px solid var(--color-border-light); }
.lc-section:last-child { border-bottom:none; }
.lc-section h5 { font-size:13px;margin:0 0 4px;color:var(--color-text-primary); }
.lc-section ul { margin:0;padding-left:16px; }
.lc-section-h { display:flex;align-items:center;gap:8px;margin-bottom:4px; }
.lc-section-h h5 { margin:0; }
.lc-text-content { font-size:13px;line-height:1.7;color:var(--color-text-regular);white-space:pre-wrap; }
.lc-kp { margin:4px 0 8px;padding:6px 10px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border-light); }
.lc-kp strong { font-size:13px;color:var(--color-text-primary); }
.lc-kp p { font-size:13px;line-height:1.7;color:var(--color-text-regular);margin:4px 0 0;white-space:pre-wrap; }
.lc-example { margin:4px 0;padding:6px 10px;background:var(--color-primary-bg);border-radius:6px;border:1px solid var(--color-primary-bg); }
.lc-example strong { font-size:13px; }
.lc-example p { font-size:13px;line-height:1.6;margin:2px 0; }
.lc-analysis { color:var(--color-text-secondary);font-size:12px;margin:2px 0 0 !important; }
.lc-hint { color:var(--color-text-secondary);font-size:12px;margin:2px 0 0 !important; }
.lc-question { margin:6px 0;padding:8px 12px;background:var(--color-secondary-bg);border-radius:6px;border:1px solid var(--color-border); }
.lc-question strong { font-size:13px; }
.lc-question p { font-size:13px;line-height:1.6;margin:4px 0; }
.lc-options { display:flex;flex-wrap:wrap;gap:6px;margin:4px 0; }
.lc-opt { font-size:12px;padding:2px 8px;background:var(--color-bg-card);border:1px solid var(--color-border);border-radius:4px; }
.lc-opt-correct { border-color:var(--color-success);color:var(--color-success);background:var(--el-color-success-light-9); }
.lc-answer { color:var(--color-success);font-size:12px;font-weight:500; }
.lc-section ul li { font-size:12px;line-height:1.6; }
.lc-kp { background:var(--color-bg-card);border:1px solid var(--color-border-light);border-radius:4px;padding:8px;margin-bottom:4px; }
.lc-kp strong { font-size:12px;color:#1E9BE0;display:block;margin-bottom:2px; }
.lc-kp p { margin:0;font-size:12px;line-height:1.5;color:var(--color-text-regular); }
.lc-example { background:#FFF6E0;border:1px solid #FFE1A8;border-radius:4px;padding:8px;margin-bottom:4px; }
.lc-example strong { font-size:12px;display:block; }
.lc-example p { margin:4px 0 0;font-size:12px; }
.lc-analysis { color:var(--color-warning);font-size:12px; }
.lc-pq { background:var(--color-brand-blue-bg);border:1px solid var(--color-brand-blue);border-radius:4px;padding:8px;margin-bottom:4px; }
.lc-pq strong { font-size:12px;display:block; }
.lc-pq p { margin:4px 0 0;font-size:12px; }
.lc-answer { color:var(--color-success);font-size:12px; }
.empty-minor { text-align: center; padding: 40px; color: var(--color-text-secondary); font-size: 14px; }
.tab-content { padding: 16px; min-height: 120px; background: var(--color-bg-card); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.ai-preview-scroll { max-height: 55vh; overflow-y: auto; padding-right: 8px; }
.ai-field { display: flex; padding: 4px 0; font-size: 13px; border-bottom: 1px solid var(--color-border-light); }
.ai-label { width: 90px; color: var(--color-text-secondary); flex-shrink: 0; }
.ai-chapter { background: var(--color-bg); border-radius: 6px; padding: 8px 10px; margin-bottom: 6px; }
.ai-ch-title { font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.ai-lesson { padding: 3px 0 3px 16px; font-size: 13px; }
.ai-ls-badge { font-size: 11px; background: var(--color-primary); color: #fff; padding: 1px 8px; border-radius: 8px; margin-right: 6px; display: inline-block; }
.ai-ls-kp { font-size: 11px; color: var(--color-text-secondary); margin-left: 6px; }

/* ─── 生成状态 ─── */
.gen-status-tip { font-size: 11px; color: var(--color-text-secondary); margin-right: 6px; }

/* ─── 批量生成弹窗 ─── */
.batch-unit { margin-bottom: 8px; border: 1px solid var(--color-border-light); border-radius: 6px; overflow: hidden; }
.batch-unit-header { padding: 8px 12px; background: var(--color-bg); border-bottom: 1px solid var(--color-border-light); }
.batch-lessons { padding: 4px 12px 4px 28px; }
.batch-lesson-item { padding: 4px 0; font-size: 13px; }
.batch-tag-exists { font-size: 11px; color: var(--color-text-secondary); margin-left: 6px; }
.batch-tag-new { font-size: 11px; color: var(--color-success); margin-left: 6px; }

/* ─── 批量进度 ─── */
.batch-progress-list { max-height: 320px; overflow-y: auto; border: 1px solid var(--color-border-light); border-radius: 6px; }
.batch-progress-item { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-bottom: 1px solid var(--color-border-light); font-size: 13px; }
.batch-progress-item:last-child { border-bottom: none; }
.bp-icon { width: 20px; text-align: center; }
.bp-title { flex: 1; }
.bp-status { font-size: 12px; color: var(--color-text-secondary); }
.bp-completed .bp-status { color: var(--color-success); }
.bp-failed .bp-status { color: #F56C6C; }
.bp-generating .bp-status { color: #1E9BE0; }

/* ─── 批量弹窗头部 ─── */
.batch-dialog-header { display: flex; align-items: center; width: 100%; }
</style>
