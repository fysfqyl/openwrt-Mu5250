#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
编译期零冲突定制注入脚本（由 custom/apply-custom.sh 调用）。
所有修改均包含前置匹配校验与后置断言，避免上游代码重构导致定制静默失效。
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# 目标 TCP 缓冲区参数（均衡单线程甜点档：接收 16MB，发送 8MB / 512KB / 128KB）
TCP_RMEM = "4096 131072 16777216"
TCP_WMEM = "4096 131072 8388608"
TCP_LIMIT_OUTPUT = "524288"
TCP_NOTSENT_LOWAT = "131072"

# MetaCubeX 全量版 Geo 数据库 jsDelivr (CF) 订阅地址
GEO_URLS = {
    "geo_custom_url": "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/country.mmdb",
    "geoip_custom_url": "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/geoip.dat",
    "geosite_custom_url": "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/geosite.dat",
    "geoasn_custom_url": "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/GeoLite2-ASN.mmdb",
}


def fail(msg: str) -> None:
    sys.stderr.write(f"[FATAL] {msg}\n")
    sys.exit(1)


def replace_exact_regex(text: str, pattern: str, replacement: str, desc: str, flags: int = 0) -> str:
    new_text, count = re.subn(pattern, replacement, text, count=1, flags=flags)
    if count != 1:
        fail(f"{desc}: 期望匹配 1 处，实际匹配 {count} 处（上游文件可能已重构）")
    return new_text


def patch_sysctl_conf() -> None:
    path = ROOT / "rootfs-overlay" / "etc" / "sysctl.d" / "99-u60-perf.conf"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")

    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.core\.rmem_max\s*=.*$",
        "net.core.rmem_max = 16777216",
        "99-u60-perf.conf net.core.rmem_max",
    )
    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.core\.wmem_max\s*=.*$",
        "net.core.wmem_max = 16777216",
        "99-u60-perf.conf net.core.wmem_max",
    )
    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.ipv4\.tcp_rmem\s*=.*$",
        f"net.ipv4.tcp_rmem = {TCP_RMEM}",
        "99-u60-perf.conf net.ipv4.tcp_rmem",
    )
    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.ipv4\.tcp_wmem\s*=.*$",
        f"net.ipv4.tcp_wmem = {TCP_WMEM}",
        "99-u60-perf.conf net.ipv4.tcp_wmem",
    )
    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.ipv4\.tcp_limit_output_bytes\s*=.*$",
        f"net.ipv4.tcp_limit_output_bytes = {TCP_LIMIT_OUTPUT}",
        "99-u60-perf.conf net.ipv4.tcp_limit_output_bytes",
    )
    txt = replace_exact_regex(
        txt,
        r"(?m)^net\.ipv4\.tcp_notsent_lowat\s*=.*$",
        f"net.ipv4.tcp_notsent_lowat = {TCP_NOTSENT_LOWAT}",
        "99-u60-perf.conf net.ipv4.tcp_notsent_lowat",
    )

    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已定制 99-u60-perf.conf TCP 缓冲区参数")


def patch_perf_tune_sh() -> None:
    path = ROOT / "rootfs-overlay" / "usr" / "libexec" / "u60-perf-tune.sh"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")

    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)net\.core\.rmem_max=\S+(.*)$',
        r"\g<1>net.core.rmem_max=16777216\g<2>",
        "u60-perf-tune.sh net.core.rmem_max",
    )
    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)net\.core\.wmem_max=\S+(.*)$',
        r"\g<1>net.core.wmem_max=16777216\g<2>",
        "u60-perf-tune.sh net.core.wmem_max",
    )
    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)"net\.ipv4\.tcp_rmem=[^"]+"(.*)$',
        rf'\g<1>"net.ipv4.tcp_rmem={TCP_RMEM}"\g<2>',
        "u60-perf-tune.sh net.ipv4.tcp_rmem",
    )
    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)"net\.ipv4\.tcp_wmem=[^"]+"(.*)$',
        rf'\g<1>"net.ipv4.tcp_wmem={TCP_WMEM}"\g<2>',
        "u60-perf-tune.sh net.ipv4.tcp_wmem",
    )
    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)net\.ipv4\.tcp_limit_output_bytes=\S+(.*)$',
        rf"\g<1>net.ipv4.tcp_limit_output_bytes={TCP_LIMIT_OUTPUT}\g<2>",
        "u60-perf-tune.sh net.ipv4.tcp_limit_output_bytes",
    )
    txt = replace_exact_regex(
        txt,
        r'(?m)^(\s*sysctl\s+-qw\s+)net\.ipv4\.tcp_notsent_lowat=\S+(.*)$',
        rf"\g<1>net.ipv4.tcp_notsent_lowat={TCP_NOTSENT_LOWAT}\g<2>",
        "u60-perf-tune.sh net.ipv4.tcp_notsent_lowat",
    )

    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已定制 u60-perf-tune.sh 开机 TCP 缓冲区覆写参数")


