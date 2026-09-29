<template>
<div class="teacher-page">

    <!-- ─── List View ─── -->
    <template v-if="!detailProject">
      <el-card class="search-bar">
        <el-form :inline="true">
          <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="项目名称" clearable @keyup.enter="fetchData" style="width:160px" /></el-form-item>
          <el-form-item label="年级"><el-select v-model="search.gradeId" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option v-for="g in gradeOptions" :key="g.id" :label="g.name" :value="g.id" /></el-select></el-form-item>
          <el-form-item label="学科"><el-select v-model="search.subjectId" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option v-for="s in subjectOptions" :key="s.id" :label="s.name" :value="s.id" /></el-select></el-form-item>
          <el-form-item label="状态"><el-select v-model="search.status" clearable placeholder="全部" @change="fetchData" style="width:120px"><el-option label="草稿" value="draft" /><el-option label="进行中" value="published" /><el-option label="已暂停" value="offline" /><el-option label="已结课" value="archived" /></el-select></el-form-item>
          <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
        </el-form>
      <div class="action-bar">
        <el-button type="primary" @click="openCreateDialog">+ 新建教学项目</el-button>
        <el-button type="danger" :disabled="selectedIds.length===0" :loading="batchDeleting" @click="batchDeleteProjects">🗑️ 批量删除{{ selectedIds.length > 0 ? '（' + selectedIds.length + '项）' : '' }}</el-button>
      </div>
      </el-card>
      <el-card>
        <el-table :data="list" v-loading="loading" border stripe style="width:100%" @selection-change="onSelectionChange">
          <el-table-column type="selection" width="45" align="center" />
          <el-table-column prop="id" label="ID" width="55" align="center" />
          <el-table-column prop="name" label="项目名称" min-width="220" show-overflow-tooltip />
          <el-table-column prop="courseTemplateName" label="课程模板" width="200" show-overflow-tooltip />
          <el-table-column prop="gradeName" label="年级" width="70" align="center" />
          <el-table-column prop="subjectName" label="学科" width="70" align="center" />
          <el-table-column label="发布年级" width="120" align="center"><template #default="{ row }">{{ row.gradeName || '未发布' }}<span v-if="row.gradeName && row.studentCount"> · {{ row.studentCount }}人</span></template></el-table-column>
          <el-table-column label="教师" width="80" align="center"><template #default="{ row }">{{ row.teacherCount || 0 }}人</template></el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.status === 0" type="info" size="small">草稿</el-tag>
              <el-tag v-else-if="row.status === 1" type="success" size="small">进行中</el-tag>
              <el-tag v-else-if="row.status === 2" type="warning" size="small">已暂停</el-tag>
              <el-tag v-else type="" size="small">已结课</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="90" align="center"><template #default="{ row }">{{ formatDate(row.createdAt) }}</template></el-table-column>
          <el-table-column label="操作" width="300" align="center" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link size="small" @click="openDetail(row)">查看</el-button>
              <el-button type="primary" link size="small" @click="openEditDialog(row)">编辑</el-button>
              <el-button v-if="row.status === 0" type="success" link size="small" @click="publishProject(row)">开始</el-button>
              <el-button v-if="row.status === 1" type="warning" link size="small" @click="endProject(row)">暂停</el-button>
              <el-button v-if="row.status === 2" type="info" link size="small" @click="restoreProject(row)">恢复草稿</el-button>
              <el-popconfirm title="确认删除该教学项目吗？删除后不可恢复。" @confirm="deleteSingleProject(row)">
                <template #reference><el-button type="danger" link size="small">删除</el-button></template>
              </el-popconfirm>
              <el-popconfirm
                title="⚠️ 强制删除将同步删除所有相关数据（对话记录、学生推送课程等），且不可恢复！确认继续？"
                confirm-button-text="确认强制删除"
                @confirm="forceDeleteProject(row)">
                <template #reference><el-button type="danger" link size="small" style="color:#c03636">强制删除</el-button></template>
              </el-popconfirm>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-model:current-page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
      </el-card>
    </template>

    <!-- ─── Detail View (Multi-Tab) ─── -->
    <template v-else>
      <div class="detail-page">
        <div class="detail-topbar">
          <button class="back-btn" @click="closeDetail">← 返回项目列表</button>
          <div class="detail-actions">
            <el-button type="primary" size="small" @click="openEditDialog(detailProject)">编辑</el-button>
            <el-button v-if="detailProject.status === 0" type="success" size="small" @click="publishProject(detailProject)">开始</el-button>
            <el-tag v-if="detailProject.status === 0" type="info">草稿</el-tag>
            <el-tag v-else-if="detailProject.status === 1" type="success">进行中</el-tag>
            <el-tag v-else-if="detailProject.status === 2" type="warning">已暂停</el-tag>
            <el-tag v-else type="">已结课</el-tag>
          </div>
        </div>

        <el-card class="detail-header-card">
          <div class="detail-header">
            <div class="dh-icon">{{ (detailProject.subjectName || '项')[0] }}</div>
            <div class="dh-body">
              
              <p class="dh-meta">{{ [detailProject.gradeName, detailProject.subjectName].filter(Boolean).join(' · ') }}</p>
              <div class="dh-tags">
                <span class="dh-tag">📚 {{ dv(detailProject.courseTemplateName) }}</span>
                <span class="dh-tag">📗 {{ dv(detailProject.textbookName) }}</span>
              </div>
              <p v-if="detailProject.startDate || detailProject.endDate" class="dh-date">
                {{ dv(detailProject.startDate, 'date') }} ~ {{ dv(detailProject.endDate, 'date') }}
              </p>
            </div>
          </div>
        </el-card>

        <!-- Tabs -->
        <div class="detail-tabs">
          <span class="detail-tab" :class="{active:detailTab==='basic'}" @click="detailTab='basic'">📋 基本信息</span>
          <span class="detail-tab" :class="{active:detailTab==='courses'}" @click="onTabChange('courses')">📚 绑定课程</span>
          <span class="detail-tab" :class="{active:detailTab==='grade'}" @click="onTabChange('grade')">🎯 发布年级</span>
          <span class="detail-tab" :class="{active:detailTab==='teachers'}" @click="onTabChange('teachers')">👨‍🏫 任课老师</span>
          <span class="detail-tab" :class="{active:detailTab==='ai-config'}" @click="detailTab='ai-config'">🤖 AI 配置</span>
        </div>

        <!-- Tab: 基本信息 -->
        <div v-if="detailTab==='basic'" class="tab-content">
          <el-card class="section-card">
            <div class="info-grid">
              <div class="info-item"><span class="info-label">项目名称</span><span class="info-value">{{ detailProject.name }}</span></div>
              <div class="info-item"><span class="info-label">课程模板</span><span class="info-value">{{ dv(detailProject.courseTemplateName) }}</span></div>
              <div class="info-item"><span class="info-label">年级</span><span class="info-value">{{ dv(detailProject.gradeName) }}</span></div>
              <div class="info-item"><span class="info-label">学科</span><span class="info-value">{{ dv(detailProject.subjectName) }}</span></div>
              <div class="info-item"><span class="info-label">教材版本</span><span class="info-value">{{ dv(detailProject.textbookName) }}</span></div>
              <div class="info-item"><span class="info-label">状态</span><span class="info-value">
                <el-tag v-if="detailProject.status===0" type="info" size="small">草稿</el-tag>
                <el-tag v-else-if="detailProject.status===1" type="success" size="small">进行中</el-tag>
                <el-tag v-else-if="detailProject.status===2" type="warning" size="small">已暂停</el-tag>
                <el-tag v-else type="" size="small">已结课</el-tag>
              </span></div>
              <div class="info-item"><span class="info-label">教学周期</span><span class="info-value">{{ dv(detailProject.startDate, 'date') }} ~ {{ dv(detailProject.endDate, 'date') }}</span></div>
              <div class="info-item"><span class="info-label">创建人</span><span class="info-value">{{ dv(detailProject.creatorName) }}</span></div>
              <div class="info-item"><span class="info-label">创建时间</span><span class="info-value">{{ formatDate(detailProject.createdAt) }}</span></div>
            </div>
          </el-card>
        </div>

        <!-- Tab: 绑定课程 -->
        <div v-if="detailTab==='courses'" class="tab-content">
          <div class="tab-bar"><el-button type="primary" size="small" @click="showBindCourseDialog=true">+ 绑定课程</el-button></div>
          <div v-if="boundCourses.length===0" class="empty-minor">暂无绑定课程</div>
          <div v-else class="bound-list">
            <div class="bound-item" v-for="c in boundCourses" :key="c.courseId">
              <span class="bound-icon">📖</span>
              <span class="bound-name">{{ c.courseName }}</span>
              <span class="bound-meta">{{ dv(c.subjectName) }} · {{ c.lessonCount!=null ? c.lessonCount+'课时' : '暂无' }}</span>
              <el-button type="danger" link size="small" @click="unbindCourse(c)">解绑</el-button>
            </div>
          </div>
        </div>

        <!-- Tab: 发布年级 -->
        <div v-if="detailTab==='grade'" class="tab-content">
          <div class="tab-bar">
            <span style="font-size:14px;font-weight:500">共 {{ gradeList.length }} 个发布年级 · {{ gradeTotalStudents }} 名学生</span>
            <el-button type="primary" size="small" @click="openAdjustGradesDialog">🎯 调整发布年级</el-button>
          </div>
          <div v-if="gradeList.length === 0" class="empty-minor">
            暂未发布到任何年级
            <div style="margin-top:12px"><el-button type="primary" size="small" @click="openAdjustGradesDialog">🎯 调整发布年级</el-button></div>
          </div>
          <div v-else class="grade-list">
            <div v-for="g in gradeList" :key="g.gradeId" class="grade-card">
              <div class="grade-card-header">
                <div class="grade-icon">🎯</div>
                <div class="grade-body">
                  <h4>{{ g.gradeName }}</h4>
                  <p>已推送 <strong>{{ g.studentCount }}</strong> / {{ g.availableCount || g.studentCount }} 名学生</p>
                </div>
                <span :class="['grade-status-tag', g.studentCount > 0 ? 'active' : 'revoked']">{{ g.studentCount > 0 ? '已发布' : '已撤销' }}</span>
              </div>
              <div class="grade-card-actions">
                <el-popconfirm
                  v-if="g.studentCount > 0"
                  title="撤销后，该年级学生的学生端将不再显示。继续？"
                  @confirm="revokeGrade(g.gradeId)">
                  <template #reference>
                    <el-button type="danger" size="small" :loading="gradeToggling">撤销发布</el-button>
                  </template>
                </el-popconfirm>
                <el-popconfirm
                  v-else
                  title="恢复后，该年级学生将能重新看到此课程。继续？"
                  @confirm="restoreGrade(g.gradeId)">
                  <template #reference>
                    <el-button type="success" size="small" :loading="gradeToggling">恢复发布</el-button>
                  </template>
                </el-popconfirm>
              </div>
            </div>
          </div>
        </div>

        <!-- 调整发布年级 Dialog -->
        <el-dialog v-model="adjustGradeDialogVisible" title="🎯 调整发布年级" width="500px" :close-on-click-modal="false">
          <p style="font-size:13px;color:var(--color-text-secondary);margin-bottom:12px">选择需要发布到的年级</p>
          <el-checkbox-group v-model="adjustGradeIds" style="display:flex;flex-direction:column;gap:8px">
            <el-checkbox v-for="g in allGradeOptions" :key="g.id" :label="g.id" :value="g.id">
              {{ g.name }}
              <span style="font-size:12px;color:var(--color-text-secondary);margin-left:4px">（{{ g.studentCount || 0 }} 名学生）</span>
            </el-checkbox>
          </el-checkbox-group>
          <template #footer>
            <el-button @click="adjustGradeDialogVisible=false">取消</el-button>
            <el-button type="primary" @click="saveAdjustGrades" :loading="adjustGradeSubmitting">确认</el-button>
          </template>
        </el-dialog>

        <!-- Tab: 任课老师 -->
        <div v-if="detailTab==='teachers'" class="tab-content">
          <div class="tab-bar"><el-button type="primary" size="small" @click="showBindTeacherDialog=true">+ 添加老师</el-button></div>
          <div v-if="boundTeachers.length===0" class="empty-minor">暂未分配教师</div>
          <el-table v-else :data="boundTeachers" border stripe style="width:100%">
            <el-table-column prop="teacherName" label="姓名" width="120" />
            <el-table-column prop="username" label="用户名" width="150" />
            <el-table-column label="角色" width="120">
              <template #default="{row}">{{ roleLabel(row.role) }}</template>
            </el-table-column>
            <el-table-column label="分配时间" width="180"><template #default="{row}">{{ formatDate(row.assignedAt) }}</template></el-table-column>
            <el-table-column label="操作" width="100"><template #default="{row}"><el-popconfirm title="确定移除该教师？" @confirm="unbindTeacher(row)"><template #reference><el-button type="danger" link size="small">移除</el-button></template></el-popconfirm></template></el-table-column>
          </el-table>
        </div>

        <!-- Tab: AI 配置 -->
        <div v-if="detailTab==='ai-config'" class="tab-content">
          <el-card class="section-card">
            <div class="info-grid">
              <div class="info-item"><span class="info-label">知识库</span><span class="info-value">{{ boundResources.filter(r=>r.icon==='📖').map(r=>r.value).join(', ') || '暂无' }}</span></div>
              <div class="info-item"><span class="info-label">AI 模型</span><span class="info-value">{{ boundResources.filter(r=>r.icon==='🤖').map(r=>r.value).join(', ') || '暂无' }}</span></div>
              <div class="info-item">
                <span class="info-label">课程生成 Prompt</span>
                <span class="info-value">
                  <template v-if="detailProject.courseGenPromptName">
                    {{ detailProject.courseGenPromptName }}<span v-if="detailProject.courseGenPromptVersion"> (v{{ detailProject.courseGenPromptVersion }})</span>
                    <el-button text size="small" type="primary" @click="showPromptDetail = true">查看内容</el-button>
                  </template>
                  <template v-else>
                    <span style="color:var(--color-text-secondary)">该课程模板未关联课程生成 Prompt</span>
                  </template>
                </span>
              </div>
            </div>
          </el-card>
          <!-- 提示：如果老师想查看绑定的指令，请到课程模板详情页 -->
          <div v-if="boundResources.filter(r=>r.icon==='🔧').length > 0" style="margin-top:8px;padding:8px 12px;background:var(--color-bg);border-radius:6px;font-size:12px;color:var(--color-text-secondary)">
            绑定的 AI 对话指令：{{ boundResources.filter(r=>r.icon==='🔧').map(r=>r.value).join(', ') }}
          </div>
        </div>

        <!-- 课程生成 Prompt 内容弹窗 -->
        <el-dialog v-model="showPromptDetail" title="📜 课程生成 Prompt 内容" width="720px" :close-on-click-modal="false">
          <div v-if="detailProject.courseGenPromptContent" style="max-height:60vh;overflow-y:auto;white-space:pre-wrap;font-size:13px;line-height:1.7;background:var(--color-bg);padding:16px;border-radius:6px;border:1px solid var(--color-border-light)">
            {{ detailProject.courseGenPromptContent }}
          </div>
          <template #footer>
            <el-button @click="showPromptDetail=false">关闭</el-button>
          </template>
        </el-dialog>
      </div>
    </template>

    <!-- ─── Create Dialog ─── -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑教学项目' : '新建教学项目'" width="620px" :close-on-click-modal="false" :top="isEdit ? '15vh' : '10vh'">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">

        <el-form-item label="项目名称" prop="name">
          <el-input v-model="form.name" maxlength="50" @input="onNameInput" />
        </el-form-item>

        <!-- 新建：选择课程模板 -->
        <template v-if="!isEdit">
          <el-form-item label="课程模板" prop="courseTemplateId">
            <el-select v-model="form.courseTemplateId" placeholder="请选择课程模板" style="width:100%" @change="onTemplateChange">
              <el-option v-for="t in courseTemplateOptions" :key="t.id" :label="t.name + ' (' + (t.subjectName||'') + ' · ' + (t.gradeName||'') + ')'" :value="t.id" />
            </el-select>
            <!-- 模板信息卡 — 卡片式布局 -->
            <div v-if="selectedTemplate" class="template-card">
              <div class="tc-header">{{ shortName(selectedTemplate.name) }}</div>
              <div class="tc-sub">{{ selectedTemplate.gradeName }} ｜ {{ selectedTemplate.subjectName }}</div>
              <div class="tc-body">
                <div class="tc-row"><span class="tc-l">教材</span><span class="tc-v">{{ na(selectedTemplate.textbookName) }}</span></div>
                <div class="tc-row"><span class="tc-l">知识库</span><span class="tc-v">{{ na(selectedTemplate.defaultKbName) }}</span></div>
                <div class="tc-row"><span class="tc-l">指令</span><span class="tc-v">{{ na(selectedTemplate.defaultPromptName) }}</span></div>
                <div class="tc-row"><span class="tc-l">AI 模型</span><span class="tc-v">{{ na(selectedTemplate.defaultAiModelName) }}</span></div>
              </div>
            </div>
          </el-form-item>
        </template>

        <!-- 编辑：只读展示课程模板 -->
        <template v-else>
          <el-form-item label="课程模板">
            <div class="template-readonly">
              <span class="tro-name">{{ editingProjectInfo.courseTemplateName || '暂无' }}（{{ editingProjectInfo.gradeName || '暂无' }}）</span>
              <span class="tro-hint">创建后不可修改</span>
            </div>
          </el-form-item>
        </template>

        <el-form-item label="授课班级">
          <el-select v-model="form.classIds" multiple clearable :placeholder="classSelectPlaceholder" style="width:100%" :disabled="!form.courseTemplateId && !isEdit">
            <el-option v-for="c in filteredClassOptions" :key="c.id" :label="c.name + ' (' + c.gradeName + ' · ' + (c.studentCount||0) + '人)'" :value="c.id" />
          </el-select>
        </el-form-item>

        <el-form-item label="开始时间" prop="startDate">
          <el-date-picker v-model="form.startDate" type="date" placeholder="选择开始日期" style="width:100%" value-format="YYYY-MM-DD" :disabledDate="endDateLimit" />
        </el-form-item>
        <el-form-item label="结束时间" prop="endDate">
          <el-date-picker v-model="form.endDate" type="date" placeholder="选择结束日期" style="width:100%" value-format="YYYY-MM-DD" :disabledDate="startDateLimit" />
        </el-form-item>
        <el-form-item label="项目描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确认</el-button>
      </template>
    </el-dialog>
  
    <!-- ─── 添加教师 Dialog ─── -->
    <el-dialog v-model="showBindTeacherDialog" title="👨‍🏫 添加任课老师" width="500px">
      <el-form label-width="80px">
        <el-form-item label="教师角色">
          <el-select v-model="teacherForm.role" style="width:100%">
            <el-option label="班主任" value="head_teacher" />
            <el-option label="授课老师" value="editor" />
            <el-option label="助教" value="assistant" />
          </el-select>
        </el-form-item>
        <el-form-item label="搜索教师">
          <el-input v-model="teacherSearch" placeholder="输入教师姓名/用户名搜索" @input="searchTeachers" />
        </el-form-item>
        <el-form-item label="选择教师" v-if="teacherSearchResults.length > 0">
          <div style="width:100%">
            <div v-for="u in teacherSearchResults" :key="u.id" class="teacher-search-item" @click="selectTeacher(u)" :class="{selected: teacherForm.teacherIds.includes(u.id)}">
              <span>{{ u.name }} ({{ u.username }})</span>
              <span v-if="teacherForm.teacherIds.includes(u.id)">✅</span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="已选教师" v-if="teacherForm.teacherIds.length > 0">
          <div style="width:100%">
            <el-tag v-for="id in teacherForm.teacherIds" :key="id" closable @close="teacherForm.teacherIds = teacherForm.teacherIds.filter(i => i !== id)" style="margin:2px">{{ teacherSearchResults.find(u => u.id === id)?.name || id }}</el-tag>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showBindTeacherDialog=false">取消</el-button>
        <el-button type="primary" @click="bindTeachersConfirm">确认分配</el-button>
      </template>
    </el-dialog>

  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

