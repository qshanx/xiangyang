import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { grade7UpperMathCoursePlan } from '../scripts/bootstrap-grade7-upper-math-course'

test('grade 7 upper math catalogue retains the accepted chapter and lesson structure', () => {
  assert.deepEqual(grade7UpperMathCoursePlan.map(unit => unit.title), [
    '第一章 三角形', '第二章 轴对称', '第三章 勾股定理', '第四章 实数',
    '第五章 位置与坐标', '第六章 一次函数', '综合与实践', '总复习',
  ])
  assert.equal(grade7UpperMathCoursePlan.reduce((total, unit) => total + unit.lessons.length, 0), 24)
  assert.deepEqual(grade7UpperMathCoursePlan[0].lessons.map(item => item.title), ['认识三角形', '图形的全等', '探索三角形全等的条件', '利用三角形全等测距离'])
  assert.deepEqual(grade7UpperMathCoursePlan[5].lessons.map(item => item.title), ['函数', '认识一次函数', '一次函数的图象', '一次函数的应用'])
})
