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
        if args and args[0] in ('--plan', '--verify', '--check', '--partial'):
            continue
        try:
            plan = json.loads(run(['node', 'scripts/local-ci-plan.mjs'], target))
        except (OSError, subprocess.SubprocessError, ValueError):
            return '无法可靠读取 CI 计划，禁止盲目启动；请先运行 --plan。'
        if plan.get('blocked') or plan.get('scope') == 'full' or 'full' in plan.get('components', []):
            return '默认 CI 计划将全量执行或范围未明确：' + str(plan.get('reason', 'full'))
    return None


def main():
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
            ' 先核对 --plan，普通改动用受影响组件的部分 CI。不要改写命令或关闭钩子绕过；确需全量时请阿磊核对后在终端手动运行。'
        }}, ensure_ascii=False))


if __name__ == '__main__':
    main()
