#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""ZTE U60 Pro (MU5250) GitHub Actions 构建期自定义选项应用与产物校验工具。"""

from __future__ import annotations

import argparse
import difflib
import pathlib
import re
import subprocess
import sys
import tarfile

# 放宽 TCP 缓冲区上限方案：rmem 6MB / wmem 2MB / max 8MB
TCP_BUFFER_RELAXED = {
    "net.core.rmem_max": "8388608",
    "net.core.wmem_max": "8388608",
    "net.core.rmem_default": "262144",
    "net.core.wmem_default": "131072",
    "net.ipv4.tcp_rmem": "4096 131072 6291456",
    "net.ipv4.tcp_wmem": "4096 65536 2097152",
    "net.ipv4.tcp_limit_output_bytes": "262144",
    "net.ipv4.tcp_notsent_lowat": "131072",
}

TCP_BUFFER_KEYS = tuple(TCP_BUFFER_RELAXED.keys())

OPENCLASH_MODES = {
    "disable_all": "彻底禁用整个 openclash_custom_overwrite.sh",
    "no_dns_keep_filter": "仅禁用 DNS 覆写，保留测速域名 fake-ip-filter 优化",
    "upstream": "保持上游原样",
}

TCP_MODES = {
    "relaxed_6m_2m_8m": "放宽上限 (rmem 6MB / wmem 2MB / max 8MB)",
    "stock_unlimited": "解除所有限制到原厂",
    "upstream": "保持上游原样",
}

# 彻底禁用时写入的无操作覆写脚本模板
OPENCLASH_DISABLED_SCRIPT = """#!/bin/sh
. /usr/share/openclash/ruby.sh
. /usr/share/openclash/log.sh
. /lib/functions.sh

# Build-time customization (openclash_overwrite_mode=disable_all):
# Disabled U60 custom OpenClash overwrite script completely.

exit 0
"""

# boot-takeover/launch-custom.sh 中上游同步 OpenClash 自定义脚本的代码段
LAUNCH_OC_SYNC_ORIG = """\tfor _oc_sh in openclash_custom_firewall_rules.sh openclash_custom_overwrite.sh; do
\t\tif [ -f "$ROOTFS/etc/openclash/custom/$_oc_sh" ] && \\
\t\t   ! cmp -s "$ROOTFS/etc/openclash/custom/$_oc_sh" "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null; then
\t\t\tmkdir -p "$OPENCLASH_DATA/custom"
\t\t\tcp -pf "$ROOTFS/etc/openclash/custom/$_oc_sh" "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
\t\t\tchmod 0755 "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
\t\tfi
\tdone"""

# 彻底禁用模式下的同步逻辑：升级时自动清理旧版 U60 覆写脚本，但保留用户自行编辑的自定义脚本
LAUNCH_OC_SYNC_DISABLED = """\tfor _oc_sh in openclash_custom_firewall_rules.sh; do
\t\tif [ -f "$ROOTFS/etc/openclash/custom/$_oc_sh" ] && \\
\t\t   ! cmp -s "$ROOTFS/etc/openclash/custom/$_oc_sh" "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null; then
\t\t\tmkdir -p "$OPENCLASH_DATA/custom"
\t\t\tcp -pf "$ROOTFS/etc/openclash/custom/$_oc_sh" "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
\t\t\tchmod 0755 "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
\t\tfi
\tdone
\t# Build-time customization (openclash_overwrite_mode=disable_all):
\t# Clean up legacy U60 auto-overwrite script on upgrade while preserving user-edited scripts.
\tif [ -f "$ROOTFS/etc/openclash/custom/openclash_custom_overwrite.sh" ]; then
\t\tif [ ! -f "$OPENCLASH_DATA/custom/openclash_custom_overwrite.sh" ] || \\
\t\t   grep -qE "Applying U60 Fake-IP|U60 Fake-IP Speedtest Filter" "$OPENCLASH_DATA/custom/openclash_custom_overwrite.sh" 2>/dev/null; then
\t\t\tmkdir -p "$OPENCLASH_DATA/custom"
\t\t\tcp -pf "$ROOTFS/etc/openclash/custom/openclash_custom_overwrite.sh" "$OPENCLASH_DATA/custom/openclash_custom_overwrite.sh" 2>/dev/null || :
\t\t\tchmod 0755 "$OPENCLASH_DATA/custom/openclash_custom_overwrite.sh" 2>/dev/null || :
\t\tfi
\tfi"""


