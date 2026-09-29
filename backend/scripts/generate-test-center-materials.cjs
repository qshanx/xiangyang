const fs = require('node:fs/promises')
const sharp = require('sharp')
const { PDFDocument } = require('pdf-lib')
const root = process.argv[2]
if (!root) throw new Error('Pass an output directory for synthetic fixtures')
const cases = {
  'english': ['English Test — Grade 6', 'Each question: 5 points', '1. Choose the correct answer: She ___ to school every day.', 'A. go     B. goes     C. going', '2. Fill in the blank: The plural of "child" is ___.', '3. True or false: "He are a teacher." is grammatically correct.', '4. Write one sentence about your favourite animal.'],
  'english-answers': ['English Test — Answer Key', '1. B', '2. children', '3. False', '4. Example: My favourite animal is a cat.', 'Accept any complete and grammatically correct animal sentence.'],
  'chinese': ['四年级语文阅读测试', '阅读短文，完成下面两题。每题 5 分。', '早晨，小林走到校门口，发现地上有一本书。', '他没有把书带走，而是交给门卫，等失主来认领。', '不久，小红赶来了。她向小林道谢，两人一起走进教室。', '1. 小林在哪里发现了书？', 'A. 教室里    B. 校门口    C. 图书馆', '2. 小林捡到书后怎么做的？请用一句话回答。'],
  'chinese-answers': ['四年级语文阅读测试参考答案', '1. B', '2. 他把书交给门卫，等待失主认领。'],
  'math-page1': ['七年级数学测试（第 1 页，共 2 页）', '每题 5 分', '1. 解方程：2x + 6 = 18。', '2. 选择所有正确的等式（多选）。', 'A. 2 + 3 = 5     B. 3 × 4 = 7     C. 12 ÷ 3 = 4'],
  'math-page2': ['七年级数学测试（第 2 页，共 2 页）', '每题 5 分', '3. 三角形 ABC 中，∠A = 60°，∠B = 80°。求 ∠C。', '4. 判断：负数都小于零。（对 / 错）'],
  'math-answers': ['七年级数学测试参考答案', '1. x = 6', '2. A,C', '3. 40°。三角形内角和为 180°，180° - 60° - 80° = 40°。', '4. 对'],
}
async function main() {
  await fs.mkdir(root, { recursive: true })
  for (const [name, lines] of Object.entries(cases)) {
    const text = lines.map((line, i) => `<text x="65" y="${100+i*95}" font-size="${i ? 29 : 36}">${line.replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`).join('')
    const geometry = name === 'math-page2' ? '<path d="M350 550 L210 800 L540 800 Z" fill="none" stroke="black" stroke-width="3"/><g font-size="28"><text x="340" y="530">A</text><text x="180" y="825">B</text><text x="550" y="825">C</text></g>' : ''
    await sharp(Buffer.from(`<svg width="1200" height="1400" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="1400" fill="white"/><g font-family="PingFang SC, sans-serif" fill="#111">${text}${geometry}</g></svg>`)).png().toFile(`${root}/${name}.png`)
  }
  const pdf = await PDFDocument.create()
  for (const name of ['math-page1','math-page2']) {
    const img = await pdf.embedPng(await fs.readFile(`${root}/${name}.png`))
    pdf.addPage([600,700]).drawImage(img, { x:0, y:0, width:600, height:700 })
  }
  await fs.writeFile(`${root}/math-two-pages.pdf`, await pdf.save())
  await sharp(`${root}/english.png`).jpeg({ quality: 80 }).toFile(`${root}/english.jpg`)
  console.log(root)
}
main().catch(error => {console.error(error);process.exitCode=1})
