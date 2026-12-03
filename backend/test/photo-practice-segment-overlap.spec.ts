import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectPhotoPracticeSegmentOverlapContradiction as hasContradiction, solvePhotoPracticeRotation } from '../src/student/photo-study/photo-practice-rotation'

const stem = '在 △ABC 中，AB = 6 cm，AC = 4 cm，∠BAC = 80°。将 △ABC 绕点 A 逆时针旋转，使 AB 与 AC 重合，点 B 的对应点为 B′，点 C 的对应点为 C′。下列结论正确的是（　）。'

test('#1344 拦明确要求旋转后完全重合的两条不等长线段', () => {
  assert.equal(hasContradiction(stem), true)
  assert.equal(hasContradiction(String.raw`已知 $\overline{BA}=0.06\,\mathrm{m}$，$CA=40\,\text{mm}$。将 △ABC 绕点 A 旋转后，线段 AB 与线段 AC 完全重合。`), true)
})

test('#1344 等长、方向重合、可行性问题和不确定的长度保留原路径', () => {
  const overlap = '使 AB 与 AC 重合'
  for (const validOrUnderspecified of [
    stem.replace('AC = 4 cm', 'AC = 60 mm'),
    stem.replace('AB = 6 cm，AC = 4 cm', 'AB = 1.005 cm，AC = 10.05 mm'),
    stem.replace(overlap, '使射线 AB 与射线 AC 重合'),
    stem.replace(overlap, '使 AB 所在直线与 AC 所在直线重合'),
    stem.replace(overlap, '使 AB 与 AC 部分重合'),
    stem.replace(overlap, '使 AB 与 AC 不重合'),
    stem.replace('将 △ABC', '能否将 △ABC'),
    stem.replace(/，点 B.*$/, '，这种操作是否可行？'),
    stem.replace('AC = 4 cm，', ''),
    stem.replace('AC = 4 cm', 'AC = 4'),
    stem.replace('AC = 4 cm', 'AC = 4 cm，AC = 6 cm'),
  ]) {
    assert.equal(hasContradiction(validOrUnderspecified), false, validOrUnderspecified)
  }
})

const invariantStem = '把△ABC绕点A按逆时针方向旋转得到△AB′C′。已知∠BAC=40°，AB=5cm，AC=3cm，则下列结论正确的是（ ）'
const invariantOptions = [
  { label: 'A', content: '旋转角为140°' },
  { label: 'B', content: 'AB′=5cm' },
  { label: 'C', content: 'AC′=5cm' },
  { label: 'D', content: '∠B′AC′=140°' },
]

test('#1344 不确定的旋转角不影响唯一成立的对应边', () => {
  assert.equal(solvePhotoPracticeRotation(invariantStem, invariantOptions)?.label, 'B')
  const latexStem = String.raw`将 $\triangle PQR$ 绕点 $P$ 顺时针旋转后得到 $\triangle P^{\prime}Q^{\prime}R^{\prime}$。已知 $PR=3\,\text{cm}$，$QP=1.005\,\mathrm{cm}$，$\angle RPQ=40^\circ$，则下列结论一定正确的是（　）。`
  assert.equal(solvePhotoPracticeRotation(latexStem, [
    { label: 'A', content: String.raw`旋转角为 $140^\circ$` },
    { label: 'B', content: String.raw`$\overline{Q^{\prime}P^{\prime}}=10.05\,\mathrm{mm}$` },
    { label: 'C', content: String.raw`$P^{\prime}R^{\prime}=5\,\text{cm}$` },
    { label: 'D', content: String.raw`$\angle R^{\prime}P^{\prime}Q^{\prime}=140^\circ$` },
  ])?.label, 'B')
})

test('#1344 题干缺项、退化、额外条件及不能证明唯一选项时不直接判分', () => {
  for (const otherStem of [
    invariantStem.replace('∠BAC=40°，', ''),
    invariantStem.replace('∠BAC=40°', '∠BAC=180°'),
    invariantStem.replace('AC=3cm', 'AB=3cm'),
    invariantStem.replace('AB=5cm', 'AB=0cm'),
    invariantStem.replace('旋转得到', '旋转140°后得到'),
    invariantStem.replace('AB′C′', 'AC′B′'),
    '如图，' + invariantStem,
  ]) {
    assert.equal(solvePhotoPracticeRotation(otherStem, invariantOptions), undefined, otherStem)
  }
  for (const otherOption of ['∠B′AC′=40°', 'CB′=5cm', '旋转角为140°且 AB′=5cm']) {
    assert.equal(solvePhotoPracticeRotation(invariantStem, [
      ...invariantOptions.slice(0, 3), { label: 'D', content: otherOption },
    ]), undefined, otherOption)
  }
  assert.equal(solvePhotoPracticeRotation(invariantStem, invariantOptions.filter(({ label }) => label !== 'B')), undefined)
})