def normalize_choice(raw: str, valid_map: dict[str, str], field_name: str) -> str:
    """将 workflow choice 文本或键名标准化为内部键名。"""
    key = raw.strip().split()[0] if raw and raw.strip() else ""
    if key not in valid_map:
        allowed = ", ".join(valid_map.keys())
        raise SystemExit(f"[ERROR] 无效的 {field_name}: {raw!r}（允许值: {allowed}）")
    return key


def write_lf(path: pathlib.Path, content: str, mode: int | None = None) -> None:
    """以 UTF-8 和 LF 换行符写入文件，并在需要时设置权限。"""
    normalized = content.replace("\r\n", "\n")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(normalized)
    if mode is not None:
        try:
            path.chmod(mode)
        except OSError:
            pass


def print_diff(rel_path: str, old_text: str, new_text: str) -> None:
    """打印文件统一 diff 便于构建日志审查。"""
    diff = list(
        difflib.unified_diff(
            old_text.splitlines(),
            new_text.splitlines(),
            fromfile=f"a/{rel_path}",
            tofile=f"b/{rel_path}",
            lineterm="",
        )
    )
    if diff:
        print(f"\n--- 变更对比: {rel_path} ---")
        for line in diff:
            print(line)


def build_no_dns_keep_filter_script(orig_text: str) -> str:
    """从上游脚本动态提取测速域名 fake-ip-filter 代码块，移除所有 DNS 覆写逻辑。"""
    # 校验上游脚本包含预期的 DNS 覆写与 fake-ip-filter 结构
    for expected_dns in (
        "['dns']['respect-rules']",
        "['dns']['default-nameserver']",
        "['dns']['direct-nameserver']",
        "['dns']['nameserver']",
    ):
        if expected_dns not in orig_text:
            raise SystemExit(
                f"[ERROR] 上游 openclash_custom_overwrite.sh 缺少预期片段 {expected_dns}，请检查上游变动。"
            )

    match = re.search(
        r"(^[ \t]*filter_mode=.*?^[ \t]*fi[ \t]*$)",
        orig_text,
        flags=re.MULTILINE | re.DOTALL,
    )
    if not match:
        raise SystemExit(
            "[ERROR] 无法从上游 openclash_custom_overwrite.sh 提取 fake-ip-filter 代码块，请检查上游变动。"
        )

    filter_block = match.group(1)
    if "fake-ip-filter" not in filter_block:
        raise SystemExit("[ERROR] 提取的 filter 代码块不包含 fake-ip-filter 逻辑。")
    for forbidden in ("respect-rules", "default-nameserver", "direct-nameserver", "['dns']['nameserver']"):
        if forbidden in filter_block:
            raise SystemExit(f"[ERROR] 提取的 filter 代码块意外包含 DNS 覆写片段: {forbidden}")

    return (
        "#!/bin/sh\n"
        ". /usr/share/openclash/ruby.sh\n"
        ". /usr/share/openclash/log.sh\n"
        ". /lib/functions.sh\n"
        "\n"
        "# Executed automatically by /etc/init.d/openclash during YAML generation.\n"
        "# Build-time customization (openclash_overwrite_mode=no_dns_keep_filter):\n"
        "# DNS overwrite disabled; only domestic speedtest fake-ip-filter optimization is preserved.\n"
        "\n"
        'CONFIG_FILE="$1"\n'
        'en_mode="$(uci -q get openclash.config.en_mode || echo fake-ip)"\n'
        "\n"
        'case "$en_mode" in\n'
        "   fake-ip*)\n"
        '      LOG_TIP "Applying U60 Fake-IP Speedtest Filter Only (DNS overwrite disabled)..."\n'
        f"{filter_block}\n"
        "      ;;\n"
        "esac\n"
        "\n"
        "exit 0\n"
    )


