<template>
  <div class="teacher-page">

    <!-- List view -->
    <template v-if="view === 'list'">
      <el-card class="search-bar">
        <div class="filter-container">
          <div class="filter-row">
            <div class="filter-item">
              <span class="filter-label">关键词</span>
              <el-input v-model="filterKeyword" placeholder="名称/描述" clearable @keyup.enter="doFetch" style="width:200px" />
            </div>
            <div class="filter-item">
              <el-button type="primary" @click="doFetch">查询</el-button>
              <el-button @click="resetFilters">重置</el-button>
            </div>
          </div>
          <div class="filter-row">
            <div class="filter-item">
              <span class="filter-label">启用状态</span>
              <div class="status-btn-group">
                <button v-for="opt in activeOptions" :key="opt.value" class="status-btn" :class="{ active: filterIsActive === opt.value }" @click="onIsActiveClick(opt.value)">{{ opt.label }}</button>
              </div>
            </div>
            <div class="filter-item">
              <span class="filter-label">学科</span>
              <el-select v-model="filterSubjectId" clearable placeholder="全部" @change="onFilterChange" style="width:150px">
                <el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.id" />
              </el-select>
            </div>
            <div class="filter-item">
              <span class="filter-label">年级</span>
              <el-select v-model="filterGradeId" clearable placeholder="全部" @change="onFilterChange" style="width:150px">
                <el-option v-for="g in grades" :key="g.id" :label="g.name" :value="g.id" />
              </el-select>
            </div>
          </div>
        </div>
      </el-card>
      <div class="action-bar">
        <el-button type="primary" @click="openCreate">+ 新建知识库</el-button>
        <el-button @click="handleReorder">🔄 一键排序</el-button>
        <el-button v-if="adminPermission('knowledge_base:view')" @click="showTextbookUsage = true">教材使用状态</el-button>
        <el-button @click="$router.push('/teacher/tutor-feedback')">AI 回答质量复核</el-button>
      </div>
      <el-card>
        <el-table :data="list" v-loading="loading" border stripe style="width:100%" >
          <el-table-column prop="sortOrder" label="排序" width="60" align="center" sortable="custom" />
          <el-table-column prop="id" label="ID" width="60" align="center" />
          <el-table-column prop="name" label="名称" min-width="160" />
          <el-table-column label="学科" width="100"><template #default="{row}">{{ row.subject?.name || '-' }}</template></el-table-column>
          <el-table-column label="年级" width="80"><template #default="{row}">{{ row.grade?.name || '-' }}</template></el-table-column>
          <el-table-column prop="textbook" label="教材" width="120"><template #default="{row}">{{ row.textbook?.name || '-' }}</template></el-table-column>
          <el-table-column label="状态" width="70" align="center">
            <template #default="{row}"><el-tag :type="row.isActive ? 'success' : 'danger'" size="small">{{ row.isActive ? '启用' : '禁用' }}</el-tag></template>
          </el-table-column>
          <el-table-column label="资料数" width="60" align="center"><template #default="{row}">{{ row._count?.documents || 0 }}</template></el-table-column>
          <el-table-column label="创建时间" width="160">
            <template #default="{row}">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="200" align="center">
            <template #default="{row}">
              <el-button type="primary" link size="small" @click="openDetail(row.id)">管理</el-button>
              <el-button type="primary" link size="small" @click="openEdit(row)">编辑</el-button>
              <el-button :type="row.isActive ? 'warning' : 'success'" link size="small" @click="toggleActive(row)">{{ row.isActive ? '禁用' : '启用' }}</el-button>
              <el-button type="danger" link size="small" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-model:current-page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="doFetch" style="margin-top:16px" />
      </el-card>
    </template>

    <CoachTextbookUsage v-if="showTextbookUsage && adminPermission('knowledge_base:view')" @close="showTextbookUsage = false" />
    <!-- Detail view -->
    <template v-if="view === 'detail' && detail">
      <button class="back-btn" @click="closeDetail">← 返回列表</button>
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基础信息" name="info">
          <el-card>
            <div class="kb-meta-grid">
              <div class="meta-item"><label>名称</label><span>{{ detail.name }}</span></div>
              <div class="meta-item"><label>学科</label><span>{{ detail.subject?.name || '-' }}</span></div>
              <div class="meta-item"><label>年级</label><span>{{ detail.grade?.name || '-' }}</span></div>
              <div class="meta-item"><label>教材版本</label><span>{{ detail.textbook?.name || '-' }}</span></div>
              <div class="meta-item"><label>状态</label><span><el-tag :type="detail.isActive ? 'success' : 'danger'" size="small">{{ detail.isActive ? '启用' : '禁用' }}</el-tag></span></div>
              <div class="meta-item"><label>文档数量</label><span>{{ detail.documents?.length || 0 }}</span></div>
              <div class="meta-item"><label>总Chunks</label><span>{{ detail.totalChunks || 0 }}</span></div>
              <div class="meta-item"><label>创建者</label><span>{{ detail.creator?.name || '-' }}</span></div>
              <div class="meta-item"><label>创建时间</label><span>{{ formatTime(detail.createdAt) }}</span></div>
              <div class="meta-item"><label>更新时间</label><span>{{ formatTime(detail.updatedAt) }}</span></div>
              <div class="meta-item" style="grid-column:1/-1"><label>描述</label><span>{{ detail.description || '暂无描述' }}</span></div>
            </div>
            <TextbookPdfUpload v-if="adminPermission('knowledge_base:edit')" :key="detail.id + ':' + auth.activeRole" :kb-id="detail.id" @accepted="openDetail(detail.id)" />
            <div v-if="isCourseBootstrapTextbook" class="course-bootstrap-row">
              <el-alert title="可建立正式课程" type="success" :closable="false" show-icon>将当前知识库中已就绪教材版本或已解析的历史 RAG 目录绑定为正式课程；已存在时安全复用。</el-alert>
              <el-button type="success" :loading="bootstrappingCourse" @click="bootstrapTextbookCourse">建立教材课程</el-button>
            </div>
            <div v-if="isGrade3MathUpperTextbook" class="source-bundle-row">
              <el-alert title="原始资料归档" type="info" :closable="false" show-icon>将已购买的资料整包归档为 ZIP；系统会保存原目录、文件哈希和总数，重复上传同一内容会安全复用。</el-alert>
              <div class="source-bundle-actions">
                <input ref="sourceBundleInput" type="file" accept=".zip,application/zip" style="display:none" @change="onSourceBundleSelected" />
                <el-button type="primary" :loading="sourceBundleUploading" @click="sourceBundleInput?.click()">归档资料包</el-button>
                <span v-if="sourceBundles.length" class="source-bundle-summary">已归档 {{ sourceBundles.length }} 包，共 {{ sourceBundles.reduce((total, item) => total + Number(item.fileCount || 0), 0) }} 个文件</span>
              </div>
              <el-table v-if="sourceBundles.length" :data="sourceBundles" size="small" class="source-bundle-table">
                <el-table-column prop="archiveFileName" label="资料包" min-width="220" show-overflow-tooltip />
                <el-table-column prop="fileCount" label="文件数" width="84" align="center" />
                <el-table-column label="大小" width="100" align="center"><template #default="{row}">{{ formatSize(Number(row.totalSizeBytes)) }}</template></el-table-column>
                <el-table-column label="归档时间" width="160"><template #default="{row}">{{ formatTime(row.createdAt) }}</template></el-table-column>
              </el-table>
            </div>
            <div v-if="isGrade9ReviewableTextbook" class="source-bundle-row grade9-reviewable-import">
              <el-alert title="导入待复核教材正文" type="warning" :closable="false" show-icon>上传同一教材的 PDF 与识别清单后，教材、教师复核页和 AI 教练可读取该版本；内容仍待人工复核，系统不会生成题库题目或自动评分。</el-alert>
              <div class="source-bundle-actions">
                <input ref="reviewableSourceInput" type="file" accept="application/pdf,.pdf" style="display:none" @change="onReviewableSourceSelected" />
                <input ref="reviewableManifestInput" type="file" accept="application/json,.json" style="display:none" @change="onReviewableManifestSelected" />
                <el-button @click="reviewableSourceInput?.click()">{{ reviewableSourceFile ? '已选 PDF' : '选择 PDF' }}</el-button>
                <el-button @click="reviewableManifestInput?.click()">{{ reviewableManifestFile ? '已选识别清单' : '选择识别清单' }}</el-button>
                <el-button type="primary" :loading="reviewableImporting" :disabled="!reviewableSourceFile || !reviewableManifestFile" @click="importReviewableTextbook">导入待复核教材</el-button>
              </div>
            </div>
          </el-card>
        </el-tab-pane>

        <el-tab-pane label="教材浏览" name="outline">
          <el-card class="outline-card">
            <div class="outline-header">
              <div>
                <h3>教材目录与原页</h3>
                <p>按目录查看原页，也可阅读整理后的知识点与题目。</p>
              </div>
              <el-select
                v-if="outlineDocuments.length > 1"
                v-model="selectedOutlineDocId"
                placeholder="选择教材文档"
                style="width:320px"
              >
                <el-option v-for="doc in outlineDocuments" :key="doc.id" :label="doc.fileName" :value="doc.id" />
              </el-select>
            </div>

            <template v-if="selectedOutlineDocument">
              <div class="outline-document-meta">
                <div class="outline-document-title">
                  <span>{{ selectedOutlineDocument.fileName }}</span>
                  <el-tag :type="embeddingStatusType(detail.embeddingStatus)" size="small" effect="plain">
                    {{ embeddingStatusLabel(detail.embeddingStatus) }}
                  </el-tag>
                </div>
                <div class="outline-stats" aria-label="教材结构统计">
                  <span><strong>{{ selectedOutlineDocument.totalPages || 0 }}</strong> PDF 页</span>
                  <span><strong>{{ selectedOutlineDocument.outlines?.length || 0 }}</strong> 个结构分组</span>
                  <span><strong>{{ outlineSectionCount }}</strong> 个目录项</span>
                </div>
                <el-button v-if="selectedOutlineDocument.structuredTextbookAvailable" type="primary" class="structured-reading-button" @click="previewFile(selectedOutlineDocument)">阅读知识点与题目</el-button>
              </div>

              <div v-if="selectedOutlineDocument.outlines?.length" class="textbook-reader-layout">
                <nav class="outline-list" aria-label="教材目录">
                  <section v-for="chapter in selectedOutlineDocument.outlines" :key="chapter.id || chapter.chapterNo" class="outline-chapter">
                    <div class="outline-chapter-heading">
                      <div class="outline-chapter-name">
                        <span class="outline-chapter-label">{{ chapter.chapterLabel }}</span>
                        <strong v-if="chapter.chapterTitle">{{ chapter.chapterTitle }}</strong>
                      </div>
                      <button
                        v-if="chapter.pageStart"
                        type="button"
                        class="outline-page-button"
                        :class="{ active: readerPage === chapter.pageStart }"
                        :disabled="openingOutlinePage === `${selectedOutlineDocument.id}-${chapter.pageStart}`"
                        @click="openOutlinePage(selectedOutlineDocument, chapter.pageStart)"
                      >
                        PDF 第 {{ chapter.pageStart }} 页
                      </button>
                    </div>
                    <div v-if="chapter.sections?.length" class="outline-sections">
                      <div v-for="section in chapter.sections" :key="section.id || section.sectionNo" class="outline-section-row">
                        <span class="outline-section-number">{{ section.sectionNo }}</span>
                        <span class="outline-section-title">{{ section.sectionTitle }}</span>
                        <button
                          v-if="section.pageNumber"
                          type="button"
                          class="outline-page-button outline-page-button-small"
                          :class="{ active: readerPage === section.pageNumber }"
                          :disabled="openingOutlinePage === `${selectedOutlineDocument.id}-${section.pageNumber}`"
                          @click="openOutlinePage(selectedOutlineDocument, section.pageNumber)"
                        >
                          第 {{ section.pageNumber }} 页
                        </button>
                      </div>
                    </div>
                  </section>
                </nav>

                <section class="reader-panel" aria-label="教材原页预览">
                  <div class="reader-toolbar">
                    <div>
                      <strong>PDF 第 {{ readerPage }} 页</strong>
                      <span>{{ selectedOutlineDocument.fileName }}</span>
                    </div>
                    <button v-if="readerFrameUrl" type="button" class="reader-window-button" @click="openReaderInNewWindow">新窗口打开</button>
                  </div>
                  <div v-if="readerLoading" class="reader-state">正在载入教材原页...</div>
                  <img
                    v-else-if="readerVersionRef && readerFrameUrl"
                    :src="readerFrameUrl"
                    class="reader-image"
                    :alt="`${selectedOutlineDocument.fileName} 第 ${readerPage} 页`"
                  />
                  <iframe
                    v-else-if="readerFrameUrl"
                    :key="readerFrameUrl"
                    :src="readerFrameUrl"
                    class="reader-frame"
                    :title="`${selectedOutlineDocument.fileName} 第 ${readerPage} 页`"
                  />
                  <div v-else class="reader-state">点击左侧章节页码查看原教材。</div>
                </section>
              </div>
              <div v-else class="outline-empty">
                <strong>尚未生成教材目录</strong>
                <span>请在“文档管理”中上传教材 PDF，解析完成后会在这里展示。</span>
              </div>
            </template>
            <div v-else class="outline-empty">
              <strong>当前知识库还没有教材</strong>
              <span>先上传一本 PDF，再查看教材结构。</span>
            </div>
          </el-card>
        </el-tab-pane>

        <el-tab-pane label="教学指令" name="instruction">
          <el-card>
            <template v-if="detail.instructions && detail.instructions.length > 0">
              <div class="inst-section-title">当前生效教学指令</div>
              <div v-for="inst in detail.instructions" :key="inst.id" class="inst-readonly-card">
                <div class="inst-readonly-header">
                  <span class="inst-readonly-name">{{ inst.name }}</span>
                  <el-tag v-if="inst.isDefault" type="warning" size="small" style="margin-left:6px">默认</el-tag>
                  <el-tag :type="inst.status === 1 ? 'success' : 'info'" size="small" effect="plain" style="margin-left:6px">{{ inst.status === 1 ? '已发布' : '草稿' }}</el-tag>
                </div>
                <div class="inst-readonly-meta" v-if="inst.updatedAt">更新时间：{{ formatTime(inst.updatedAt) }}</div>
                <div class="inst-readonly-label">Prompt 内容预览：</div>
                <div class="inst-readonly-content">{{ inst.systemPrompt || '无内容' }}</div>
              </div>
            </template>
            <template v-else>
              <div class="empty-state"><p class="empty-text">当前知识库未绑定AI教学指令</p></div>
            </template>
            <div class="bind-prompt-row" style="margin-top:16px">
              <el-select v-model="selectedPromptId" placeholder="选择要绑定的指令" size="default" style="width:280px" filterable>
                <el-option v-for="p in promptOptions" :key="p.id" :label="p.name" :value="p.id" />
              </el-select>
              <el-button type="primary" @click="handleBindPrompt" :disabled="!selectedPromptId">绑定</el-button>
              <el-button v-if="currentActiveInstructionId" type="danger" plain @click="handleUnbindPrompt">解绑</el-button>
            </div>
          </el-card>
        </el-tab-pane>

        <!-- ─── 文档管理 ─── -->
        <el-tab-pane label="文档管理" name="docs">
                   <!-- 上传区域 -->
          <el-card style="margin-bottom:16px">
            <div
              class="upload-zone"
              :class="isDragOver ? 'upload-zone upload-zone-dragover' : 'upload-zone'"
              @dragover.prevent="isDragOver = true"
              @dragenter.prevent="isDragOver = true"
              @dragleave.prevent="isDragOver = false"
              @drop.prevent="onFileDrop"
            >
              <input ref="fileInputRef" type="file" accept=".pdf,.docx,.doc,.txt,.md" style="display:none" @change="onFileSelected" />
              <div class="upload-zone-content">
                <span class="upload-icon">+</span>
                <span class="upload-text">
                  <el-button type="primary" @click="triggerFileInput" :loading="uploadPreviewLoading" style="padding:0">
                    {{ uploadPreviewLoading ? "解析中..." : "选择文件" }}
                  </el-button>
                  <span class="upload-hint">或拖拽文件到此处</span>
                </span>
                <span class="upload-formats">支持 PDF / DOCX / DOC / TXT / MD</span>
              </div>
            </div>
            <div v-if="uploadPreviewFile" class="upload-selected">
              已选：{{ uploadPreviewFile.name }}
              <el-button type="primary" link size="small" @click="confirmUpload" :loading="uploadConfirmLoading" style="margin-left:12px">确认保存</el-button>
              <el-button link size="small" @click="uploadPreviewFile = null; uploadPreviewToken = ''; uploadPreviewResult = null">取消</el-button>
            </div>
          </el-card>

          <!-- 文档列表 -->
          <el-card>
            <div style="margin-bottom:12px;font-size:14px;font-weight:600">文档列表（{{ detail?.documents?.length || 0 }}）</div>
            <el-table :data="detail?.documents || []" border stripe style="width:100%" v-loading="loading">
              <el-table-column prop="fileName" label="文件名" min-width="200" show-overflow-tooltip />
              <el-table-column prop="fileType" label="类型" width="55" align="center" />
              <el-table-column label="大小" width="85" align="center">
                <template #default="{row}">{{ formatSize(row.fileSizeBytes) }}</template>
              </el-table-column>
              <el-table-column label="解析" width="65" align="center">
                <template #default="{row}">
                  <el-tag :type="row.chunkStatus === 2 ? 'success' : row.chunkStatus === 3 ? 'danger' : 'info'" size="small">
                    {{ ['未处理','处理中','已完成','失败'][row.chunkStatus] || '未知' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="质量" width="55" align="center">
                <template #default="{row}">
                  <el-tag v-if="row.qualityStatus === 1" size="small" type="success" effect="plain">通过</el-tag>
                  <el-tag v-else-if="row.qualityStatus === 2" size="small" type="warning" effect="plain">警告</el-tag>
                  <el-tag v-else-if="row.qualityStatus === 3" size="small" type="danger" effect="plain">失败</el-tag>
                  <span v-else class="no-val">-</span>
                </template>
              </el-table-column>
              <el-table-column prop="totalChunks" label="片段" width="55" align="center" />
              <el-table-column label="后台任务" width="120" align="center">
                <template #default="{row}">
                  <el-tooltip v-if="processingByDocument[row.id]" :content="processingDetail(processingByDocument[row.id])" placement="top">
                    <el-tag :type="processingTagType(processingByDocument[row.id])" size="small" effect="plain">
                      {{ processingLabel(processingByDocument[row.id]) }}
                    </el-tag>
                  </el-tooltip>
                  <span v-else class="no-val">-</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="210" align="center">
                <template #default="{row}">
                  <el-button type="primary" link size="small" @click="previewFile(row)">预览</el-button>
                  <el-button
                    type="warning"
                    link
                    size="small"
                    :loading="reparsingDocId === row.id"
                    :disabled="reparsingDocId !== null && reparsingDocId !== row.id"
                    @click="reparseDoc(row)"
                  >重新解析</el-button>
                  <el-button type="danger" link size="small" @click="deleteDoc(row.id)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
        </el-tab-pane></el-tabs>
    </template>

    <!-- 文档预览弹窗（自动挂载到 body） -->
    <el-dialog v-model="previewVisible" width="85vw" top="2vh" :before-close="closePreview" destroy-on-close class="pv-dialog-custom" style="max-width:1160px">
      <template #header>
        <div class="pv-header-wrap">
          <div class="pv-title-row">
            <span class="pv-title-icon">📄</span>
            <span class="pv-title-text">{{ previewTitle }}</span>
          </div>
          <div class="pv-meta-row" v-if="!previewLoading && previewFileInfo">
            <span class="pv-meta-badge file-type">{{ (previewFileInfo.fileType || '').toUpperCase() }}</span>
            <span class="pv-meta-badge" :class="previewFileInfo.chunkStatus === 2 ? 'status-ok' : 'status-err'">{{ ['未处理','处理中','已完成','失败'][previewFileInfo.chunkStatus] }}</span>
            <span class="pv-meta-dot">·</span>
            <span class="pv-meta-text">{{ (previewStructuredTextbook ? rawText : (previewText || rawText || '')).length.toLocaleString() }} 字</span>
            <span class="pv-meta-dot">·</span>
            <span class="pv-meta-text">{{ previewTotalChunks }} 个片段</span>
            <span class="pv-meta-dot">·</span>
            <span class="pv-meta-text">来源：{{ previewDataSource }}</span>
          </div>
          <div v-if="!previewLoading && previewWarning" class="pv-warning-bar">
            <el-alert :title="previewWarning" type="warning" :closable="false" size="small" show-icon />
          </div>
        </div>
      </template>
      <!-- 工具条 -->
      <div v-if="!previewLoading" class="pv-toolbar">
        <div class="pv-toolbar-left">
          <el-button size="small" :type="previewShowFormatted ? 'primary' : 'default'" @click="previewShowFormatted = true">📖 阅读预览</el-button>
          <el-button size="small" :type="!previewShowFormatted ? 'primary' : 'default'" @click="previewShowFormatted = false">📝 原始文本</el-button>
          <el-divider direction="vertical" />
          <el-button v-if="!previewEditing && !isVersionedPreview" size="small" plain @click="startEdit">✏️ 内容编辑</el-button>
          <template v-if="previewEditing">
            <el-button size="small" type="primary" @click="saveEdit" :loading="previewSaving">💾 保存</el-button>
            <el-button size="small" @click="cancelEdit">取消</el-button>
          </template>
        </div>
        <div class="pv-toolbar-right">
          <el-input v-if="!previewEditing && !(previewStructuredTextbook && previewShowFormatted)" v-model="previewSearchKeyword" placeholder="搜索" size="small" clearable style="width:140px" @input="onPreviewSearch" prefix-icon="Search" />
          <span v-if="previewSearchMatches > 0 && !(previewStructuredTextbook && previewShowFormatted)" class="pv-search-count">共 {{ previewSearchMatches }} 处</span>
          <el-button v-if="!previewEditing && !(previewStructuredTextbook && previewShowFormatted)" size="small" @click="copyPreviewText">{{ previewCopied ? '✅' : '📋' }}</el-button>
          <el-button v-if="previewDataSource === 'preview'" size="small" type="primary" @click="confirmUpload" :loading="uploadConfirmLoading">💾 保存到知识库</el-button>
          <span v-if="previewEditing" class="pv-edit-hint">编辑后保存将重新生成片段和向量</span>
          <span v-else-if="previewStructuredTextbook" class="pv-edit-hint">知识点与题卡仍待人工复核</span>
          <span v-else-if="isVersionedPreview" class="pv-edit-hint">该教材为已发布版本；请通过新的审核导入生成下一版本</span>
        </div>
      </div>
      <!-- 内容区 -->
      <div class="pv-body-wrap" v-loading="previewLoading">
        <template v-if="!previewLoading">
          <!-- 编辑模式：textarea -->
          <el-input v-if="previewEditing" type="textarea" :rows="22" v-model="previewEditText" class="pv-edit-textarea" />
          <!-- 浏览模式 -->
          <template v-else>
            <!-- ★ 阅读预览模式（教材阅读器排版） -->
            <StructuredTextbookReader v-if="previewShowFormatted && previewStructuredTextbook" :textbook="previewStructuredTextbook" :contents="previewStructuredContents" @source-page="openStructuredSourcePage" />
            <div v-else-if="previewShowFormatted" class="pv-reader">
              <div v-if="previewText || (previewBlocks && previewBlocks.length)" class="pv-reader-inner">
                <div v-for="(para, i) in previewParagraphs" :key="i" class="pv-block" :class="blockTypeClass(para)">
                  <!-- 搜索高亮模式 -->
                  <template v-if="previewSearchKeyword">
                    <span v-for="(seg, j) in highlightText(para.text, previewSearchKeyword)" :key="j">
                      <mark v-if="seg.highlight" class="pv-highlight">{{ seg.text }}</mark>
                      <span v-else>{{ seg.text }}</span>
                    </span>
                  </template>
                  <!-- 普通展示模式 -->
                  <template v-else>{{ para.text }}</template>
                </div>
              </div>
              <div v-else class="pv-empty">暂无预览内容</div>
            </div>
            <pre v-else class="pv-content-raw">{{ rawText || '暂无预览内容' }}</pre>
          </template>
          <div v-if="!previewText && !rawText && !previewLoading && !previewEditing" class="pv-empty">暂无预览内容</div>
        </template>
      </div>
    </el-dialog>

    <el-dialog v-model="structuredSourceVisible" :title="`原书 PDF 第 ${readerPage} 页`" width="90vw" top="3vh" append-to-body destroy-on-close @closed="closeOutlinePreview">
      <div v-if="readerLoading" class="reader-state">正在载入教材原页...</div>
      <img v-else-if="readerVersionRef && readerFrameUrl" :src="readerFrameUrl" class="reader-image" :alt="`原书 PDF 第 ${readerPage} 页`" />
      <iframe v-else-if="readerFrameUrl" :key="readerFrameUrl" :src="readerFrameUrl" class="reader-frame" :title="`原书 PDF 第 ${readerPage} 页`" />
      <div v-else class="reader-state">教材原页暂未载入，请关闭后重试。</div>
    </el-dialog>

        <!-- Create/Edit dialog -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑知识库' : '新建知识库'" width="520px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="3" /></el-form-item>
        <el-form-item label="学科">
          <el-select v-model="form.subjectId" placeholder="选择学科" filterable style="width:100%">
            <el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="年级">
          <el-select v-model="form.gradeId" placeholder="选择年级" filterable style="width:100%">
            <el-option v-for="g in grades" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="教材">
          <el-select v-model="form.textbookId" placeholder="选择教材" filterable clearable style="width:100%">
            <el-option v-for="t in textbooks" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="saving">{{ isEdit ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>

    <!-- ═══ P0: 知识库彻底删除确认弹窗 ═══ -->
    <el-dialog v-model="deleteDialogVisible" title="⚠️ 确认彻底删除知识库" width="640px" :close-on-click-modal="false" destroy-on-close>
      <div v-loading="deletePreviewLoading" style="min-height:100px">
        <template v-if="deletePreview && !deletePreviewLoading">
          <el-alert title="此操作不可恢复！以下数据将被永久删除" type="error" :closable="false" show-icon style="margin-bottom:16px" />

          <div style="margin-bottom:16px">
            <strong style="font-size:16px">{{ deletePreview.name }}</strong>
            <span v-if="deletePreview.description" style="color:var(--color-text-secondary);margin-left:8px">— {{ deletePreview.description }}</span>
          </div>

          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="文档数">{{ deletePreview.stats?.documents || 0 }} 个</el-descriptions-item>
            <el-descriptions-item label="Chunks">{{ deletePreview.stats?.chunks || 0 }} 条</el-descriptions-item>
            <el-descriptions-item label="Embeddings">{{ deletePreview.stats?.embeddings || 0 }} 条</el-descriptions-item>
            <el-descriptions-item label="大纲目录">{{ deletePreview.stats?.outlines || 0 }} 条</el-descriptions-item>
            <el-descriptions-item label="物理文件">{{ deletePreview.stats?.physicalFiles || 0 }} 个</el-descriptions-item>
            <el-descriptions-item label="权限记录">{{ deletePreview.stats?.permissionRecords || 0 }} 条</el-descriptions-item>
          </el-descriptions>

          <el-divider />

          <div v-if="deletePreview.stats?.courseBindings > 0 || deletePreview.stats?.projectBindings > 0 || deletePreview.stats?.chatSessionBindings > 0" style="margin-bottom:12px">
            <div style="font-weight:bold;margin-bottom:8px;color:var(--color-warning)">🔗 以下关联将被自动解除：</div>
            <el-tag v-if="deletePreview.stats?.courseBindings > 0" type="warning" style="margin:2px">课程绑定 {{ deletePreview.stats.courseBindings }} 个</el-tag>
            <el-tag v-if="deletePreview.stats?.projectBindings > 0" type="warning" style="margin:2px">项目引用 {{ deletePreview.stats.projectBindings }} 个</el-tag>
            <el-tag v-if="deletePreview.stats?.chatSessionBindings > 0" type="warning" style="margin:2px">会话引用 {{ deletePreview.stats.chatSessionBindings }} 个</el-tag>
            <el-tag v-if="deletePreview.stats?.instructionBindings > 0" type="warning" style="margin:2px">指令绑定 {{ deletePreview.stats.instructionBindings }} 条</el-tag>
            <el-tag v-if="deletePreview.stats?.linkedCoursePromptRefs > 0" type="warning" style="margin:2px">课程Prompt引用 {{ deletePreview.stats.linkedCoursePromptRefs }} 个</el-tag>
          </div>

          <div v-if="deletePreview.hasLinkedPrompt" style="margin-bottom:12px;color:var(--color-warning)">
            📎 关联教学指令「{{ deletePreview.linkedPromptName }}」也将被一并删除
          </div>

          <div v-if="deletePreview.docFileSamples?.length > 0" style="margin-bottom:12px">
            <div style="font-weight:bold;margin-bottom:4px">将清理的文档示例（前 {{ Math.min(deletePreview.docFileSamples.length, 20) }} 个）：</div>
            <div v-for="f in deletePreview.docFileSamples" :key="f.fileName" style="font-size:12px;color:#666;padding:1px 0">
              📄 {{ f.fileName }}
              <span v-if="f.size" style="color:#999">({{ formatSize(f.size) }})</span>
            </div>
          </div>

          <div style="color:#f56c6c;font-size:13px;border:1px solid #f56c6c;border-radius:6px;padding:10px;background:#fef0f0;margin-top:8px">
            ⚠️ 删除后无法恢复！上传的文件、所有切片、向量数据、大纲目录均被物理删除。
          </div>
        </template>
      </div>
      <template #footer>
        <el-button @click="deleteDialogVisible = false; deletingKb = null; deletePreview = null">取消</el-button>
        <el-button type="danger" @click="confirmDelete" :loading="deleting" :disabled="deletePreviewLoading">
          {{ deleting ? '删除中...' : '确认彻底删除' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'
import StructuredTextbookReader from '@/components/textbook/StructuredTextbookReader.vue'
import { useAuthStore } from '@/stores/auth'
import { textbookStageLabel } from '@/modules/textbook-processing'
import CoachTextbookUsage from './CoachTextbookUsage.vue'
import TextbookPdfUpload from './TextbookPdfUpload.vue'

const auth = useAuthStore()
const showTextbookUsage = ref(false)
function adminPermission(permission: string) {
  return auth.activeRole === 'admin_super' || (['admin_authorized', 'admin_regular'].includes(auth.activeRole) && auth.permissions.includes(permission))
}
watch(() => auth.activeRole, () => { showTextbookUsage.value = false })
const view = ref('list')
const activeTab = ref('info')
const previewVisible = ref(false)
const structuredSourceVisible = ref(false)
const previewTitle = ref('')
const previewText = ref('')
const previewStructuredTextbook = ref<any>(null)
const previewStructuredContents = ref<any[]>([])
const previewLoading = ref(false)
const fileInputRef = ref<any>(null)
const uploadPreviewFile = ref<File | null>(null)
const uploadPreviewLoading = ref(false)
const uploadPreviewToken = ref('')
const uploadPreviewResult = ref<any>(null)
const uploadConfirmLoading = ref(false)
const isDragOver = ref(false)
const previewFileInfo = ref<any>(null)
const previewDataSource = ref('')
const previewTotalChunks = ref(0)
const previewShowFormatted = ref(true)
const previewSearchKeyword = ref('')
const previewSearchMatches = ref(0)
const previewCopied = ref(false)
const previewWarning = ref('')
const previewEditing = ref(false)
const previewEditText = ref('')
const previewSaving = ref(false)
const isVersionedPreview = computed(() => Boolean(previewFileInfo.value?.versionRef))
const selectedOutlineDocId = ref<number | null>(null)
const openingOutlinePage = ref('')
const readerBlobUrl = ref('')
const readerDocumentId = ref<number | null>(null)
const readerVersionRef = ref('')
const readerPage = ref(1)
const readerLoading = ref(false)
let readerRun = 0
let readerController: AbortController | undefined
const bootstrappingCourse = ref(false)
const sourceBundleInput = ref<HTMLInputElement | null>(null)
const sourceBundleUploading = ref(false)
const sourceBundles = ref<any[]>([])
const reviewableSourceInput = ref<HTMLInputElement | null>(null)
const reviewableManifestInput = ref<HTMLInputElement | null>(null)
const reviewableSourceFile = ref<File | null>(null)
const reviewableManifestFile = ref<File | null>(null)
const reviewableImporting = ref(false)
let reviewableSelectionRun = 0
// ★ 新增：原始文本（全量，含封面/版权/噪音），与 previewText（过滤后格式化）分离
const rawText = ref('')
const previewBlocks = ref<any[]>([])
const reparsingDocId = ref<number | null>(null)
const processingByDocument = ref<Record<number, any>>({})
let processingPollTimer: ReturnType<typeof setTimeout> | undefined
let processingRun = 0
let processingController: AbortController | undefined
let processingDisposed = false
const detail = ref<any>(null)
let detailRun = 0
let detailController: AbortController | undefined
let detailDisposed = false
const list = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const isEdit = ref(false)
const editingId = ref(0)
const formRef = ref<any>(null)

const p = reactive({ page: 1, pageSize: 100, total: 0 })

// Filters
const filterKeyword = ref('')
const filterIsActive = ref('')
const filterSubjectId = ref<number | null>(null)
const filterGradeId = ref<number | null>(null)
const activeOptions = [
  { label: '全部', value: '' }, { label: '已启用', value: 'true' }, { label: '已禁用', value: 'false' },
]
const subjects = ref<any[]>([])
const grades = ref<any[]>([])
const textbooks = ref<any[]>([])

// Delete dialog
const deleteDialogVisible = ref(false)
const deletingKb = ref<any>(null)
const deletePreview = ref<any>(null)
const deletePreviewLoading = ref(false)
const deleting = ref(false)

// Prompt binding
const selectedPromptId = ref<number | null>(null)
const promptOptions = ref<any[]>([])

// Form
const form = reactive({ name: '', description: '', subjectId: null as number | null, gradeId: null as number | null, textbookId: null as number | null, isActive: 1 })
const rules = { name: [{ required: true, message: '请输入名称' }] }

const currentActiveInstruction = computed(() => {
  if (!detail.value?.instructions?.length) return null
  const def = detail.value.instructions.find((i: any) => i.isDefault)
  return def || detail.value.instructions[0] || null
})
const currentActiveInstructionId = computed(() => currentActiveInstruction.value?.id || null)
const isGrade8MathUpperReference = computed(() => detail.value?.grade?.name === '八年级' && detail.value?.subject?.name === '数学' && String(detail.value?.name || '').includes('八年级上册数学'))
const isStudentTextbook = computed(() => !isGrade8MathUpperReference.value && ['七年级', '八年级'].includes(detail.value?.grade?.name) && ['数学', '英语'].includes(detail.value?.subject?.name))
const isGrade3MathUpperTextbook = computed(() => detail.value?.grade?.name === '三年级' && detail.value?.subject?.name === '数学' && detail.value?.textbook?.name?.includes('人教'))
const isGrade9ReviewableTextbook = computed(() => detail.value?.grade?.name === '九年级' && ['数学', '英语'].includes(detail.value?.subject?.name))
const isCourseBootstrapTextbook = computed(() => isStudentTextbook.value || isGrade3MathUpperTextbook.value)

const outlineDocuments = computed<any[]>(() => detail.value?.documents || [])
function preferredOutlineDocument(documents: any[]): any | null {
  return documents.find(doc => doc.outlines?.length)
    || documents.find(doc => doc.fileType?.toLowerCase() === 'pdf')
    || documents[0]
    || null
}
const selectedOutlineDocument = computed<any | null>(() => {
  if (outlineDocuments.value.length === 0) return null
  return outlineDocuments.value.find(doc => doc.id === selectedOutlineDocId.value)
    || preferredOutlineDocument(outlineDocuments.value)
})
const readerFrameUrl = computed(() => {
  if (!readerBlobUrl.value || readerVersionRef.value) return readerBlobUrl.value
  return `${readerBlobUrl.value}#page=${readerPage.value}&view=FitH`
})
const outlineSectionCount = computed(() => (selectedOutlineDocument.value?.outlines || [])
  .reduce((total: number, chapter: any) => total + (chapter.sections?.length || 0), 0))
const embeddingStatusLabel = (status: number) => ['待向量化', '向量化中', '已入向量', '向量化失败'][status] || '待向量化'
const embeddingStatusType = (status: number) => status === 2 ? 'success' : status === 3 ? 'danger' : 'warning'

// ─── Computed ───




const previewParagraphs = computed(() => {
  // ★★ 使用后端返回的 blocks（优先路径）
  if (previewBlocks.value && previewBlocks.value.length > 0) {
    return previewBlocks.value.map(b => {
      const text = b.normalizedContent || b.content || '';
      // 子类型检测
      let subType = '';
      // 三级标题："1." "2." "一、" "二、" 等简短条目
      if (/^\d+[\.、]\s+/.test(text) && text.length < 60) subType = 'thirdHeading';
      else if (/^[一二三四五六七八九十]+[、]/.test(text) && text.length < 50) subType = 'thirdHeading';
      // 问题提示
      else if (/^(问题|思考|探究|讨论|实验|活动)[：:]/.test(text)) subType = 'problem';
      // 例题
      else if (/^例[\d]/.test(text)) subType = 'example';
      // 答案解析
      else if (/^(答案|解析|解[：:])/.test(text)) subType = 'answer';
      // 选项
      else if (/^[A-D][\.、．]\s+/.test(text) && text.length < 60) subType = 'option';
      // 编号条目
      else if (/^[\(（]\d+[\)）]/.test(text)) subType = 'numbered';
      // 活动/思考题
      else if (/^(说出|讨论|运用地图|读图|想一想|活动|探究|观察|实验|思考)/.test(text) && text.length < 120) subType = 'activity';
      // 图注
      else if (/^图\s*\d+/.test(text)) subType = 'figure';
      return {
        text,
        blockType: b.blockType,
        subType,
        isPreviewVisible: b.isPreviewVisible,
        qualityLevel: b.qualityLevel,
      }
    })
  }
  // ★★ Fallback: regex-based parsing from previewText
  if (!previewText.value) return []
  return previewText.value.split('\n').filter(p => p.trim()).map(p => {
    const trimmed = p.trim()
    if (!trimmed) return null
    // 类型猜测
    let blockType = 'body', subType = '';
    if (/^【练习/.test(trimmed)) { blockType = 'exercise'; subType = 'exercise'; }
    else if (/^【附录/.test(trimmed)) blockType = 'appendix';
    else if (/^第[一二三四五六七八九十\d百]+章/.test(trimmed)) blockType = 'chapter';
    else if (/^第[一二三四五六七八九十\d百]+节/.test(trimmed)) blockType = 'section';
    else if (/\.{4,}\s*\d+$/.test(trimmed) || /…{3,}\s*\d+$/.test(trimmed)) subType = 'toc';
    else if (/^\d+[\.、]\s+/.test(trimmed) && trimmed.length < 60) subType = 'thirdHeading';
    else if (/^[一二三四五六七八九十]+[、]/.test(trimmed) && trimmed.length < 50) subType = 'thirdHeading';
    else if (/^(问题|思考|探究|讨论|实验|活动)[：:]/.test(trimmed)) subType = 'problem';
    else if (/^例[\d]/.test(trimmed)) subType = 'example';
    else if (/^(答案|解析|解[：:])/.test(trimmed)) subType = 'answer';
    else if (/^[A-D][\.、．]\s+/.test(trimmed) && trimmed.length < 60) subType = 'option';
    else if (/^[\(（]\d+[\)）]/.test(trimmed)) subType = 'numbered';
    else if (/^(说出|讨论|运用地图|读图)/.test(trimmed) && trimmed.length < 120) subType = 'activity';
    else if (/^图\s*\d+/.test(trimmed)) subType = 'figure';
    return { text: trimmed, blockType, subType, isPreviewVisible: true }
  }).filter((p): p is NonNullable<typeof p> => p != null)
})
// ─── Utils ───

function formatTime(t: string | undefined): string {
  if (!t) return '-'
  try { return t.substring(0, 10) + ' ' + t.substring(11, 19) } catch { return t.substring(0, 10) }
}

function formatSize(bytes: number): string {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(2) + ' MB'
}

const failureReasonMap: Record<string, string> = {
  SCANNED_PDF: '扫描件', PDF_INVALID_STRUCTURE: 'PDF损坏', PDF_PARSE_ERROR: '解析异常',
  NO_TEXT_EXTRACTED: '无文本', FILE_NOT_FOUND: '文件丢失', UNKNOWN_ERROR: '未知错误',
}
function failureReasonLabel(reason: string): string {
  return failureReasonMap[reason] || reason || '失败'
}

// ─── Lifecycle ───

onMounted(() => { doFetch(); loadOptions() })

async function loadOptions() {
  try {
    const [sr, gr, pr, tr] = await Promise.all([
      request.get('/subjects?pageSize=50'),
      request.get('/grades?pageSize=50'),
      request.get('/prompt-admin?pageSize=100'),
      request.get('/textbooks?pageSize=200'),
    ])
    subjects.value = ((sr as any).data?.list || (sr as any).data || []).filter((s: any) => s.isActive)
    grades.value = ((gr as any).data?.list || (gr as any).data || []).filter((g: any) => g.isActive)
    promptOptions.value = ((pr as any)?.data?.list || (pr as any)?.list || [])
    textbooks.value = ((tr as any).data?.list || (tr as any).data || []).filter((t: any) => t.isActive !== false)
  } catch {}
}

// ─── KB CRUD ───

async function doFetch() {
  loading.value = true
  try {
    const params: any = { page: p.page, pageSize: p.pageSize }
    if (filterKeyword.value) params.keyword = filterKeyword.value
    if (filterIsActive.value) params.isActive = filterIsActive.value
    if (filterSubjectId.value) params.subjectId = filterSubjectId.value
    if (filterGradeId.value) params.gradeId = filterGradeId.value
    const res: any = await request.get('/knowledge-admin', { params })
    const body = res?.data || res || {}
    list.value = body?.list || []
    p.total = body?.total || 0
  } catch { list.value = []; p.total = 0 }
  loading.value = false
}

function resetFilters() { filterKeyword.value = ''; filterIsActive.value = ''; filterSubjectId.value = null; filterGradeId.value = null; p.page = 1; doFetch() }
function onFilterChange() { p.page = 1; doFetch() }
function onIsActiveClick(val: string) { filterIsActive.value = val; p.page = 1; doFetch() }

function closeDetail() {
  ++detailRun
  detailController?.abort()
  loading.value = false
  detail.value = null
  sourceBundles.value = []
  view.value = 'list'
}

async function openDetail(id: number) {
  if (detailDisposed) return
  const current = ++detailRun
  detailController?.abort()
  const controller = new AbortController()
  detailController = controller
  sourceBundles.value = []
  loading.value = true
  try {
    const res = await request.get('/knowledge-admin/' + id, { signal: controller.signal })
    if (current !== detailRun) return
    const data = (res as any)?.data || res
    if (!data || !data.id) throw new Error('数据异常')
    detail.value = data
    view.value = 'detail'
    selectedOutlineDocId.value = preferredOutlineDocument(data.documents || [])?.id || null
    const defaultInst = data.instructions?.find((i: any) => i.isDefault) || data.instructions?.[0]
    selectedPromptId.value = defaultInst?.id || null
    await Promise.all([refreshProcessing(data.documents || []), refreshSourceBundles(id)])
  } catch (e: any) {
    if (current !== detailRun) return
    detail.value = null; view.value = 'list'
    ElMessage.error(e?.response?.data?.message || '加载失败')
  }
  if (current === detailRun) loading.value = false
}

async function refreshSourceBundles(knowledgeBaseId = detail.value?.id) {
  if (!knowledgeBaseId || detailDisposed) return
  const current = detailRun
  try {
    const response: any = await request.get(`/knowledge-admin/${knowledgeBaseId}/source-bundles`, { signal: detailController?.signal })
    if (current !== detailRun || detail.value?.id !== knowledgeBaseId) return
    sourceBundles.value = response?.data || response || []
  } catch {
    if (current !== detailRun || detail.value?.id !== knowledgeBaseId) return
    sourceBundles.value = []
  }
}

async function onSourceBundleSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (sourceBundleInput.value) sourceBundleInput.value.value = ''
  if (!file || !detail.value || sourceBundleUploading.value) return
  if (!file.name.toLowerCase().endsWith('.zip')) {
    ElMessage.error('请选择 ZIP 格式的资料包')
    return
  }
  sourceBundleUploading.value = true
  try {
    const formData = new FormData()
    formData.append('archive', file)
    const response: any = await request.post(`/knowledge-admin/${detail.value.id}/source-bundles`, formData)
    const result = response?.data || response
    ElMessage.success(result?.reused ? '相同资料包已归档，已复用原记录' : `资料包已归档：${result?.fileCount || 0} 个文件`)
    await refreshSourceBundles()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '资料包归档失败')
  } finally {
    sourceBundleUploading.value = false
  }
}

function onReviewableSourceSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0] || null
  if (reviewableSourceInput.value) reviewableSourceInput.value.value = ''
  if (!file) return
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    ElMessage.error('请选择 PDF 格式的教材原书')
    return
  }
  ++reviewableSelectionRun
  reviewableSourceFile.value = file
}

function onReviewableManifestSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0] || null
  if (reviewableManifestInput.value) reviewableManifestInput.value.value = ''
  if (!file) return
  if (!file.name.toLowerCase().endsWith('.json')) {
    ElMessage.error('请选择 JSON 格式的教材识别清单')
    return
  }
  ++reviewableSelectionRun
  reviewableManifestFile.value = file
}

