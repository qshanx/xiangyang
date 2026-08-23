import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { OutlineService } from '../src/outline/outline.service'

test('extracts a textbook hierarchy from fused TOC pages and maps entries to PDF pages', () => {
  const service = new OutlineService({} as any)
  const pages = [
    {
      pageNumber: 6,
      pageType: 'toc',
      content: '目录 第七章 二元一次方程组 1 认识二元一次方程组 ……………… 2 2 二元一次方程组的解法 ……………… 6 回顾与思考 ……………… 33 复习题 ……………… 34 第八章 证明 1 为什么要证明 ……………… 38',
    },
    {
      pageNumber: 7,
      pageType: 'toc',
      content: '综合与实践 生活中的“一次模型” ……………… 178 七巧板 ……………… 179 总复习题 ……………… 181',
    },
    { pageNumber: 8, pageType: 'body', content: '第七章 二元一次方程组 本章导语' },
    { pageNumber: 9, pageType: 'body', content: '1 认识二元一次方程组' },
    { pageNumber: 13, pageType: 'body', content: '2 二元一次方程组的解法' },
    { pageNumber: 40, pageType: 'body', content: '回顾与思考' },
    { pageNumber: 41, pageType: 'exercise', content: '复习题' },
    { pageNumber: 44, pageType: 'body', content: '第八章 证明 本章导语' },
    { pageNumber: 45, pageType: 'body', content: '1 为什么要证明' },
    { pageNumber: 185, pageType: 'body', content: '综合与实践 生活中的“一次模型”' },
    { pageNumber: 186, pageType: 'body', content: '七巧板' },
    { pageNumber: 188, pageType: 'exercise', content: '总复习题' },
    { pageNumber: 193, pageType: 'body', content: '本书末页' },
  ]

  const result = (service as any).extractOutlineFromPages(pages)

  assert.deepEqual(
    result.map((entry: any) => [entry.chapterLabel, entry.chapterTitle, entry.pageStart, entry.pageEnd]),
    [
      ['第七章', '二元一次方程组', 8, 43],
      ['第八章', '证明', 44, 184],
      ['综合与实践', '', 185, 187],
      ['总复习题', '', 188, 193],
    ],
  )
  assert.deepEqual(result[0].sections.map((section: any) => [section.sectionNo, section.sectionTitle, section.pageNumber]), [
    ['1', '认识二元一次方程组', 9],
    ['2', '二元一次方程组的解法', 13],
    ['回顾', '回顾与思考', 40],
    ['复习题', '复习题', 41],
  ])
  assert.deepEqual(result[2].sections.map((section: any) => [section.sectionTitle, section.pageNumber]), [
    ['生活中的“一次模型”', 185],
    ['七巧板', 186],
  ])
})

test('does not expose printed page numbers as PDF links when the offset cannot be verified', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 3,
      pageType: 'toc',
      content: '目录 第一章 数与式 1 代数式 ……………… 1 2 整式 ……………… 8',
    },
    { pageNumber: 4, pageType: 'body', content: '第一章 数与式' },
    { pageNumber: 20, pageType: 'body', content: '本章练习' },
  ])

  assert.equal(result.length, 1)
  assert.deepEqual(result[0].sections.map(section => section.pageNumber), [undefined, undefined])
})
