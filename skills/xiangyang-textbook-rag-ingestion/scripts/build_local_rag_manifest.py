#!/usr/bin/env python3
"""Build a parsed-only RAG JSONL manifest from reviewed Xiangyang textbook OCR artifacts."""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


CONTENT_KEYS = {
    "content", "title_content", "paragraph_content", "table_caption",
    "image_caption", "image_footnote", "list_items", "item_content",
    "page_header_content", "page_footer_content", "math_content",
}
SKIPPED_KEYS = {"type", "bbox", "path", "image_source", "level", "latex", "math_type"}
SKIPPED_BLOCK_TYPES = {"index", "page_header", "page_footer", "page_number"}


def load_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def normalize(value: str) -> str:
    return " ".join(value.replace("\u00a0", " ").split())


def text_fragments(value: Any) -> list[str]:
    if isinstance(value, str):
        clean = normalize(value)
        return [clean] if clean else []
    if isinstance(value, list):
        return [part for item in value for part in text_fragments(item)]
    if not isinstance(value, dict):
        return []

    fragments: list[str] = []
    for key, child in value.items():
        if key in SKIPPED_KEYS or key not in CONTENT_KEYS:
            continue
        fragments.extend(text_fragments(child))
    return fragments


def page_text(blocks: list[dict[str, Any]]) -> tuple[str, int]:
    parts: list[str] = []
    visual_blocks = 0
    for block in blocks:
        block_type = str(block.get("type", ""))
        if block_type in {"image", "equation_interline", "equation_inline"}:
            visual_blocks += 1
        if block_type in SKIPPED_BLOCK_TYPES:
            continue
        parts.extend(text_fragments(block))

    deduped: list[str] = []
    for part in parts:
        if not deduped or deduped[-1] != part:
            deduped.append(part)
    return "\n".join(deduped).strip(), visual_blocks


def title_for(item: dict[str, Any]) -> str:
    return " ".join(part for part in (item.get("chapterLabel", ""), item.get("chapterTitle", "")) if part).strip()


def locate_outline(outline: list[dict[str, Any]], physical_page: int) -> tuple[dict[str, Any], dict[str, Any] | None]:
    chapters = [item for item in outline if item.get("pageStart", 0) <= physical_page <= item.get("pageEnd", -1)]
    if not chapters:
        raise ValueError(f"page {physical_page} is not covered by a reviewed chapter")
    chapter = chapters[-1]
    sections = [item for item in chapter.get("sections", []) if item.get("pageNumber", 0) <= physical_page]
    return chapter, sections[-1] if sections else None


def source_records(inventory_paths: list[Path]) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for inventory_path in inventory_paths:
        inventory = load_json(inventory_path)
        grade = "七年级" if "七年级" in str(inventory["sourceRoot"]) else "八年级"
        for item in inventory["files"]:
            relative = item["relativePath"]
            if not relative.startswith(("数学/", "英语/")) or "切割的教材" in relative:
                continue
            record = dict(item)
            record["grade"] = grade
            record["qualifiedRelativePath"] = f"{grade}/{relative}"
            record["subject"] = "mathematics" if relative.startswith("数学/") else "english"
            record["volume"] = "上册" if "上册" in relative else "下册"
            records.append(record)
    return records


