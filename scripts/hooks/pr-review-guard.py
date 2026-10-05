#!/usr/bin/env python3
"""Prevent common direct PR commands; authoritative review remains in verified-pr.sh."""
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys


def common(cwd):
    try:
        value = subprocess.check_output(['git', 'rev-parse', '--git-common-dir'], cwd=cwd,
                                        text=True, stderr=subprocess.DEVNULL, timeout=5).strip()
        return Path(cwd, value).resolve()
    except (OSError, subprocess.SubprocessError):
        return None


def inspect(command, cwd, repository):
    lexer = shlex.shlex(command, posix=True, punctuation_chars=';&|()<>\n')
    lexer.whitespace = ' \t\r'
    lexer.whitespace_split = True
    segment = []
    for token in list(lexer) + [';']:
        if token and all(c in ';&|()\n' for c in token):
            words, segment = segment, []
            if not words:
                continue
            if words[0] == 'cd' and len(words) == 2:
                cwd = str(Path(cwd, words[1]).resolve())
                continue
            if Path(words[0]).name in ('bash', 'sh', 'zsh'):
                for i, word in enumerate(words[1:], 1):
                    if word.startswith('-') and 'c' in word and i + 1 < len(words):
                        if inspect(words[i + 1], cwd, repository):
                            return True
            start = 0
            while start < len(words) and ('=' in words[start] or words[start] in ('env', 'command', 'exec', 'nohup')):
                start += 1
            if common(cwd) == repository and repository is not None and start < len(words):
                invocation = words[start:]
                if Path(invocation[0]).name == 'gh' and invocation[1:3] == ['pr', 'create']:
                    return True
                if Path(invocation[0]).name == 'gh' and invocation[1:3] == ['pr', 'merge']:
                    return True
        else:
            segment.append(token)
    return False


def main():
    event = json.load(sys.stdin)
    data = event.get('tool_input', {})
    command = data.get('command', data.get('cmd', ''))
    if not isinstance(command, str):
        return
    cwd = data.get('workdir') or data.get('cwd') or event.get('cwd') or os.getcwd()
    try:
        blocked = inspect(command, cwd, common(Path(__file__).resolve().parents[2]))
    except ValueError:
        blocked = 'gh pr create' in command or 'gh pr merge' in command
    if blocked:
        print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse',
              'permissionDecision': 'deny', 'permissionDecisionReason':
              '阿磊的 PR 审查规则：请使用 bash scripts/verified-pr.sh create/merge；该入口自动进行独立 Spec 与 Standards 审查。入口故障由 AI 修复，不能改用直接 gh 命令。合并仍需独立授权。'}}, ensure_ascii=False))


if __name__ == '__main__':
    main()