async function importReviewableTextbook() {
  if (!detail.value || !reviewableSourceFile.value || !reviewableManifestFile.value || reviewableImporting.value) return
  const knowledgeBaseId = detail.value.id
  const importDetailRun = detailRun
  const importSelectionRun = reviewableSelectionRun
  const source = reviewableSourceFile.value
  const manifest = reviewableManifestFile.value
  const isCurrent = () => !detailDisposed
    && detailRun === importDetailRun
    && detail.value?.id === knowledgeBaseId
    && reviewableSelectionRun === importSelectionRun
  reviewableImporting.value = true
  try {
    const formData = new FormData()
    formData.append('source', source)
    formData.append('manifest', manifest)
    formData.append('reviewMode', 'teacher_reviewable')
    const response: any = await request.post(`/knowledge-admin/${knowledgeBaseId}/documents/verified-import`, formData, { headers: { 'Content-Type': undefined } })
    const result = response?.data || response
    if (!isCurrent()) return
    ElMessage.success(`教材正文已导入：${result?.versionRef || '版本已就绪'}`)
    reviewableSourceFile.value = null
    reviewableManifestFile.value = null
    await openDetail(knowledgeBaseId)
  } catch (error: any) {
    if (isCurrent()) ElMessage.error(error?.response?.data?.message || '教材导入失败')
  } finally {
    reviewableImporting.value = false
  }
}

