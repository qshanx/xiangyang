#!/usr/bin/env python3
"""Local, ignored evidence store for independent textbook-answer review."""

import argparse
import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS review_runs (
  id TEXT PRIMARY KEY,
  suite_name TEXT NOT NULL,
  suite_path TEXT NOT NULL,
  source_pdf_path TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  report_path TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS review_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES review_runs(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  question TEXT NOT NULL,
  system_answer TEXT NOT NULL,
  system_sources_json TEXT NOT NULL,
  result_status TEXT NOT NULL,
  result_score INTEGER NOT NULL,
  result_failures_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(run_id, case_id)
);
CREATE TABLE IF NOT EXISTS independent_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_case_id INTEGER NOT NULL REFERENCES review_cases(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL,
  reviewer_kind TEXT NOT NULL CHECK(reviewer_kind IN ('agent', 'human')),
  verdict TEXT NOT NULL CHECK(verdict IN ('PASS', 'FAIL', 'REVIEW')),
  confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
  evidence_pages_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS independent_reviews_case_idx ON independent_reviews(review_case_id, created_at DESC);
CREATE TABLE IF NOT EXISTS agent_review_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL,
  knowledge_base_id INTEGER NOT NULL,
  knowledge_base_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  question TEXT NOT NULL,
  system_answer TEXT NOT NULL,
  system_sources_json TEXT NOT NULL,
  source_document_name TEXT,
  source_file_hash TEXT,
  run_status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(batch_id, knowledge_base_id)
);
CREATE TABLE IF NOT EXISTS agent_queue_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  queue_id INTEGER NOT NULL REFERENCES agent_review_queue(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL,
  reviewer_kind TEXT NOT NULL CHECK(reviewer_kind IN ('agent', 'human')),
  source_pdf_path TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK(verdict IN ('PASS', 'FAIL', 'REVIEW')),
  confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
  evidence_pages_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_queue_reviews_queue_idx ON agent_queue_reviews(queue_id, created_at DESC);
"""


def now():
    return datetime.now(timezone.utc).isoformat()


def sha256(path: Path):
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def connect(database: Path):
    database.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database)
    connection.row_factory = sqlite3.Row
    connection.executescript(SCHEMA)
    return connection


def print_json(value, *, indent=None):
    """Allow callers to safely pipe long queues into jq/head."""
    try:
        print(json.dumps(value, ensure_ascii=False, indent=indent))
    except BrokenPipeError:
        return


def init_store(args):
    with connect(Path(args.database)):
        pass
    print_json({'status': 'ready', 'database': args.database})


def import_report(args):
    database = Path(args.database)
    suite_path = Path(args.suite).resolve()
    report_path = Path(args.report).resolve()
    source_pdf = Path(args.source_pdf).resolve()
    if not source_pdf.is_file():
        raise SystemExit(f'原 PDF 不存在：{source_pdf}')
    suite = json.loads(suite_path.read_text(encoding='utf-8'))
    report = json.loads(report_path.read_text(encoding='utf-8'))
    expectations = {item['id']: item for item in suite.get('cases', [])}
    run_id = args.run_id or f"{report_path.stem}-{source_pdf.stat().st_size}"
    created_at = now()
    with connect(database) as connection:
        connection.execute(
            """INSERT OR REPLACE INTO review_runs
               (id, suite_name, suite_path, source_pdf_path, source_sha256, report_path, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (run_id, report.get('suite') or suite.get('name') or run_id, str(suite_path), str(source_pdf), sha256(source_pdf), str(report_path), created_at),
        )
        for result in report.get('results', []):
            case = expectations.get(result.get('id'), {})
            evidence = result.get('evidence') or {}
            connection.execute(
                """INSERT OR REPLACE INTO review_cases
                   (run_id, case_id, question, system_answer, system_sources_json, result_status, result_score, result_failures_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    run_id,
                    result.get('id'),
                    case.get('prompt', ''),
                    evidence.get('answer', ''),
                    json.dumps(evidence.get('sources') or [], ensure_ascii=False),
                    result.get('status', 'FAIL'),
                    int(result.get('score') or 0),
                    json.dumps(result.get('failures') or [], ensure_ascii=False),
                    created_at,
                ),
            )
    print_json({'status': 'imported', 'runId': run_id, 'cases': len(report.get('results', []))})


def pending(args):
    with connect(Path(args.database)) as connection:
        rows = connection.execute(
            """SELECT c.id AS review_case_id, c.case_id, c.question, c.system_answer,
                      c.system_sources_json, r.source_pdf_path, r.source_sha256
                 FROM review_cases c JOIN review_runs r ON r.id = c.run_id
                WHERE c.run_id = ?
                  AND NOT EXISTS (SELECT 1 FROM independent_reviews review WHERE review.review_case_id = c.id)
                ORDER BY c.id""",
            (args.run_id,),
        ).fetchall()
    print_json([dict(row) for row in rows], indent=2)


def add_review(args):
    pages = json.loads(args.evidence_pages)
    reasons = json.loads(args.reasons)
    if not isinstance(pages, list) or not all(isinstance(page, int) and page > 0 for page in pages):
        raise SystemExit('evidence-pages 必须是正整数 JSON 数组')
    if not isinstance(reasons, list) or not all(isinstance(reason, str) for reason in reasons):
        raise SystemExit('reasons 必须是字符串 JSON 数组')
    with connect(Path(args.database)) as connection:
        case = connection.execute('SELECT id FROM review_cases WHERE id = ?', (args.review_case_id,)).fetchone()
        if not case:
            raise SystemExit('review-case-id 不存在')
        connection.execute(
            """INSERT INTO independent_reviews
               (review_case_id, reviewer_name, reviewer_kind, verdict, confidence, evidence_pages_json, reasons_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (args.review_case_id, args.reviewer, args.reviewer_kind, args.verdict, args.confidence, json.dumps(pages), json.dumps(reasons, ensure_ascii=False), now()),
        )
    print_json({'status': 'reviewed', 'reviewCaseId': args.review_case_id, 'verdict': args.verdict})


def import_candidates(args):
    report = json.loads(Path(args.report).read_text(encoding='utf-8'))
    batch_id = args.batch_id or Path(args.report).stem
    created_at = now()
    with connect(Path(args.database)) as connection:
        for item in report.get('results', []):
            sources = item.get('sources') or []
            first_source = sources[0] if sources else {}
            connection.execute(
                """INSERT OR REPLACE INTO agent_review_queue
                   (batch_id, knowledge_base_id, knowledge_base_name, subject, question, system_answer,
                    system_sources_json, source_document_name, source_file_hash, run_status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    batch_id,
                    int(item['knowledgeBaseId']),
                    item.get('knowledgeBaseName', ''),
                    item.get('subject', ''),
                    item.get('question', ''),
                    item.get('answer', ''),
                    json.dumps(sources, ensure_ascii=False),
                    first_source.get('documentName'),
                    first_source.get('fileHash'),
                    item.get('status', 'PENDING_REVIEW'),
                    created_at,
                ),
            )
    print_json({'status': 'queued', 'batchId': batch_id, 'cases': len(report.get('results', []))})


def pending_candidates(args):
    with connect(Path(args.database)) as connection:
        rows = connection.execute(
            """SELECT q.id AS queue_id, q.knowledge_base_id, q.knowledge_base_name, q.subject,
                      q.question, q.system_answer, q.system_sources_json, q.source_document_name, q.source_file_hash
                 FROM agent_review_queue q
                WHERE q.batch_id = ?
                  AND NOT EXISTS (SELECT 1 FROM agent_queue_reviews review WHERE review.queue_id = q.id)
                ORDER BY q.id""",
            (args.batch_id,),
        ).fetchall()
    print_json([dict(row) for row in rows], indent=2)


def add_candidate_review(args):
    pages = json.loads(args.evidence_pages)
    reasons = json.loads(args.reasons)
    source_pdf = Path(args.source_pdf).resolve()
    if not source_pdf.is_file():
        raise SystemExit(f'原 PDF 不存在：{source_pdf}')
    if not isinstance(pages, list) or not all(isinstance(page, int) and page > 0 for page in pages):
        raise SystemExit('evidence-pages 必须是正整数 JSON 数组')
    if not isinstance(reasons, list) or not all(isinstance(reason, str) for reason in reasons):
        raise SystemExit('reasons 必须是字符串 JSON 数组')
    with connect(Path(args.database)) as connection:
        queue = connection.execute('SELECT id FROM agent_review_queue WHERE id = ?', (args.queue_id,)).fetchone()
        if not queue:
            raise SystemExit('queue-id 不存在')
        connection.execute(
            """INSERT INTO agent_queue_reviews
               (queue_id, reviewer_name, reviewer_kind, source_pdf_path, source_sha256, verdict,
                confidence, evidence_pages_json, reasons_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (args.queue_id, args.reviewer, args.reviewer_kind, str(source_pdf), sha256(source_pdf),
             args.verdict, args.confidence, json.dumps(pages), json.dumps(reasons, ensure_ascii=False), now()),
        )
    print_json({'status': 'reviewed', 'queueId': args.queue_id, 'verdict': args.verdict})


parser = argparse.ArgumentParser(description='教材 Benchmark 独立 AI 复核 SQLite')
parser.add_argument('--database', required=True)
commands = parser.add_subparsers(dest='command', required=True)
commands.add_parser('init').set_defaults(func=init_store)
import_parser = commands.add_parser('import-report')
import_parser.add_argument('--suite', required=True)
import_parser.add_argument('--report', required=True)
import_parser.add_argument('--source-pdf', required=True)
import_parser.add_argument('--run-id')
import_parser.set_defaults(func=import_report)
candidate_parser = commands.add_parser('import-candidates')
candidate_parser.add_argument('--report', required=True)
candidate_parser.add_argument('--batch-id')
candidate_parser.set_defaults(func=import_candidates)
pending_parser = commands.add_parser('pending')
pending_parser.add_argument('--run-id', required=True)
pending_parser.set_defaults(func=pending)
candidate_pending_parser = commands.add_parser('pending-candidates')
candidate_pending_parser.add_argument('--batch-id', required=True)
candidate_pending_parser.set_defaults(func=pending_candidates)
candidate_review_parser = commands.add_parser('add-candidate-review')
candidate_review_parser.add_argument('--queue-id', type=int, required=True)
candidate_review_parser.add_argument('--reviewer', required=True)
candidate_review_parser.add_argument('--reviewer-kind', choices=['agent', 'human'], required=True)
candidate_review_parser.add_argument('--source-pdf', required=True)
candidate_review_parser.add_argument('--verdict', choices=['PASS', 'FAIL', 'REVIEW'], required=True)
candidate_review_parser.add_argument('--confidence', type=float, required=True)
candidate_review_parser.add_argument('--evidence-pages', required=True)
candidate_review_parser.add_argument('--reasons', required=True)
candidate_review_parser.set_defaults(func=add_candidate_review)
review_parser = commands.add_parser('add-review')
review_parser.add_argument('--review-case-id', type=int, required=True)
review_parser.add_argument('--reviewer', required=True)
review_parser.add_argument('--reviewer-kind', choices=['agent', 'human'], required=True)
review_parser.add_argument('--verdict', choices=['PASS', 'FAIL', 'REVIEW'], required=True)
review_parser.add_argument('--confidence', type=float, required=True)
review_parser.add_argument('--evidence-pages', required=True)
review_parser.add_argument('--reasons', required=True)
review_parser.set_defaults(func=add_review)

args = parser.parse_args()
args.func(args)