// ─── displayValue — 统一空状态显示 ───
function dv(val: any, type?: string): string {
  if (val === null || val === undefined || val === '' || val === '—') {
    return '暂无'
  }
  if (type === 'date') {
    const dt = typeof val === 'string' ? new Date(val) : val
    if (isNaN(dt.getTime())) return '暂无'
    return dt.toISOString().slice(0, 10)
  }
  return String(val)
}
// 简写别名：短名称
function na(val: any): string { return dv(val) }
// 提取课程名核心（去掉"数学·""英语·"前缀，只留主名称）
function shortName(full: string): string {
  if (!full) return '暂无'
  const parts = full.split('·')
  return parts[parts.length - 1].trim() || full
}

// ─── State ───
const list = ref<any[]>([])
const loading = ref(false)
const p = reactive({ page: 1, pageSize: 10, total: 0 })
const gradeOptions = ref<any[]>([])
const subjectOptions = ref<any[]>([])
const search = reactive({ keyword: '', gradeId: undefined as number | undefined, subjectId: undefined as number | undefined, status: '' })
const selectedIds = ref<number[]>([])
const batchDeleting = ref(false)

function onSelectionChange(rows: any[]) { selectedIds.value = rows.map(r => r.id) }

// Detail
const detailProject = ref<any>(null)
const boundCourses = ref<any[]>([])
const gradeInfo = ref<any>(null)
const boundResources = ref<any[]>([])
const boundTeachers = ref<any[]>([])
const detailTab = ref('basic')
const showBindCourseDialog = ref(false)