async function bootstrapTextbookCourse() {
  if (!detail.value || bootstrappingCourse.value) return
  try {
    await ElMessageBox.confirm(
      `将“${detail.value.name}”中已就绪、已有目录的教材版本建立为学生可见的正式课程。重复执行只会复用同一课程和内容绑定。`,
      '建立教材课程',
      { type: 'warning', confirmButtonText: '建立课程', cancelButtonText: '取消' },
    )
    bootstrappingCourse.value = true
    const courseName = `【教材】${detail.value.name.replace(/^【教材】/, '')}`
    const endpoint = isGrade3MathUpperTextbook.value ? '/courses-admin/grade3-math-upper-bootstrap' : '/courses-admin/textbook-bootstrap'
    const response: any = await request.post(endpoint, { knowledgeBaseId: detail.value.id, courseName })
    const result = response?.data || response
    ElMessage.success(`课程已发布：${result.units} 个单元，${result.lessons} 节课`)
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(error?.response?.data?.message || '建课失败')
  } finally {
    bootstrappingCourse.value = false
  }
}

function processingLabel(job: any) {
  return textbookStageLabel(job)
}

function processingDetail(job: any) {
  if (job?.failureCode) return `失败原因：${job.failureCode}`
  const result = job?.result || {}
  const parts = [
    result.versionRef ? `版本：${result.versionRef}` : '',
    Number.isInteger(result.totalChunks) ? `切片：${result.totalChunks}` : '',
    Number.isInteger(result.totalEmbeddings) ? `向量：${result.totalEmbeddings}` : '',
    result.retrievalValidation ? `检索：${result.retrievalValidation}` : '',
  ].filter(Boolean)
  return parts.join(' ｜ ') || processingLabel(job)
}

