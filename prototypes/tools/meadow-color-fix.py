#!/usr/bin/env python3
"""以 style-meadow 原型为准的颜色校正 codemod。
只处理 frontend/src 下的 .vue 文件；排除 LessonPractice.vue（含用户 WIP）。
variables.scss / global.scss 已手工校正，不在此脚本范围内。
"""
import re
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent.parent / "frontend" / "src"
EXCLUDE = {"LessonPractice.vue"}

# 旧色值 → 原型标准值（键统一大写，匹配时忽略大小写）
MAP = {
    # ── 旧中性灰 → 绿墨中性系 ──
    "#C0C4CC": "#A3B894", "#909399": "#A3B894", "#303133": "#2C4420",
    "#606266": "#6B8460", "#E4E7ED": "#DFEECB", "#EBEEF5": "#EAF4DA",
    "#DCDFE6": "#DFEECB", "#E0E0E0": "#DFEECB", "#E8E8E8": "#DFEECB",
    "#E4E4E4": "#DFEECB", "#D0D0D0": "#DFEECB", "#E2E8F0": "#DFEECB",
    "#CBD5E0": "#DFEECB", "#F0F0F0": "#EAF4DA", "#F5F5F5": "#F3FAE9",
    "#F9FAFB": "#F3FAE9", "#FAFAFA": "#F3FAE9", "#FAFAF8": "#F3FAE9",
    "#F8FAFB": "#F3FAE9", "#F5F7FA": "#EAF4DA", "#E8ECF0": "#EAF4DA",
    "#EDF0F3": "#EAF4DA", "#F4F4F2": "#EAF4DA", "#F2EFE9": "#EAF4DA",
    "#F8F8F8": "#F3FAE9", "#B0BEC5": "#A3B894", "#B0B8C0": "#A3B894",
    "#A0AEC0": "#A3B894", "#78909C": "#A3B894", "#728078": "#6B8460",
    "#6D7C70": "#6B8460", "#5A6A7A": "#6B8460", "#6B7A8A": "#6B8460",
    "#44534B": "#2C4420", "#33433A": "#2C4420", "#365341": "#2C4420",
    "#26332C": "#2C4420", "#2C3E50": "#2C4420", "#2C2C2C": "#2C4420",
    "#3D3D3D": "#2C4420", "#1A1A1A": "#2C4420",
    # ── 旧暖橙黄 → 朝阳橙系 ──
    "#FFB84D": "#FF9500", "#E6A030": "#FF7A00", "#FF9A3C": "#FFB400",
    "#E65100": "#FF7A00", "#FFA726": "#FFB400", "#FF8C00": "#FF8A00",
    "#FFD54F": "#FFD76E", "#FFC766": "#FFD76E", "#E96900": "#FF7A00",
    "#D88921": "#FF7A00", "#D6A751": "#FFB400", "#D4A844": "#FFB400",
    "#B85C00": "#9A6200", "#A66500": "#9A6200", "#9A5B00": "#9A6200",
    "#80653A": "#9A6200", "#7B5B14": "#9A6200", "#735522": "#9A6200",
    "#765F39": "#9A6200", "#7A5A3A": "#9A6200", "#5F4721": "#9A6200",
    "#FFF3E0": "#FFF6E0", "#FFFDF8": "#FFF6E0", "#FFFDFA": "#FFF6E0",
    "#FFFBF5": "#FFF6E0", "#FFFBF0": "#FFF6E0", "#FFFAF0": "#FFF6E0",
    "#FFF9EC": "#FFF6E0", "#FFF8E1": "#FFF6E0", "#FFF7E6": "#FFF6E0",
    "#FFF6E4": "#FFF6E0", "#FEFCF5": "#FFF6E0", "#F5E6D0": "#FFF6E0",
    "#F4EAD8": "#FFF6E0", "#FFF3D8": "#FFE1A8", "#FFF3D6": "#FFE1A8",
    "#FFF0D6": "#FFE1A8", "#FFEDC8": "#FFE1A8", "#FFE7BA": "#FFE1A8",
    "#FFE5AA": "#FFE1A8", "#FFE3AC": "#FFE1A8", "#FFE0B2": "#FFE1A8",
    "#FFDFA8": "#FFE1A8", "#EAD9B8": "#FFE1A8", "#F2D29A": "#FFE1A8",
    "#F0D8A8": "#FFE1A8", "#E8C87A": "#FFD76E", "#F0C77D": "#FFD76E",
    # ── 旧绿 → 新叶绿系 ──
    "#67C23A": "#7CB518", "#52B87A": "#7CB518", "#248454": "#5E9A0E",
    "#2E7D32": "#5E9A0E", "#1A6B3C": "#5E9A0E", "#6BAA10": "#5E9A0E",
    "#1F4F38": "#3F6212", "#17643E": "#3F6212", "#66BB6A": "#8CC63F",
    "#68D391": "#8CC63F", "#9BD652": "#8CC63F", "#A8D55C": "#8CC63F",
    "#A5D6A7": "#C6E39A", "#C8E6D0": "#C6E39A", "#D8EFDF": "#C6E39A",
    "#F0FAF4": "#F0F7E4", "#E9F7EF": "#F0F7E4", "#E8F5E9": "#F0F7E4",
    "#F0FFF4": "#F0F7E4", "#F0F9EB": "#F0F7E4", "#EDF8F1": "#EAF4DA",
    "#E8EDE9": "#EAF4DA", "#EEF0ED": "#EAF4DA", "#EDF1EE": "#EAF4DA",
    "#F5FBF5": "#F3FAE9", "#F5FAF6": "#F3FAE9", "#F8FAF8": "#F3FAE9",
    "#F4F7F5": "#F3FAE9", "#EFF6E2": "#EDF6E0", "#D5E6BD": "#DFEECB",
    "#E9F3D9": "#EAF4DA", "#93A98A": "#A3B894", "#B9CCAF": "#C6E39A",
    # ── 旧蓝 → 书本蓝系 ──
    "#409EFF": "#1E9BE0", "#2F6FDF": "#1778C7", "#2B6CB0": "#1778C7",
    "#2C5282": "#1778C7", "#42A5F5": "#1E9BE0", "#4299E1": "#1E9BE0",
    "#90CAF9": "#B3D9F2", "#E6F7FF": "#E8F5FD", "#ECF5FF": "#E8F5FD",
    "#E8F4FD": "#E8F5FD", "#F0F7FF": "#E8F5FD", "#F0F5FF": "#E8F5FD",
    "#F8FAFF": "#E8F5FD", "#E8EEF9": "#E8F5FD", "#D1E8FF": "#B3D9F2",
    "#1E4E9C": "#3F6212", "#E6A23C": "#FFB400", "#FAFBFC": "#F3FAE9",
    # 注：红色系（danger/错题语义）与图表分类色（紫/粉）不映射，保持原样。
}