// ─── 发布年级 ───
const gradeList = ref<any[]>([])
const gradeTotalStudents = ref(0)
const gradeToggling = ref(false)
const adjustGradeDialogVisible = ref(false)
const adjustGradeIds = ref<number[]>([])
const adjustGradeSubmitting = ref(false)
const allGradeOptions = ref<any[]>([])
const showPromptDetail = ref(false)
const showBindTeacherDialog = ref(false)
const teacherForm = reactive({ teacherIds: [] as number[], role: 'editor' })
const teacherRoleOptions = ['head_teacher', 'editor', 'assistant']
const teacherSearch = ref('')
const teacherSearchResults = ref<any[]>([])

// Dialog
const dialogVisible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref<any>(null)
const form = reactive({ name: '', courseTemplateId: undefined as number | undefined, classIds: [] as number[], startDate: undefined as string | undefined, endDate: undefined as string | undefined, description: '' })
const rules = {
  name: [
    { required: true, message: '请输入项目名称', trigger: 'blur' },
    { min: 2, max: 50, message: '项目名称长度需在 2~50 字符之间', trigger: 'blur' },
    { pattern: /^(?!.*<[^>]*>).*$/, message: '项目名称不能包含 HTML 标签', trigger: 'blur' },
    { validator: (_rule: any, value: any, cb: Function) => {
      if (/['"]?\s*OR\s+['"]?\d/i.test(value) || /DROP\s+(TABLE|DATABASE)/i.test(value) || /SELECT\s+.*\s+FROM/i.test(value) || /--\s/.test(value)) {
        cb(new Error('项目名称包含不允许的输入'))
      } else { cb() }
    }, trigger: 'blur' },
    { pattern: /\S/, message: '项目名称不能为纯空格', trigger: 'blur' },
  ],
  startDate: [{
    validator: (_rule: any, value: any, callback: Function) => {
      if (form.endDate && value && value > form.endDate) {
        callback(new Error('开始日期不能晚于结束日期'))
      } else { callback() }
    }, trigger: 'change',
  }],
  endDate: [{
    validator: (_rule: any, value: any, callback: Function) => {
      if (form.startDate && value && value < form.startDate) {
        callback(new Error('结束日期不能早于开始日期'))
      } else { callback() }
    }, trigger: 'change',
  }],
}
let editingId: number | null = null

// 编辑时保存项目信息（不从 detailProject 读取，因为列表页点击编辑时 detailProject 为空）
const editingProjectInfo = reactive({
  courseTemplateName: '',
  gradeId: undefined as number | undefined,
  gradeName: '',
  subjectName: '',
})

// Options
const courseTemplateOptions = ref<any[]>([])
const allClassOptions = ref<any[]>([])
const selectedTemplate = ref<any>(null)

const filteredClassOptions = computed(() => {
  if (isEdit.value) {
    // 编辑时按当前项目的 gradeId 过滤
    if (!editingProjectInfo.gradeId) return []
    return allClassOptions.value.filter((c: any) => c.gradeId === editingProjectInfo.gradeId)
  }
  // 新建时按选择的课程模板 gradeId 过滤
  if (!selectedTemplate.value) return []
  return allClassOptions.value.filter((c: any) => c.gradeId === selectedTemplate.value.gradeId)
})

const classSelectPlaceholder = computed(() => {
  if (!isEdit.value && !form.courseTemplateId) return '请先选择课程模板'
  if (filteredClassOptions.value.length === 0) return '当前年级暂无班级，请先前往【班级管理】创建班级'
  return '选择授课班级'
})

// ─── Helpers ───
function formatDate(d: string | Date) {
  return dv(d, 'date')
}

function onNameInput() {
  form.name = form.name.replace(/<[^>]*>/g, '').trimStart()
}

// ─── Data Fetching ───
function selectTeacher(u: any) {
  const idx = teacherForm.teacherIds.indexOf(u.id);
  if (idx >= 0) { teacherForm.teacherIds.splice(idx, 1); }
  else { teacherForm.teacherIds.push(u.id); }
}

async function loadProjectLookups() {
  try {
    const [g, s] = await Promise.allSettled([
      request.get('/courses-admin/lookups/grades'),
      request.get('/courses-admin/lookups/subjects'),
    ]);
    if (g.status === 'fulfilled') gradeOptions.value = (g.value as any).data || [];
    if (s.status === 'fulfilled') subjectOptions.value = (s.value as any).data || [];
  } catch {}
}

async function fetchData() {
  loading.value = true
  try {
    const res: any = await request.get('/projects', { params: { ...p, ...search } })
    const d = res.data || res
    list.value = d.list || []
    p.total = d.total || 0
  } catch { list.value = []; p.total = 0 }
  loading.value = false
}

async function loadOptions() {
  try {
    const [courseRes, classRes] = await Promise.allSettled([
      request.get('/courses-admin', { params: { pageSize: 200 } }),
      request.get('/classes', { params: { pageSize: 100 } }),
    ])
    if (courseRes.status === 'fulfilled') {
      const d = (courseRes.value as any).data || {}
      const rawCourses = d.list || []
      const enriched = await Promise.all(rawCourses.map(async (c: any) => {
        try {
          const detail: any = await request.get('/courses-admin/' + c.id)
          const cd = detail.data || detail
          return { ...c, defaultKbName: cd.defaultKnowledgeBaseName, defaultPromptName: cd.defaultPromptName, defaultAiModelName: cd.defaultAiModelName }
        } catch { return c }
      }))
      courseTemplateOptions.value = enriched
    }
    if (classRes.status === 'fulfilled') {
      const d = (classRes.value as any).data || {}
      allClassOptions.value = d.list || []
    }
  } catch {}
}

function roleLabel(role: string) {
  const m: Record<string,string> = {'head_teacher':'班主任','editor':'授课老师','assistant':'助教'};
  return m[role] || role;
}

async function onTabChange(tab: string) {
  detailTab.value = tab;
  if (tab === 'courses') await loadBoundCourses();
  else if (tab === 'grade') await loadGradeInfo();
  else if (tab === 'teachers') await loadBoundTeachers();
}

async function loadBoundCourses() {
  if (!detailProject.value?.id) return;
  try { const res: any = await request.get('/projects/' + detailProject.value.id + '/courses'); const d = res.data || res; boundCourses.value = Array.isArray(d) ? d : d.list || []; } catch {}
}

async function loadBoundTeachers() {
  if (!detailProject.value?.id) return;
  try { const res: any = await request.get('/projects/' + detailProject.value.id + '/teachers'); const d = res.data || res; boundTeachers.value = Array.isArray(d) ? d : d.list || []; } catch {}
}

async function unbindCourse(c: any) {
  try { await request.delete('/projects/' + detailProject.value.id + '/courses/' + c.courseId); ElMessage.success('已解绑'); await loadBoundCourses(); } catch (e: any) { ElMessage.error(e?.response?.data?.message || '解绑失败'); }
}

async function unbindTeacher(t: any) {
  try { await request.delete('/projects/' + detailProject.value.id + '/teachers/' + t.teacherId); ElMessage.success('已移除'); await loadBoundTeachers(); } catch (e: any) { ElMessage.error(e?.response?.data?.message || '移除失败'); }
}

async function searchTeachers() {
  if (!teacherSearch.value) { teacherSearchResults.value = []; return; }
  try { const res: any = await request.get('/users', { params: { keyword: teacherSearch.value, pageSize: 20 } }); const d = res.data || res; teacherSearchResults.value = (d.list || []).filter((u: any) => u.roles?.includes('teacher')); } catch {}
}

async function bindTeachersConfirm() {
  if (!teacherForm.teacherIds.length) { ElMessage.warning('请选择教师'); return; }
  try {
    await request.post('/projects/' + detailProject.value.id + '/teachers', { teacherIds: teacherForm.teacherIds, role: teacherForm.role });
    ElMessage.success('教师已分配');
    showBindTeacherDialog.value = false;
    teacherForm.teacherIds = [];
    await loadBoundTeachers();
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '分配失败'); }
}