def apply_openclash_mode(repo_root: pathlib.Path, mode: str) -> list[pathlib.Path]:
    """应用 OpenClash 自定义覆写脚本选项，返回修改后的 shell 文件列表。"""
    if mode == "upstream":
        print("[INFO] OpenClash 自定义覆写脚本：保持上游原样。")
        return []

    oc_main = repo_root / "rootfs-overlay/etc/openclash/custom/openclash_custom_overwrite.sh"
    oc_backup = repo_root / "rootfs-overlay/usr/share/openclash/backup/openclash_custom_overwrite.sh"
    launch_sh = repo_root / "boot-takeover/launch-custom.sh"

    for p in (oc_main, oc_backup, launch_sh):
        if not p.is_file():
            raise SystemExit(f"[ERROR] 缺少目标文件: {p}")

    orig_oc = oc_main.read_text(encoding="utf-8")
    modified_shells: list[pathlib.Path] = []

    if mode == "disable_all":
        new_oc = OPENCLASH_DISABLED_SCRIPT
        for target in (oc_main, oc_backup):
            old_txt = target.read_text(encoding="utf-8")
            write_lf(target, new_oc, 0o755)
            print_diff(target.relative_to(repo_root).as_posix(), old_txt, new_oc)
            modified_shells.append(target)

        orig_launch = launch_sh.read_text(encoding="utf-8")
        if LAUNCH_OC_SYNC_ORIG not in orig_launch:
            raise SystemExit(
                "[ERROR] 无法在 boot-takeover/launch-custom.sh 中定位 OpenClash 自定义脚本同步片段，请检查上游变动。"
            )
        new_launch = orig_launch.replace(LAUNCH_OC_SYNC_ORIG, LAUNCH_OC_SYNC_DISABLED, 1)
        write_lf(launch_sh, new_launch, 0o755)
        print_diff(launch_sh.relative_to(repo_root).as_posix(), orig_launch, new_launch)
        modified_shells.append(launch_sh)

    elif mode == "no_dns_keep_filter":
        new_oc = build_no_dns_keep_filter_script(orig_oc)
        for target in (oc_main, oc_backup):
            old_txt = target.read_text(encoding="utf-8")
            write_lf(target, new_oc, 0o755)
            print_diff(target.relative_to(repo_root).as_posix(), old_txt, new_oc)
            modified_shells.append(target)

    print(f"[OK] OpenClash 自定义覆写脚本已应用模式: {mode} ({OPENCLASH_MODES[mode]})")
    return modified_shells


def patch_perf_tune_sh(orig_text: str, mode: str) -> str:
    """修改 rootfs-overlay/usr/libexec/u60-perf-tune.sh 中的 TCP/Socket 缓冲区参数。"""
    lines = orig_text.splitlines()
    out_lines: list[str] = []
    hits: dict[str, int] = {k: 0 for k in TCP_BUFFER_KEYS}
    inserted_banner = False

    # 匹配形如: \tsysctl -qw net.core.rmem_max=4194304 2>/dev/null || :
    # 或:       \tsysctl -qw "net.ipv4.tcp_rmem=4096 87380 786432" 2>/dev/null || :
    pattern = re.compile(
        r'^([ \t]*)sysctl\s+-qw\s+(?:"([a-z0-9_.]+)=([^"]+)"|([a-z0-9_.]+)=([^\s]+))(.*)$'
    )

    for line in lines:
        m = pattern.match(line)
        key = (m.group(2) or m.group(4)) if m else None
        if m and key in hits:
            indent = m.group(1)
            suffix = m.group(6)
            hits[key] += 1
            if not inserted_banner:
                out_lines.append(f"{indent}# [build-custom: tcp_buffer_mode={mode}]")
                inserted_banner = True

            if mode == "relaxed_6m_2m_8m":
                val = TCP_BUFFER_RELAXED[key]
                if " " in val:
                    out_lines.append(f'{indent}sysctl -qw "{key}={val}"{suffix}')
                else:
                    out_lines.append(f"{indent}sysctl -qw {key}={val}{suffix}")
            elif mode == "stock_unlimited":
                out_lines.append(f"{indent}# [disabled: stock_unlimited] {line.strip()}")
            else:
                out_lines.append(line)
        else:
            out_lines.append(line)

    missing = [k for k, c in hits.items() if c != 1]
    if missing:
        raise SystemExit(
            f"[ERROR] u60-perf-tune.sh 中以下 TCP 缓冲区参数匹配次数异常（需恰好 1 次）: "
            + ", ".join(f"{k}={hits[k]}" for k in missing)
        )

    return "\n".join(out_lines) + "\n"


def patch_sysctl_conf(orig_text: str, mode: str) -> str:
    """修改 rootfs-overlay/etc/sysctl.d/99-u60-perf.conf 中的 TCP/Socket 缓冲区参数。"""
    lines = orig_text.splitlines()
    out_lines: list[str] = []
    hits: dict[str, int] = {k: 0 for k in TCP_BUFFER_KEYS}
    inserted_banner = False

    pattern = re.compile(r"^([ \t]*)([a-z0-9_.]+)\s*=\s*(.+)$")

    for line in lines:
        m = pattern.match(line)
        if m and m.group(2) in hits:
            indent, key, _ = m.groups()
            hits[key] += 1
            if not inserted_banner:
                out_lines.append(f"# [build-custom: tcp_buffer_mode={mode}]")
                inserted_banner = True

            if mode == "relaxed_6m_2m_8m":
                out_lines.append(f"{indent}{key} = {TCP_BUFFER_RELAXED[key]}")
            elif mode == "stock_unlimited":
                out_lines.append(f"# [disabled: stock_unlimited] {line.strip()}")
            else:
                out_lines.append(line)
        else:
            out_lines.append(line)

    missing = [k for k, c in hits.items() if c != 1]
    if missing:
        raise SystemExit(
            f"[ERROR] 99-u60-perf.conf 中以下 TCP 缓冲区参数匹配次数异常（需恰好 1 次）: "
            + ", ".join(f"{k}={hits[k]}" for k in missing)
        )

    return "\n".join(out_lines) + "\n"


