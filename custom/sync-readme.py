#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
将 custom/README_CUSTOM.md 幂等地合成到仓库根目录 README.md 顶部。
用于初次初始化以及每周同步上游 README.md 后自动保持差异化说明在最上方且零冲突。
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
README_PATH = ROOT / "README.md"
CUSTOM_PATH = ROOT / "custom" / "README_CUSTOM.md"

START_MARKER = "<!-- U60-CUSTOM-README:START -->"
END_MARKER = "<!-- U60-CUSTOM-README:END -->"


def main() -> int:
    if not README_PATH.is_file():
        sys.stderr.write(f"ERROR: 找不到 {README_PATH}\n")
        return 1
    if not CUSTOM_PATH.is_file():
        sys.stderr.write(f"ERROR: 找不到 {CUSTOM_PATH}\n")
        return 1

    readme_text = README_PATH.read_text(encoding="utf-8")
    custom_text = CUSTOM_PATH.read_text(encoding="utf-8").strip()

    # 移除已有的定制区块（确保幂等）
    pattern = re.compile(
        re.escape(START_MARKER) + r".*?" + re.escape(END_MARKER) + r"\s*",
        re.DOTALL,
    )
    upstream_body = pattern.sub("", readme_text, count=1).lstrip("\r\n")

    merged = f"{START_MARKER}\n{custom_text}\n{END_MARKER}\n\n{upstream_body}"
    if not merged.endswith("\n"):
        merged += "\n"

    if merged != readme_text:
        README_PATH.write_text(merged, encoding="utf-8", newline="\n")
        print(f"[OK] 已更新 {README_PATH} 顶部的定制差异化说明")
    else:
        print(f"[OK] {README_PATH} 定制说明已是最新，无需变更")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