// ─── 发布年级 ───

async function loadGradeInfo() {
  if (!detailProject.value?.id) return;
  try {
    const res: any = await request.get('/projects/' + detailProject.value.id + '/grade-info')
    const d = res.data || res
    gradeList.value = d.grades || []
    gradeTotalStudents.value = d.totalStudents || 0
  } catch {}
}

async function revokeGrade(gradeId?: number) {
  if (!detailProject.value?.id) return
  gradeToggling.value = true
  try {
    const body: any = { status: 0 }
    if (gradeId) body.gradeId = gradeId
    await request.patch('/projects/' + detailProject.value.id + '/grade-status', body)
    ElMessage.success('已撤销发布')
    await loadGradeInfo()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '撤销失败') }
  gradeToggling.value = false
}

async function restoreGrade(gradeId?: number) {
  if (!detailProject.value?.id) return
  gradeToggling.value = true
  try {
    const body: any = { status: 1 }
    if (gradeId) body.gradeId = gradeId
    await request.patch('/projects/' + detailProject.value.id + '/grade-status', body)
    ElMessage.success('已恢复发布')
    await loadGradeInfo()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '恢复失败') }
  gradeToggling.value = false
}

// ─── 调整发布年级 ───

async function openAdjustGradesDialog() {
  // 加载所有启用年级及其真实学生人数（来自 /api/grades，口径：student.gradeId）
  try {
    const res: any = await request.get('/grades')
    const d = res.data || res
    const list = d.list || []
    allGradeOptions.value = list.map((g: any) => ({ id: g.id, name: g.name, studentCount: g.studentCount || 0 }))
  } catch {
    allGradeOptions.value = []
  }
  // 当前已选年级（所有有记录的 gradeId）
  adjustGradeIds.value = gradeList.value.map((g: any) => g.gradeId)
  adjustGradeDialogVisible.value = true
}