def remove_upstream_openclash_overrides() -> None:
    targets = [
        ROOT / "rootfs-overlay" / "etc" / "openclash" / "custom" / "openclash_custom_overwrite.sh",
        ROOT / "rootfs-overlay" / "etc" / "openclash" / "custom" / "openclash_custom_firewall_rules.sh",
        ROOT / "rootfs-overlay" / "usr" / "share" / "openclash" / "backup" / "openclash_custom_overwrite.sh",
        ROOT / "rootfs-overlay" / "usr" / "share" / "openclash" / "backup" / "openclash_custom_firewall_rules.sh",
        ROOT / "rootfs-overlay" / "etc" / "config" / "openclash",
    ]
    for f in targets:
        if f.exists() or f.is_symlink():
            f.unlink()
            print(f"[OK] 已移除源仓库 OpenClash 定制文件: {f.relative_to(ROOT)}")

    # 清理不再需要的空目录（保留 rootfs-overlay/etc/openclash 供预置 Geo 文件）
    for d in [
        ROOT / "rootfs-overlay" / "etc" / "openclash" / "custom",
        ROOT / "rootfs-overlay" / "usr" / "share" / "openclash" / "backup",
        ROOT / "rootfs-overlay" / "usr" / "share" / "openclash",
    ]:
        if d.is_dir() and not any(d.iterdir()):
            d.rmdir()


def patch_u60_ipacm() -> None:
    path = ROOT / "rootfs-overlay" / "etc" / "init.d" / "u60-ipacm"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")
    if "[U60-CUSTOM] Keep stock OpenClash UCI untouched" in txt:
        print("[OK] u60-ipacm 已处理，跳过重复注入")
        return

    txt = replace_exact_regex(
        txt,
        r"(?m)^seed_openclash_cn_fastpath\(\)\s*\{\n",
        "seed_openclash_cn_fastpath() {\n\treturn 0 # [U60-CUSTOM] Keep stock OpenClash UCI untouched\n",
        "u60-ipacm seed_openclash_cn_fastpath",
    )
    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已禁用 u60-ipacm 开机修改 OpenClash UCI")


def patch_launch_custom() -> None:
    path = ROOT / "boot-takeover" / "launch-custom.sh"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")
    if "[U60-CUSTOM] Smart cleanup of legacy upstream OpenClash" in txt:
        print("[OK] launch-custom.sh 已处理，跳过重复注入")
        return

    old_loop_re = (
        r"\tfor _oc_sh in openclash_custom_firewall_rules\.sh openclash_custom_overwrite\.sh; do\n"
        r".*?"
        r"\tdone\n"
    )
    new_block = (
        "\t# [U60-CUSTOM] Smart cleanup of legacy upstream OpenClash override/firewall scripts\n"
        "\t# 仅清理命中源仓库特征的残留脚本并还原为官方空白模板，不误伤用户日后自写脚本\n"
        "\tfor _oc_sh in openclash_custom_firewall_rules.sh openclash_custom_overwrite.sh; do\n"
        '\t\t_oc_dst="$OPENCLASH_DATA/custom/$_oc_sh"\n'
        '\t\t_oc_tpl="$ROOTFS/etc/openclash/custom/$_oc_sh"\n'
        '\t\tif [ -f "$_oc_dst" ] && grep -qE \'Applying U60 Fake-IP Multi-Mode DNS|Full-Stack TCP\\+UDP TPROXY Firewall Rules\' "$_oc_dst" 2>/dev/null; then\n'
        '\t\t\tif [ -f "$_oc_tpl" ]; then\n'
        '\t\t\t\tcp -pf "$_oc_tpl" "$_oc_dst" 2>/dev/null || :\n'
        '\t\t\t\tchmod 0755 "$_oc_dst" 2>/dev/null || :\n'
        "\t\t\telse\n"
        '\t\t\t\trm -f "$_oc_dst" 2>/dev/null || :\n'
        "\t\t\tfi\n"
        "\t\tfi\n"
        "\tdone\n"
        "\t# [U60-CUSTOM] 新版固件首次开机自动同步预置的 MetaCubeX 4 大全量 Geo 数据库\n"
        '\tif [ -f "$ROOTFS/etc/openclash/.u60-custom-geo.stamp" ] && \\\n'
        '\t   ! cmp -s "$ROOTFS/etc/openclash/.u60-custom-geo.stamp" "$OPENCLASH_DATA/.u60-custom-geo.stamp" 2>/dev/null; then\n'
        "\t\tfor _geo_f in Country.mmdb GeoIP.dat GeoSite.dat ASN.mmdb; do\n"
        '\t\t\tif [ -s "$ROOTFS/etc/openclash/$_geo_f" ]; then\n'
        '\t\t\t\tcp -pf "$ROOTFS/etc/openclash/$_geo_f" "$OPENCLASH_DATA/$_geo_f" 2>/dev/null || :\n'
        "\t\t\tfi\n"
        "\t\tdone\n"
        '\t\tcp -pf "$ROOTFS/etc/openclash/.u60-custom-geo.stamp" "$OPENCLASH_DATA/.u60-custom-geo.stamp" 2>/dev/null || :\n'
        "\tfi\n"
    )

    txt = replace_exact_regex(
        txt,
        old_loop_re,
        new_block,
        "launch-custom.sh OpenClash custom script sync block",
        flags=re.DOTALL,
    )
    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已改造 boot-takeover/launch-custom.sh（智能清理旧脚本 + 升级同步最新 Geo）")