function processingTagType(job: any) {
  if (job?.status === 'failed') return 'danger'
  if (job?.status === 'completed' || job?.status === 'deduplicated') return 'success'
  return 'warning'
}

function stopProcessingPoll() {
  ++processingRun
  processingController?.abort()
  if (processingPollTimer) clearTimeout(processingPollTimer)
  processingPollTimer = undefined
}

async function refreshProcessing(documents = detail.value?.documents || []) {
  stopProcessingPoll()
  if (processingDisposed || view.value !== 'detail' || !detail.value) return
  const current = processingRun
  const controller = new AbortController()
  processingController = controller
  const entries = await Promise.all(documents.map(async (document: any) => {
    try {
      const response: any = await request.get(`/knowledge-admin/documents/${document.id}/processing`, { signal: controller.signal })
      return [document.id, response?.data || response] as const
    } catch { return [document.id, null] as const }
  }))
  if (current !== processingRun) return
  processingByDocument.value = Object.fromEntries(entries.filter(([, job]) => job !== null))
  if (entries.some(([, job]) => job?.status === 'pending' || job?.status === 'processing')) {
    if (processingPollTimer) clearTimeout(processingPollTimer)
    processingPollTimer = setTimeout(() => { void refreshProcessing() }, 5_000)
  }
}

