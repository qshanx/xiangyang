import hashlib, json
from pathlib import Path
from PIL import Image, ImageDraw
import sys
repo = Path.cwd()
existing = repo / 'docs/acceptance/photo-two-entry'
out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
out.mkdir(parents=True, exist_ok=True)
registered = json.loads((existing / 'manifest.json').read_text())['pages']
def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()
items = {}
canvases = {}
for page_name in ('C-01', 'C-02'):
    record = registered[page_name]
    path = existing / record['path']
    assert digest(path) == record['sha256']
    items[page_name] = {'sha256': record['sha256'], 'path': record['path']}
    canvases[page_name] = Image.open(path).convert('RGB')
stem_page, material_page = canvases['C-01'], canvases['C-02']
table_bounds = registered['C-01']['regions']['C-M1']
table = stem_page.crop(table_bounds)
assert table.size == (1430, 238)
ImageDraw.Draw(stem_page).rectangle((table_bounds[0], table_bounds[1], table_bounds[2] - 1, table_bounds[3] - 1), fill='white')
pasted_left, pasted_top = 85, 1060
material_page.paste(table, (pasted_left, pasted_top))
assert material_page.crop((pasted_left, pasted_top, pasted_left + table.width, pasted_top + table.height)).tobytes() == table.tobytes()
new = []
for alias, image in (('999-P2-questions.png', stem_page), ('999-P2-material.png', material_page)):
    save = out / alias
    image.save(save)
    new.append({'filename': alias, 'sha256': digest(save), 'size': list(image.size)})
doc = {'caseId': 'XY-999-SYNTH-MATERIAL-PAGE-2', 'type': 'registered derived synthetic image fixture', 'parents': items, 'files': new,
       'material': {'page': 2, 'rect': [pasted_left, pasted_top, pasted_left + table.width, pasted_top + table.height], 'questionNumbers': [1, 2]},
       'continuation': {'page': 2, 'questionNumber': 3, 'role': 'answer', 'rect': registered['C-02']['regions']['C-Q3-answer']}}
(out / 'manifest.json').write_text(json.dumps(doc, ensure_ascii=False, indent=2) + '\n')
