import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectPhotoPracticeSegmentOverlapContradiction as hasContradiction } from '../src/student/photo-study/photo-practice-rotation'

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
