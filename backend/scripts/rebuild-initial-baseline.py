#!/usr/bin/env python3
"""Reproduce the baseline from a pinned Git snapshot; --check never writes it."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
backend = Path(__file__).resolve().parents[1]
source = 'b97bed83b946f74dedf82b1500b0fcd20e5ff0b9:backend/prisma/schema.prisma'
prisma = os.environ.get('PRISMA_BIN', str(backend / 'node_modules/.bin/prisma'))
version = subprocess.check_output([prisma, 'version'], text=True)
if not re.search(r'^prisma\s+: 5\.22\.0$', version, re.M):
    raise SystemExit('Requires Prisma 5.22.0')
snapshot = subprocess.check_output(['git', 'show', source], cwd=backend)
with tempfile.TemporaryDirectory(prefix='xiangyang-baseline-source-') as tmp:
    schema = Path(tmp) / 'schema.prisma'
    schema.write_bytes(snapshot)
    sql = subprocess.check_output([prisma, 'migrate', 'diff', '--from-empty',
                                   '--to-schema-datamodel', str(schema), '--script'], text=True)
# The initial snapshot already includes the six July incremental migrations.
# Exclude their three tables (including indexes/FKs) and two sources columns.
blocks = []
for block in re.split(r'(?=-- (?:CreateTable|CreateIndex|AddForeignKey)\n)', sql):
    if any('"' + table + '"' in block for table in
           ('study_tasks_daily', 'task_feedback', 'chat_message_feedback_v2')):
        continue
    if re.search(r'CREATE TABLE "chat_messages(?:_v2)?"', block):
        block = re.sub(r'^    "sources" JSONB,\n', '', block, flags=re.M)
    blocks.append(block)
result = ('-- Reconstructed pre-incremental baseline. See '
          'docs/audits/2026-09-21-rag-baseline/README.md.\n\n' + ''.join(blocks))
target = backend / 'prisma/migrations/20260701000000_initial_baseline/migration.sql'
if args.check:
    if target.read_text() != result:
        raise SystemExit('Baseline differs from pinned reconstruction')
    print('Baseline matches pinned reconstruction (Prisma 5.22.0).')
else:
    target.write_text(result)
