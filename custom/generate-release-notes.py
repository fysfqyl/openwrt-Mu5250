#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自动生成 GitHub Release 中文更新说明：
对比本仓库上一版已发布 Release 与本次云编译构建的差异，自动汇总：
1. 组件版本变更对照表（源仓库、OpenClash、Meta 内核、4 个 Geo 数据库、安装包体积）
2. 上游仓库 Jack-bin183/openwrt-Mu5250 的新增提交明细与 Compare 链接
3. OpenClash (dev) 的新增提交明细与 Compare 链接
4. 本仓库定制层 (custom/ 与 .github/) 的新增改动（如有）
"""

import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = pathlib.Path(__file__).resolve().parent.parent
META_MARKER_RE = re.compile(r"<!--\s*U60-RELEASE-META:\s*(\{.*?\})\s*-->", re.DOTALL)


def gh_api_get(url: str, token: str):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "u60-openwrt-release-notes",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
        sys.stderr.write(f"[WARN] GitHub API 请求失败 ({url}): {exc}\n")
        return None


def parse_env_file(path: pathlib.Path) -> dict:
    data = {}
    if not path.is_file():
        return data
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        data[k.strip()] = v.strip().strip('"').strip("'")
    return data


def find_previous_release(repo: str, current_tag: str, token: str):
    releases = gh_api_get(f"https://api.github.com/repos/{repo}/releases?per_page=15", token)
    if not isinstance(releases, list):
        return None
    for rel in releases:
        if rel.get("draft"):
            continue
        if rel.get("tag_name") == current_tag:
            continue
        return rel
    return None


def parse_prev_release_meta(prev_rel: dict) -> dict:
    """优先读取隐藏 JSON 元数据，向下兼容正则解析早期已发布的 Release 正文。"""
    body = prev_rel.get("body") or ""
    meta = {
        "tag": prev_rel.get("tag_name", ""),
        "html_url": prev_rel.get("html_url", ""),
        "published_at": prev_rel.get("published_at", ""),
    }

    m_json = META_MARKER_RE.search(body)
    if m_json:
        try:
            parsed = json.loads(m_json.group(1))
            if isinstance(parsed, dict):
                meta.update(parsed)
                return meta
        except json.JSONDecodeError:
            pass

    def rx_first(pattern: str) -> str:
        m = re.search(pattern, body)
        return m.group(1).strip() if m else ""

    meta["head_sha"] = rx_first(r"本仓提交\*\*：`([0-9a-fA-F]{7,40})`")
    meta["upstream_sha"] = rx_first(r"https://github\.com/Jack-bin183/openwrt-Mu5250/commit/([0-9a-fA-F]{7,40})")
    meta["oc_branch"] = rx_first(r"vernesong/OpenClash@(dev|master)") or "dev"
    meta["oc_sha"] = rx_first(r"https://github\.com/vernesong/OpenClash/commit/([0-9a-fA-F]{7,40})")
    meta["core_version"] = rx_first(r"内置 (?:OpenClash [^：]*内核|Mihomo 内核)\*\*：`([^`]+)`")
    meta["core_sha256"] = rx_first(r"SHA256:\s*`([0-9a-fA-F]{8,64})")
    size_str = rx_first(r"内置安装包体积\*\*：([0-9.]+)\s*MiB")
    meta["pkg_size_mib"] = float(size_str) if size_str else None
    meta["geo"] = {
        "Country.mmdb": rx_first(r"`Country\.mmdb`：`([0-9a-fA-F]{8,64})"),
        "GeoIP.dat": rx_first(r"`GeoIP\.dat`：`([0-9a-fA-F]{8,64})"),
        "GeoSite.dat": rx_first(r"`GeoSite\.dat`：`([0-9a-fA-F]{8,64})"),
        "ASN.mmdb": rx_first(r"`ASN\.mmdb`：`([0-9a-fA-F]{8,64})"),
    }
    return meta


def sha_same(a: str, b: str) -> bool:
    if not a or not b:
        return False
    a_l, b_l = a.lower(), b.lower()
    n = min(len(a_l), len(b_l))
    return n >= 7 and a_l[:n] == b_l[:n]


def fetch_github_compare(owner_repo: str, base_sha: str, head_sha: str, token: str):
    """通过 GitHub Compare API 获取 base..head 之间的提交列表。"""
    if not base_sha or not head_sha or sha_same(base_sha, head_sha):
        return {"status": "identical", "total": 0, "commits": [], "files_count": 0}
    data = gh_api_get(f"https://api.github.com/repos/{owner_repo}/compare/{base_sha}...{head_sha}", token)
    if not isinstance(data, dict):
        return None
    commits_out = []
    for c in data.get("commits", []):
        sha = c.get("sha", "")
        c_info = c.get("commit", {}) or {}
        msg = (c_info.get("message") or "").strip()
        subject = msg.splitlines()[0].strip() if msg else "(no message)"
        parents = c.get("parents", []) or []
        date_raw = ((c_info.get("committer") or {}).get("date") or (c_info.get("author") or {}).get("date") or "")
        date_short = date_raw[:10] if len(date_raw) >= 10 else ""
        commits_out.append({
            "sha": sha,
            "short": sha[:8],
            "subject": subject,
            "date": date_short,
            "url": c.get("html_url") or f"https://github.com/{owner_repo}/commit/{sha}",
            "is_merge": len(parents) > 1,
        })
    return {
        "status": data.get("status", "ahead"),
        "total": data.get("total_commits", len(commits_out)),
        "commits": commits_out,
        "files_count": len(data.get("files", []) or []),
    }


def fallback_local_git_log(base_sha: str, head_sha: str, owner_repo: str, paths=None):
    """GitHub Compare API 不可用时的本地 git log 兜底。"""
    if not base_sha or not head_sha or sha_same(base_sha, head_sha):
        return []
    cmd = ["git", "log", "--no-merges", "--pretty=format:%H%x1f%cs%x1f%s", f"{base_sha}..{head_sha}"]
    if paths:
        cmd.append("--")
        cmd.extend(paths)
    try:
        res = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, check=False)
        if res.returncode != 0:
            return []
    except OSError:
        return []
    items = []
    for line in res.stdout.splitlines():
        parts = line.split("\x1f", 2)
        if len(parts) != 3:
            continue
        sha, dt, subj = parts
        items.append({
            "sha": sha,
            "short": sha[:8],
            "date": dt,
            "subject": subj.strip(),
            "url": f"https://github.com/{owner_repo}/commit/{sha}",
            "is_merge": False,
        })
    return items


def format_commit_list(commits: list, max_items: int, compare_url: str, compare_label: str) -> list:
    lines = []
    # 过滤纯 Merge 提交（若全部都是 merge 则保留）
    non_merge = [c for c in commits if not c.get("is_merge")]
    display = non_merge if non_merge else commits
    # 最新提交排在最前
    display = list(reversed(display))

    for c in display[:max_items]:
        dt_part = f"（{c['date']}）" if c.get("date") else ""
        lines.append(f"- [`{c['short']}`]({c['url']}) {c['subject']}{dt_part}")
    if len(display) > max_items:
        lines.append(f"- *…其余 {len(display) - max_items} 条提交请查看下方完整对比链接*")
    if compare_url:
        lines.append(f"- 🔗 [{compare_label}]({compare_url})")
    return lines


def build_changelog_section(
    repo: str,
    upstream_repo: str,
    prev: dict,
    cur_meta: dict,
    token: str,
) -> list:
    if not prev:
        return [
            "### 🆕 更新说明",
            "",
            "> 本次为首次发布（未找到更早的已发布 Release 用于对比）。",
            "",
        ]

    prev_tag = prev.get("tag") or "上一版"
    prev_url = prev.get("html_url") or f"https://github.com/{repo}/releases/tag/{prev_tag}"
    lines = [
        f"### 🆕 相比上一版（[`{prev_tag}`]({prev_url})）更新说明",
        "",
    ]

    # 1. 拉取上游与 OpenClash Compare 信息
    prev_up = prev.get("upstream_sha", "")
    cur_up = cur_meta["upstream_sha"]
    up_cmp = fetch_github_compare(upstream_repo, prev_up, cur_up, token)
    if up_cmp is None and prev_up and cur_up and not sha_same(prev_up, cur_up):
        local_commits = fallback_local_git_log(prev_up, cur_up, upstream_repo)
        if local_commits:
            up_cmp = {"status": "ahead", "total": len(local_commits), "commits": list(reversed(local_commits)), "files_count": 0}

    prev_oc = prev.get("oc_sha", "")
    cur_oc = cur_meta["oc_sha"]
    prev_oc_branch = prev.get("oc_branch", "")
    cur_oc_branch = cur_meta["oc_branch"]
    oc_cmp = None
    if prev_oc and cur_oc and cur_oc != "unknown":
        oc_cmp = fetch_github_compare("vernesong/OpenClash", prev_oc, cur_oc, token)

    # 2. 组件版本变更对照表
    def fmt_sha(s: str) -> str:
        return f"`{s[:8]}`" if s and s != "unknown" else "未知"

    # 上游状态
    if sha_same(prev_up, cur_up):
        up_status = "⚪ 无变更"
    elif up_cmp and up_cmp.get("commits"):
        non_m = [c for c in up_cmp["commits"] if not c.get("is_merge")]
        cnt = len(non_m) if non_m else len(up_cmp["commits"])
        up_status = f"🆕 新增 {cnt} 条提交"
    else:
        up_status = "🆕 已更新"

    # OpenClash 状态
    if prev_oc_branch and prev_oc_branch != cur_oc_branch:
        oc_status = f"🔄 切换分支 `{prev_oc_branch}` → `{cur_oc_branch}`"
    elif sha_same(prev_oc, cur_oc):
        oc_status = "⚪ 无变更"
    elif oc_cmp and oc_cmp.get("commits"):
        non_m = [c for c in oc_cmp["commits"] if not c.get("is_merge")]
        cnt = len(non_m) if non_m else len(oc_cmp["commits"])
        oc_status = f"🆕 新增 {cnt} 条提交"
    else:
        oc_status = "🆕 已更新"

    # 内核状态
    prev_core_v = prev.get("core_version") or "未知"
    prev_core_sha = prev.get("core_sha256") or ""
    cur_core_v = cur_meta["core_version"]
    cur_core_sha = cur_meta["core_sha256"]
    if prev_core_v == cur_core_v and sha_same(prev_core_sha, cur_core_sha):
        core_status = "⚪ 无变更"
    else:
        core_status = "🆕 已更新"

    # Geo 4 项逐个比对
    prev_geo = prev.get("geo") or {}
    cur_geo = cur_meta["geo"]
    changed_geo = [name for name, sha in cur_geo.items() if not sha_same(prev_geo.get(name, ""), sha)]
    if not changed_geo:
        geo_status = "⚪ 4 项均无变更"
    elif len(changed_geo) == len(cur_geo):
        geo_status = "🆕 全部 4 项均已更新"
    else:
        geo_status = "🆕 更新: " + ", ".join(f"`{g}`" for g in changed_geo)

    # 体积对比
    prev_sz = prev.get("pkg_size_mib")
    cur_sz = cur_meta["pkg_size_mib"]
    if prev_sz is not None:
        delta = cur_sz - prev_sz
        if abs(delta) < 0.005:
            sz_status = "⚪ 持平"
        else:
            sign = "+" if delta > 0 else ""
            sz_status = f"`{sign}{delta:.2f} MiB`"
        prev_sz_cell = f"{prev_sz:.2f} MiB"
    else:
        prev_sz_cell = "未知"
        sz_status = "—"

    lines.extend([
        f"| 对比项 | 上一版 (`{prev_tag}`) | 本次构建 | 变化 |",
        "| :--- | :--- | :--- | :--- |",
        f"| **源仓库 (`{upstream_repo}`)** | {fmt_sha(prev_up)} | {fmt_sha(cur_up)} | {up_status} |",
        f"| **OpenClash 插件** | `{prev_oc_branch or '?'}` {fmt_sha(prev_oc)} | `{cur_oc_branch}` {fmt_sha(cur_oc)} | {oc_status} |",
        f"| **预置 Meta 内核** | `{prev_core_v}` | `{cur_core_v}` | {core_status} |",
        f"| **MetaCubeX Geo 数据库** | 4 项全量 | 4 项全量 | {geo_status} |",
        f"| **安装包体积** | {prev_sz_cell} | {cur_sz:.2f} MiB | {sz_status} |",
        "",
    ])

    # 3. 源仓库新增提交明细
    lines.append(f"#### 📦 源仓库 `{upstream_repo}` 更新内容")
    if sha_same(prev_up, cur_up):
        lines.append(f"- 源仓库自上一版（`{prev_up[:8]}`）以来**无新增提交**，本次为常规周更（同步最新 OpenClash / Meta 内核 / Geo 规则库）。")
    else:
        up_compare_url = f"https://github.com/{upstream_repo}/compare/{prev_up[:12]}...{cur_up[:12]}" if prev_up else ""
        if up_cmp and up_cmp.get("commits"):
            lines.extend(format_commit_list(
                up_cmp["commits"],
                max_items=30,
                compare_url=up_compare_url,
                compare_label=f"查看上游完整代码差异 ({prev_up[:8]}...{cur_up[:8]})",
            ))
        elif up_compare_url:
            lines.append(f"- 源仓库基准已从 `{prev_up[:8]}` 更新至 `{cur_up[:8]}`。")
            lines.append(f"- 🔗 [查看上游完整代码差异 ({prev_up[:8]}...{cur_up[:8]})]({up_compare_url})")
        else:
            lines.append(f"- 源仓库基准：`{cur_up[:8]}`。")
    lines.append("")

    # 4. OpenClash 新增提交明细
    if prev_oc and cur_oc and cur_oc != "unknown" and not sha_same(prev_oc, cur_oc):
        oc_compare_url = f"https://github.com/vernesong/OpenClash/compare/{prev_oc[:12]}...{cur_oc[:12]}"
        lines.append(f"#### 🧩 OpenClash (`vernesong/OpenClash@{cur_oc_branch}`) 更新内容")
        if oc_cmp and oc_cmp.get("commits"):
            lines.extend(format_commit_list(
                oc_cmp["commits"],
                max_items=15,
                compare_url=oc_compare_url,
                compare_label=f"查看 OpenClash 完整提交差异 ({prev_oc[:8]}...{cur_oc[:8]})",
            ))
        else:
            lines.append(f"- OpenClash 已更新：`{prev_oc[:8]}` → `{cur_oc[:8]}`。")
            lines.append(f"- 🔗 [查看 OpenClash 完整提交差异]({oc_compare_url})")
        lines.append("")

    # 5. 本仓定制层变更（仅检测 custom/ 和 .github/，排除纯上游同步）
    prev_head = prev.get("head_sha", "")
    cur_head = cur_meta["head_sha"]
    if prev_head and cur_head and not sha_same(prev_head, cur_head):
        custom_commits = fallback_local_git_log(prev_head, cur_head, repo, paths=["custom/", ".github/"])
        if custom_commits:
            lines.append("#### 🛠️ 本仓库定制脚本 / 工作流变更")
            lines.extend(format_commit_list(
                list(reversed(custom_commits)),
                max_items=10,
                compare_url=f"https://github.com/{repo}/compare/{prev_head[:12]}...{cur_head[:12]}",
                compare_label=f"查看本仓完整变更 ({prev_head[:8]}...{cur_head[:8]})",
            ))
            lines.append("")

    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description="生成带上一版对比更新说明的 GitHub Release Notes")
    ap.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", "fysfqyl/openwrt-Mu5250"))
    ap.add_argument("--tag", required=True)
    ap.add_argument("--upstream-repo", default="Jack-bin183/openwrt-Mu5250")
    ap.add_argument("--upstream-sha", required=True)
    ap.add_argument("--head-sha", required=True)
    ap.add_argument("--oc-sha", default="unknown")
    ap.add_argument("--oc-branch", default="dev")
    ap.add_argument("--meta-file", default=str(ROOT / "build" / "custom-meta.env"))
    ap.add_argument("--dist-dir", default=str(ROOT / "dist"))
    ap.add_argument("--output", default=str(ROOT / "build" / "release-notes.md"))
    args = ap.parse_args()

    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    env_meta = parse_env_file(pathlib.Path(args.meta_file))

    dist_dir = pathlib.Path(args.dist_dir)
    tar_path = dist_dir / "u60pro-openwrt-25.12.6-universal.tar.gz"
    sha_path = dist_dir / "u60pro-openwrt-25.12.6-universal.tar.gz.sha256"

    pkg_sha256 = sha_path.read_text(encoding="utf-8").split()[0] if sha_path.is_file() else "unknown"
    pkg_size_mib = tar_path.stat().st_size / 1048576.0 if tar_path.is_file() else 0.0

    cst = timezone(timedelta(hours=8))
    build_time_cn = datetime.now(cst).strftime("%Y-%m-%d %H:%M:%S CST")

    cur_meta = {
        "tag": args.tag,
        "head_sha": args.head_sha,
        "upstream_sha": args.upstream_sha,
        "oc_branch": args.oc_branch,
        "oc_sha": args.oc_sha,
        "core_ref": env_meta.get("CORE_REF", "core"),
        "core_version": env_meta.get("CORE_VERSION", "unknown"),
        "core_sha256": env_meta.get("CORE_SHA256", ""),
        "geo_build_utc": env_meta.get("GEO_BUILD_UTC", ""),
        "geo": {
            "Country.mmdb": env_meta.get("COUNTRY_SHA256", ""),
            "GeoIP.dat": env_meta.get("GEOIP_SHA256", ""),
            "GeoSite.dat": env_meta.get("GEOSITE_SHA256", ""),
            "ASN.mmdb": env_meta.get("ASN_SHA256", ""),
        },
        "pkg_size_mib": round(pkg_size_mib, 2),
        "pkg_sha256": pkg_sha256,
    }

    prev_rel = find_previous_release(args.repo, args.tag, token)
    prev_meta = parse_prev_release_meta(prev_rel) if prev_rel else None

    changelog_lines = build_changelog_section(
        repo=args.repo,
        upstream_repo=args.upstream_repo,
        prev=prev_meta,
        cur_meta=cur_meta,
        token=token,
    )

    oc_sha_short = args.oc_sha[:8] if args.oc_sha and args.oc_sha != "unknown" else "unknown"
    oc_link = (
        f"[`vernesong/OpenClash@{args.oc_branch} ({oc_sha_short})`](https://github.com/vernesong/OpenClash/commit/{args.oc_sha})"
        if args.oc_sha and args.oc_sha != "unknown"
        else f"`vernesong/OpenClash@{args.oc_branch}`"
    )

    body_lines = [
        "## ZTE U60 Pro (MU5250) 定制 OpenWrt 25.12.6 云编译构建",
        "",
        f"- **构建时间**：{build_time_cn}",
        f"- **本仓提交**：`{args.head_sha[:8]}`",
        f"- **源仓库基准**：[`{args.upstream_repo}@{args.upstream_sha[:8]}`](https://github.com/{args.upstream_repo}/commit/{args.upstream_sha})",
        f"- **OpenClash 源码**：{oc_link}",
        f"- **内置 OpenClash {args.oc_branch} 配套 Meta 内核**：`{cur_meta['core_version']}`（`vernesong/OpenClash@{cur_meta['core_ref']} {args.oc_branch}/meta/clash-linux-arm64.tar.gz`，二进制 SHA256: `{cur_meta['core_sha256'][:16]}...`）",
        f"- **内置安装包体积**：{pkg_size_mib:.2f} MiB",
        f"- **安装包 SHA256**：`{pkg_sha256}`",
        "",
        *changelog_lines,
        "### 本次构建已生效的定制项（均已通过终验脚本断言）",
        "",
        "1. **TCP 缓冲区甜点档**（`99-u60-perf.conf` 与 `u60-perf-tune.sh` 双重对齐）：",
        "   - `tcp_rmem = 4096 131072 16777216`（接收 16 MB 满速）",
        "   - `tcp_wmem = 4096 131072 8388608`（发送 8 MB）",
        "   - `tcp_limit_output_bytes = 524288`（512 KB）",
        "   - `tcp_notsent_lowat = 131072`（128 KB）",
        "2. **纯净官方 OpenClash**：",
        "   - 已彻底移除源仓库 DNS 覆写脚本与自定义防火墙脚本，解除开机强制还原与 `u60-ipacm` 静默改写；",
        "   - 升级旧固件时自动识别并清理源仓库残留脚本，还原为官方空白模板。",
        f"3. **MetaCubeX 4 大完整版 Geo 数据库预置**（UTC `{cur_meta['geo_build_utc']}`，UCI 订阅源为 `testingcf.jsdelivr.net` CF 加速全量版）：",
        f"   - `Country.mmdb`：`{cur_meta['geo']['Country.mmdb'][:16]}...`",
        f"   - `GeoIP.dat`：`{cur_meta['geo']['GeoIP.dat'][:16]}...`",
        f"   - `GeoSite.dat`：`{cur_meta['geo']['GeoSite.dat'][:16]}...`",
        f"   - `ASN.mmdb`：`{cur_meta['geo']['ASN.mmdb'][:16]}...`",
        "",
        "### 刷入 / 保留配置升级命令",
        "",
        "#### 方式一：局域网 HTTP 刷入（推荐）",
        "将本 Release 的 `u60pro-openwrt-25.12.6-universal.tar.gz`、`.sha256`、`u60-install.sh` 下载到电脑同一目录，执行 `python3 -m http.server 8000`，在 U60 Pro WebSSH 运行：",
        "```sh",
        'U="http://192.168.0.x:8000" && wget -qO- "$U/u60-install.sh" | sh -s -- --base-url "$U"',
        "```",
        "",
        "#### 方式二：离线文件刷入",
        "将安装包与 `u60-install.sh` 传至设备 `/data/` 目录后运行：",
        "```sh",
        "sh /data/u60-install.sh --file /data/u60pro-openwrt-25.12.6-universal.tar.gz",
        "```",
        "",
        f"<!-- U60-RELEASE-META: {json.dumps(cur_meta, ensure_ascii=False, separators=(',', ':'))} -->",
        "",
    ]

    out_path = pathlib.Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(body_lines), encoding="utf-8", newline="\n")
    print(f"[OK] 已生成 Release Notes: {out_path} (prev={prev_meta['tag'] if prev_meta else 'none'})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
