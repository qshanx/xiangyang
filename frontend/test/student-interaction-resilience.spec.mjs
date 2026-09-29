import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('学生侧栏重复点击重置页面但不将实现参数留在地址栏', () => {
  const navigation = source('../src/composables/useNavigationReset.ts')
  const layout = source('../src/layout/StudentLayout.vue')

  assert.match(navigation, /navigationResetVersion\.value \+= 1/)
  assert.doesNotMatch(navigation, /NAV_RESET_PARAM|_navReset/)
  assert.match(layout, /<router-view :key="studentPageKey"/)
  assert.match(layout, /<a class="nav-item" :href="router.resolve\(item.path\).href"/)
  assert.match(layout, /navigateTo\(path\)/)
  assert.match(layout, /route\.query\.session !== undefined/)
  assert.match(layout, /await router\.push\(path\)\s*\n\s*navigateTo\(path\)/)
  assert.match(layout, /event\.metaKey \|\| event\.ctrlKey/)
  assert.match(layout, /route\.query\._navReset/)
})

test('首页主 CTA 必须进入当天计划，而不是绕开计划跳到旧课程列表', () => {
  const dashboard = source('../src/views/student/Dashboard.vue')

  const today = source('../src/components/TodayLearningSection.vue')
  assert.match(dashboard, /@start="startPlanItem"/)
  assert.ok(today.includes("$emit('start', plan.mainItem)"))
  assert.ok(today.includes("$emit('refresh')"))
  assert.doesNotMatch(dashboard, /class="hero"/)

})

test('窄桌面按内容区宽度收拢首页和练习页，关键入口不会被固定侧栏裁切', () => {
  const shell = source('../src/layout/AppMainLayout.vue')
  const dashboard = source('../src/views/student/Dashboard.vue')
  const today = source('../src/components/TodayLearningSection.vue')
  const practice = source('../src/views/student/Practice.vue')
  const theme = source('../src/assets/styles/student-meadow.scss')

  assert.match(shell, /container-type: inline-size/)
  assert.match(theme, /\.content-body \{\s*width: 100%;\s*max-width: none;/)
  assert.match(dashboard, /@container \(max-width: 980px\)/)
  assert.match(today, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(today, /@media \(max-width:760px\)/)
  assert.match(practice, /@container \(max-width: 900px\)/)
})

test('练习数据失败不得伪装成零记录，并给出可重试状态', () => {
  const practice = source('../src/views/student/Practice.vue')

  assert.match(practice, /v-else-if="loadFailed"/)
  assert.match(practice, /@click="loadData">重新加载/)
  assert.match(practice, /loadFailed\.value = true/)
  assert.match(practice, /recommendationLoadFailed\.value = true/)
})
