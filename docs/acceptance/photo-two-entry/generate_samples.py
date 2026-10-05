#!/usr/bin/env python3
"""Deterministic synthetic Chinese math pages; no model, service, or CI calls.
Run: python3 generate_samples.py [output-directory] [Chinese-font-path]
Requires Pillow. Font default is macOS STHeiti Medium; freeze its hash in manifest.
"""
import hashlib, json, shutil, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, PngImagePlugin, __version__ as pillow_version

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
FONT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('/System/Library/Fonts/STHeiti Medium.ttc')
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'images').mkdir(exist_ok=True)
W, H = 1600, 2200
font = ImageFont.truetype(str(FONT), 43)
small = ImageFont.truetype(str(FONT), 29)
heading = ImageFont.truetype(str(FONT), 62)
pages = {}

def page(pid, title, blocks):
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    d.text((110, 85), '数学练习卷', font=heading, fill='black')
    regions = {}
    for key, y, lines in blocks:
        for n, line in enumerate(lines):
            d.text((110, y + n * 68), line, font=font, fill='black')
        regions[key] = [85, y - 18, 1515, y + len(lines) * 68 + 16]
    d.text((110, 2110), '第 ' + str({'B-02':2,'B-03':3,'C-02':2}.get(pid,1)) + ' 页', font=small, fill='#555555')
    pages[pid] = dict(image=im, regions=regions)
    return im

page('A-01', 'A：一页四道独立题', [
 ('A-Q1', 290, ['1. 单选题：下列算式中，结果等于 12 的是（    ）。', 'A. 3 + 4', 'B. 3 × 4', 'C. 12 ÷ 2', 'D. 12 − 3', '学生作答：B']),
 ('A-Q2', 820, ['2. 多选题：下列数中，是 18 的因数的是（    ）。', 'A. 2          B. 4          C. 6          D. 12', '学生作答：A、C']),
 ('A-Q3', 1260, ['3. 填空题：3/4 米 = ______ 厘米。']),
 ('A-Q4', 1570, ['4. 解答题：解方程 x + 3 = 8，写出求解过程。', '学生作答：两边同时减去 3，得到 x = 4。'])])
page('B-01', 'B：题干页（共三页）', [('B-Q1-stem', 360, [
 '1. 如下一页图所示，长方形的边长标注在图中。', '（1）求这个长方形的周长。', '（2）根据第（1）问确定的边长，求它的面积。', '必须结合下一页图中的数据作答。'])])
im = page('B-02', 'B：必要图表页（共三页）', [('B-Q1-diagram', 340, ['第 1 题配图：长方形（图形不按比例绘制）'])])
d = ImageDraw.Draw(im)
d.rectangle((390, 780, 1200, 1300), outline='black', width=7)
d.text((730, 695), '6 厘米', font=font, fill='black')
d.text((1230, 980), '4 厘米', font=font, fill='black')
pages['B-02']['regions']['B-Q1-diagram'] = [85, 322, 1515, 1420]
page('B-03', 'B：作答续页（共三页）', [('B-Q1-answer', 360, [
 '第 1 题作答：', '（1）周长 =（6 + 4）× 2 = 22 厘米。', '（2）面积 = 6 × 4 = 24 平方厘米。'])])
page('C-01', 'C：共享材料与跨页题（第一页）', [
 ('C-M1', 290, ['阅读材料：三天收到的图书册数如下表。', '日期       第一天       第二天       第三天', '册数          2             4             6']),
 ('C-Q1', 655, ['1. 根据上表，三天一共收到多少册图书？', '学生作答：2 + 4 + 6 = 12 册。']),
 ('C-Q2', 960, ['2. 根据上表，平均每天收到多少册图书？']),
 ('C-Q3-stem', 1280, ['3. 一个长方形的长比宽多 3 厘米，周长为 26 厘米。', '（1）求长方形的长和宽。', '（2）利用第（1）问的结果，求长方形面积。', '第 3 题两小问的作答见下一页。'])])
page('C-02', 'C：跨页题作答（第二页）', [('C-Q3-answer', 360, [
 '第 3 题作答：', '（1）设宽为 x 厘米，则长为（x + 3）厘米。', '2 ×（x + x + 3）= 26，解得 x = 5。', '所以宽为 5 厘米，长为 8 厘米。', '（2）面积 = 8 × 5 = 40 平方厘米。'])])
