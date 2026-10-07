/** Compile original-page editorial policies; no OCR rerun and no database/student publication. */
const fs = require('node:fs'), path = require('node:path'), sharp = require('sharp');
const { hash } = require('./lib/build-textbook-structure');
const root = path.join(__dirname, 'policies/grade7-math-wholebook');
const questionTypes=require('./policies/grade7-math-wholebook/question-type-mapping.json');
const corePolicy = require('./policies/grade7-math-wholebook/knowledge-point-core-blocks.json');
function textParts(text, key) { const matches = [...text.matchAll(/[（(](\d+)[）)]/g)]; if (!matches.length)
    return []; return matches.map((m, i) => ({ key: `${key}:part:${m[1]}`, label: m[1], text: text.slice(m.index + m[0].length, matches[i + 1]?.index ?? text.length).trim() })); }
const files = ['chapters1-2-source.json', 'chapter3-source.json', 'chapter4-source.json', 'chapter5-source.json', 'chapter6-head-source.json', 'chapter6-tail-source.json', 'book-end-source.json'];
function flattenParts(parts, key, parentKey) { const out = []; for (const [i, value] of (parts || []).entries()) {
    const item = typeof value === 'string' ? { text: value, label: String(i + 1) } : value;
    const label = String(item.label || item.number || i + 1);
    const partKey = `${parentKey || key + ':part'}:${label}`;
    out.push({ key: partKey, label, text: item.text, ...(parentKey ? { parentKey } : {}) });
    out.push(...flattenParts(item.parts || item.children, key, partKey));
} return out; }
function markdownTable(table) { return '\n\n| ' + table.headers.join(' | ') + ' |\n| ' + table.headers.map(() => '---').join(' | ') + ' |\n' + table.rows.map(row => '| ' + row.join(' | ') + ' |').join('\n'); }
function triangleTeachingThemes(section) {
    const pointKeys = section.knowledgePoints.map(point => point.key);
    const expectedKeys = [
        '1-1:kp:triangle-definition-elements',
        '1-1:kp:triangle-notation-opposite-sides',
        '1-1:kp:triangle-interior-angle-sum',
        '1-1:kp:triangle-angle-classification',
        '1-1:kp:right-triangle-legs-hypotenuse',
        '1-1:kp:right-triangle-complementary-acute-angles',
        '1-1:kp:isosceles-triangle-definition',
        '1-1:kp:equilateral-triangle-definition',
        '1-1:kp:isosceles-right-triangle-definition',
        '1-1:kp:triangle-side-inequalities',
        '1-1:kp:triangle-median-definition',
        '1-1:kp:triangle-altitude-definition',
        '1-1:kp:triangle-angle-bisector-definition',
        '1-1:kp:triangle-medians-centroid',
        '1-1:kp:triangle-angle-bisectors-concurrency',
        '1-1:kp:triangle-altitude-lines-concurrency',
        '1-1:kp:triangle-median-equal-areas',
        '1-1:kp:triangle-area-base-height',
    ];
    if (section.questions.length !== 34 || pointKeys.length !== expectedKeys.length || pointKeys.some((key, index) => key !== expectedKeys[index]))
        throw Error('TRIANGLE_TEACHING_THEME_SOURCE_MISMATCH');
    return [
        { key: '1-1:theme:basic-concepts', order: 1, name: '三角形的基本概念', knowledgePointKeys: pointKeys.slice(0, 2), state: 'pending_human_review' },
        { key: '1-1:theme:angles-classification-right-triangles', order: 2, name: '角、分类与直角三角形', knowledgePointKeys: pointKeys.slice(2, 6), state: 'pending_human_review' },
        { key: '1-1:theme:side-classification-inequalities', order: 3, name: '按边分类与三边关系', knowledgePointKeys: pointKeys.slice(6, 10), state: 'pending_human_review' },
        { key: '1-1:theme:important-lines-concurrency', order: 4, name: '三角形的重要线及其关系', knowledgePointKeys: pointKeys.slice(10, 17), state: 'pending_human_review' },
        { key: '1-1:theme:area', order: 5, name: '底、高与面积', knowledgePointKeys: pointKeys.slice(17), state: 'pending_human_review' },
    ];
}
async function main() {
    const [baseFile, manifestFile, outputFile, figureDir, renderedPageRoot] = process.argv.slice(2);
    if (!figureDir)
        throw Error('usage: compile-grade7-math-wholebook.js semantic-base manifest output figureDir');
    const originalPagePath=(pageNumber)=>renderedPageRoot?path.join(renderedPageRoot,`page-${String(pageNumber).padStart(3,'0')}.png`):pageNumber<23?`/private/tmp/math-semantic-high-${String(pageNumber).padStart(3,'0')}.png`:pageNumber<81?`/private/tmp/math-wholebook-parent/source-${String(pageNumber).padStart(3,'0')}.png`:`/private/tmp/math-book-original/page-${String(pageNumber).padStart(3,'0')}.png`;
    const artifact = JSON.parse(fs.readFileSync(baseFile));
    const manifestBytes = fs.readFileSync(manifestFile), manifest = JSON.parse(manifestBytes);
    if (hash(manifestBytes) !== artifact.manifestHash || manifest.source.sha256 !== artifact.pdfHash)
        throw Error('SOURCE_IDENTITY_MISMATCH');
    const policies = files.map(file => JSON.parse(fs.readFileSync(path.join(root, file))));
    if (policies.some(p => p.pdfHash !== artifact.pdfHash || p.humanApproval !== false))
        throw Error('POLICY_SOURCE_IDENTITY_MISMATCH');
    const items = [], regions = [];
    for (const policy of policies)
        for (const page of policy.pages) {
            for (const item of page.items)
                items.push({ ...item, sectionCode: item.sectionCode || page.sectionCode, pageNumber: page.physicalPage });
            for (const figure of page.figures)
                regions.push({ ...figure, sectionCode: figure.belongsToSectionCode || page.sectionCode, pageNumber: page.physicalPage });
        }
    const index = new Map(artifact.sections.map(s => [s.sectionCode, s]));
    const originalPoints = new Map(artifact.sections.flatMap(s => s.knowledgePoints).map(p => [p.key, p]));
    originalPoints.set('4-4:kp:real-number-line', { key: '4-4:kp:real-number-line', name: '实数与数轴上的点一一对应', state: 'pending', aiExplanation: { label: 'AI整理', state: 'pending_human_review', goal: '能将实数与数轴上的点对应，并用点的位置比较实数。', text: '每一个实数都能用数轴上的一个点表示，数轴上的每一个点也都表示一个实数。比较两个实数时，可以看对应点的位置：右边的点表示的数比左边的数大。平方根得到的无理数也能在数轴上表示，不能因为小数无限不循环就认为它没有对应位置。' } });
    originalPoints.get('5-1:kp:ordered-location').name = '用两个数据确定平面内位置';
    const triangle = index.get('1-1'), areaSolution = triangle.blocks.find(b => b.key === '1-1:block:solution-4');
    triangle.knowledgePoints.push({ key: '1-1:kp:triangle-area-base-height', name: '三角形底、高与面积计算', definition: areaSolution.text, blockKeys: ['1-1:block:example-4', areaSolution.key, '1-1:block:exercise-5-4'], figureKeys: triangle.blocks.filter(b => ['1-1:block:example-4', '1-1:block:exercise-5-4'].includes(b.key)).flatMap(b => b.figureKeys), sourceReview: 'source_checked', state: 'pending', aiExplanation: { label: 'AI整理', state: 'pending_human_review', goal: '选择对应的底和高计算三角形面积，借助方格或分割比较面积。', text: '原书例4运用三角形面积公式：面积等于底乘以对应高的一半。底所在的直线必须与所选高垂直；高可以落在底边的延长线上。在方格图中，可按格点确定底和高，或分割成可计算的三角形。这是依据原例题整理的计算方法，不把它冒称为本节新定理。' } });
    triangle.questions.find(q => q.key === '1-1:question:exercise-5-4').knowledgePointKeys = ['1-1:kp:triangle-area-base-height'];
    const blockFor = new Map(), figureFor = new Map(), receipts = [], unresolved = [];
    fs.mkdirSync(figureDir, { recursive: true });
    for (const section of artifact.sections) {
        if (['1-1', '1-4'].includes(section.sectionCode))
            continue;
        section.blocks = [];
        section.figures = [];
        section.questions = [];
        section.knowledgePoints = [];
        section.exampleSolutions = [];
        section.issues = ['原文、数学式及图表按原PDF逐页校正；source_checked表示AI已对照原页，不等于人工批准。', '知识点、讲解和逐题关联均为AI整理候选，待人工确认；本批次无正式题库/学生发布。'];
        section.reviewReferences = [];
    }
    for (const item of items) {
        const section = index.get(item.sectionCode);
        if (!section)
            throw Error(`SECTION_ABSENT:${item.sectionCode}`);
        const key = `${item.sectionCode}:block:p${item.pageNumber}:${item.slug}`;
        if (blockFor.has(key))
            throw Error(`DUPLICATE_BLOCK:${key}`);
        const table = item.table ? { headers: item.table.headers || item.table.columns, rows: item.table.rows } : undefined;
        const block = { key, pageNumber: item.pageNumber, sourcePages: item.sourcePages || [item.pageNumber], role: ['definition', 'reading'].includes(item.role) ? 'explanation' : item.role, sourceRole: item.role, column: item.column, text: item.text + (table && !item.text.includes('| ' + table.headers.join(' | ') + ' |') ? markdownTable(table) : ''), sourceText: (manifest.pages.find(p => p.pageNumber === item.pageNumber) || {}).text || '', figureKeys: [], state: 'source_checked', ...(table ? { table } : {}), ...(item.sourceEditorialIssues ? { sourceEditorialIssues: item.sourceEditorialIssues } : {}) };
        if (item.numberedItemsRole === 'procedure_steps')
            block.procedureSteps = item.procedureSteps || item.text.split('\n').filter(line => /^（\d+）|^\d+[.．]/.test(line));
        section.blocks.push(block);
        blockFor.set(key, { item, block, section });
    }
    for (const region of regions) {
        const section = index.get(region.sectionCode);
        const figId = `${region.sectionCode}:${region.slug}`;
        if (figureFor.has(figId))
            throw Error(`DUPLICATE_FIGURE:${figId}`);
        const imageFile = originalPagePath(region.pageNumber);
        const meta = await sharp(imageFile).metadata();
        const [l, t, r, b] = region.normalizedLTRB;
        const left = Math.floor(l * meta.width), top = Math.floor(t * meta.height), width = Math.ceil(r * meta.width) - left, height = Math.ceil(b * meta.height) - top;
        const bytes = await sharp(imageFile).extract({ left, top, width, height }).png().toBuffer();
        const key = `${region.sectionCode}:figure:p${region.pageNumber}:${region.slug}`;
        const file = path.join(figureDir, key.replaceAll(':', '-') + '.png');
        fs.writeFileSync(file, bytes);
        const figure = { key, pageNumber: region.pageNumber, caption: region.caption, labels: region.labels || [], region: [left, top, width, height], imageData: `data:image/png;base64,${bytes.toString('base64')}`, kind: 'crop', state: 'source_checked' };
        section.figures.push(figure);
        figureFor.set(figId, figure);
        receipts.push({ key, file, sha256: hash(bytes), normalizedLTRB: region.normalizedLTRB, pageNumber: region.pageNumber });
    }
    for (const { item, block, section } of blockFor.values()) {
        block.figureKeys = (item.figures || []).map(slug => { const figure = figureFor.get(`${item.sectionCode}:${slug}`); if (!figure)
            throw Error(`FIGURE_ABSENT:${item.sectionCode}/${slug}`); return figure.key; });
        if (item.solutionFor) {
            const example = section.blocks.filter(b => b.role === 'example' || blockFor.get(b.key)?.item.question?.kind === 'worked_activity').filter(b => blockFor.get(b.key)?.item.slug === item.solutionFor && b.pageNumber <= block.pageNumber).at(-1);
            if (!example)
                throw Error(`SOLUTION_ORPHAN:${block.key}`);
            section.exampleSolutions.push({ exampleBlockKey: example.key, solutionBlockKey: block.key, state: 'source_checked' });
        }
        if (item.question) {
            const q = item.question, key = `${item.sectionCode}:question:p${item.pageNumber}:${item.slug}`;
            const originalSolutionText = q.originalSolutionText;
            section.questions.push({ key, originalNumber: String(q.originalNumber), column: block.column, blockKeys: [block.key], stem: block.text, kind: q.kind || 'exercise', type: q.type || 'unclassified', parts: flattenParts(q.parts, key), ...(q.options ? { options: q.options.map((v, i) => typeof v === 'string' ? { key: String.fromCharCode(65 + i), text: v } : { key: v.key || v.label || String.fromCharCode(65 + i), text: v.text }) } : {}), figureKeys: block.figureKeys, sourcePages: block.sourcePages, knowledgePointKeys: item.knowledgePointKeys || [], relationState: 'source_checked', answerState: q.answerState === 'original_missing' ? 'missing' : q.answerState || 'missing', scoreable: false, aiAnswerState: 'not_generated', ...(originalSolutionText ? { originalSolutionText } : {}), ...(block.procedureSteps ? { procedureSteps: block.procedureSteps } : {}) });
        }
    }
    for (const section of artifact.sections) {
        if (['1-1', '1-4'].includes(section.sectionCode)) {
            for (const question of section.questions) {
                const blocks = question.blockKeys.map(key => section.blocks.find(b => b.key === key));
                Object.assign(question, { kind: 'exercise', type: question.key.includes('exercise-2-1') || question.key.includes('inclass-4-1') || question.key.includes('exercise-5-1') ? 'fill_blank' : question.key.includes('exercise-4-2') || question.key.includes('exercise-4-4') || question.key.includes('inclass-5') || question.key.includes('exercise-5-2') || question.key.includes('exercise-5-3') ? 'construction' : question.key.includes('inclass-2') ? 'classification' : 'short_answer', stem: blocks.map(b => b.text).join('\n'), figureKeys: [...new Set(blocks.flatMap(b => b.figureKeys))], sourcePages: [...new Set(blocks.map(b => b.pageNumber))], parts: textParts(blocks.map(b => b.text).join('\n'), question.key), aiAnswerState: 'not_generated' });
            }
            for (const link of section.exampleSolutions || []) {
                const example = section.blocks.find(b => b.key === link.exampleBlockKey);
                section.questions.push({ key: example.key.replace(':block:', ':question:'), originalNumber: example.column.replace(/[^0-9]/g, ''), kind: 'example', type: 'short_answer', column: example.column, stem: example.text, parts: textParts(example.text, example.key.replace(':block:', ':question:')), figureKeys: [...new Set([...example.figureKeys, ...section.blocks.find(b => b.key === link.solutionBlockKey).figureKeys])], sourcePages: [...new Set([example.pageNumber, section.blocks.find(b => b.key === link.solutionBlockKey).pageNumber])], blockKeys: [example.key], knowledgePointKeys: section.knowledgePoints.filter(p => p.blockKeys.includes(example.key) || p.blockKeys.includes(link.solutionBlockKey)).map(p => p.key), relationState: 'source_checked', answerState: 'original_solution', solutionBlockKeys: [link.solutionBlockKey], scoreable: false, aiAnswerState: 'not_generated' });
            }
            continue;
        }
        const keys = [...new Set([...blockFor.values()].filter(v => v.section === section).flatMap(v => v.item.knowledgePointKeys || []))];
        for (const key of keys) {
            if (!key.startsWith(`${section.sectionCode}:kp:`))
                continue;
            const previous = originalPoints.get(key);
            if (!previous) {
                unresolved.push(`SEMANTIC_POINT_ABSENT:${key}`);
                continue;
            }
            const support = [...blockFor.values()].filter(v => v.section === section && v.item.knowledgePointKeys?.includes(key));
            const slugs = corePolicy.coreBlockSlugs[key];
            if (!slugs?.length)
                throw Error(`CORE_SUPPORT_ABSENT:${key}`);
            const selected = support.filter(v => slugs.includes(v.item.slug));
            if (selected.length !== slugs.length)
                throw Error(`CORE_SUPPORT_REFERENCE_INVALID:${key}`);
            section.knowledgePoints.push({ ...previous, blockKeys: support.map(v => v.block.key), definition: selected.map(v => v.block.text).join('\n'), figureKeys: [...new Set(support.flatMap(v => v.block.figureKeys))], sourceReview: 'source_checked', state: 'pending' });
        }
        for (const question of section.questions) {
            const links = section.exampleSolutions.filter(link => question.blockKeys.includes(link.exampleBlockKey));
            if (links.length) {
                question.answerState = 'original_solution';
                question.solutionBlockKeys = links.map(l => l.solutionBlockKey);
                question.sourcePages = [...new Set([...question.sourcePages, ...links.flatMap(l => { const b = section.blocks.find(b => b.key === l.solutionBlockKey); return b.sourcePages || [b.pageNumber]; })])];
                question.figureKeys = [...new Set([...question.figureKeys, ...links.flatMap(l => section.blocks.find(b => b.key === l.solutionBlockKey).figureKeys)])];
            }
            if (question.kind === 'example' && !links.length)
                unresolved.push(`EXAMPLE_SOLUTION_ABSENT:${question.key}`);
        }
    }
    triangle.teachingThemes = triangleTeachingThemes(triangle);
    const pointIndex = new Map(artifact.sections.flatMap(s => s.knowledgePoints).map(p => [p.key, p]));
    for (const section of artifact.sections) {
        section.reviewReferences ||= [];
        const local = new Set(section.knowledgePoints.map(p => p.key));
        const external = [...new Set([...section.questions.flatMap(q => q.knowledgePointKeys), ...section.blocks.flatMap(b => blockFor.get(b.key)?.item.knowledgePointKeys || [])])].filter(key => !local.has(key));
        for (const key of external) {
            const point = pointIndex.get(key);
            if (!point) {
                unresolved.push(`POINT_REFERENCE_ABSENT:${key}`);
                continue;
            }
            section.reviewReferences.push({ sectionCode: key.split(':')[0], knowledgePointKey: key, name: point.name, state: 'needs_review' });
        }
        for (const block of section.blocks) {
            if (block.sourceEditorialIssues)
                section.issues.push(...block.sourceEditorialIssues);
        }
        section.issues.push('原书无完整解答的练习保留missing或original_partial，不生成答案、不评分；原例和原解配对可独立复用。');
        section.batchId = `math-structure:${artifact.manifestHash.slice(0, 16)}:wholebook-v1:${hash(JSON.stringify({ ...section, batchId: undefined })).slice(0, 16)}`;
    }
    for (const section of artifact.sections) {
        for(const question of section.questions){if(question.type==='unclassified'){const type=questionTypes[question.key];if(!type)throw Error(`QUESTION_TYPE_ABSENT:${question.key}`);question.type=type;}}
        for (const figure of section.figures) {
            if (receipts.some(r => r.key === figure.key))
                continue;
            const bytes = Buffer.from(figure.imageData.split(',')[1], 'base64');
            const file = path.join(figureDir, figure.key.replaceAll(':', '-') + '.png');
            fs.writeFileSync(file, bytes);
            receipts.push({ key: figure.key, file, sha256: hash(bytes), pageNumber: figure.pageNumber, source: 'previous_source_checked_sample' });
        }
        const pages = [...new Set(section.blocks.flatMap(b => b.sourcePages || [b.pageNumber]))].sort((a, b) => a - b);
        section.pagePreviews = await Promise.all(pages.map(async (pageNumber) => { const source = originalPagePath(pageNumber); const bytes = await sharp(source).resize({ width: 700, withoutEnlargement: true }).png().toBuffer(); return { pageNumber, imageData: `data:image/png;base64,${bytes.toString('base64')}`, state: 'source_checked', purpose: 'whole_page_reference' }; }));
        section.batchId = `math-structure:${artifact.manifestHash.slice(0, 16)}:wholebook-v1:${hash(JSON.stringify({ ...section, batchId: undefined })).slice(0, 16)}`;
    }
    if (unresolved.length)
        throw Error(unresolved.join('\n'));
    artifact.semanticReview = { sourceCheckedSections: artifact.sections.map(s => s.sectionCode), humanApprovedSections: [], remainingSections: [], note: '原教学页196页逐页AI核对完成，所有图/题/原解关联为待人工候选；不构成正式题库发布。' };
    artifact.wholeBookReview = { policyFiles: files.map((file, i) => ({ file, sha256: hash(fs.readFileSync(path.join(root, file))) })), questionTypePolicyHash: hash(fs.readFileSync(path.join(root,'question-type-mapping.json'))), corePolicyHash: hash(fs.readFileSync(path.join(root,'knowledge-point-core-blocks.json'))), physicalPageCount: 196, sourceCheckedBy: 'AI_original_PDF_review', humanApproval: false };
    fs.writeFileSync(outputFile, JSON.stringify(artifact, null, 2));
    fs.writeFileSync(path.join(figureDir, 'manifest.json'), JSON.stringify({ pdfHash: artifact.pdfHash, figures: receipts }, null, 2));
    console.log(JSON.stringify({ file: outputFile, hash: hash(fs.readFileSync(outputFile)), sections: artifact.sections.length, blocks: artifact.sections.reduce((n, s) => n + s.blocks.length, 0), questions: artifact.sections.reduce((n, s) => n + s.questions.length, 0), figures: artifact.sections.reduce((n, s) => n + s.figures.length, 0), points: artifact.sections.reduce((n, s) => n + s.knowledgePoints.length, 0), bytes: artifact.sections.map(s => [s.sectionCode, Buffer.byteLength(JSON.stringify(s))]) }));
}
if(require.main===module) main().catch(e => { console.error(e.message); process.exitCode = 1; });

module.exports={flattenParts,textParts,markdownTable,triangleTeachingThemes};
