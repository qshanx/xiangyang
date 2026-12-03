#!/usr/bin/env python3
"""Run the desktop upload-history acceptance for the latest head of a pilot PR."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time


def command(args, cwd=None):
    return subprocess.check_output(args, cwd=cwd, text=True).strip()


def pr_metadata(args):
    data = json.loads(command([
        'gh', 'pr', 'view', str(args.pr), '--repo', args.repo, '--json',
        'state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid',
    ]))
    if (data['state'] != 'OPEN' or not data['isDraft'] or data['isCrossRepository']
            or data['baseRefName'] != 'main' or data['headRefName'] != args.branch):
        raise ValueError('Pilot requires the selected same-repository draft PR targeting main.')
    if not re.fullmatch(r'[a-f0-9]{40}', data['headRefOid']):
        raise ValueError('GitHub did not return a complete PR head SHA.')
    return data['headRefOid']


def validate(args, directory, sha):
    work = args.worktree
    if command(['git', 'branch', '--show-current'], work) or command(['git', 'status', '--porcelain'], work):
        raise ValueError('Use a clean, dedicated verification worktree.')
    command(['git', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
             'fetch', '--quiet', '--no-tags', 'origin', 'refs/heads/' + args.branch], work)
    if command(['git', 'rev-parse', 'FETCH_HEAD'], work) != sha:
        return 'superseded'
    command(['git', 'switch', '--quiet', '--detach', sha], work)
    if pr_metadata(args) != sha:
        return 'superseded'
    env = dict(os.environ)
    env.update(PHOTO_UPLOAD_RESUME_PILOT='1',
               PHOTO_UPLOAD_RESUME_EVIDENCE=str(directory),
               PHOTO_UPLOAD_RESUME_RECORDING=str(directory / 'recording.webm'))
    with (directory / 'run.log').open('w') as log:
        result = subprocess.run(
            ['bash', 'scripts/local-ci.sh', '--pr', str(args.pr), '--check', 'photo-desktop-postgres'],
            cwd=work, env=env, stdout=log, stderr=subprocess.STDOUT,
        )
    if result.returncode == 75 or pr_metadata(args) != sha:
        return 'superseded'
    expected = (directory / 'result.json', directory / 'resume.png', directory / 'recording.webm')
    if result.returncode or not all(f.is_file() and f.stat().st_size for f in expected):
        return 'fail'
    if not json.loads(expected[0].read_text()).get('resumed', {}).get('sameBatchAfterReturn'):
        return 'fail'
    command([
        'ffmpeg', '-v', 'error', '-y', '-i', str(expected[2]), '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(directory / 'resume.mp4'),
    ])
    return 'pass'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', required=True)
    parser.add_argument('--pr', type=int, required=True)
    parser.add_argument('--branch', required=True)
    parser.add_argument('--worktree', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--after', help='An already observed SHA to leave alone.')
    parser.add_argument('--interval', type=int, default=12)
    parser.add_argument('--once', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    args.output = args.output.resolve()
    args.output.mkdir(parents=True, exist_ok=True, mode=0o700)
    print(f'Watching {args.repo}#{args.pr} after {args.after or "none"}', flush=True)
    while True:
        sha = pr_metadata(args)
        directory = args.output / sha
        checkpoint = directory / 'status.json'
        if sha == args.after or (directory / 'complete').exists():
            time.sleep(max(3, args.interval))
            continue
        directory.mkdir(exist_ok=True, mode=0o700)
        print(f'GitHub PR head {sha}: validating', flush=True)
        if checkpoint.exists():
            proof_status = json.loads(checkpoint.read_text())['status']
        else:
            proof_status = validate(args, directory, sha)
            checkpoint.write_text(json.dumps({'pr': args.pr, 'sha': sha, 'status': proof_status}))
        print(f'{sha}: {proof_status}', flush=True)
        if proof_status == 'superseded' or pr_metadata(args) != sha:
            continue
        (directory / 'complete').touch()
        if args.once:
            return 0 if proof_status == 'pass' else 1


if __name__ == '__main__':
    raise SystemExit(main())
