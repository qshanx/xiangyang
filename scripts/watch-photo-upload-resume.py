#!/usr/bin/env python3
"""Run the desktop upload-history acceptance for the latest head of a pilot PR."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time
from uuid import NAMESPACE_URL, uuid5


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


def notify(args, directory, sha, proof_status):
    note = (
        f'向阳 PR #{args.pr} · #1335 续学专项试跑 · {sha[:8]}\n'
        '这个功能修复错题本「上传记录」打开学过的题时没有「继续学习」入口。\n'
        '验收看三步：点「继续学习」回原辅导会话，刷新返回还是同一道题，'
        '再点「查看学习记录」能打开原来的完成记录。\n'
    )
    if proof_status == 'pass':
        note += '桌面 Chrome、真实 Nest、隔离 PostgreSQL、合成题图及受控模型。专项通过。附截图和本地浏览器录屏。'
        attachments = ('resume.png', 'resume.mp4')
    else:
        note += '本次专项未通过或材料不完整。请在该 PR 的试跑日志查看阻塞项。'
        attachments = ()
    note += '\n试跑 PR 保持草稿，等待人工验收。正式批次 CI 留到合并完成后。'
    outbox = [(proof_status, ['--text', note])]
    outbox.extend((name, ['--msg-type', 'file', '--file', './' + name]) for name in attachments)
    for purpose, fields in outbox:
        if pr_metadata(args) != sha:
            return False
        receipt = directory / f'ding-{purpose}.json'
        if receipt.exists():
            result = json.loads(receipt.read_text())
        else:
            key = str(uuid5(NAMESPACE_URL, f'https://github.com/{args.repo}/pull/{args.pr}/{sha}/{purpose}'))
            result = json.loads(command([
                'dws', 'chat', '+messages-send', '--as', 'user', '--user-query', args.ding_user,
                '--idempotency-key', key, '--format', 'json', '--yes', *fields,
            ], directory))
            receipt.write_text(json.dumps(result, ensure_ascii=False))
        task = result.get('sendReceipt', {}).get('openTaskId')
        if not result.get('ok') or not task:
            raise RuntimeError(f'DingTalk did not accept {purpose}. See the saved receipt.')
        for _ in range(5):
            delivery = json.loads(command([
                'dws', 'chat', 'message', 'query-send-status', '--open-task-id', task, '--format', 'json',
            ]))
            state = delivery.get('result', {}).get('sendStatus')
            if state == 'SUCCESS':
                print(f'DingTalk {purpose}: SUCCESS', flush=True)
                break
            if state in {'FAILED', 'FAIL', 'CANCELLED'}:
                raise RuntimeError(f'DingTalk {purpose}: {state}')
            time.sleep(2)
        else:
            raise RuntimeError(f'DingTalk {purpose}: delivery status not confirmed.')
    return True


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
    env.update(PHOTO_UPLOAD_RESUME_EVIDENCE=str(directory),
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
    parser.add_argument('--ding-user', help='Explicitly authorized recipient for this local pilot.')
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
        if args.ding_user and not notify(args, directory, sha, proof_status):
            continue
        (directory / 'complete').touch()
        if args.once:
            return 0 if proof_status == 'pass' else 1


if __name__ == '__main__':
    raise SystemExit(main())