async function saveAdjustGrades() {
  if (!detailProject.value?.id) return
  adjustGradeSubmitting.value = true
  try {
    const res: any = await request.patch('/projects/' + detailProject.value.id + '/grades', { gradeIds: adjustGradeIds.value })
    ElMessage.success('发布年级已更新')
    adjustGradeDialogVisible.value = false
    await loadGradeInfo()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '更新失败') }
  adjustGradeSubmitting.value = false
}

async function openDetail(row: any) {
  detailProject.value = row
  detailTab.value = 'basic'
  try {
    const [coursesRes, teachersRes, detailRes] = await Promise.allSettled([
      request.get('/projects/' + row.id + '/courses'),
      request.get('/projects/' + row.id + '/teachers'),
      request.get('/projects/' + row.id),
    ])
    if (coursesRes.status === 'fulfilled') {
      const d = (coursesRes.value as any).data || {}
      boundCourses.value = Array.isArray(d) ? d : d.list || []
    }
    if (teachersRes.status === 'fulfilled') {
      const d = (teachersRes.value as any).data || {}
      boundTeachers.value = Array.isArray(d) ? d : d.list || []
    }
    if (detailRes.status === 'fulfilled') {
      const d = (detailRes.value as any).data || {}
      // 合并详情API数据到 detailProject（修复从发布页面跳转时只有id的问题）
      if (d && d.id) {
        detailProject.value = { ...detailProject.value, ...d }
      }
      const resources: any[] = []
      if (d.knowledgeBaseNames && d.knowledgeBaseNames.length > 0) {
        d.knowledgeBaseNames.forEach((n: string) => resources.push({ icon: '📖', label: '知识库', value: n }))
      } else if (d.knowledgeBaseCount > 0) {
        resources.push({ icon: '📖', label: '知识库', value: d.knowledgeBaseCount + ' 个' })
      }
      if (d.promptNames && d.promptNames.length > 0) {
        d.promptNames.forEach((n: string) => resources.push({ icon: '🔧', label: '指令', value: n }))
      } else if (d.promptCount > 0) {
        resources.push({ icon: '🔧', label: '指令', value: d.promptCount + ' 条' })
      }
      if (d.modelNames && d.modelNames.length > 0) {
        d.modelNames.forEach((n: string) => resources.push({ icon: '🤖', label: 'AI 模型', value: n }))
      } else if (d.modelCount > 0) {
        resources.push({ icon: '🤖', label: 'AI 模型', value: d.modelCount + ' 个' })
      }
      boundResources.value = resources
    }
  } catch {}
}