def patch_build_from_source() -> None:
    path = ROOT / "scripts" / "build-from-source.sh"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")
    if "[U60-CUSTOM] OpenClash dev" in txt:
        print("[OK] build-from-source.sh 已处理，跳过重复注入")
        return

    # 1. 挂接 OpenWrt dl 缓存目录到 $DL_DIR/openwrt-dl 加速每周云编译
    old_clone_openwrt = (
        '    if [ ! -d "$OPENWRT_DIR/.git" ]; then\n'
        '        git clone --depth 1 -b "$OPENWRT_TAG" https://github.com/openwrt/openwrt.git "$OPENWRT_DIR"\n'
        '    fi\n'
    )
    new_clone_openwrt = (
        '    if [ ! -d "$OPENWRT_DIR/.git" ]; then\n'
        '        git clone --depth 1 -b "$OPENWRT_TAG" https://github.com/openwrt/openwrt.git "$OPENWRT_DIR"\n'
        '    fi\n'
        '    # [U60-CUSTOM] 复用持久化 dl 缓存目录\n'
        '    mkdir -p "$DL_DIR/openwrt-dl"\n'
        '    if [ ! -e "$OPENWRT_DIR/dl" ]; then\n'
        '        ln -sfn "$DL_DIR/openwrt-dl" "$OPENWRT_DIR/dl"\n'
        '    fi\n'
    )
    if old_clone_openwrt not in txt:
        fail("build-from-source.sh 未找到 OpenWrt git clone 段落")
    txt = txt.replace(old_clone_openwrt, new_clone_openwrt, 1)

    # 2. 显式锁定 vernesong/OpenClash dev 官方开发分支，并记录 OpenClash commit SHA
    old_oc_block = (
        '    if [ ! -d package/openclash/luci-app-openclash ] && [ ! -d package/luci-app-openclash ]; then\n'
        '        if git clone --depth 1 --filter=blob:none --sparse https://github.com/vernesong/OpenClash.git package/openclash; then\n'
        '            git -C package/openclash sparse-checkout set luci-app-openclash\n'
        '        else\n'
        '            rm -rf package/openclash\n'
        '            git clone --depth 1 https://github.com/vernesong/OpenClash.git package/openclash\n'
        '        fi\n'
        '    fi\n'
    )
    new_oc_block = (
        '    # [U60-CUSTOM] OpenClash dev 官方开发分支\n'
        '    if [ ! -d package/openclash/luci-app-openclash ] && [ ! -d package/luci-app-openclash ]; then\n'
        '        if git clone --depth 1 -b dev --filter=blob:none --sparse https://github.com/vernesong/OpenClash.git package/openclash; then\n'
        '            git -C package/openclash sparse-checkout set luci-app-openclash\n'
        '        else\n'
        '            rm -rf package/openclash\n'
        '            git clone --depth 1 -b dev https://github.com/vernesong/OpenClash.git package/openclash\n'
        '        fi\n'
        '    fi\n'
        '    if [ -d package/openclash/.git ]; then\n'
        '        git -C package/openclash rev-parse HEAD > "$OUT_BUILD_DIR/openclash.version" 2>/dev/null || true\n'
        '    fi\n'
    )
    if old_oc_block not in txt:
        fail("build-from-source.sh 未找到 OpenClash git clone 段落")
    txt = txt.replace(old_oc_block, new_oc_block, 1)

    # 3. 强制校验 bin/mihomo 必须已由前置步骤就绪，不允许静默跳过内核打包
    old_mihomo_warn = '            echo "WARNING: Optional mihomo binary not downloaded; bundle will omit OpenClash core." >&2\n'
    new_mihomo_err = (
        '            echo "ERROR: [U60-CUSTOM] mihomo binary missing; refusing to package without OpenClash core!" >&2\n'
        '            exit 1\n'
    )
    if old_mihomo_warn not in txt:
        fail("build-from-source.sh 未找到 mihomo 缺失警告段落")
    txt = txt.replace(old_mihomo_warn, new_mihomo_err, 1)

    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已改造 scripts/build-from-source.sh（锁定 OpenClash dev + dl 缓存 + 强制内核校验）")


