#!/usr/bin/env python3
"""Codex PreToolUse guard for accidental full CI (not a shell security boundary)."""
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys


def run(args, cwd):
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    if args[0] == 'git':
        # Repository discovery must not depend on mutable host configuration.
        env.update(GIT_CONFIG_GLOBAL='/dev/null', GIT_CONFIG_SYSTEM='/dev/null',
                   GIT_CONFIG_NOSYSTEM='1', GIT_ATTR_NOSYSTEM='1',
                   GIT_CONFIG_PARAMETERS="'core.attributesFile=/dev/null'")
    else:
        # The planner must retain caller ignore rules, while repository locator
        # variables remain cleared so inspection follows the requested cwd.
        env.update({k: v for k, v in os.environ.items()
                    if k.startswith('GIT_CONFIG_') or k in ('GIT_ATTR_NOSYSTEM', 'GIT_EXEC_PATH')})
    return subprocess.check_output(args, cwd=cwd, env=env, text=True,
                                   stderr=subprocess.DEVNULL, timeout=8).strip()


def common_dir(cwd):
    try:
        return Path(cwd, run(['git', 'rev-parse', '--git-common-dir'], cwd)).resolve()
    except (OSError, subprocess.SubprocessError):
        return None


def inspect(command, cwd, repository):
    if 'local-ci.sh' not in command:
        return None
    lexer = shlex.shlex(command, posix=True, punctuation_chars=';&|()<>\n')
    lexer.whitespace = ' \t\r'  # Preserve newlines as command boundaries.
    lexer.whitespace_split = True
    tokens = list(lexer)
    segments, segment = [], []
    for token in tokens + [';']:
        if token and all(c in ';&|()\n' for c in token):
            if segment:
                segments.append(segment)
            segment = []
        else:
            segment.append(token)
    for words in segments:
        if words[0] == 'cd' and len(words) == 2:
            cwd = str(Path(cwd, words[1]).resolve())
            continue
        # Handle common shell -c wrappers without executing their contents.
        if Path(words[0]).name in ('bash', 'zsh', 'sh'):
            for i, word in enumerate(words[1:], 1):
                if word.startswith('-') and 'c' in word and i + 1 < len(words):
                    reason = inspect(words[i + 1], cwd, repository)
                    if reason:
                        return reason
        # Only executable invocations, not rg/cat/echo references to the script.
        start = 0
        while start < len(words) and ('=' in words[start] or Path(words[start]).name in ('env', 'exec', 'command', 'nohup', 'bash', 'sh', 'zsh')):
            start += 1
        if start >= len(words) or Path(words[start]).name != 'local-ci.sh':
            continue
        script = Path(cwd, words[start]).resolve()
        target = script.parent.parent
        if common_dir(target) != repository or repository is None:
            continue
        args = words[start + 1:]
        if '--full' in args:
            return '显式 --full 已拦截；--reason 不是人工授权。'
        # Partial coverage is already enforced by the authoritative CI entry.
        # Replanning here duplicates work and can time out or reject a valid
        # partial plan from another worktree. It must not require a human click.
        if args and args[0] in ('--plan', '--verify', '--check', '--partial'):
            continue
        try:
            plan = json.loads(run(['node', 'scripts/local-ci-plan.mjs'], target))
        except (OSError, subprocess.SubprocessError, ValueError):
            return '无法可靠读取默认 CI 计划；AI 应核对入口和变更范围，使用正式部分入口，不要求用户手工执行。'
        if plan.get('blocked') or plan.get('scope') == 'full' or 'full' in plan.get('components', []):
            return '默认 CI 计划将全量执行或范围未明确：' + str(plan.get('reason', 'full'))
    return None


def main():
    # Shared runtime switch survives across this repository's worktrees.
    if (Path(__file__).resolve().parents[2] / '.runtime/local-ci/automatic-paused').exists():
        return
    event = json.load(sys.stdin)
    data = event.get('tool_input', {})
    command = data.get('command', data.get('cmd', ''))
    if not isinstance(command, str):
        return
    cwd = data.get('workdir') or data.get('cwd') or event.get('cwd') or os.getcwd()
    repository = common_dir(Path(__file__).resolve().parents[2])
    try:
        reason = inspect(command, cwd, repository)
    except ValueError:
        reason = 'CI 命令无法解析，请拆成独立的 bash scripts/local-ci.sh 命令。' if 'local-ci.sh' in command else None
    if reason:
        print(json.dumps({'hookSpecificOutput': {
            'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
            'permissionDecisionReason': '阿磊的 CI 节约钩子：' + reason +
            ' 正常部分 CI 已有持续授权，AI 应自主核对并执行。入口问题由 AI 修复，不要求阿磊手工跑命令；全量仍需阿磊对本次任务明确同意。'
        }}, ensure_ascii=False))


if __name__ == '__main__':
    main()