def apply_tcp_mode(repo_root: pathlib.Path, mode: str) -> list[pathlib.Path]:
    """应用 TCP 缓冲区上限选项，返回修改后的 shell 文件列表。"""
    if mode == "upstream":
        print("[INFO] TCP 缓冲区上限：保持上游原样。")
        return []

    perf_sh = repo_root / "rootfs-overlay/usr/libexec/u60-perf-tune.sh"
    sysctl_conf = repo_root / "rootfs-overlay/etc/sysctl.d/99-u60-perf.conf"

    for p in (perf_sh, sysctl_conf):
        if not p.is_file():
            raise SystemExit(f"[ERROR] 缺少目标文件: {p}")

    orig_perf = perf_sh.read_text(encoding="utf-8")
    new_perf = patch_perf_tune_sh(orig_perf, mode)
    write_lf(perf_sh, new_perf, 0o755)
    print_diff(perf_sh.relative_to(repo_root).as_posix(), orig_perf, new_perf)

    orig_sysctl = sysctl_conf.read_text(encoding="utf-8")
    new_sysctl = patch_sysctl_conf(orig_sysctl, mode)
    write_lf(sysctl_conf, new_sysctl, 0o644)
    print_diff(sysctl_conf.relative_to(repo_root).as_posix(), orig_sysctl, new_sysctl)

    print(f"[OK] TCP 缓冲区上限已应用模式: {mode} ({TCP_MODES[mode]})")
    return [perf_sh]


def check_shell_syntax(shell_files: list[pathlib.Path]) -> None:
    """使用 sh -n 校验所有修改过的 POSIX shell 脚本语法。"""
    if not shell_files:
        return
    for sh_path in shell_files:
        try:
            res = subprocess.run(
                ["sh", "-n", str(sh_path)],
                capture_output=True,
                text=True,
                check=False,
            )
        except FileNotFoundError:
            print(f"[WARN] 当前环境未找到 sh，跳过 {sh_path} 语法检查。")
            return
        if res.returncode != 0:
            raise SystemExit(f"[ERROR] Shell 语法检查失败 ({sh_path}):\n{res.stderr}")
        print(f"[OK] Shell 语法校验通过: {sh_path}")


def read_tar_text(tf: tarfile.TarFile, candidates: tuple[str, ...]) -> str:
    """从 tar.gz 归档读取指定文本文件。"""
    for name in candidates:
        try:
            member = tf.getmember(name)
            f = tf.extractfile(member)
            if f is not None:
                return f.read().decode("utf-8", errors="replace")
        except KeyError:
            continue
    raise SystemExit(f"[ERROR] 归档包中缺少目标文件: {candidates[0]}")