def patch_package_installer() -> None:
    path = ROOT / "scripts" / "package-installer.py"
    if not path.is_file():
        fail(f"缺少文件: {path}")
    txt = path.read_text(encoding="utf-8")
    if "[U60-CUSTOM] Patch stock OpenClash UCI" in txt:
        print("[OK] package-installer.py 已处理，跳过重复注入")
        return

    anchor = (
        '    oc_cfg_path = OVERLAY_DIR / "etc" / "config" / "openclash"\n'
        '    if oc_cfg_path.is_file():\n'
        '        txt = oc_cfg_path.read_text(encoding="utf-8", errors="replace")\n'
        "        txt = re.sub(r\"(option\\s+enable\\s+)'[^']*'\", r\"\\g<1>'0'\", txt)\n"
        "        txt = re.sub(r\"(option\\s+dashboard_password\\s+)'[^']*'\", r\"\\g<1>'admin'\", txt)\n"
        "        txt = re.sub(r\"(option\\s+password\\s+)'[^']*'\", r\"\\g<1>'admin'\", txt)\n"
        '        sanitized_overrides["etc/config/openclash"] = txt.encode("utf-8")\n'
    )
    if anchor not in txt:
        fail("package-installer.py 未找到 openclash UCI 脱敏段落")

    custom_uci_template = r'''    else:
        # [U60-CUSTOM] Patch stock OpenClash UCI from BASE_TAR with core_version & MetaCubeX Geo URLs only
        with tarfile.open(BASE_TAR, "r:gz") as _oc_src:
            _oc_member = None
            for _cand in ("./etc/config/openclash", "etc/config/openclash"):
                try:
                    _oc_member = _oc_src.getmember(_cand)
                    break
                except KeyError:
                    continue
            if _oc_member is None:
                sys.exit("ERROR: [U60-CUSTOM] BASE_TAR missing stock etc/config/openclash!")
            _oc_txt = _oc_src.extractfile(_oc_member).read().decode("utf-8", errors="replace")
        _oc_updates = {
            "enable": "0",
            "core_version": "linux-arm64",
            "release_branch": "dev",
            "geo_custom_url": "__GEO_MMDB_URL__",
            "geoip_custom_url": "__GEO_IP_URL__",
            "geosite_custom_url": "__GEO_SITE_URL__",
            "geoasn_custom_url": "__GEO_ASN_URL__",
        }
        for _k, _v in _oc_updates.items():
            _pat = r"(?m)^([ \t]*option[ \t]+" + re.escape(_k) + r"[ \t]+)'[^']*'"
            _oc_txt, _n = re.subn(_pat, lambda m, v=_v: m.group(1) + "'" + v + "'", _oc_txt, count=1)
            if _n == 0:
                _oc_txt, _n2 = re.subn(
                    r"(?m)^(config[ \t]+openclash[ \t]+'config'[ \t]*\n)",
                    lambda m, k=_k, v=_v: m.group(1) + "\toption " + k + " '" + v + "'\n",
                    _oc_txt,
                    count=1,
                )
                if _n2 != 1:
                    sys.exit(f"ERROR: [U60-CUSTOM] Failed to set OpenClash UCI option {_k}")
        sanitized_overrides["etc/config/openclash"] = _oc_txt.encode("utf-8")
'''
    custom_uci_block = (
        anchor
        + custom_uci_template
        .replace("__GEO_MMDB_URL__", GEO_URLS["geo_custom_url"])
        .replace("__GEO_IP_URL__", GEO_URLS["geoip_custom_url"])
        .replace("__GEO_SITE_URL__", GEO_URLS["geosite_custom_url"])
        .replace("__GEO_ASN_URL__", GEO_URLS["geoasn_custom_url"])
    )

    txt = txt.replace(anchor, custom_uci_block, 1)
    path.write_text(txt, encoding="utf-8", newline="\n")
    print("[OK] 已改造 scripts/package-installer.py（基于官方原版 UCI 仅注入 core_version 与 MetaCubeX Geo URL）")


