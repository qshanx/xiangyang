#!/usr/bin/env python3
"""Deterministic self-review for the textbook-answer candidate queue.

It only approves an answer when every cited PDF is present with the exact
SHA-256 stored by the application and most stated catalogue titles occur on
their claimed physical PDF pages. Anything that cannot be checked is REVIEW,
never PASS.
"""

import argparse
import hashlib
import json
import re
import sqlite3
import subprocess
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path


def now():
    return datetime.now(timezone.utc).isoformat()


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def normalise(value):
    return "".join(re.findall(r"[\u3400-\u9fffA-Za-z0-9]", value)).lower()


def title_variants(line):
    title = line.split("（PDF第", 1)[0].strip()
    # Chinese ordinal headings are part of the display title.  Hyphenated
    # codes are handled separately below because forms such as 1-OTY,
    # 1-LESSON 1 and 1-1-P1 need their human title retained.
    title = re.sub(r"^\s*[一二三四五六七八九十]+\s*", "", title)
    title = re.sub(r"^\s*(?:第[一二三四五六七八九十]+(?:章|单元|节)|[A-Z]\d+-\d+)\s*", "", title)
    title = re.sub(r"^\[[^]]+\]\s*", "", title)
    candidates = [title]
    # The catalogue uses stable structural codes (for example 1-OTY), while
    # the printed page only has the human-readable title.  Keep both forms as
    # evidence candidates instead of requiring the internal code to exist in
    # the PDF text layer.
    without_code = re.sub(
        r"^\s*(?:\d+|[A-Za-z]+)(?:-(?:\d+|[A-Za-z]+(?:\s*\d+)?))+\s*", "", title
    )
    without_code = re.sub(r"^\s*[（(][^）)]*[）)]\s*", "", without_code)
    candidates.append(without_code)
    candidates.append(re.sub(r"^\s*UNIT\s*\d+\s*", "", title, flags=re.IGNORECASE))
    variants = []

    def usable(value):
        # Two-character Chinese titles such as “固体”“液体”“索引” are valid
        # textbook headings.  One-character headings remain too ambiguous for
        # an automatic page-location assertion.
        return len(value) >= 3 or bool(re.fullmatch(r"[\u3400-\u9fff]{2}", value))

    for candidate in candidates:
        full = normalise(candidate)
        if usable(full) and full not in variants:
            variants.append(full)
    for part in re.split(r"[/／]", "\n".join(candidates)):
        part = normalise(part)
        if usable(part) and part not in variants:
            variants.append(part)
    return variants


def claimed_catalogue_items(answer):
    items = []
    for line in answer.splitlines():
        match = re.search(r"（PDF第(\d+)页）", line)
        if not match:
            continue
        variants = title_variants(line)
        if variants:
            items.append({"page": int(match.group(1)), "line": line.strip(), "variants": variants})
    return items


def pdf_pages(path):
    output = subprocess.run(["pdfinfo", str(path)], check=True, text=True, capture_output=True).stdout
    match = re.search(r"^Pages:\s+(\d+)$", output, re.MULTILINE)
    if not match:
        raise RuntimeError("pdfinfo 未返回页数")
    return int(match.group(1))


def page_text(path, page, cache):
    key = (str(path), page)
    if key not in cache:
        result = subprocess.run(
            ["pdftotext", "-layout", "-f", str(page), "-l", str(page), str(path), "-"],
            text=True,
            capture_output=True,
        )
        cache[key] = normalise(result.stdout) if result.returncode == 0 else ""
    return cache[key]


def source_outline_text(path, source, cache):
    first = int(source.get("pageStart") or 0)
    last = int(source.get("pageEnd") or 0)
    if first < 1 or last < first:
        return ""
    return "\n".join(page_text(path, page, cache) for page in range(first, last + 1))