function closeOutlinePreview() {
  ++readerRun
  readerController?.abort()
  if (readerBlobUrl.value) URL.revokeObjectURL(readerBlobUrl.value)
  readerBlobUrl.value = ''
  readerDocumentId.value = null
  readerVersionRef.value = ''
  openingOutlinePage.value = ''
  readerLoading.value = false
}

async function openOutlinePage(document: any, pageNumber: number) {
  const current = ++readerRun
  readerController?.abort()
  const controller = new AbortController()
  readerController = controller
  const versionRef = document.versionRef || ''
  openingOutlinePage.value = `${document.id}-${pageNumber}`
  readerLoading.value = true
  try {
    const sameSource = readerDocumentId.value === document.id && readerVersionRef.value === versionRef
    if (!sameSource || !readerBlobUrl.value || (versionRef && readerPage.value !== pageNumber)) {
      if (readerBlobUrl.value) URL.revokeObjectURL(readerBlobUrl.value)
      readerBlobUrl.value = ''
      readerDocumentId.value = null
      readerVersionRef.value = ''
      const documentPath = `/knowledge-admin/documents/${document.id}`
      const path = versionRef ? `${documentPath}/pages/${pageNumber}` : `${documentPath}/file`
      const blob = await request.get(path, {
        ...(versionRef ? { params: { versionRef } } : {}),
        responseType: 'blob', timeout: versionRef ? 20_000 : 120_000, signal: controller.signal,
      }) as Blob
      if (current !== readerRun) return
      if (versionRef && blob.type !== 'image/png') throw new Error('Invalid textbook page image')
      readerBlobUrl.value = URL.createObjectURL(blob)
      readerDocumentId.value = document.id
      readerVersionRef.value = versionRef
    }
    readerPage.value = pageNumber
  } catch (error: any) {
    if (current === readerRun) ElMessage.error(error?.response?.data?.message || '教材原页打开失败')
  } finally {
    if (current === readerRun) {
      openingOutlinePage.value = ''
      readerLoading.value = false
    }
  }
}

async function openStructuredSourcePage(pageNumber: number) {
  if (!previewFileInfo.value?.id) return
  structuredSourceVisible.value = true
  await openOutlinePage(previewFileInfo.value, pageNumber)
}

function openReaderInNewWindow() {
  if (!readerFrameUrl.value) return
  window.open(readerFrameUrl.value, '_blank', 'noopener,noreferrer')
}

watch([view, activeTab, selectedOutlineDocument], ([currentView, tab, document]) => {
  if (currentView !== 'detail' || tab !== 'outline' || !document) { closeOutlinePreview(); return }
  if (document.structuredTextbookAvailable) { closeOutlinePreview(); return }
  const firstPage = document.outlines?.[0]?.pageStart || 1
  void openOutlinePage(document, firstPage)
}, { flush: 'sync' })

watch([view, () => detail.value?.id], () => {
  stopProcessingPoll()
  processingByDocument.value = {}
}, { flush: 'sync' })