def find_content_list(root: Path, document_id: int, file_hash: str) -> Path:
    prefix = file_hash[:12]
    path = root / f"{document_id}-{prefix}" / "auto" / f"{document_id}-{prefix}_content_list_v2.json"
    if not path.is_file():
        raise FileNotFoundError(f"MinerU content list is missing: {path}")
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", action="append", type=Path, required=True)
    parser.add_argument("--golden", type=Path, required=True)
    parser.add_argument("--mineru-root", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()

    sources = source_records(args.inventory)
    golden_results = load_json(args.golden)["results"]
    golden_by_hash = {result["fileHash"]: result for result in golden_results}
    missing = [item["qualifiedRelativePath"] for item in sources if item["sha256"] not in golden_by_hash]
    if missing:
        raise SystemExit(f"reviewed outline missing for: {', '.join(missing)}")
    not_ready = [item["qualifiedRelativePath"] for item in sources if golden_by_hash[item["sha256"]].get("status") != "GOLDEN_READY"]
    if not_ready:
        raise SystemExit(f"reviewed outline is not ready for: {', '.join(not_ready)}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    chunks_path = args.output_dir / "chunks.parsed.jsonl"
    inventory_path = args.output_dir / "inventory.combined.json"
    report_path = args.output_dir / "recognition-report.json"
    chunk_count = 0
    document_reports: list[dict[str, Any]] = []

    with chunks_path.open("w", encoding="utf-8") as output:
        for source in sorted(sources, key=lambda item: item["qualifiedRelativePath"]):
            reviewed = golden_by_hash[source["sha256"]]
            document_id = reviewed["documentId"]
            content_pages = load_json(find_content_list(args.mineru_root, document_id, source["sha256"]))
            if not isinstance(content_pages, list) or len(content_pages) != reviewed["totalPages"]:
                raise SystemExit(f"doc{document_id} page count mismatch: MinerU={len(content_pages)} reviewed={reviewed['totalPages']}")

            written = 0
            visual_pages = 0
            for index, blocks in enumerate(content_pages, start=1):
                chapter, section = locate_outline(reviewed["outline"], index) if any(
                    item.get("pageStart", 0) <= index <= item.get("pageEnd", -1) for item in reviewed["outline"]
                ) else (None, None)
                if chapter is None:
                    continue
                text, visual_blocks = page_text(blocks)
                if len(text) < 20:
                    continue
                visual_pages += int(visual_blocks > 0)
                chapter_title = title_for(chapter)
                section_title = ""
                section_path = [chapter_title]
                if section:
                    section_title = " ".join(part for part in (section.get("sectionNo", ""), section.get("sectionTitle", "")) if part)
                    if section_title:
                        section_path.append(section_title)
                stable_section = section.get("sectionCode") if section else "book"
                logical_id = f"{source['sha256']}:{stable_section}:p{index:03d}"
                record = {
                    "chunkId": logical_id,
                    "title": " / ".join(part for part in (chapter_title, section_title) if part),
                    "text": text,
                    "sectionPath": section_path,
                    "source": {
                        "relativePath": source["qualifiedRelativePath"],
                        "sha256": source["sha256"],
                        "pageStart": index,
                        "pageEnd": index,
                    },
                    "metadata": {
                        "grade": source["grade"],
                        "subject": source["subject"],
                        "volume": source["volume"],
                        "contentType": "textbook_body_page",
                        "parser": "MinerU reviewed OCR/content-list-v2",
                        "documentIdHistorical": document_id,
                        "visualBlockCount": visual_blocks,
                        "embeddingStatus": "pending_target_knowledge_base_configuration",
                    },
                }
                output.write(json.dumps(record, ensure_ascii=False) + "\n")
                chunk_count += 1
                written += 1

            document_reports.append({
                "relativePath": source["qualifiedRelativePath"],
                "sha256": source["sha256"],
                "historicalDocumentId": document_id,
                "totalPages": reviewed["totalPages"],
                "outlineStatus": reviewed["status"],
                "writtenChunks": written,
                "pagesWithVisualBlocks": visual_pages,
            })

    combined_inventory = {
        "schemaVersion": 1,
        "sourceRoots": [str(load_json(path)["sourceRoot"]) for path in args.inventory],
        "files": [{"relativePath": item["qualifiedRelativePath"], "sha256": item["sha256"]} for item in sources],
    }
    inventory_path.write_text(json.dumps(combined_inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report = {
        "runId": args.output_dir.name,
        "status": "PARSED_READY_FOR_EMBEDDING",
        "parsedAt": datetime.now(timezone.utc).isoformat(),
        "documents": document_reports,
        "documentCount": len(document_reports),
        "chunkCount": chunk_count,
        "embedding": {"status": "PENDING", "reason": "target knowledge base model and dimension must be read from the live database"},
        "databaseImport": {"status": "PENDING", "reason": "requires an authenticated target knowledge-base mapping"},
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"chunks": str(chunks_path), "inventory": str(inventory_path), "report": str(report_path), "documentCount": len(document_reports), "chunkCount": chunk_count}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
