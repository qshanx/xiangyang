// The phone layout starts at 768px. Retain phone cases until testing resumes.
export const includeMobile = false
export const desktopWidth = width => Number.isInteger(width) && width > 768
export const desktopRows = rows => rows.filter(([width]) => desktopWidth(width))

// TAP names the parent but not its source file. Never infer ownership from
// the nearest log line: workers may report several widths before any tests.
const widthOwners = new Map([
  ['错题本切换订正状态后打开详情、关闭和刷新仍保留筛选', 'wrongbook-notebooks.browser.integration.spec.mjs'],
])

// A passing TAP count or a desktop flag alone says nothing about the viewport.
// Require an observation for every file, including reused single-file logs.
export function verifyDesktopViewports(log, files) {
  const selected = new Set(files.map(file => file.split('/').at(-1)))
  const remaining = new Set(selected)
  const observed = new Set()
  const required = new Set()
  let owner, pending
  for (const line of log.split('\n')) {
    const parent = line.match(/^# Subtest: (.+)$/)
    if (parent || /^(?:not )?ok \d+ - /.test(line)) {
      if (pending) throw Error('缺少宽度子用例结果：' + pending)
      owner = parent && widthOwners.get(parent[1].trim())
    }
    const child = line.match(/^\s*(# Subtest:|(?:not )?ok \d+ -) 宽度 (\d+)\b/)
    if (child) {
      const width = Number(child[2])
      if (!desktopWidth(width)) throw Error('混入非电脑端子用例')
      if (!owner || (selected.size && !selected.has(owner))) throw Error('宽度子用例不属于当前文件')
      const key = owner + '@' + width
      if (child[1] === '# Subtest:') {
        if (pending) throw Error('缺少宽度子用例结果：' + pending)
        pending = key
      } else {
        if (pending !== key) throw Error('宽度子用例标题与结果不符：' + key)
        required.add(key)
        pending = undefined
      }
    }
    if (!/^\s*(?:# )?XY_VIEWPORT\b/.test(line)) continue
    const record = line.match(/^\s*(?:# )?XY_VIEWPORT (.+)$/)
    if (!record) throw Error('视口记录缺失')
    const row = JSON.parse(record[1])
    if (row.target !== 'desktop' || row.actual !== 'desktop' || !desktopWidth(row.width)
      || row.isMobile !== false || row.hasTouch !== false || !row.file) throw Error('视口记录与电脑端范围不符')
    observed.add(row.file + '@' + row.width)
    remaining.delete(row.file)
  }
  if (pending) throw Error('缺少宽度子用例结果：' + pending)
  for (const key of required) {
    if (!observed.has(key)) throw Error('缺少子用例对应的实际视口记录：' + key)
  }
  if (remaining.size) throw Error('缺少电脑端实际视口记录：' + [...remaining].join(', '))
}
