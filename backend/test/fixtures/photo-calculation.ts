export const stickProblem = "两根小棒能和第三根围成三角形吗？\n小棒的长度分别是 3 厘米和 4 厘米。\n第三根小棒长 7 厘米，能围成三角形吗？请说明理由。\n（配图：三根小棒，分别标注 3 cm、4 cm、7 cm）\n再想一想　如果把第三根换成 6 厘米，结果会改变吗？"
export const stickSolution = '第一问，$3+4=7$，两短边之和等于最长边，不能围成三角形。\n\n第二问，换成 6 厘米后，$3+4=7>6$，所以可以围成三角形。另两组也有 $3+6=9>4$，$4+6=10>3$。'

export const stickImage = `<svg xmlns="http://www.w3.org/2000/svg" width="980" height="585">
  <rect width="100%" height="100%" fill="#fffefb"/>
  <g font-family="PingFang SC, sans-serif" fill="#1b3349">
    <text x="54" y="82" font-size="38" font-weight="bold">两根小棒能和第三根围成三角形吗？</text>
    <text x="54" y="153" font-size="30">小棒的长度分别是 3 厘米和 4 厘米。</text>
    <text x="54" y="201" font-size="30">第三根小棒长 7 厘米，能围成三角形吗？请说明理由。</text>
    <g stroke-linecap="round" stroke-width="14">
      <path stroke="#187a74" d="M110 280h262"/><path stroke="#cb772c" d="M110 341h350"/><path stroke="#5172ad" d="M110 402h612"/>
    </g>
    <g font-size="26"><text x="402" y="289">3 cm</text><text x="490" y="350">4 cm</text><text x="752" y="411">7 cm</text></g>
    <text x="54" y="509" font-size="30">再想一想　如果把第三根换成 6 厘米，结果会改变吗？</text>
  </g>
</svg>`
