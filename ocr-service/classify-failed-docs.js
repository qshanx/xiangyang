/**
 * classify-failed-docs.js — 用 pdfjs 扫描所有失败文档，重新分类
 * 运行: cd ocr-service && node classify-failed-docs.js
 */
const fs = require('fs'); const path = require('path')
globalThis.ImageData = class { constructor(d,w,h){this.data=d;this.width=w;this.height=h} }
globalThis.DOMMatrix = class { a=1;b=0;c=0;d=1;e=0;f=0;translate(x,y){this.e=x;this.f=y;return this}scale(s){return this}rotate(a){return this}inverse(){return this}multiply(o){return this} }

const DOCS = [
  {id:186,name:'新人教版必修1教师用书.pdf',kb:32,size:39603504},{id:187,name:'新人教版必修2教师用书.pdf',kb:32,size:10366963},
  {id:188,name:'新人教选择性必修1教师用书.pdf',kb:32,size:42284849},{id:189,name:'新人教选择性必修2教师用书.pdf',kb:32,size:48208859},
  {id:190,name:'新人教选择性必修3教师用书.pdf',kb:32,size:51724465},{id:198,name:'新教参人教版选择性必修二《生物与环境》.pdf',kb:33,size:58559985},
  {id:199,name:'新教参人教版选择性必修三《生物技术与工程》.pdf',kb:33,size:52026291},{id:200,name:'新教参人教版选择性必修一《稳态与调节》.pdf',kb:33,size:54067866},
  {id:201,name:'新教参人教版必修二《遗传与进化》.pdf',kb:33,size:70693855},{id:202,name:'新教参人教版必修一《分子与细胞》.pdf',kb:33,size:40525615},
  {id:212,name:'数学（A版）必修第一册教师用书.pdf',kb:34,size:32016350},{id:216,name:'数学（A版）必修第二册教师用书（完整版）.pdf',kb:34,size:194104645},
  {id:217,name:'数学（A版）必修第二册教师用书.pdf',kb:34,size:22351743},{id:218,name:'数学（B版）必修第四册教师用书.pdf',kb:34,size:113998890},
  {id:219,name:'数学（B版）必修第一册教师用书.pdf',kb:34,size:93817243},{id:220,name:'新人教B版数学选择性必修第二册教师用书.pdf',kb:34,size:200503060},
  {id:221,name:'新人教B版数学选择性必修第三册教师用书.pdf',kb:34,size:161006977},{id:223,name:'数学（B版）必修第二册教师用书.pdf',kb:34,size:137303564},
  {id:224,name:'数学（B版）必修第三册教师用书.pdf',kb:34,size:96646945},{id:225,name:'test_file_1.pdf',kb:34,size:10485760},{id:232,name:'upload_test.pdf',kb:34,size:1048576},
  {id:233,name:'人教版物理选择性必修第三册教师用书.pdf',kb:35,size:158782138},{id:234,name:'人教版物理选择性必修二教师用书.pdf',kb:35,size:128514167},
  {id:235,name:'人教新版物理选择性必修第一册教师用书.pdf',kb:35,size:112687288},{id:236,name:'必修1.pdf',kb:35,size:156798498},{id:237,name:'必修2.pdf',kb:35,size:177684678},
  {id:238,name:'必修3.pdf',kb:35,size:149024280},{id:239,name:'物理（上海卷）.pdf',kb:35,size:1196254},{id:240,name:'物理（上海卷）答案.pdf',kb:35,size:328950},
  {id:259,name:'英语(选择性必修1)教师用书.pdf',kb:36,size:144326091},{id:260,name:'英语(选择性必修2)教师用书.pdf',kb:36,size:158832225},
  {id:261,name:'英语(选择性必修3)教师用书.pdf',kb:36,size:125964146},{id:262,name:'英语(选择性必修4)教师用书.pdf',kb:36,size:637561908},
  {id:263,name:'英语必修第二册教师用书.pdf',kb:36,size:129476855},{id:264,name:'英语必修第三册教师用书.pdf',kb:36,size:155970281},
  {id:324,name:'高中语文选择性必修下册.pdf',kb:37,size:126584885},{id:325,name:'高中语文选择性必修中册.pdf',kb:37,size:156887311},
  {id:326,name:'高中语文必修上册.pdf',kb:37,size:195555328},{id:327,name:'高中语文必修下册(OCR).pdf',kb:37,size:211943174},
  {id:328,name:'高中语文必修下册.pdf',kb:37,size:210944975},{id:329,name:'高中语文选择性必修上册.pdf',kb:37,size:128902838},
]