onBeforeUnmount(() => {
  detailDisposed = true
  closeDetail()
  closeOutlinePreview()
  processingDisposed = true
  stopProcessingPoll()
})

function openCreate() { loadOptions(); isEdit.value = false; editingId.value = 0; form.name = ''; form.description = ''; form.subjectId = null; form.gradeId = null; form.textbookId = null; form.isActive = 1; dialogVisible.value = true }
function openEdit(row: any) { loadOptions(); isEdit.value = true; editingId.value = row.id; form.name = row.name; form.description = row.description || ''; form.subjectId = row.subjectId; form.gradeId = row.gradeId; form.textbookId = row.textbookId; form.isActive = row.isActive; dialogVisible.value = true }

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return; saving.value = true
  try {
    if (isEdit.value) { await request.put('/knowledge-admin/' + editingId.value, form); ElMessage.success('保存成功') }
    else { await request.post('/knowledge-admin', form); ElMessage.success('创建成功') }
    dialogVisible.value = false; doFetch()
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '操作失败') }
  saving.value = false
}

async function toggleActive(row: any) {
  try {
    await request.put('/knowledge-admin/' + row.id, { isActive: row.isActive ? 0 : 1 })
    ElMessage.success(row.isActive ? '已禁用' : '已启用'); doFetch()
  } catch { ElMessage.error('操作失败') }
}

async function handleDelete(row: any) {
  deletingKb.value = row
  deletePreview.value = null
  deleteDialogVisible.value = true
  deletePreviewLoading.value = true
  try {
    const res = await request.get('/knowledge-admin/' + row.id + '/delete-preview')
    deletePreview.value = res.data || res
  } catch (e: any) {
    ElMessage.error('获取删除预览失败: ' + (e?.response?.data?.message || e.message || '未知错误'))
    deleteDialogVisible.value = false
  }
  deletePreviewLoading.value = false
}

async function confirmDelete() {
  if (!deletingKb.value) return
  deleting.value = true
  try {
    const res = await request.delete('/knowledge-admin/' + deletingKb.value.id)
    const data = res.data || res
    const detail = data.detail || {}
    const lines = ['✅ 知识库「' + deletingKb.value.name + '」已彻底删除']
    if (detail.deletedDocuments > 0) lines.push('删除文档: ' + detail.deletedDocuments + ' 个')
    if (detail.deletedFiles > 0) lines.push('清理文件: ' + detail.deletedFiles + ' 个')
    if (detail.failedFiles > 0) lines.push('⚠️ 文件清理失败: ' + detail.failedFiles + ' 个')
    if (detail.clearedSessions > 0) lines.push('清理会话引用: ' + detail.clearedSessions + ' 个')
    if (detail.clearedCourses > 0) lines.push('解除课程绑定: ' + detail.clearedCourses + ' 个')
    if (detail.clearedProjects > 0) lines.push('解除项目关联: ' + detail.clearedProjects + ' 个')
    if (detail.deletedPrompt) lines.push('删除关联指令: ' + detail.deletedPrompt)
    if (detail.residualWarnings) lines.push('⚠️ 残留警告: ' + detail.residualWarnings.join('; '))
    ElMessage.success(lines.join('；'))
    deleteDialogVisible.value = false
    deletingKb.value = null
    deletePreview.value = null
    doFetch()
  } catch (e: any) {
    if (!e?.toString?.()?.includes('cancel')) {
      ElMessage.error('删除失败: ' + (e?.response?.data?.message || e.message || '未知错误'))
    }
  }
  deleting.value = false
}

async function handleReorder() {
  try { await request.post('/knowledge-admin/reorder'); ElMessage.success('排序完成'); doFetch() }
  catch { ElMessage.error('排序失败') }
}

// ─── 指令绑定 ───

async function handleBindPrompt() {
  if (!detail.value || !selectedPromptId.value) return
  try {
    await request.put('/knowledge-admin/' + detail.value.id, { promptId: selectedPromptId.value })
    ElMessage.success('指令绑定成功')
    await openDetail(detail.value.id)
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '绑定失败') }
}

async function handleUnbindPrompt() {
  if (!detail.value) return
  try {
    await request.put('/knowledge-admin/' + detail.value.id, { promptId: null })
    ElMessage.success('指令已解绑')
    await openDetail(detail.value.id)
  } catch (e: any) { ElMessage.error(e?.response?.data?.message || '解绑失败') }
}

// ─── 文档操作 ───

async function deleteDoc(docId: number) {
  try {
    await ElMessageBox.confirm('确定删除此文档吗？', '提示', { type: 'warning' })
    await request.delete('/knowledge-admin/documents/' + docId)
    ElMessage.success('已删除'); openDetail(detail.value?.id)
  } catch {}
}

async function reparseDoc(row: any) {
  if (!row?.id || reparsingDocId.value !== null) return
  try {
    await ElMessageBox.confirm(
      `将重新提取“${row.fileName}”的正文、页码、目录和向量，是否继续？`,
      '重新解析教材',
      { type: 'warning', confirmButtonText: '开始解析', cancelButtonText: '取消' },
    )
    reparsingDocId.value = row.id
    const response: any = await request.post(`/knowledge-admin/documents/${row.id}/reparse`)
    const result = response?.data || response
    processingByDocument.value = { ...processingByDocument.value, [row.id]: result }
    ElMessage.success(result?.status === 'deduplicated' ? '已复用相同来源的已完成任务' : '已进入后台处理队列')
    void refreshProcessing()
    activeTab.value = 'docs'
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') {
      ElMessage.error(e?.response?.data?.message || e?.message || '重新解析失败')
    }
  } finally {
    reparsingDocId.value = null
  }
}



// ─── 预览（el-dialog 实现） ───

async function previewFile(row: any) {
  if (!row || !row.id) return
  previewTitle.value = row.fileName || '文档预览'
  previewText.value = ''
  previewStructuredTextbook.value = null
  previewStructuredContents.value = []
  rawText.value = ''
  previewLoading.value = true
  previewVisible.value = true
  previewFileInfo.value = null
  previewSearchKeyword.value = ''
  previewSearchMatches.value = 0
  previewWarning.value = ''
  try {
    const res = await request.get('/knowledge-admin/documents/' + row.id + '/content')
    const data = (res && (res.data || res)) || {}
    // ★ 区分 previewText（格式化预览）和 rawText（原始文本）
    previewText.value = data.previewText || data.plainText || data.message || '无内容'
    rawText.value = data.plainText || ''
    previewBlocks.value = data.blocks || []
    previewStructuredTextbook.value = data.structuredTextbook || null
    previewStructuredContents.value = data.contents || []
    if (data.fileInfo) previewFileInfo.value = data.fileInfo
    previewDataSource.value = data.source || '-'
    previewTotalChunks.value = data.totalChunks ?? data.totalRows ?? 0
    // Compute warning
    const fi = data.fileInfo
    if (fi && fi.chunkStatus === 3) {
      previewWarning.value = '该文档解析失败' + (fi.failureReason ? '（' + fi.failureReason + '）' : '')
    } else if (data.plainText && data.plainText.length < 100) {
      previewWarning.value = '解析内容过短，仅 ' + data.plainText.length + ' 字符，可能未正确提取正文'
    } else if (fi && fi.chunkStatus === 2 && !data.plainText) {
      previewWarning.value = '文档状态已完成但无可预览的文本内容'
    }
  } catch {
    previewText.value = '加载解析内容失败'
    rawText.value = ''
  }
  previewLoading.value = false
}

function triggerFileInput() { fileInputRef.value?.click() }

function onFileDrop(e: DragEvent) {
  isDragOver.value = false
  const file = e.dataTransfer?.files?.[0]
  if (!file) return
  // 模拟与 onFileSelected 相同逻辑
  const fakeEvent = { target: { files: [file] } } as any
  onFileSelected(fakeEvent)
}

async function onFileSelected(e: any) {
  const file = e.target?.files?.[0]
  if (!file) return
  // 大文件提醒
  if (file.size > 100 * 1024 * 1024) {
    ElMessage.warning('文件超过100MB，上传可能较慢，请耐心等待')
  }
  uploadPreviewFile.value = file
  uploadPreviewLoading.value = true
  uploadPreviewResult.value = null
  uploadPreviewToken.value = ''
  const fd = new FormData()
  fd.append('files', file)
  try {
    const res: any = await request.post('/knowledge-admin/' + detail.value!.id + '/documents/preview', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 600000,
    })
    const data = (res?.data || res) as any
    uploadPreviewToken.value = data.previewToken || ''
    uploadPreviewResult.value = data
    if (data.previewable && data.previewText) {
      previewStructuredTextbook.value = null
      previewStructuredContents.value = []
      previewTitle.value = data.fileName || file.name
      previewText.value = data.previewText
      previewBlocks.value = data.blocks || []
      previewVisible.value = true
      previewFileInfo.value = { id: 0, fileName: data.fileName, fileType: data.fileType, chunkStatus: 2, failureReason: null }
      previewDataSource.value = 'preview'
      previewTotalChunks.value = data.totalBlocks || 0
    } else {
      ElMessage.warning(data.message || '无法预览该文件')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '解析失败')
  }
  uploadPreviewLoading.value = false
}

async function confirmUpload() {
  if (!uploadPreviewToken.value) return
  uploadConfirmLoading.value = true
  try {
    const res: any = await request.post('/knowledge-admin/' + detail.value!.id + '/documents/confirm', {
      previewToken: uploadPreviewToken.value,
      fileName: uploadPreviewFile.value?.name || '',
    }, { timeout: 1_800_000 })
    const data = (res?.data || res) as any
    ElMessage.success('✅ ' + (data.message || '保存成功'))
    uploadPreviewFile.value = null
    uploadPreviewToken.value = ''
    uploadPreviewResult.value = null
    closePreview()
    openDetail(detail.value!.id)
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '保存失败')
  }
  uploadConfirmLoading.value = false
}

function closePreview() {
  if (structuredSourceVisible.value) {
    structuredSourceVisible.value = false
    closeOutlinePreview()
  }
  previewVisible.value = false
  previewText.value = ''
  rawText.value = ''
  previewBlocks.value = []
  previewStructuredTextbook.value = null
  previewStructuredContents.value = []
  previewSearchKeyword.value = ''
  previewSearchMatches.value = 0
  previewEditing.value = false
  previewEditText.value = ''
}

function startEdit() {
  if (isVersionedPreview.value) return
  // 编辑时使用全量原始文本（包含完整内容便于修改）
  previewEditText.value = rawText.value || previewText.value || ''
  previewEditing.value = true
}

function cancelEdit() {
  previewEditing.value = false
  previewEditText.value = ''
}

