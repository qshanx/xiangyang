export const liveIntervalStem = '已知 $m>0$，$xy>0$，当 $x+y=4$ 时，不等式 $\\dfrac{1}{x}+\\dfrac{m}{y}\\ge 1$ 恒成立，则 $m$ 的取值范围是 ______（用区间表示）。'
export const liveIntervalMistake = '你给出的 [1,+∞) 不正确。由 x+y=4、xy>0 可得 x>0、y>0；令 t=x/y>0，则 1/x+m/y=(t+m)(1+t)/(4t)，当 t→0+ 时它趋于 1/4，因此无论 m>0 取何值，都能使左边小于 1，故不存在满足条件的 m，取值范围应为空集。'

export const liveConditionStem = '设 $p$：$0\\le a\\le 2$；$q$：关于 $x$ 的不等式 $ax^2-2ax+2>0$ 对任意实数 $x$ 恒成立。则 $p$ 是 $q$ 的（　）条件。'
export const liveConditionOptions = [
  { label: 'A', content: '必要不充分' },
  { label: 'B', content: '充分不必要' },
  { label: 'C', content: '充分必要' },
  { label: 'D', content: '既不充分也不必要' },
]
export const liveConditionExplanation = '当 a=0 时，不等式为 2>0，对任意实数 x 恒成立。当 a≠0 时，需要 a>0 且判别式小于 0，解得 0<a<2。因此 q 等价于 0≤a<2。p 不能推出 q，例如 a=2；q 可以推出 p。因此 p 是 q 的必要不充分条件，选 A。'

export const englishPhotoChoices = [
  { stem: 'Last night my sister _____ a song for us, and everyone loved it.', words: ['sing', 'sang', 'singed', 'sung'], correct: 'B',
    explanation: 'Last night 表示过去，sing 的过去式是 sang。' },
  { stem: 'We _____ our teacher in the school library two hours ago.', words: ['see', 'seed', 'saw', 'seen'], correct: 'C',
    explanation: 'Two hours ago 表示过去，see 的过去式是 saw。' },
]