def verify_dist_tarball(tar_path: pathlib.Path, openclash_mode: str, tcp_mode: str) -> None:
    """校验最终固件 tar.gz 内的实际文件是否严格符合所选构建选项。"""
    if not tar_path.is_file():
        raise SystemExit(f"[ERROR] 找不到待校验的固件归档包: {tar_path}")

    with tarfile.open(tar_path, "r:gz") as tf:
        oc_main = read_tar_text(
            tf,
            (
                "./rootfs/etc/openclash/custom/openclash_custom_overwrite.sh",
                "rootfs/etc/openclash/custom/openclash_custom_overwrite.sh",
            ),
        )
        oc_backup = read_tar_text(
            tf,
            (
                "./rootfs/usr/share/openclash/backup/openclash_custom_overwrite.sh",
                "rootfs/usr/share/openclash/backup/openclash_custom_overwrite.sh",
            ),
        )
        launch_sh = read_tar_text(
            tf,
            ("./boot/launch-custom.sh", "boot/launch-custom.sh"),
        )
        perf_sh = read_tar_text(
            tf,
            ("./rootfs/usr/libexec/u60-perf-tune.sh", "rootfs/usr/libexec/u60-perf-tune.sh"),
        )
        sysctl_conf = read_tar_text(
            tf,
            ("./rootfs/etc/sysctl.d/99-u60-perf.conf", "rootfs/etc/sysctl.d/99-u60-perf.conf"),
        )

    # 1. 校验 OpenClash 覆写脚本状态
    if oc_main != oc_backup:
        raise SystemExit("[ERROR] 归档包中 custom 与 backup 的 openclash_custom_overwrite.sh 内容不一致。")

    if openclash_mode == "disable_all":
        assert "openclash_overwrite_mode=disable_all" in oc_main, "缺少 disable_all 标记"
        assert "ruby_edit" not in oc_main and "ruby_arr_insert_arr" not in oc_main, "disable_all 模式不应包含 ruby 覆写调用"
        assert "openclash_overwrite_mode=disable_all" in launch_sh, "launch-custom.sh 缺少 disable_all 升级清理保护"
    elif openclash_mode == "no_dns_keep_filter":
        assert "openclash_overwrite_mode=no_dns_keep_filter" in oc_main, "缺少 no_dns_keep_filter 标记"
        assert "fake-ip-filter" in oc_main, "no_dns_keep_filter 模式缺少 fake-ip-filter 优化"
        for forbidden in ("respect-rules", "default-nameserver", "direct-nameserver", "['dns']['nameserver']", "fake-ip-range6"):
            assert forbidden not in oc_main, f"no_dns_keep_filter 模式不应包含 {forbidden}"
    elif openclash_mode == "upstream":
        assert "['dns']['nameserver']" in oc_main and "fake-ip-filter" in oc_main, "upstream 模式脚本不完整"

    # 2. 校验 TCP 缓冲区参数状态
    if tcp_mode == "relaxed_6m_2m_8m":
        for key, val in TCP_BUFFER_RELAXED.items():
            expected_sh = f'"{key}={val}"' if " " in val else f"{key}={val}"
            assert expected_sh in perf_sh, f"u60-perf-tune.sh 缺少预期设置: {expected_sh}"
            expected_conf = f"{key} = {val}"
            assert expected_conf in sysctl_conf, f"99-u60-perf.conf 缺少预期设置: {expected_conf}"
    elif tcp_mode == "stock_unlimited":
        for key in TCP_BUFFER_KEYS:
            # 确认没有未注释的 sysctl 写入行
            active_sh = re.search(rf"^[ \t]*sysctl\s+-qw\s+\"?{re.escape(key)}=", perf_sh, re.MULTILINE)
            assert active_sh is None, f"u60-perf-tune.sh 仍存在未禁用的 {key}"
            active_conf = re.search(rf"^[ \t]*{re.escape(key)}\s*=", sysctl_conf, re.MULTILINE)
            assert active_conf is None, f"99-u60-perf.conf 仍存在未禁用的 {key}"
    elif tcp_mode == "upstream":
        assert "net.core.rmem_max=4194304" in perf_sh, "upstream 模式 u60-perf-tune.sh 校验失败"
        assert "net.ipv4.tcp_rmem=4096 87380 786432" in perf_sh, "upstream 模式 tcp_rmem 校验失败"

    print(
        f"[OK] 最终固件包校验全部通过: {tar_path.name} "
        f"(openclash={openclash_mode}, tcp={tcp_mode})"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="应用并校验 U60 Pro OpenWrt 自定义构建选项")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_apply = sub.add_parser("apply", help="在编译前应用构建选项到源码目录")
    p_apply.add_argument("--repo-root", type=pathlib.Path, default=pathlib.Path("."))
    p_apply.add_argument("--openclash-mode", required=True)
    p_apply.add_argument("--tcp-mode", required=True)
    p_apply.add_argument("--skip-sh-check", action="store_true")

    p_verify = sub.add_parser("verify-dist", help="校验打包产出的 universal.tar.gz 内容")
    p_verify.add_argument("--tarball", type=pathlib.Path, required=True)
    p_verify.add_argument("--openclash-mode", required=True)
    p_verify.add_argument("--tcp-mode", required=True)

    args = parser.parse_args()
    openclash_mode = normalize_choice(args.openclash_mode, OPENCLASH_MODES, "openclash_overwrite_mode")
    tcp_mode = normalize_choice(args.tcp_mode, TCP_MODES, "tcp_buffer_mode")

    if args.cmd == "apply":
        repo_root = args.repo_root.resolve()
        modified: list[pathlib.Path] = []
        modified.extend(apply_openclash_mode(repo_root, openclash_mode))
        modified.extend(apply_tcp_mode(repo_root, tcp_mode))
        if not args.skip_sh_check:
            check_shell_syntax(modified)
    elif args.cmd == "verify-dist":
        verify_dist_tarball(args.tarball.resolve(), openclash_mode, tcp_mode)


if __name__ == "__main__":
    main()
