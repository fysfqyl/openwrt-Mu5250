#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
编译后产物终验脚本：直接解包检测 dist/u60pro-openwrt-25.12.6-universal.tar.gz、
.sha256 及 dist/u60-install.sh，确保所有定制项均准确生效后才允许发布 Release。
"""

import hashlib
import pathlib
import sys
import tarfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
TAR_PATH = DIST / "u60pro-openwrt-25.12.6-universal.tar.gz"
SHA_PATH = DIST / "u60pro-openwrt-25.12.6-universal.tar.gz.sha256"
INSTALL_SH = DIST / "u60-install.sh"


def fail(msg: str) -> None:
    sys.stderr.write(f"[VERIFY FAIL] {msg}\n")
    sys.exit(1)


def read_member_bytes(tf: tarfile.TarFile, rel: str) -> bytes:
    for cand in (f"./{rel}", rel):
        try:
            m = tf.getmember(cand)
            f = tf.extractfile(m)
            if f is None:
                fail(f"归档成员不是普通文件: {cand}")
            return f.read()
        except KeyError:
            continue
    fail(f"归档缺失必要文件: {rel}")
    return b""


def get_member(tf: tarfile.TarFile, rel: str):
    for cand in (f"./{rel}", rel):
        try:
            return tf.getmember(cand)
        except KeyError:
            continue
    return None


def main() -> int:
    for p in (TAR_PATH, SHA_PATH, INSTALL_SH):
        if not p.is_file():
            fail(f"缺少编译产物: {p}")

    # 1. 校验压缩包 SHA256 与安装脚本内嵌 SHA256 一致
    actual_sha = hashlib.sha256(TAR_PATH.read_bytes()).hexdigest()
    recorded_sha = SHA_PATH.read_text(encoding="utf-8").split()[0]
    if actual_sha != recorded_sha:
        fail(f"SHA256 文件不一致: actual={actual_sha} recorded={recorded_sha}")
    install_txt = INSTALL_SH.read_text(encoding="utf-8")
    if actual_sha not in install_txt:
        fail("u60-install.sh 未包含正确的打包 SHA256")
    print(f"[OK] 产物 SHA256 一致: {actual_sha}")

    with tarfile.open(TAR_PATH, "r:gz") as tf:
        # 2. 校验 OpenClash 默认 Meta 内核二进制与软链
        mihomo_m = get_member(tf, "rootfs/usr/bin/mihomo")
        if mihomo_m is None or not mihomo_m.isfile() or mihomo_m.size < 5_000_000:
            fail("rootfs/usr/bin/mihomo 缺失或体积异常")
        mihomo_hdr = tf.extractfile(mihomo_m).read(20)
        # ELF magic + e_machine = EM_AARCH64 (183 = 0xB7, little-endian at offset 18..19)
        if mihomo_hdr[:4] != b"\x7fELF" or mihomo_hdr[18:20] != b"\xb7\x00":
            fail("rootfs/usr/bin/mihomo 不是有效的 AArch64 ELF 二进制")

        clash_meta_m = get_member(tf, "rootfs/etc/openclash/core/clash_meta")
        if clash_meta_m is None or not clash_meta_m.issym() or clash_meta_m.linkname != "/usr/bin/mihomo":
            fail("rootfs/etc/openclash/core/clash_meta 未正确软链至 /usr/bin/mihomo")
        print(f"[OK] OpenClash dev 配套 Meta 内核与软链校验通过 ({mihomo_m.size / 1048576:.2f} MiB)")

        # 3. 校验 4 个完整版 MetaCubeX Geo 数据库与 stamp
        geo_checks = {
            "Country.mmdb": (b"MaxMind.com", 2_000_000),
            "GeoIP.dat": (b"CLOUDFLARE", 2_000_000),
            "GeoSite.dat": (b"CATEGORY-", 1_000_000),
            "ASN.mmdb": (b"MaxMind.com", 2_000_000),
        }
        for name, (sig, min_sz) in geo_checks.items():
            data = read_member_bytes(tf, f"rootfs/etc/openclash/{name}")
            if len(data) < min_sz or sig not in data:
                fail(f"预置 Geo 文件校验失败: {name} (size={len(data)})")
        stamp = read_member_bytes(tf, "rootfs/etc/openclash/.u60-custom-geo.stamp").decode("utf-8")
        if "Country.mmdb=" not in stamp or "ASN.mmdb=" not in stamp:
            fail(".u60-custom-geo.stamp 内容无效")
        print("[OK] 4 个完整版 MetaCubeX Geo 数据库与 stamp 校验通过")

        # 4. 校验官方纯净 OpenClash UCI 与自定义脚本
        oc_uci = read_member_bytes(tf, "rootfs/etc/config/openclash").decode("utf-8")
        for needle in [
            "option enable '0'",
            "option core_version 'linux-arm64'",
            "option release_branch 'dev'",
            "option geo_custom_url 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/country.mmdb'",
            "option geoip_custom_url 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/geoip.dat'",
            "option geosite_custom_url 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/geosite.dat'",
            "option geoasn_custom_url 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/GeoLite2-ASN.mmdb'",
        ]:
            if needle not in oc_uci:
                fail(f"etc/config/openclash 缺少预期项: {needle}")
        if "/etc/openclash/config/u60.yaml" in oc_uci:
            fail("etc/config/openclash 仍残留源仓库定制配置！")

        ov_sh = read_member_bytes(tf, "rootfs/etc/openclash/custom/openclash_custom_overwrite.sh").decode("utf-8", errors="replace")
        if "Applying U60 Fake-IP Multi-Mode DNS" in ov_sh:
            fail("openclash_custom_overwrite.sh 仍包含源仓库 DNS 覆写逻辑！")
        fw_sh = read_member_bytes(tf, "rootfs/etc/openclash/custom/openclash_custom_firewall_rules.sh").decode("utf-8", errors="replace")
        if "Full-Stack TCP+UDP TPROXY" in fw_sh:
            fail("openclash_custom_firewall_rules.sh 仍包含源仓库防火墙魔改逻辑！")
        for forbidden in [
            "rootfs/usr/share/openclash/backup/openclash_custom_overwrite.sh",
            "rootfs/usr/share/openclash/backup/openclash_custom_firewall_rules.sh",
        ]:
            if get_member(tf, forbidden) is not None:
                fail(f"归档中仍残留源仓库备份覆写脚本: {forbidden}")
        print("[OK] 纯净官方 OpenClash UCI 与空白官方模板校验通过")

        # 5. 校验开机脚本与 u60-ipacm
        launch_sh = read_member_bytes(tf, "boot/launch-custom.sh").decode("utf-8")
        if "[U60-CUSTOM]" not in launch_sh or ".u60-custom-geo.stamp" not in launch_sh:
            fail("boot/launch-custom.sh 缺少定制清理与 Geo 同步逻辑")
        if "$ROOTFS/usr/share/openclash/backup/$_oc_sh" in launch_sh:
            fail("boot/launch-custom.sh 仍包含源仓库开机强制覆写代码")

        ipacm_sh = read_member_bytes(tf, "rootfs/etc/init.d/u60-ipacm").decode("utf-8")
        if "[U60-CUSTOM] Keep stock OpenClash UCI untouched" not in ipacm_sh:
            fail("etc/init.d/u60-ipacm 未禁用 OpenClash UCI 自动改写")
        print("[OK] launch-custom.sh 与 u60-ipacm 校验通过")

        # 6. 校验 TCP 缓冲区参数
        sysctl_conf = read_member_bytes(tf, "rootfs/etc/sysctl.d/99-u60-perf.conf").decode("utf-8")
        for needle in [
            "net.ipv4.tcp_rmem = 4096 131072 16777216",
            "net.ipv4.tcp_wmem = 4096 131072 8388608",
            "net.ipv4.tcp_limit_output_bytes = 524288",
            "net.ipv4.tcp_notsent_lowat = 131072",
        ]:
            if needle not in sysctl_conf:
                fail(f"99-u60-perf.conf 缺少预期 TCP 参数: {needle}")

        perf_tune = read_member_bytes(tf, "rootfs/usr/libexec/u60-perf-tune.sh").decode("utf-8")
        for needle in [
            '"net.ipv4.tcp_rmem=4096 131072 16777216"',
            '"net.ipv4.tcp_wmem=4096 131072 8388608"',
            "net.ipv4.tcp_limit_output_bytes=524288",
            "net.ipv4.tcp_notsent_lowat=131072",
        ]:
            if needle not in perf_tune:
                fail(f"u60-perf-tune.sh 缺少预期 TCP 参数: {needle}")
        print("[OK] TCP 缓冲区参数（16MB / 8MB / 512KB / 128KB）双重校验通过")

    print("[PASS] 最终固件包全部断言校验通过，可以安全发布！")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