def source_index(uploads, source_root):
    by_hash, by_name = {}, {}
    files = list(uploads.rglob("*.pdf"))
    for path in files:
        value = sha256(path)
        by_hash.setdefault(value, path)
        by_name.setdefault(path.name, []).append(path)
    for path in source_root.rglob("*.pdf"):
        by_name.setdefault(path.name, []).append(path)
    return by_hash, by_name


def evaluate(row, by_hash, by_name, text_cache):
    sources = json.loads(row["system_sources_json"])
    resolved, issues = [], []
    for source in sources:
        expected_hash = source.get("fileHash")
        exact = by_hash.get(expected_hash)
        if exact:
            resolved.append({"path": exact, "source": source})
            continue
        alternatives = by_name.get(source.get("documentName"), [])
        if alternatives:
            issues.append(f"原 PDF 哈希不匹配：{source.get('documentName')}")
        else:
            issues.append(f"未找到原 PDF：{source.get('documentName')}")

    if issues:
        source_path = next(iter(by_name.get(sources[0].get("documentName"), [])), None)
        return "REVIEW", 0.98, [], issues, source_path

    page_counts = {entry["path"]: pdf_pages(entry["path"]) for entry in resolved}
    outline_texts = [(entry["path"], source_outline_text(entry["path"], entry["source"], text_cache)) for entry in resolved]
    unreadable_sources = [path for path, text in outline_texts if not text]
    items = claimed_catalogue_items(row["system_answer"])
    if len(items) < 3:
        return "REVIEW", 0.90, [], ["回答未形成可核验的目录项与 PDF 页码清单"], resolved[0]["path"]

    matched, directory_only, unreadable_items, invalid, evidence_pages = 0, 0, [], [], set()
    for item in items:
        candidates = [path for path, total in page_counts.items() if item["page"] <= total]
        if not candidates:
            invalid.append(f"页码越界：{item['line']}")
            continue
        page_matches, has_unreadable_page = [], False
        for path in candidates:
            text = page_text(path, item["page"], text_cache)
            has_unreadable_page = has_unreadable_page or not text
            page_matches.append(any(variant in text for variant in item["variants"]))
        if any(page_matches):
            matched += 1
            evidence_pages.add(item["page"])
        elif has_unreadable_page:
            # A combined knowledge base may cite multiple volumes.  If one
            # candidate volume has no readable text layer at the claimed
            # page, text matching cannot disprove the catalogue entry.
            unreadable_items.append(item["line"])
        elif any(any(variant in text for variant in item["variants"]) for _, text in outline_texts):
            # Some textbook PDFs render labels such as "Section A" or a task
            # card as positioned glyphs.  The source directory confirms the
            # title, but the page text layer alone cannot prove its location.
            directory_only += 1
        else:
            invalid.append(f"目录项或页码无法在原 PDF 定位：{item['line']}")

    ratio = matched / len(items)
    verified = matched + directory_only
    reasons = [f"正文页直接命中 {matched}/{len(items)}，页码强证据率 {ratio:.0%}"]
    if directory_only:
        reasons.append(f"目录页可确认、但正文文字层无法定位 {directory_only} 项")
    if unreadable_items:
        reasons.append(f"{len(unreadable_items)} 项所在 PDF 页文字层不可读，需视觉/AI 复核")
    if unreadable_sources:
        names = "、".join(path.name for path in unreadable_sources)
        reasons.append(f"原 PDF 目录页文字层不可读，需视觉/AI 复核：{names}")
    # The question explicitly asks for a complete catalogue.  A partially
    # verified outline is useful evidence, but it is never a release PASS.
    if ratio == 1:
        return "PASS", 0.99, sorted(evidence_pages)[:12], reasons, resolved[0]["path"]
    if verified == len(items):
        return "REVIEW", 0.85, sorted(evidence_pages)[:12], reasons, resolved[0]["path"]
    if unreadable_sources or unreadable_items:
        reasons.extend(invalid[:5])
        return "REVIEW", 0.80, sorted(evidence_pages)[:12], reasons, resolved[0]["path"]
    if ratio < 0.50 and verified / len(items) < 0.50:
        reasons.extend(invalid[:5])
        return "FAIL", 0.90, sorted(evidence_pages)[:12], reasons, resolved[0]["path"]
    reasons.extend(invalid[:5])
    return "REVIEW", 0.80, sorted(evidence_pages)[:12], reasons, resolved[0]["path"]


