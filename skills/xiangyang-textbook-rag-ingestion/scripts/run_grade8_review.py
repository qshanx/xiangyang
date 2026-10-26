#!/usr/bin/env python3
"""Re-run the existing grade-eight compiler locally; no OCR, database or release."""
import argparse
import hashlib
import json
import os
import re
import shutil
from pathlib import Path
import struct
import subprocess
import time

EXPECTED = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
ROOT = Path(__file__).resolve().parents[3]
COMPILER = ROOT / 'backend/scripts/compile-grade8-math-wholebook.js'
POLICY = COMPILER.parent / 'policies/grade8-math-wholebook'

def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def read(path):
    return json.loads(Path(path).read_text())

def write(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

def run(args):
    start = time.monotonic()
    source, manifest, pages, output = [Path(getattr(args, key)).resolve(strict=True) if key != 'output' else Path(args.output).resolve() for key in ['source', 'manifest', 'pages', 'output']]
    if output == manifest.parent or output in source.parents or output == pages or output in pages.parents:
        raise ValueError('Use a separate output directory; never overwrite the source or old batch')
    if digest(source) != EXPECTED:
        raise ValueError('Source PDF SHA-256 mismatch')
    m = read(manifest)
    if m['source']['sha256'] != EXPECTED or m['source']['physicalPageCount'] != 188:
        raise ValueError('Manifest identity mismatch')
    if [page['pageNumber'] for page in m['pages']] != list(range(1, 189)):
        raise ValueError('Manifest must contain all 188 physical pages in order')
    inventory = []
    for number in range(1, 189):
        page = pages / f'page-{number:03d}.png'
        with page.open('rb') as stream:
            header = stream.read(24)
        if header[:8] != b'\x89PNG\r\n\x1a\n' or min(struct.unpack('>II', header[16:24])) < 1000:
            raise ValueError(f'Missing full-resolution rendered page: {number}')
        inventory.append({'page': number, 'sha256': digest(page)})
    inputs = {'sourceSha256': EXPECTED, 'sourcePageRoot': Path(os.path.relpath(pages, output)).as_posix() + '/', 'manifestSha256': digest(manifest), 'compilerSha256': digest(COMPILER), 'runnerSha256': digest(__file__), 'previewTemplateSha256': digest(Path(__file__).parent / 'review-preview.html'), 'backendLockSha256': digest(ROOT / 'backend/package-lock.json'), 'frontendLockSha256': digest(ROOT / 'frontend/package-lock.json'), 'sharpVersions': json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require("sharp").versions))'], cwd=ROOT / 'backend', text=True)), 'nodeVersion': subprocess.check_output(['node', '--version'], text=True).strip(), 'policies': {p.name: digest(p) for p in sorted(POLICY.glob('*.json'))}, 'renderedPages': inventory}
    fingerprint = hashlib.sha256(json.dumps(inputs, sort_keys=True).encode()).hexdigest()
    receipt = output / 'run-receipt.json'
    if receipt.exists():
        previous = read(receipt)
        if previous['inputFingerprint'] != fingerprint:
            raise ValueError('Inputs changed; create a new output batch instead of overwriting evidence')
        if previous['state'] == 'local_artifacts_ready':
            for name, expected in previous['files'].items():
                if digest(output / name) != expected:
                    raise ValueError(f'Output changed: {name}; do not silently reuse it')
            return {**previous['summary'], 'mode': 'reused', 'seconds': round(time.monotonic() - start, 3)}
        raise ValueError('Previous attempt is incomplete or failed; preserve it and use a new output directory')
    if output.exists() and any(output.iterdir()):
        raise ValueError('Output directory is not empty and has no receipt; use a new output directory')
    output.mkdir(parents=True, exist_ok=True)
    write(receipt, {'state': 'running', 'inputFingerprint': fingerprint})
    write(output / 'input-fingerprints.json', inputs)
    normalized = output / 'normalized-input.json'
    write(normalized, {'versionRef': m['source']['documentVersionRef'], 'pages': m['pages'], 'sections': m['sections']})
    command = ['node', str(COMPILER), str(normalized), str(output / 'candidate.json'), str(output / 'figures'), str(pages), str(output / 'manifest.json')]
    result = subprocess.run(command, capture_output=True, text=True)
    (output / 'compile.log').write_text(result.stdout + result.stderr)
    if result.returncode:
        write(receipt, {'state': 'compile_failed', 'inputFingerprint': fingerprint})
        raise ValueError('Compiler failed; see compile.log')
    candidate = read(output / 'candidate.json')
    if candidate['pdfHash'] != EXPECTED:
        raise ValueError('Compiler output identity mismatch')
    semantic = {point['key']: point for point in read(POLICY / 'semantic-points.json')['points']}
    blocks = {b['key']: b for section in candidate['sections'] for b in section['blocks']}
    figures = {f['key']: f for section in candidate['sections'] for f in section['figures']}
    questions = [q for section in candidate['sections'] for q in section['questions']]
    points, exports = [], []
    (output / 'questions').mkdir(exist_ok=True)
    for section in candidate['sections']:
        for point in section['knowledgePoints']:
            core = [blocks[f"{section['sectionCode']}:block:p{b['pageNumber']}:{slug}"] for slug in semantic[point['key']]['definitionBlockSlugs'] for b in section['blocks'] if b['key'].rsplit(':', 1)[-1] == slug]
            if len(core) != len(semantic[point['key']]['definitionBlockSlugs']):
                raise ValueError(f"Ambiguous definition anchors: {point['key']}")
            direct = list(dict.fromkeys(ref for b in core for ref in b['figureKeys']))
            points.append({**point, 'sectionCode': section['sectionCode'], 'articleFigureKeys': direct, 'supportingFigureKeys': [ref for ref in point['figureKeys'] if ref not in direct], 'definitionBlockKeys': [b['key'] for b in core], 'sourcePages': sorted({n for b in core for n in b['sourcePages']}), 'questionRefs': [q['key'] for q in questions if point['key'] in q['knowledgePointKeys']]})
        for q in section['questions']:
            for ref in q['blockKeys'] + q.get('solutionBlockKeys', []) + q.get('analysisBlockKeys', []):
                if ref not in blocks:
                    raise ValueError(f'Dangling block: {ref}')
            for ref in q['figureKeys']:
                if ref not in figures:
                    raise ValueError(f'Dangling figure: {ref}')
            if any(ref not in semantic for ref in q['knowledgePointKeys']) or q['scoreable'] is not False:
                raise ValueError(f"Question relation or scoring mismatch: {q['key']}")
            q = {**q, 'sectionCode': section['sectionCode'], 'stemFigureKeys': list(dict.fromkeys(ref for key in q['blockKeys'] for ref in blocks[key]['figureKeys'])), 'sourceAnalysis': '\n'.join(blocks[ref]['text'] for ref in q.get('analysisBlockKeys', [])), 'sourceSolution': '\n'.join(blocks[ref]['text'] for ref in q.get('solutionBlockKeys', [])) or q.get('originalSolutionText', '')}
            q['displayStem'] = re.sub(r'!\[[^\n]*\]\([^\n]*\)', '', q['stem']).strip() if q['figureKeys'] else q['stem']
            q['tables'] = [blocks[ref]['table'] for ref in q['blockKeys'] if blocks[ref].get('table')]
            for table in q['tables']:
                rendered = '| ' + ' | '.join(table['headers']) + ' |\n| ' + ' | '.join('---' for _ in table['headers']) + ' |\n' + '\n'.join('| ' + ' | '.join(row) + ' |' for row in table['rows'])
                q['displayStem'] = q['displayStem'].replace(rendered, '').strip()
            q['jsonFile'] = 'questions/' + hashlib.sha256(q['key'].encode()).hexdigest()[:24] + '.json'
            card = {'schemaVersion': 'xiangyang.local-textbook-question/v1', 'sourceSha256': EXPECTED, 'question': q, 'figures': [figures[ref] for ref in q['figureKeys']], 'state': 'pending_human_review', 'scoring': 'unscored'}
            write(output / q['jsonFile'], card)
            exports.append(q)
    write(output / 'knowledge-points.json', points)
    write(output / 'question-bank.json', {'schemaVersion': 'xiangyang.local-textbook-question-bank/v1', 'sourceSha256': EXPECTED, 'questions': exports})
    write(output / 'blocks.json', list(blocks.values()))
    # Only explanatory material enters this local RAG candidate; no question/answer chunks.
    with (output / 'rag-documents.jsonl').open('w') as stream:
        for point in points:
            stream.write(json.dumps({'knowledgePointRef': point['key'], 'sectionCode': point['sectionCode'], 'sourceSha256': EXPECTED, 'sourcePages': point['sourcePages'], 'aiExplanation': point['aiExplanation'], 'originalDefinition': point['definition'], 'articleFigureRefs': point['articleFigureKeys'], 'state': 'pending_human_review'}, ensure_ascii=False) + '\n')
    figure_files = {f['key']: 'figures/' + f['key'].replace(':', '-') + '.png' for f in figures.values()}
    chapter_titles = {'1': '第一章 因式分解', '2': '第二章 分式与分式方程', '3': '第三章 数据分析', '4': '第四章 图形的平移与旋转', '5': '第五章 四边形', 'P1': '综合与实践', 'TOTAL': '总复习题'}
    preview = {'name': '八年级上册数学 · 本地复跑', 'sourcePageRoot': Path(os.path.relpath(pages, output)).as_posix() + '/', 'sections': [{'sectionCode': s['sectionCode'], 'title': s['title'], 'chapterTitle': chapter_titles[s['sectionCode'].split('-')[0]]} for s in candidate['sections']], 'points': points, 'questions': exports, 'blocks': list(blocks.values()), 'figures': {key: {'caption': value['caption'], 'file': figure_files[key]} for key, value in figures.items()}}
    vendor = output / 'vendor'
    vendor.mkdir(exist_ok=True)
    katex = ROOT / 'frontend/node_modules/katex/dist'
    for filename in ['katex.min.js', 'katex.min.css']:
        shutil.copyfile(katex / filename, vendor / filename)
    shutil.copyfile(katex / 'contrib/auto-render.min.js', vendor / 'auto-render.min.js')
    shutil.copytree(katex / 'fonts', vendor / 'fonts', dirs_exist_ok=True)
    template = (Path(__file__).parent / 'review-preview.html').read_text()
    (output / 'reader-preview.html').write_text(template.replace('__BOOK_DATA__', json.dumps(preview, ensure_ascii=False).replace('<', '\\u003c')))
    summary = {'sections': len(candidate['sections']), 'blocks': len(blocks), 'knowledgePoints': len(points), 'questionCards': len(exports), 'parts': sum(len(q['parts']) for q in exports), 'figures': len(figures), 'sourcePhysicalPages': 188, 'mode': 'compiled', 'seconds': round(time.monotonic() - start, 3), 'ocr': 'not_run', 'database': 'not_written', 'vectors': 'not_generated', 'production': 'not_published', 'semanticReview': 'inherited_policy', 'currentVisualReview': 'separate_audit_reports_required'}
    files = {str(p.relative_to(output)): digest(p) for p in output.rglob('*') if p.is_file() and p != receipt}
    write(receipt, {'state': 'local_artifacts_ready', 'inputFingerprint': fingerprint, 'summary': summary, 'files': files})
    return summary

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ['source', 'manifest', 'pages', 'output']:
        parser.add_argument('--' + flag, required=True)
    try:
        print(json.dumps(run(parser.parse_args()), ensure_ascii=False))
    except (ValueError, KeyError, OSError) as error:
        parser.exit(1, str(error) + '\n')