// Resolve file paths
function findFile(doc) {
  const uploadDir = path.join(__dirname, '..', 'backend', 'uploads')
  // Search by ID pattern (DB stores timestamp-random filenames)
  const files = fs.readdirSync(uploadDir)
  for (const f of files) {
    // Each doc's file was stored as Date.now()-random.ext in DB
    // We need to check the DB for the actual mapping
  }
  // Fallback: try direct paths
  for (const p of [path.join(uploadDir, doc.name), path.join(uploadDir, doc.name.replace(/[/\\]/g,'_'))]) {
    if (fs.existsSync(p)) return p
  }
  return null
}

async function main() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // Get actual file paths from DB
  const { PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  const dbDocs = await prisma.knowledgeDocument.findMany({
    where: { id: { in: DOCS.map(d => d.id) } },
    select: { id: true, filePath: true }
  })
  await prisma.$disconnect()
  const pathMap = new Map(dbDocs.map(d => [d.id, d.filePath]))

  const results = []
  for (const doc of DOCS) {
    const sizeMB = (doc.size/1024/1024).toFixed(1)
    process.stdout.write(`[${doc.id}] ${doc.name.substring(0,45)}... `)

    const fp = pathMap.get(doc.id)
    if (!fp || !fs.existsSync(fp)) { console.log(`❌ 文件丢失`); results.push({...doc,sizeMB,category:'D',label:'文件丢失',pages:0,tp:0,ep:0,tc:0,avg:0}); continue }

    try {
      const buf = fs.readFileSync(fp)
      const pdf = await pdfjs.getDocument({ data: buf.buffer }).promise
      let tc=0, tp=0, ep=0
      for (let i=1; i<=pdf.numPages; i++) {
        const p = await pdf.getPage(i); const txt = (await p.getTextContent()).items.map(x=>x.str).join(' ').trim()
        tc += txt.length; txt.length > 50 ? tp++ : ep++
      }
      pdf.destroy()
      const avg = pdf.numPages>0 ? Math.round(tc/pdf.numPages) : 0
      let cat, label, plan
      if (tc > pdf.numPages*100 && tp > pdf.numPages*0.5) { cat='A'; label='pdfjs可提取全文'; plan='✅ 即时可行: OCR text-extraction' }
      else if (tc > pdf.numPages*10 && tp > pdf.numPages*0.1) { cat='B'; label='含部分文本'; plan='⚠️ 需混合模式' }
      else { cat='C'; label='纯扫描件'; plan='❌ 需Linux部署' }
      if (/test_file|upload_test/.test(doc.name)) { cat='D'; label='无效文件'; plan='❌ 可删除' }
      console.log(`${cat}类 | ${pdf.numPages}p | tp=${tp} | ep=${ep} | tc=${tc} | avg=${avg}c/p`)
      results.push({id:doc.id,name:doc.name,kb:doc.kb,sizeMB,cat,label,pages:pdf.numPages,tp,ep,tc,avg,plan})
    } catch(e) {
      console.log(`❌ pdfjs异常: ${e.message.substring(0,60)}`)
      results.push({id:doc.id,name:doc.name,kb:doc.kb,sizeMB,cat:'D',label:'PDF损坏',pages:0,tp:0,ep:0,tc:0,avg:0,plan:'❌ 需替换'})
    }
  }

  console.log('\n' + '═'.repeat(60))
  console.log('分类汇总')
  console.log('═'.repeat(60))
  for (const cat of ['A','B','C','D']) {
    const g = results.filter(r => r.cat === cat)
    if (g.length === 0) continue
    console.log(`\n${cat}类 (${g.length}个):`)
    for (const r of g) console.log(`  [${r.id}] ${r.name.substring(0,50)} | ${r.sizeMB}MB | ${r.pages}p | ${r.tp}p有文本 | ${r.tc}c`)
  }

  const rptPath = path.join(__dirname, '..', 'backend', 'reports', 'failed-docs-classification.json')
  fs.writeFileSync(rptPath, JSON.stringify({ts:new Date().toISOString(), items:results}, null, 2))
  console.log(`\n报告: ${rptPath}`)
}
main().catch(e => console.error('异常:', e.message))