def main():
    parser = argparse.ArgumentParser(description="按原 PDF 目录和页码自评教材候选问答")
    parser.add_argument("--database", required=True)
    parser.add_argument("--batch-id", required=True)
    parser.add_argument("--uploads", default="backend/uploads")
    parser.add_argument("--source-root", required=True, help="本机教材 PDF 根目录")
    parser.add_argument("--reviewer", default="codex-pdf-self-review")
    parser.add_argument("--queue-id", type=int, help="只评审一个队列条目，便于试跑")
    parser.add_argument("--limit", type=int, help="最多评审 N 条")
    parser.add_argument("--commit", action="store_true", help="写入 SQLite；默认仅输出结果")
    parser.add_argument("--replace-own-reviews", action="store_true",
                        help="仅删除同一 reviewer 的旧自评后重跑；不影响人工或其他 Agent 的复核")
    args = parser.parse_args()

    con = sqlite3.connect(args.database)
    con.row_factory = sqlite3.Row
    if args.replace_own_reviews:
        if not args.commit:
            raise SystemExit("--replace-own-reviews 必须与 --commit 一起使用")
        con.execute(
            """DELETE FROM agent_queue_reviews
                 WHERE reviewer_name = ? AND queue_id IN
                   (SELECT id FROM agent_review_queue WHERE batch_id = ?)""",
            (args.reviewer, args.batch_id),
        )
        con.commit()
    rows = con.execute(
        """SELECT q.* FROM agent_review_queue q
           WHERE q.batch_id = ? AND NOT EXISTS
             (SELECT 1 FROM agent_queue_reviews r WHERE r.queue_id = q.id)
           ORDER BY q.id""",
        (args.batch_id,),
    ).fetchall()
    if args.queue_id is not None:
        rows = [row for row in rows if row["id"] == args.queue_id]
    if args.limit is not None:
        rows = rows[:args.limit]
    by_hash, by_name = source_index(Path(args.uploads), Path(args.source_root))
    text_cache, results = {}, []
    for row in rows:
        verdict, confidence, pages, reasons, source_path = evaluate(row, by_hash, by_name, text_cache)
        result = {
            "queueId": row["id"], "knowledgeBase": row["knowledge_base_name"], "subject": row["subject"],
            "verdict": verdict, "confidence": confidence, "evidencePages": pages, "reasons": reasons,
            "sourcePdf": str(source_path) if source_path else None,
        }
        results.append(result)
        if args.commit:
            stored_source_path = str(source_path) if source_path else f"UNAVAILABLE:{row['source_document_name']}"
            stored_source_hash = sha256(source_path) if source_path else (row['source_file_hash'] or "UNAVAILABLE")
            con.execute(
                """INSERT INTO agent_queue_reviews
                   (queue_id, reviewer_name, reviewer_kind, source_pdf_path, source_sha256, verdict,
                    confidence, evidence_pages_json, reasons_json, created_at)
                   VALUES (?, ?, 'agent', ?, ?, ?, ?, ?, ?, ?)""",
                (row["id"], args.reviewer, stored_source_path, stored_source_hash, verdict, confidence,
                 json.dumps(pages), json.dumps(reasons, ensure_ascii=False), now()),
            )
    if args.commit:
        con.commit()
    print(json.dumps({"batchId": args.batch_id, "committed": args.commit, "total": len(results),
                      "summary": dict(Counter(x["verdict"] for x in results)), "results": results},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