function closeDetail() {
  detailProject.value = null
  boundCourses.value = []
  boundResources.value = []
  boundTeachers.value = []
  gradeList.value = []
  gradeTotalStudents.value = 0
  detailTab.value = 'basic'
  fetchData()
}

function onTemplateChange(val: number | undefined) {
  form.classIds = []
  if (!val) { selectedTemplate.value = null; return }
  const t = courseTemplateOptions.value.find((x: any) => x.id === val)
  selectedTemplate.value = t || null
}

// ─── CRUD ───
function openCreateDialog() {
  isEdit.value = false
  editingId = null
  form.name = ''
  form.courseTemplateId = undefined
  form.classIds = []
  form.startDate = undefined
  form.endDate = undefined
  form.description = ''
  selectedTemplate.value = null
  loadOptions()
  dialogVisible.value = true
}

function openEditDialog(row: any) {
  isEdit.value = true
  editingId = row.id
  form.name = row.name || ''
  form.courseTemplateId = undefined
  form.classIds = []
  form.startDate = row.startDate ? row.startDate.slice(0, 10) : undefined
  form.endDate = row.endDate ? row.endDate.slice(0, 10) : undefined
  form.description = row.description || ''
  selectedTemplate.value = null

  // 保存项目信息用于编辑弹窗展示（列表行数据已含这些字段）
  editingProjectInfo.courseTemplateName = row.courseTemplateName || '未配置'
  editingProjectInfo.gradeId = row.gradeId ?? undefined
  editingProjectInfo.gradeName = row.gradeName || ''
  editingProjectInfo.subjectName = row.subjectName || ''

  // 如果列表行数据不完整（例如 courseTemplateName 为空），尝试从详情接口获取
  if (!row.courseTemplateName && row.id) {
    request.get('/projects/' + row.id).then((res: any) => {
      const d = res.data || res
      editingProjectInfo.courseTemplateName = d.courseTemplateName || '未配置'
      editingProjectInfo.gradeId = d.gradeId ?? undefined
      editingProjectInfo.gradeName = d.gradeName || ''
      editingProjectInfo.subjectName = d.subjectName || ''
    }).catch(() => {})
  }

  loadOptions()
  dialogVisible.value = true
}