# var(--color-brand-navy) 按语义分两类替换
NAVY_TEXT = {"AppNavbar.vue", "AppFooter.vue", "register.vue"}   # 标题文字 → 绿墨
NAVY_ICON = {"landing/index.vue", "Dashboard.vue"}               # 图标徽章 → 书本蓝深色

hex_re = re.compile("|".join(re.escape(k) for k in sorted(MAP, key=len, reverse=True)), re.IGNORECASE)

changed = {}
for f in sorted(SRC.rglob("*.vue")):
    if f.name in EXCLUDE:
        continue
    text = f.read_text(encoding="utf-8")
    orig = text
    text = hex_re.sub(lambda m: MAP[m.group(0).upper()], text)
    rel = str(f.relative_to(SRC))
    if "var(--color-brand-navy)" in text:
        if f.name in NAVY_TEXT:
            text = text.replace("var(--color-brand-navy)", "var(--color-brand-ink)")
        elif rel.replace("\\", "/") in ("views/landing/index.vue", "views/teacher/Dashboard.vue"):
            text = text.replace("var(--color-brand-navy)", "var(--color-brand-blue-dark)")
    if text != orig:
        f.write_text(text, encoding="utf-8")
        n = len(hex_re.findall(orig))
        changed[rel] = n

for rel, n in changed.items():
    print(f"{n:4d} 处  {rel}")
print(f"\n共修改 {len(changed)} 个文件，替换 {sum(changed.values())} 处")