async function saveEdit() {
  if (isVersionedPreview.value) {
    ElMessage.warning('已发布教材不能直接编辑；请通过审核导入生成新版本')
    return
  }
  if (!previewEditText.value || !previewFileInfo.value) return
  previewSaving.value = true
  try {
    const res = await request.put('/knowledge-admin/documents/' + previewFileInfo.value.id + '/content', {
      text: previewEditText.value,
    })
    const data = (res && (res.data || res)) || {}
    ElMessage.success(data.message || '保存成功')
    previewEditing.value = false
    previewText.value = previewEditText.value
    previewEditText.value = ''
    // Refresh document list
    if (detail.value?.id) openDetail(detail.value.id)
  } catch (e) {
    ElMessage.error('保存失败')
  }
  previewSaving.value = false
}

/**
 * ★ 增强的标题检测 — 覆盖更多标题格式
 */



function blockTypeClass(para: any) {
  // Block type → CSS class mapping (using server classification)
  if (para.blockType) {
    const map: Record<string, string> = {
      'chapter': 'pv-block-chapter',
      'section': 'pv-block-section',
      'subsection': 'pv-block-subsection',
      'toc': 'pv-block-toc',
      'figure_caption': 'pv-block-figure',
      'exercise': 'pv-block-exercise',
      'appendix': 'pv-block-appendix',
      'reference': 'pv-block-reference',
      'body': 'pv-block-body',
    };
    const base = map[para.blockType] || 'pv-block-body';
    // 追加子类型 modifier
    if (para.subType) return base + ' pv-st-' + para.subType;
    return base;
  }
  return 'pv-block-body';
}

function highlightText(text: string, keyword: string) {
  if (!keyword || !text) return [{ text, highlight: false }]
  const parts: any[] = []
  let last = 0
  const lower = text.toLowerCase()
  const kw = keyword.toLowerCase()
  let idx = lower.indexOf(kw)
  while (idx >= 0) {
    if (idx > last) parts.push({ text: text.substring(last, idx), highlight: false })
    parts.push({ text: text.substring(idx, idx + kw.length), highlight: true })
    last = idx + kw.length
    idx = lower.indexOf(kw, last)
  }
  if (last < text.length) parts.push({ text: text.substring(last), highlight: false })
  return parts
}

function onPreviewSearch() {
  if (!previewSearchKeyword.value) { previewSearchMatches.value = 0; return }
  // 在当前激活的文本模式中搜索
  const sourceText = previewShowFormatted.value ? (previewText.value || '') : (rawText.value || '')
  if (!sourceText) { previewSearchMatches.value = 0; return }
  const kw = previewSearchKeyword.value.toLowerCase()
  const lower = sourceText.toLowerCase()
  let count = 0, idx = 0
  while ((idx = lower.indexOf(kw, idx)) >= 0) { count++; idx += kw.length }
  previewSearchMatches.value = count
}

async function copyPreviewText() {
  try {
    const textToCopy = previewShowFormatted.value ? (previewText.value || '') : (rawText.value || '')
    await navigator.clipboard.writeText(textToCopy)
    previewCopied.value = true
    setTimeout(() => { previewCopied.value = false }, 2000)
  } catch {}
}
</script>