function endDateLimit(time: Date) {
  if (!form.startDate) return false
  const start = new Date(form.startDate)
  return time.getTime() < start.getTime()
}
function startDateLimit(time: Date) {
  if (!form.endDate) return false
  const end = new Date(form.endDate)
  return time.getTime() > end.getTime()
}

async function handleSubmit() {
  // 校验名称：禁止 HTML 标签、SQL 注入
  form.name = form.name.trim()
  if (form.name.length < 2 || form.name.length > 50) {
    ElMessage.error('项目名称长度需在 2~50 字符之间')
    return
  }
  if (/<[^>]*>/g.test(form.name)) {
    ElMessage.error('项目名称不能包含 HTML 标签')
    return
  }
  const sqlPatterns = [/['"]?\s*OR\s+['"]?\d/i, /DROP\s+(TABLE|DATABASE)/i, /SELECT\s+.*\s+FROM/i, /--\s/, /;\s*DROP/i]
  for (const p of sqlPatterns) {
    if (p.test(form.name)) {
      ElMessage.error('项目名称包含不允许的输入')
      return
    }
  }
  if (form.startDate && form.endDate && form.startDate > form.endDate) {
    ElMessage.error('结束日期不能早于开始日期')
    return
  }
  if (!isEdit.value && !form.courseTemplateId) {
    ElMessage.error('教学项目必须选择课程模板')
    return
  }
  if (isEdit.value && !editingId) {
    ElMessage.error('编辑状态异常')
    return
  }
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  const body: any = { name: form.name }
  if (!isEdit.value) {
    body.courseTemplateId = form.courseTemplateId ?? null
  }
  body.classIds = form.classIds
  body.description = form.description || null
  body.startDate = form.startDate || null
  body.endDate = form.endDate || null

  try {
    if (isEdit.value && editingId) {
      await request.patch('/projects/' + editingId, body)
      ElMessage.success('教学项目已更新')
      dialogVisible.value = false
      if (detailProject.value?.id === editingId) await openDetail(detailProject.value)
    } else {
      await request.post('/projects', body)
      ElMessage.success('教学项目已创建')
      dialogVisible.value = false
    }
    await fetchData()
  } catch (e: any) {
    console.error('[Projects] submit error:', e?.response?.data || e)
    ElMessage.error(e?.response?.data?.message || '操作失败')
  }
  submitting.value = false
}

async function publishProject(row: any) {
  try {
    await request.patch('/projects/' + row.id + '/status', { status: 1 })
    ElMessage.success('项目已开始')
    if (detailProject.value?.id === row.id) await openDetail(detailProject.value)
    await fetchData()
  } catch { ElMessage.error('开始失败') }
}

async function endProject(row: any) {
  try {
    await request.patch('/projects/' + row.id + '/status', { status: 2 })
    ElMessage.success('项目已暂停')
    if (detailProject.value?.id === row.id) await openDetail(detailProject.value)
    await fetchData()
  } catch { ElMessage.error('操作失败') }
}

async function restoreProject(row: any) {
  try {
    await request.patch('/projects/' + row.id + '/status', { status: 0 })
    ElMessage.success('项目已恢复草稿')
    await fetchData()
  } catch { ElMessage.error('恢复草稿失败') }
}

// ─── 删除 ───

async function deleteSingleProject(row: any) {
  try {
    await request.delete('/projects/' + row.id)
    ElMessage.success('教学项目已删除')
    await fetchData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '删除失败')
  }
}

async function forceDeleteProject(row: any) {
  try {
    await request.delete('/projects/' + row.id + '/force')
    ElMessage.success('教学项目及所有相关数据已强制删除')
    if (detailProject.value?.id === row.id) closeDetail()
    await fetchData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '强制删除失败')
  }
}

async function batchDeleteProjects() {
  if (selectedIds.value.length === 0) return
  try {
    await ElMessageBox.confirm('确认删除选中的 ' + selectedIds.value.length + ' 个教学项目吗？删除后不可恢复。', '批量删除', { type: 'warning' })
  } catch { return }
  batchDeleting.value = true
  try {
    const res: any = await request.post('/projects/batch-delete', { ids: selectedIds.value })
    const d = res.data || res
    ElMessage.success(d.message || '操作完成')
    selectedIds.value = []
    await fetchData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '批量删除失败')
  }
  batchDeleting.value = false
}

// ─── Init ───
const route = useRoute()

onMounted(async () => {
  await loadProjectLookups()
  await fetchData()
  if (route.query.openProjectId) {
    const pid = Number(route.query.openProjectId)
    if (pid) await openDetail({ id: pid })
  }
})
</script>

<style scoped>
.projects-page {  }

/* ─── 列表 ─── */
.search-bar { margin-bottom: 12px; }
.action-bar { margin-bottom: 12px; }

/* ─── 详情 ─── */
.detail-page { max-width: 960px; }
.detail-topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-sm); flex-wrap: wrap; gap: 8px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.detail-actions { display: flex; align-items: center; gap: 8px; }