def verify_patches() -> None:
    # 断言检查所有文件改写均真实落盘
    sysctl_txt = (ROOT / "rootfs-overlay" / "etc" / "sysctl.d" / "99-u60-perf.conf").read_text(encoding="utf-8")
    for needle in [
        "net.core.rmem_max = 16777216",
        "net.core.wmem_max = 16777216",
        f"net.ipv4.tcp_rmem = {TCP_RMEM}",
        f"net.ipv4.tcp_wmem = {TCP_WMEM}",
        f"net.ipv4.tcp_limit_output_bytes = {TCP_LIMIT_OUTPUT}",
        f"net.ipv4.tcp_notsent_lowat = {TCP_NOTSENT_LOWAT}",
    ]:
        if needle not in sysctl_txt:
            fail(f"断言失败: 99-u60-perf.conf 缺少 `{needle}`")

    tune_txt = (ROOT / "rootfs-overlay" / "usr" / "libexec" / "u60-perf-tune.sh").read_text(encoding="utf-8")
    for needle in [
        f'"net.ipv4.tcp_rmem={TCP_RMEM}"',
        f'"net.ipv4.tcp_wmem={TCP_WMEM}"',
        f"net.ipv4.tcp_limit_output_bytes={TCP_LIMIT_OUTPUT}",
        f"net.ipv4.tcp_notsent_lowat={TCP_NOTSENT_LOWAT}",
    ]:
        if needle not in tune_txt:
            fail(f"断言失败: u60-perf-tune.sh 缺少 `{needle}`")

    for removed in [
        "rootfs-overlay/etc/openclash/custom/openclash_custom_overwrite.sh",
        "rootfs-overlay/etc/openclash/custom/openclash_custom_firewall_rules.sh",
        "rootfs-overlay/usr/share/openclash/backup/openclash_custom_overwrite.sh",
        "rootfs-overlay/usr/share/openclash/backup/openclash_custom_firewall_rules.sh",
        "rootfs-overlay/etc/config/openclash",
    ]:
        if (ROOT / removed).exists():
            fail(f"断言失败: 文件未被移除 `{removed}`")

    launch_txt = (ROOT / "boot-takeover" / "launch-custom.sh").read_text(encoding="utf-8")
    if "$ROOTFS/usr/share/openclash/backup/$_oc_sh" in launch_txt:
        fail("断言失败: launch-custom.sh 仍存在源仓库开机强制覆写代码")
    if ".u60-custom-geo.stamp" not in launch_txt:
        fail("断言失败: launch-custom.sh 缺少 Geo 升级同步逻辑")

    ipacm_txt = (ROOT / "rootfs-overlay" / "etc" / "init.d" / "u60-ipacm").read_text(encoding="utf-8")
    if "[U60-CUSTOM] Keep stock OpenClash UCI untouched" not in ipacm_txt:
        fail("断言失败: u60-ipacm 尚未禁用 OpenClash UCI 写入")

    # 编译检查改造后的 package-installer.py 语法
    pkg_py = (ROOT / "scripts" / "package-installer.py").read_text(encoding="utf-8")
    compile(pkg_py, "scripts/package-installer.py", "exec")

    print("[PASS] 全部源码定制断言校验通过！")


def main() -> int:
    patch_sysctl_conf()
    patch_perf_tune_sh()
    remove_upstream_openclash_overrides()
    patch_u60_ipacm()
    patch_launch_custom()
    patch_build_from_source()
    patch_package_installer()
    verify_patches()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