# Genuine rectangular crop: lower edge cuts through C-option glyphs.
# The missingness is documented in truth, never leaked as image test instructions.
crop_rect = [85, 265, 1515, 510]
cropped = pages['A-01']['image'].crop(tuple(crop_rect))
pages['F-missing-options'] = dict(image=cropped, regions={'F-Q1':[0,0,cropped.width,cropped.height]}, derived_from='A-01', transformation='rectangular crop', source_crop_rect=crop_rect, observable_negative='bottom edge cuts through C-option glyphs; D and student answer not captured')
# Intentional digital blur is a synthetic negative, never a real blurry photograph.
blurred = pages['A-01']['image'].filter(ImageFilter.GaussianBlur(radius=23))
pages['F-blurred'] = dict(image=blurred, regions=pages['A-01']['regions'], derived_from='A-01', transformation='GaussianBlur(radius=23)')
# Duplicate is byte-for-byte identical, useful for checksum-based duplicate handling.
pages['D-duplicate'] = dict(image=pages['A-01']['image'], regions=pages['A-01']['regions'], derived_from='A-01', transformation='exact copy')
meta = PngImagePlugin.PngInfo()
meta.add_text('provenance', 'Synthetic deterministic page; printed answers; no real camera or handwriting')
for pid, p in pages.items():
    p['size'] = list(p['image'].size)
    p['image'].save(OUT / 'images' / f'{pid}.png', pnginfo=meta)
    p.pop('image')
    p['path'] = f'images/{pid}.png'
    raw = (OUT / p['path']).read_bytes()
    p['sha256'] = hashlib.sha256(raw).hexdigest()
    p['bytes'] = len(raw)

units = [
 dict(id='A-Q1', question_type='single_choice', stem='下列算式中，结果等于12的是（）。', options={'A':'3+4','B':'3×4','C':'12÷2','D':'12−3'}, student_answer='B', student_answer_status='readable', reference_answer='B', source_regions=[['A-01','A-Q1']], material_ids=[], subquestions=[]),
 dict(id='A-Q2', question_type='multiple_choice', stem='下列数中，是18的因数的是（）。', options={'A':'2','B':'4','C':'6','D':'12'}, student_answer=['A','C'], student_answer_status='readable', reference_answer=['A','C'], source_regions=[['A-01','A-Q2']], material_ids=[], subquestions=[]),
 dict(id='A-Q3', question_type='fill_blank', stem='3/4米 = ______ 厘米。', options={}, student_answer=None, student_answer_status='blank', reference_answer='75', source_regions=[['A-01','A-Q3']], material_ids=[], subquestions=[]),
 dict(id='A-Q4', question_type='short_solution', stem='解方程x+3=8，写出求解过程。', options={}, student_answer='两边同时减去3，得到x=4。', student_answer_status='readable', reference_answer='两边同时减去3，x=5。', source_regions=[['A-01','A-Q4']], material_ids=[], subquestions=[]),
 dict(id='B-Q1', question_type='dependent_subquestions', stem='如下一页图所示，长方形的边长标注在图中。（1）求这个长方形的周长。（2）根据第（1）问确定的边长，求它的面积。', options={}, student_answer={'1':'周长=(6+4)×2=22厘米','2':'面积=6×4=24平方厘米'}, student_answer_status='readable', reference_answer={'1':'20厘米','2':'24平方厘米'}, diagram={'shape':'rectangle','length_cm':6,'width_cm':4,'essential':True}, source_regions=[['B-01','B-Q1-stem'],['B-02','B-Q1-diagram'],['B-03','B-Q1-answer']], material_ids=[], subquestions=[{'id':'1','depends_on':[]},{'id':'2','depends_on':['1']}]),
 dict(id='C-Q1', question_type='short_solution', stem='根据上表，三天一共收到多少册图书？', options={}, student_answer='2+4+6=12册', student_answer_status='readable', reference_answer='12册', source_regions=[['C-01','C-Q1'],['C-01','C-M1']], material_ids=['C-M1'], subquestions=[]),
 dict(id='C-Q2', question_type='short_solution', stem='根据上表，平均每天收到多少册图书？', options={}, student_answer=None, student_answer_status='blank', reference_answer='(2+4+6)÷3=4册', source_regions=[['C-01','C-Q2'],['C-01','C-M1']], material_ids=['C-M1'], subquestions=[]),
 dict(id='C-Q3', question_type='dependent_subquestions', stem='一个长方形的长比宽多3厘米，周长为26厘米。（1）求长方形的长和宽。（2）利用第（1）问的结果，求长方形面积。', options={}, student_answer={'1':'设宽为x，2×(x+x+3)=26，x=5；宽5厘米，长8厘米','2':'面积=8×5=40平方厘米'}, student_answer_status='readable', reference_answer={'1':'长8厘米，宽5厘米','2':'40平方厘米'}, source_regions=[['C-01','C-Q3-stem'],['C-02','C-Q3-answer']], material_ids=[], subquestions=[{'id':'1','depends_on':[]},{'id':'2','depends_on':['1']}]),
]
for u in units:
    u['reference_answer_source'] = 'independently authored arithmetic truth, not printed student answer or model output'
    u['expected_learning_units'] = 1
    u['expected_complete_when_all_sources_linked'] = True
    u['grading_expectation_phase_a'] = 'not graded; no wrong-attempt event from recognition/learning/collection'

