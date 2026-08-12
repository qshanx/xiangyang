<template>
<div class="teacher-page">
  <PageHeader title="学科管理" description="管理学科分类和课程关联" />

    <el-card class="search-bar">
      <el-form :inline="true">
        <el-form-item label="关键词"><el-input v-model="search.keyword" placeholder="名称/编码" clearable @keyup.enter="fetchData" /></el-form-item>
        <el-form-item label="状态"><el-select v-model="search.status" clearable placeholder="全部" @change="fetchData"><el-option label="启用" value="active" /><el-option label="禁用" value="inactive" /></el-select></el-form-item>
        <el-form-item><el-button type="primary" @click="fetchData">查询</el-button></el-form-item>
      </el-form>
    </el-card>
    <div class="action-bar"><el-button type="primary" @click="openDialog()">+ 新增学科</el-button></div>
    <el-card>
      <el-table :data="list" v-loading="loading" border stripe style="width:100%">
        <el-table-column prop="id" label="ID" width="60" align="center" />
        <el-table-column prop="code" label="编码" width="100" />
        <el-table-column prop="name" label="名称" width="120" />
        <el-table-column prop="icon" label="图标" width="80" align="center" />
        <el-table-column prop="sortOrder" label="排序" width="70" align="center" />
        <el-table-column label="状态" width="90" align="center"><template #default="{ row }"><el-tag :type="row.isActive ? 'success' : 'danger'" size="small">{{ row.isActive ? '启用' : '禁用' }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column label="操作" width="170" align="center">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="openDialog(row)">编辑</el-button>
            <el-button type="danger" link size="small" @click="handleToggle(row)">{{ row.isActive ? '禁用' : '启用' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:page="p.page" v-model:page-size="p.pageSize" :total="p.total" layout="total,sizes,prev,pager,next" @change="fetchData" style="margin-top:16px" />
    </el-card>
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑学科' : '新增学科'" width="420px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="编码" prop="code"><el-input v-model="form.code" :disabled="isEdit" /></el-form-item>
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="图标"><el-input v-model="form.icon" placeholder="如 📐" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sortOrder" :min="0" /></el-form-item>
        <el-form-item label="状态" v-if="isEdit"><el-switch v-model="form.isActive" :active-value="1" :inactive-value="0" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialogVisible=false">取消</el-button><el-button type="primary" @click="handleSubmit">确认</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'

const list = ref<any[]>([]); const loading = ref(false); const dialogVisible = ref(false); const isEdit = ref(false); const formRef = ref<any>(null)
const p = reactive({ page: 1, pageSize: 10, total: 0 }); const search = reactive({ keyword: '', status: '' })
const form = reactive({ code: '', name: '', icon: '', sortOrder: 0, isActive: 1 })
const rules = { code: [{ required: true, message: '请输入编码' }], name: [{ required: true, message: '请输入名称' }] }

onMounted(() => fetchData())
async function fetchData() { loading.value = true; try { const res = await request.get('/subjects', { params: { ...p, ...search } }); list.value = res.data.list; p.total = res.data.total } finally { loading.value = false } }
function openDialog(row?: any) { isEdit.value = !!row; dialogVisible.value = true; if (row) Object.assign(form, { code: row.code, name: row.name, icon: row.icon, sortOrder: row.sortOrder, isActive: row.isActive }); else Object.assign(form, { code: '', name: '', icon: '', sortOrder: 0, isActive: 1 }) }
async function handleSubmit() { const valid = await formRef.value.validate().catch(() => false); if (!valid) return; const id = list.value.find((x: any) => x.code === form.code)?.id; isEdit.value ? (await request.put(`/subjects/${id}`, form), ElMessage.success('修改成功')) : (await request.post('/subjects', form), ElMessage.success('创建成功')); dialogVisible.value = false; fetchData() }
async function handleToggle(row: any) { if (row.isActive) { await request.delete(`/subjects/${row.id}`); ElMessage.success('已禁用') } else { await request.put(`/subjects/${row.id}`, { isActive: 1 }); ElMessage.success('已启用') } fetchData() }
</script>
<style scoped>
.manage-page { max-width: 1200px; }
.search-bar { margin-bottom: 16px; }
.action-bar { margin-bottom: 16px; }
</style>