.detail-header-card { margin-bottom: var(--space-sm); }
.detail-header { display: flex; gap: var(--space-md); align-items: flex-start; }
.dh-icon { width: 44px; height: 44px; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: bold; flex-shrink: 0; margin-top: 2px; }
.dh-body h2 { margin: 0 0 2px; font-size: 17px; }
.dh-meta { margin: 0; font-size: 12px; color: var(--color-text-secondary); }
.dh-tags { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
.dh-tag { font-size: 11px; background: var(--color-brand-blue-bg); color: var(--color-brand-blue); padding: 2px 10px; border-radius: 10px; display: inline-flex; align-items: center; gap: 3px; }
.dh-date { margin-top: 2px !important; font-size: 12px !important; color: var(--color-text-placeholder) !important; }

.detail-section { margin-bottom: var(--space-sm); }
.detail-section h3 { font-size: 14px; margin: 0 0 var(--space-sm); font-weight: 600; }

.bound-list { display: flex; flex-direction: column; gap: 0; }
.bound-item { display: flex; align-items: center; gap: var(--space-sm); padding: 8px 0; border-bottom: 1px solid var(--color-border-light); }
.bound-item:last-child { border-bottom: none; }
.bound-icon { font-size: 15px; width: 24px; text-align: center; flex-shrink: 0; }
.bound-name { flex: 1; font-size: 13px; font-weight: 500; }
.bound-meta { font-size: 12px; color: var(--color-text-secondary); }

.empty-minor { text-align: center; padding: 20px; color: var(--color-text-secondary); font-size: 13px; }

.detail-tabs { display: flex; gap: 0; margin-bottom: 12px; background: var(--color-bg-card); border-radius: var(--radius-lg); padding: 4px; box-shadow: var(--shadow-sm); }
.detail-tab { flex: 1; text-align: center; padding: 8px 12px; border-radius: var(--radius-md); cursor: pointer; font-size: 13px; color: var(--color-text-secondary); white-space: nowrap; transition: all 0.2s; }
.detail-tab.active { background: var(--color-primary); color: #fff; font-weight: 500; }
.detail-tab:hover:not(.active) { background: var(--color-bg-light); }
.tab-content { padding: 16px; min-height: 120px; background: var(--color-bg-card); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.tab-bar { margin-bottom: 12px; }
.section-card { margin-bottom: 12px; }
.info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.info-item { display: flex; flex-direction: column; gap: 2px; padding: 6px 0; }
.info-label { font-size: 12px; color: var(--color-text-secondary); }
.info-value { font-size: 14px; color: var(--color-text-primary); }
.teacher-search-item { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border: 1px solid var(--color-border-light); border-radius: 4px; margin-bottom: 4px; cursor: pointer; font-size: 13px; transition: all 0.15s; }
.teacher-search-item:hover { border-color: var(--color-primary); background: var(--color-primary-bg); }
.teacher-search-item.selected { border-color: var(--color-primary); background: var(--color-primary-bg); }

/* ─── 发布年级 ─── */
.grade-info-header { display: flex; gap: 16px; align-items: flex-start; padding: 12px 0; }
.grade-info-icon { width: 48px; height: 48px; border-radius: 12px; background: var(--color-primary); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 22px; flex-shrink: 0; }
.grade-info-body h3 { margin: 0 0 4px; font-size: 17px; }
.grade-info-meta { font-size: 13px; color: var(--color-text-secondary); margin: 0; }
.grade-info-meta strong { font-weight: 600; }
.grade-status-badge { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 8px; font-size: 11px; }
.grade-active { background: var(--el-color-success-light-9); color: var(--color-success); }
.grade-revoked { background: #FEF0F0; color: #F56C6C; }
.grade-actions { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--color-border-light); }

/* ─── 发布年级列表 ─── */
.grade-list { display: flex; flex-direction: column; gap: 8px; }
.grade-card { border: 1px solid var(--color-border-light); border-radius: 8px; padding: 12px 16px; }
.grade-card-header { display: flex; align-items: center; gap: 12px; }
.grade-icon { width: 36px; height: 36px; border-radius: 8px; background: var(--color-primary); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
.grade-body { flex: 1; }
.grade-body h4 { margin: 0 0 2px; font-size: 15px; }
.grade-body p { margin: 0; font-size: 12px; color: var(--color-text-secondary); }
.grade-status-tag { font-size: 11px; padding: 2px 10px; border-radius: 8px; }
.grade-status-tag.active { background: var(--el-color-success-light-9); color: var(--color-success); }
.grade-status-tag.revoked { background: #FEF0F0; color: #F56C6C; }
.grade-card-actions { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--color-border-light); }

/* ─── 模板继承信息（紧凑两列）─── */
.template-info-compact { background: var(--color-bg); border: 1px solid var(--color-border-light); border-radius: 6px; padding: 6px 10px; margin-top: 6px; }
.ti-row { display: flex; align-items: center; gap: 4px; padding: 3px 0; font-size: 12px; border-bottom: 1px solid var(--color-border-light); }
.ti-row:last-child { border-bottom: none; }
.ti-l { width: 58px; color: var(--color-text-secondary); flex-shrink: 0; font-size: 11px; }
.ti-row span:not(.ti-l) { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ─── 模板信息卡（卡片式布局）─── */
.template-card { background: var(--color-bg); border: 1px solid var(--color-border-light); border-radius: 8px; margin-top: 8px; overflow: hidden; }
.tc-header { font-size: 15px; font-weight: 600; color: var(--color-text-primary); padding: 10px 14px 2px; }
.tc-sub { font-size: 12px; color: var(--color-text-secondary); padding: 0 14px 8px; }
.tc-body { border-top: 1px solid var(--color-border-light); padding: 6px 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; }
.tc-row { display: flex; padding: 4px 0; font-size: 12px; }
.tc-l { color: var(--color-text-secondary); width: 56px; flex-shrink: 0; }
.tc-v { color: var(--color-text-primary); }

/* ─── 编辑页只读模板 ─── */
.template-readonly { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
.tro-name { font-size: 14px; font-weight: 500; color: var(--color-text-primary); }
.tro-hint { font-size: 11px; color: var(--color-text-placeholder); }
</style>