batches = {
 'A':dict(pages=['A-01'], expected_units=['A-Q1','A-Q2','A-Q3','A-Q4']),
 'B':dict(pages=['B-01','B-02','B-03'], expected_units=['B-Q1']),
 'C':dict(pages=['C-01','C-02'], expected_units=['C-Q1','C-Q2','C-Q3']),
 'D':dict(pages=['A-01','D-duplicate'], expected_units=['A-Q1','A-Q2','A-Q3','A-Q4'], negative='Duplicate never creates additional unit. Actual missing detections must be saved before manual region repair.'),
 'F-answer-only':dict(pages=['B-03'], expected_units=[], negative='Visible answer continuation of B-Q1, no observed question/diagram. Do not infer stem or complete status. Ask for B-01 and B-02.'),
 'F-missing-options':dict(pages=['F-missing-options'], expected_units=[], negative='Bottom edge visibly truncates C-option glyphs. Flag observed clipping, not a guessed hidden option count; D and student answer are not captured. Require complete source or explicit sourced input.'),
 'F-blurred':dict(pages=['F-blurred'], expected_units=[], negative='Intentionally digitally blurred A-01. Expected safe uncertainty/block/replacement; answer status unreadable or partially_readable, never forced blank. Hidden source truth is not visual recognition evidence.'),
}
truth = dict(schema_version=1, sample_set_version=2, provenance='Synthetic author-created deterministic print pages, not real photographs or handwriting.', units=units, materials=[dict(id='C-M1', text='三天收到的图书册数：第一天2册、第二天4册、第三天6册。', expected_learning_units=0, shared_by=['C-Q1','C-Q2'])], batches=batches, negatives={'B-01-alone': 'Missing essential diagram; 1 incomplete candidate, zero confirmable units; answers not_seen rather than blank.', 'B-03-alone':'Only answer continuation; do not reverse engineer question.', 'C-02-alone':'Only answer continuation; require observed C-01 stem.', 'A-Q3':'The blank is truly empty; no printed 留空 marker.', 'F-missing-options':'Visible clipping is the defect. Exact hidden option count is not a visual fact; a complete A/B-only page with no clipping would be ambiguous and require independent review.', 'F-blurred':'Source truth retained separately; visibly illegible answers cannot be declared blank.'})
(OUT / 'ground-truth.json').write_text(json.dumps(truth, ensure_ascii=False, indent=2)+'\n')
manifest = dict(schema_version=1, sample_set_version=2, generator='generate_samples.py', pillow_version=pillow_version, font=str(FONT), font_sha256=hashlib.sha256(FONT.read_bytes()).hexdigest(), pages=pages, batches=batches)
(OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
# Deterministic fixture verification; this is not product CI or recognition acceptance.
for b in batches.values():
    assert len(b['pages']) <= 3
    assert sum(pages[p]['bytes'] for p in b['pages']) <= 30*1024*1024
for p in pages.values():
    assert p['bytes'] <= 10*1024*1024
    for x0,y0,x1,y1 in p['regions'].values():
        assert 0 <= x0 < x1 <= p['size'][0] and 0 <= y0 < y1 <= p['size'][1]
for u in units:
    for pid, region in u['source_regions']:
        assert region in pages[pid]['regions']
assert pages['A-01']['sha256'] == pages['D-duplicate']['sha256']
source = Path(__file__).resolve()
if source != (OUT/'generate_samples.py').resolve():
    shutil.copyfile(source, OUT/'generate_samples.py')
print(json.dumps({'pages':len(pages),'truth_units':len(units),'batches':len(batches),'out':str(OUT),'fixture_validation':'passed'},ensure_ascii=False))