<style scoped>
.teacher-page { padding: 20px; }
.search-bar { margin-bottom: 16px; }
.filter-container { display: flex; flex-direction: column; gap: 10px; }
.filter-row { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.filter-item { display: flex; align-items: center; gap: 8px; }
.filter-label { font-size: 13px; color: var(--color-text-secondary); white-space: nowrap; }
.status-btn-group { display: flex; gap: 4px; }
.status-btn { padding: 5px 16px; border: 1px solid var(--color-border); border-radius: var(--radius-md); font-size: 13px; cursor: pointer; background: #fff; color: var(--color-text-regular); }
.status-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
.status-btn.active { background: var(--color-primary); border-color: var(--color-primary); color: #fff; }
.action-bar { margin-bottom: 16px; }
.back-btn { background: none; border: 1px solid var(--color-border); padding: 6px 16px; border-radius: var(--radius-md); font-size: 13px; cursor: pointer; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.back-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }

/* KB meta grid */
.kb-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.meta-item label { display: block; font-size: 12px; color: var(--color-text-secondary); margin-bottom: 4px; }
.meta-item span { font-size: 14px; color: var(--color-text-primary); }

/* Textbook outline */
.outline-card { min-height: 360px; }
.outline-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; margin-bottom: 20px; }
.outline-header h3 { margin: 0 0 6px; font-size: 18px; color: var(--color-text-primary); }
.outline-header p { margin: 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.6; }
.outline-document-meta { padding: 16px 18px; border-radius: var(--radius-md); background: var(--color-primary-bg); margin-bottom: 18px; }
.outline-document-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-weight: 600; color: var(--color-text-primary); }
.outline-stats { display: flex; flex-wrap: wrap; gap: 24px; margin-top: 12px; font-size: 13px; color: var(--color-text-secondary); }
.outline-stats strong { color: var(--color-primary); font-size: 17px; margin-right: 4px; }
.structured-reading-button { margin-top: 14px; }
.outline-list { display: grid; gap: 12px; }
.textbook-reader-layout { display: grid; grid-template-columns: minmax(340px, .85fr) minmax(520px, 1.45fr); gap: 18px; align-items: start; }
.textbook-reader-layout .outline-list { max-height: 720px; overflow: auto; padding-right: 4px; }
.outline-chapter { border: 1px solid var(--color-border-light); border-radius: var(--radius-md); overflow: hidden; background: var(--color-bg-card); }
.outline-chapter-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 15px 18px; }
.outline-chapter-name { display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; min-width: 0; color: var(--color-text-primary); }
.outline-chapter-label { color: var(--color-primary); font-size: 13px; font-weight: 600; white-space: nowrap; }
.outline-chapter-name strong { font-size: 16px; }
.outline-sections { border-top: 1px solid var(--color-border-light); background: var(--color-bg-page); padding: 4px 18px 8px; }
.outline-section-row { display: grid; grid-template-columns: 54px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 42px; border-bottom: 1px solid var(--color-border-light); }
.outline-section-row:last-child { border-bottom: 0; }
.outline-section-number { color: var(--color-text-secondary); font-size: 12px; }
.outline-section-title { color: var(--color-text-regular); font-size: 14px; line-height: 1.5; }
.outline-page-button { appearance: none; border: 1px solid var(--color-primary); border-radius: var(--radius-md); background: transparent; color: var(--color-primary); padding: 6px 11px; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; }
.outline-page-button:hover { background: var(--color-primary-bg); }
.outline-page-button.active { background: var(--color-primary); color: #fff; }
.outline-page-button:active { transform: translateY(1px); }
.outline-page-button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.outline-page-button:disabled { cursor: wait; opacity: .55; }
.outline-page-button-small { border-color: transparent; padding-right: 0; }
.outline-empty { min-height: 220px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--color-text-secondary); text-align: center; padding: 28px; }
.outline-empty strong { color: var(--color-text-primary); font-size: 15px; }
.outline-empty span { font-size: 13px; line-height: 1.6; }
.reader-panel { min-height: 720px; overflow: hidden; border: 1px solid var(--color-border-light); border-radius: var(--radius-md); background: var(--color-bg-secondary); }
.reader-toolbar { min-height: 58px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 14px; border-bottom: 1px solid var(--color-border-light); background: var(--color-bg-card); }
.reader-toolbar > div { min-width: 0; display: grid; gap: 3px; }
.reader-toolbar strong { color: var(--color-text-primary); font-size: 14px; }
.reader-toolbar span { overflow: hidden; color: var(--color-text-secondary); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.reader-window-button { appearance: none; flex-shrink: 0; padding: 7px 11px; border: 1px solid var(--color-primary); border-radius: var(--radius-md); background: transparent; color: var(--color-primary); cursor: pointer; font-size: 12px; white-space: nowrap; }
.reader-window-button:hover { background: var(--color-primary-bg); }
.reader-window-button:active { transform: translateY(1px); }
.reader-window-button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.reader-frame { display: block; width: 100%; height: 660px; border: 0; background: #fff; }
.reader-image { display: block; width: 100%; height: auto; background: #fff; }
.reader-state { min-height: 660px; display: grid; place-items: center; padding: 24px; color: var(--color-text-secondary); font-size: 13px; text-align: center; }

@media (max-width: 767px) {
  .teacher-page { padding: 12px; }
  .kb-meta-grid { grid-template-columns: minmax(0, 1fr); }
  .meta-item span { overflow-wrap: anywhere; }
  .outline-header { flex-direction: column; gap: 12px; }
  .outline-header :deep(.el-select) { width: 100% !important; }
  .textbook-reader-layout { grid-template-columns: 1fr; }
  .textbook-reader-layout .outline-list { max-height: 460px; }
  .reader-panel { min-height: 70dvh; }
  .reader-frame, .reader-state { height: 64dvh; min-height: 520px; }
  .outline-chapter-heading { align-items: flex-start; padding: 14px; }
  .outline-sections { padding: 4px 14px 8px; }
  .outline-section-row { grid-template-columns: 42px minmax(0, 1fr); gap: 8px; padding: 7px 0; }
  .outline-section-row .outline-page-button { grid-column: 2; justify-self: start; padding-left: 0; }
}

/* Instruction */
.inst-section-title { font-size: 15px; font-weight: 600; color: var(--color-text-primary); margin-bottom: 16px; padding-bottom: 8px; border-bottom: 1px solid var(--color-border-light); }
.inst-readonly-card { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 8px; padding: 16px; margin-bottom: 12px; }
.inst-readonly-header { display: flex; align-items: center; margin-bottom: 8px; }
.inst-readonly-name { font-size: 15px; font-weight: 600; color: var(--color-text-primary); }
.inst-readonly-meta { font-size: 12px; color: var(--color-text-secondary); margin-bottom: 12px; }
.inst-readonly-label { font-size: 12px; color: var(--color-text-secondary); margin-bottom: 4px; }
.inst-readonly-content { font-size: 13px; color: var(--color-text-regular); line-height: 1.7; white-space: pre-wrap; background: var(--color-bg-card); border: 1px solid var(--color-border-light); border-radius: 4px; padding: 12px; max-height: 300px; overflow-y: auto; }
.bind-prompt-row { display: flex; align-items: center; gap: 8px; }
.empty-state { text-align: center; padding: 40px 20px; }
.empty-text { color: var(--color-text-secondary); font-size: 14px; margin-bottom: 12px; }

/* Doc stats */
.doc-stats { margin-bottom: 16px; }
.stats-row { display: flex; gap: 40px; padding: 4px 0; }
.stat-item { display: flex; flex-direction: column; gap: 4px; }
.stat-num { font-size: 20px; font-weight: 700; color: var(--color-primary); }
.stat-label { font-size: 12px; color: var(--color-text-secondary); }





/* Misc */
.no-val { color: var(--color-info); }
.fail-reason { font-size: 12px; color: var(--color-warning); }

/* ─── 预览弹窗：教材阅读器样式 V2 ─── */
.pv-dialog-custom .el-dialog__body { padding: 0; }
.pv-dialog-custom .el-dialog__header { padding: 0; }

/* 头部 */
.pv-header-wrap { padding: 16px 24px 6px; }
.pv-title-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.pv-title-icon { font-size: 18px; line-height: 1; }
.pv-title-text { font-size: 16px; font-weight: 600; color: var(--color-text-primary); line-height: 1.3; }
.pv-meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; color: var(--color-text-secondary); margin-bottom: 4px; }
.pv-meta-badge {
  display: inline-block; padding: 1px 8px; border-radius: 3px;
  font-size: 11px; font-weight: 500; line-height: 1.6;
}
.pv-meta-badge.file-type { background: var(--color-brand-blue-bg); color: var(--color-brand-blue); }
.pv-meta-badge.status-ok { background: var(--el-color-success-light-9); color: var(--color-success); }
.pv-meta-badge.status-err { background: #fef0f0; color: #f56c6c; }
.pv-meta-dot { color: var(--color-divider); }
.pv-meta-text { font-size: 12px; }
.pv-warning-bar { margin-top: 4px; margin-bottom: 4px; }

/* 工具条 */
.pv-toolbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 24px; border-bottom: 1px solid var(--color-border-light);
  flex-wrap: wrap; gap: 6px;
}
.pv-toolbar-left, .pv-toolbar-right { display: flex; align-items: center; gap: 6px; }
.pv-search-count { font-size: 12px; color: var(--color-text-secondary); white-space: nowrap; }

/* 内容容器：仿纸张 */
.pv-body-wrap {
  min-height: 300px; max-height: 72vh; overflow: auto;
  background: var(--color-bg-secondary);
  padding: 40px 0;
}

/* ─── 阅读器排版 V2 ─── */
.pv-reader {
  width: 100%; display: flex; justify-content: center;
}
.pv-reader-inner {
  width: 100%; max-width: 920px;
  background: var(--color-bg-card);
  padding: 48px 60px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06), 0 2px 16px rgba(0,0,0,0.05);
  border-radius: 2px;
  font-size: 15px; line-height: 1.95; color: var(--color-text-primary);
  text-align: justify;
  word-break: break-word;
}

/* ── 通用间距 ── */
.pv-block { margin-bottom: 10px; }

/* ── 章标题（24px，左侧深蓝粗线，大气） ── */
.pv-block-chapter {
  font-size: 22px; font-weight: 700; color: var(--color-text-primary);
  margin: 32px 0 16px 0;
  padding: 10px 0 10px 18px;
  border-left: 5px solid var(--color-primary);
  text-indent: 0;
  letter-spacing: 1px;
  line-height: 1.4;
}

/* ── 节标题（18px，底部分隔线） ── */
.pv-block-section {
  font-size: 18px; font-weight: 600; color: var(--color-text-primary);
  margin: 24px 0 12px 0;
  padding-bottom: 6px;
  border-bottom: 2px solid var(--color-border);
  text-indent: 0;
}

/* ── 三级标题（16px） ── */
.pv-block-subsection {
  font-size: 16px; font-weight: 600; color: #3a5a7a;
  margin: 18px 0 8px 0;
  text-indent: 0;
}

/* ── 正文段落（首行缩进2字，段距舒适） ── */
.pv-block-body {
  margin-bottom: 14px;
  text-indent: 2em;
  font-weight: 400;
}

/* ── 带编号的条目（1. (1) ①） ── */
.pv-block-body.pv-st-numbered {
  margin-bottom: 6px;
  text-indent: 0;
  padding-left: 2em;
}

/* ── 选项行（A. B. C. D.） ── */
.pv-block-body.pv-st-option {
  margin-bottom: 4px;
  text-indent: 0;
  padding-left: 3em;
  font-size: 14.5px;
  color: #2C4420;
}

/* ── 活动/思考题（浅黄底，左侧金线） ── */
.pv-block-body.pv-st-activity {
  background: #fffdf0;
  padding: 10px 16px;
  margin: 12px 0;
  border-left: 4px solid #FFD76E;
  border-radius: 3px;
  font-size: 14.5px;
  text-indent: 0;
  line-height: 1.85;
}

/* ── 图注（灰色，小字，左侧细线） ── */
.pv-block-body.pv-st-figure {
  color: #6B8460; font-size: 13.5px;
  margin-bottom: 8px; margin-top: 2px;
  padding: 3px 0 3px 14px;
  border-left: 2px solid var(--color-border);
  text-indent: 0;
  line-height: 1.65;
}

/* ── 目录行（等宽，青色） ── */
.pv-block-body.pv-st-toc {
  color: #4a7a7a; font-size: 14px;
  margin-bottom: 2px; text-indent: 0;
  font-family: 'Courier New', monospace;
}


/* ── 三级标题（16px，深青色） ── */
.pv-block-body.pv-st-thirdHeading {
  font-size: 16px; font-weight: 600; color: var(--color-primary);
  margin: 14px 0 6px 0; text-indent: 0;
}

/* ── 问题提示（蓝色左侧竖线） ── */
.pv-block-body.pv-st-problem {
  background: var(--color-brand-blue-bg);
  padding: 8px 14px; margin: 10px 0;
  border-left: 3px solid #1E9BE0;
  border-radius: 2px;
  font-size: 14.5px; font-weight: 500; text-indent: 0;
}

/* ── 例题（浅绿色底，左侧绿线） ── */
.pv-block-body.pv-st-example {
  background: var(--el-color-success-light-9);
  padding: 8px 14px; margin: 10px 0;
  border-left: 3px solid var(--color-success);
  border-radius: 2px;
  font-size: 14.5px; text-indent: 0;
}

/* ── 答案解析（浅灰底，左侧灰线） ── */
.pv-block-body.pv-st-answer {
  background: #f7fafc;
  padding: 8px 14px; margin: 10px 0;
  border-left: 3px solid #A3B894;
  border-radius: 2px;
  font-size: 14.5px; text-indent: 0;
}

/* ── 练习/习题（左侧金线，深棕色） ── */
.pv-block-exercise {
  color: #9A6200; font-size: 14.5px;
  margin-bottom: 10px; margin-top: 14px; text-indent: 0;
  border-left: 4px solid var(--color-warning); padding-left: 14px;
  background: var(--color-primary-bg);
  padding: 8px 14px;
  border-radius: 2px;
}

/* ── 附录 ── */
.pv-block-appendix {
  color: #6B8460; font-size: 14.5px;
  margin-bottom: 10px; margin-top: 14px; text-indent: 0;
  border-left: 3px solid #A3B894; padding-left: 14px;
}

/* ── 参考文献 ── */
.pv-block-reference {
  color: #6B8460; font-size: 13.5px;
  margin-bottom: 6px; text-indent: 0;
}

/* 原始文本模式 */
.pv-content-raw {
  width: 100%; max-width: 920px; margin: 0 auto;
  white-space: pre-wrap; font-size: 13px; line-height: 1.7;
  color: #333; font-family: 'Courier New', monospace;
  background: #FFF6E0;
  padding: 24px 32px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  border-radius: 2px;
}

/* 搜索高亮 */
.pv-highlight { background: #FFD76E; padding: 0 2px; border-radius: 2px; }

/* 空状态 */
.pv-empty { text-align: center; padding: 60px 20px; color: var(--color-text-secondary); }
.pv-loading-text { text-align: center; padding: 40px; color: var(--color-text-secondary); }

/* ─── 编辑模式 ─── */
.pv-edit-textarea { font-family: 'Courier New', monospace; font-size: 13px; line-height: 1.6; }
.pv-edit-textarea textarea { min-height: 60vh; padding: 16px; }
.pv-edit-hint { font-size: 12px; color: var(--color-warning); background: var(--color-primary-bg); padding: 2px 8px; border-radius: 4px; }/* ─── 编辑模式 ─── */
.pv-edit-textarea { font-family: 'Courier New', monospace; font-size: 13px; line-height: 1.6; }
.pv-edit-textarea textarea { min-height: 60vh; padding: 16px; }
.pv-edit-hint { font-size: 12px; color: var(--color-warning); background: var(--color-primary-bg); padding: 2px 8px; border-radius: 4px; }

@media (max-width: 767px) {
  :global(.pv-dialog-custom.el-dialog) { width: calc(100vw - 16px) !important; margin: 1vh 8px 0 !important; }
  .pv-header-wrap { padding: 14px 16px 4px; }
  .pv-title-text { min-width: 0; font-size: 15px; overflow-wrap: anywhere; }
  .pv-toolbar { align-items: flex-start; padding: 8px 16px; }
  .pv-toolbar-left, .pv-toolbar-right { flex-wrap: wrap; max-width: 100%; }
  .pv-toolbar-right :deep(.el-input) { max-width: 100%; }
  .pv-body-wrap { max-height: 70vh; padding: 16px 0; }
  .pv-reader-inner { padding: 24px 20px; font-size: 14px; line-height: 1.8; }
  .pv-content-raw { box-sizing: border-box; padding: 18px 20px; font-size: 12px; overflow-wrap: anywhere; }
  .pv-edit-hint { max-width: 100%; line-height: 1.5; }
}

/* ─── 拖拽上传区域 ─── */
.upload-zone { border: 2px dashed var(--color-border); border-radius: 8px; padding: 32px 16px; text-align: center; cursor: pointer; transition: all .2s; background: var(--color-bg); }
.upload-zone:hover { border-color: var(--color-primary); background: var(--color-primary-bg); }
.upload-zone-dragover { border-color: var(--color-primary); background: var(--color-primary-bg); transform: scale(1.01); }
.upload-zone-content { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.upload-icon { width: 48px; height: 48px; border: 2px solid var(--color-primary); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; color: var(--color-primary); font-weight: bold; background: var(--color-primary-bg); }
.upload-text { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.upload-hint { color: var(--color-text-secondary); font-size: 13px; }
.upload-formats { color: var(--color-info); font-size: 12px; }
.upload-selected { margin-top: 12px; padding: 8px 12px; background: var(--el-color-success-light-9); border-radius: 6px; font-size: 13px; color: var(--color-success); display: flex; align-items: center; }
.course-bootstrap-row { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
.course-bootstrap-row :deep(.el-alert) { flex: 1; }
.source-bundle-row { margin-top: 16px; }
.source-bundle-actions { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.grade9-reviewable-import .source-bundle-actions { flex-wrap: wrap; }
.grade9-reviewable-import .source-bundle-actions :deep(.el-button + .el-button) { margin-left: 0; }
.source-bundle-summary { color: var(--el-text-color-secondary); font-size: 13px; }
.source-bundle-table { width: 100%; margin-top: 12px; }
</style>
