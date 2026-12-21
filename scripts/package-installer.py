#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Portable, zero-dependency packager for ZTE U60 Pro (MU5250) OpenWrt 25.12.6.
Assembles `dist/u60pro-openwrt-25.12.6-universal.tar.gz` and `dist/u60-install.sh`
from locally compiled `build/openwrt-25.12.6-stage5-raw-rootfs.tar.gz` + `bin/` + `rootfs-overlay/`.
"""

import argparse
import copy
import hashlib
import io
import os
import pathlib
import re
import sys
import tarfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE_TAR = ROOT / "build" / "openwrt-25.12.6-stage5-raw-rootfs.tar.gz"
OVERLAY_DIR = ROOT / "rootfs-overlay"
BIN_DIR = ROOT / "bin"
BOOT_DIR = ROOT / "boot-takeover"
DIST_DIR = ROOT / "dist"

PKG_VERSION = "25.12.6-r1"
PKG_FILENAME = "u60pro-openwrt-25.12.6-universal.tar.gz"
OUT_TAR = DIST_DIR / PKG_FILENAME
OUT_SHA = DIST_DIR / f"{PKG_FILENAME}.sha256"
OUT_INSTALL_SH = DIST_DIR / "u60-install.sh"
INSTALL_TEMPLATE = BOOT_DIR / "u60-install.sh.in"

ADMIN_SHADOW_HASH = "$1$X5gxrCft$ZotdWQDJVZM49O96vzAxx."

SANITIZED_SHADOW = f"""root:{ADMIN_SHADOW_HASH}:0:0:99999:7:::
admin:{ADMIN_SHADOW_HASH}:0:0:99999:7:::
daemon:*:0:0:99999:7:::
ftp:*:0:0:99999:7:::
network:*:0:0:99999:7:::
nobody:*:0:0:99999:7:::
ntp:x:0:0:99999:7:::
dnsmasq:x:0:0:99999:7:::
logd:x:0:0:99999:7:::
ubus:x:0:0:99999:7:::
""".encode("utf-8")

SANITIZED_U60_WIFI = """config global 'global'
\toption country_code 'CN'
\toption prefer_pair '2g_5g'
\toption idle_off_min '10'

config radio 'radio_2g'
\toption enabled '1'
\toption ssid 'ZTE_U60Pro'
\toption key '12345678'
\toption encryption 'sae-mixed'
\toption channel '11'
\toption htmode 'EHT40'
\toption txpower '30'
\toption hidden '0'

config radio 'radio_5g'
\toption enabled '1'
\toption ssid 'ZTE_U60Pro'
\toption key '12345678'
\toption encryption 'sae-mixed'
\toption channel '36'
\toption htmode 'EHT80'
\toption txpower '30'
\toption hidden '0'

config radio 'radio_6g'
\toption enabled '0'
\toption ssid 'ZTE_U60Pro_6G'
\toption key '12345678'
\toption encryption 'sae'
\toption channel '37'
\toption htmode 'EHT320'
\toption txpower '30'
\toption pwr_type '0'
\toption hidden '0'

config repeater 'repeater'
\toption enabled '0'
\toption ssid ''
\toption bssid ''
\toption key ''
\toption encryption 'psk2'
\toption ap_band '5g'
\toption metric '5'
\toption custom_dns ''
""".encode("utf-8")

SANITIZED_NETWORK = """config interface 'loopback'
\toption device 'lo'
\toption proto 'static'
\toption ipaddr '127.0.0.1'
\toption netmask '255.0.0.0'

config globals 'globals'
\toption ula_prefix 'fd60:b31:5250::/48'

config device
\toption name 'br-lan'
\toption type 'bridge'
\toption bridge_empty '1'
\toption macaddr '02:52:50:00:01:fe'

config interface 'lan'
\toption device 'br-lan'
\toption proto 'static'
\toption ipaddr '192.168.0.1'
\toption netmask '255.255.255.0'
\toption ip6assign '64'

config device 'ipa_dev'
\toption name 'rmnet_ipa0'
\toption external '1'

config device 'wan_dev'
\toption name 'rmnet_data0'
\toption external '1'

config device 'wan_eth_dev'
\toption name 'rmnet_eth0'
\toption external '1'

config interface 'wan'
\toption device 'rmnet_data0'
\toption proto 'none'
""".encode("utf-8")

EXCLUDED_PREFIXES = (
    "lib/modules",
    "etc/modules.d",
    "etc/modules-boot.d",
    "etc/hostapd",
)

EXCLUDED_EXACT = {
    "etc/rc.d/S19wpad",
    "etc/rc.d/K21wpad",
    "etc/rc.d/S30radius",
    "etc/rc.d/S00urngd",
    "etc/rc.d/S25packet_steering",
    "etc/rc.d/S94gpio_switch",
    "etc/rc.d/K10gpio_switch",
    "etc/rc.d/S96led",
}

REQUIRED_BINS = {
    "sbin/procd": BIN_DIR / "procd",
    "usr/sbin/u60-ipa-ctl": BIN_DIR / "u60-ipa-ctl",
    "usr/sbin/u60-qmi-wwan": BIN_DIR / "u60-qmi-wwan",
    "usr/sbin/u60-nas-ctl": BIN_DIR / "u60-nas-ctl",
    "usr/sbin/u60-sim": BIN_DIR / "u60-sim",
    "usr/sbin/u60-nsmount": BIN_DIR / "u60-nsmount",
    "usr/sbin/u60-screen-ui": BIN_DIR / "u60-screen-ui",
    "usr/sbin/u60-bootsplash": BIN_DIR / "u60-bootsplash",
    "usr/libexec/u60-qmi-diag": BIN_DIR / "u60-qmi-diag",
    "usr/libexec/u60-voiced": BIN_DIR / "u60-voiced",
    "usr/libexec/u60-lpac": BIN_DIR / "u60-lpac",
    "usr/libexec/u60-smtp-send": BIN_DIR / "u60-smtp-send",
    "usr/lib/libu60_ipacm_shim.so": BIN_DIR / "libu60_ipacm_shim.so",
    "usr/libexec/luci-speedtest/better-speedtest": BIN_DIR / "better-speedtest",
    "usr/bin/unshare": BIN_DIR / "unshare",
    "etc/openclash/core/clash_meta": BIN_DIR / "clash_meta",
}

OPTIONAL_BINS = {
    "usr/bin/dropbearconvert": BIN_DIR / "dropbearconvert",
}

# 开箱即用预置 MetaCubeX/meta-rules-dat GEO 数据库（覆盖 OpenClash 自带旧文件）
GEO_DIR = BIN_DIR / "openclash-geo"
REQUIRED_OPENCLASH_GEO = {
    "etc/openclash/Country.mmdb": GEO_DIR / "Country.mmdb",
    "etc/openclash/GeoIP.dat": GEO_DIR / "GeoIP.dat",
    "etc/openclash/GeoSite.dat": GEO_DIR / "GeoSite.dat",
    "etc/openclash/ASN.mmdb": GEO_DIR / "ASN.mmdb",
}

TOP_BOOT_FILES = {
    "boot/decide-boot.sh": BOOT_DIR / "decide-boot.sh",
    "boot/launch-custom.sh": BOOT_DIR / "launch-custom.sh",
    "boot/rc.common.wrapper": BOOT_DIR / "rc.common.wrapper",
    "bin/u60-bootctl": BOOT_DIR / "u60-bootctl",
    "bin/u60-bootsplash": BIN_DIR / "u60-bootsplash",
    "bin/libu60_stock_hook.so": BIN_DIR / "libu60_stock_hook.so",
    "bin/unshare": BIN_DIR / "unshare",
}


def file_mode_for(rel: str) -> int:
    if rel == "etc/shadow":
        return 0o600
    if rel.startswith(("sbin/", "bin/", "usr/sbin/", "usr/bin/", "usr/libexec/", "etc/init.d/", "etc/hotplug.d/", "www/cgi-bin/")):
        return 0o755
    if rel.endswith(".sh"):
        return 0o755
    return 0o644


def add_bytes(tf: tarfile.TarFile, arc_rel: str, data: bytes, mode: int):
    ti = tarfile.TarInfo(name=f"./{arc_rel}")
    ti.size = len(data)
    ti.mode = mode
    ti.uid = 0
    ti.gid = 0
    ti.uname = "root"
    ti.gname = "root"
    tf.addfile(ti, io.BytesIO(data))


def add_dir(tf: tarfile.TarFile, arc_rel: str, mode: int = 0o755):
    ti = tarfile.TarInfo(name=f"./{arc_rel}")
    ti.type = tarfile.DIRTYPE
    ti.mode = mode
    ti.uid = 0
    ti.gid = 0
    ti.uname = "root"
    ti.gname = "root"
    tf.addfile(ti)


def add_symlink(tf: tarfile.TarFile, arc_rel: str, target: str):
    ti = tarfile.TarInfo(name=f"./{arc_rel}")
    ti.type = tarfile.SYMTYPE
    ti.linkname = target
    ti.mode = 0o777
    ti.uid = 0
    ti.gid = 0
    ti.uname = "root"
    ti.gname = "root"
    tf.addfile(ti)


def render_install_sh(base_url: str, sha256_hex: str):
    tpl = INSTALL_TEMPLATE.read_text(encoding="utf-8")
    rendered = (
        tpl.replace("__DEFAULT_BASE_URL__", base_url.rstrip("/"))
           .replace("__PKG_FILENAME__", PKG_FILENAME)
           .replace("__EXPECTED_SHA256__", sha256_hex)
           .replace("__PKG_VERSION__", PKG_VERSION)
    )
    OUT_INSTALL_SH.write_text(rendered, encoding="utf-8")
    os.chmod(OUT_INSTALL_SH, 0o755)


def main():
    ap = argparse.ArgumentParser(description="Package ZTE U60 Pro OpenWrt universal installer from built artifacts")
    ap.add_argument("--base-url", default="http://192.168.0.2:8000",
                    help="Default HTTP URL prefix written into dist/u60-install.sh")
    ap.add_argument("--set-url-only", metavar="URL",
                    help="Only update DEFAULT_BASE_URL in existing dist/u60-install.sh")
    args = ap.parse_args()

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    if args.set_url_only:
        if not OUT_SHA.exists():
            sys.exit(f"Missing {OUT_SHA}; run full packaging first.")
        sha = OUT_SHA.read_text(encoding="utf-8").split()[0]
        render_install_sh(args.set_url_only, sha)
        print(f"[OK] Updated {OUT_INSTALL_SH} with DEFAULT_BASE_URL={args.set_url_only.rstrip('/')}")
        return

    if not BASE_TAR.is_file():
        sys.exit(f"Missing {BASE_TAR}; run ./scripts/build-from-source.sh first.")

    bin_injections = dict(REQUIRED_BINS)
    for rel, p in OPTIONAL_BINS.items():
        if p.is_file():
            bin_injections[rel] = p

    for rel, p in bin_injections.items():
        if not p.is_file():
            sys.exit(f"Missing required compiled binary: {p}")

    for rel, p in REQUIRED_OPENCLASH_GEO.items():
        if not p.is_file() or p.stat().st_size == 0:
            sys.exit(f"Missing required OpenClash GEO database: {p}")

    procd_path = bin_injections["sbin/procd"]
    if b"PROCD_SUBREAPER" not in procd_path.read_bytes():
        sys.exit(f"Refusing to package: {procd_path} is missing the PROCD_SUBREAPER patch!")

    new_symlinks = {
        "etc/rc.d/S18u60-kmods": "../init.d/u60-kmods",
        "etc/rc.d/S19u60-ipacm": "../init.d/u60-ipacm",
        "etc/rc.d/K85u60-ipacm": "../init.d/u60-ipacm",
        "etc/rc.d/S22u60-wifi": "../init.d/u60-wifi",
        "etc/rc.d/K20u60-wifi": "../init.d/u60-wifi",
        "etc/rc.d/S25u60-5g": "../init.d/u60-5g",
        "etc/rc.d/K75u60-5g": "../init.d/u60-5g",
        "etc/rc.d/S28u60-modemd": "../init.d/u60-modemd",
        "etc/rc.d/K72u60-modemd": "../init.d/u60-modemd",
        "etc/rc.d/S92u60-voice": "../init.d/u60-voice",
        "etc/rc.d/K14u60-voice": "../init.d/u60-voice",
        "etc/rc.d/S95u60-screen": "../init.d/u60-screen",
        "etc/rc.d/K12u60-screen": "../init.d/u60-screen",
        "etc/rc.d/S96u60-ncm-ready": "../init.d/u60-ncm-ready",
        "etc/rc.d/S99ttyd": "../init.d/ttyd",
        "etc/rc.d/K50ttyd": "../init.d/ttyd",
        "usr/bin/u60-bootctl": "/data/openwrt-custom/bin/u60-bootctl",
    }
    excluded_exact = set(EXCLUDED_EXACT)
    # 预置实文件 /etc/openclash/core/clash_meta，反向软链 /usr/bin/mihomo 兼容旧脚本
    new_symlinks["etc/rc.d/S99openclash"] = "../init.d/openclash"
    new_symlinks["etc/rc.d/K15openclash"] = "../init.d/openclash"
    new_symlinks["etc/openclash/clash"] = "/etc/openclash/core/clash_meta"
    new_symlinks["usr/bin/mihomo"] = "/etc/openclash/core/clash_meta"

    # 不再覆盖 /etc/config/openclash，直接沿用 OpenWrt 构建产出的 vernesong/OpenClash dev 原版配置
    sanitized_overrides = {
        "etc/shadow": SANITIZED_SHADOW,
        "etc/config/u60_wifi": SANITIZED_U60_WIFI,
        "etc/config/network": SANITIZED_NETWORK,
    }

    overlay_files = {}
    overlay_symlinks = {}
    overlay_dirs = set()
    for p in sorted(OVERLAY_DIR.rglob("*")):
        rel_parts = p.relative_to(OVERLAY_DIR).parts
        if any(pt == ".DS_Store" or pt.startswith("._") for pt in rel_parts):
            continue
        rel = p.relative_to(OVERLAY_DIR).as_posix()
        if any(rel == px or rel.startswith(f"{px}/") for px in EXCLUDED_PREFIXES):
            continue
        if p.is_symlink():
            overlay_symlinks[rel] = os.readlink(p)
        elif p.is_dir():
            overlay_dirs.add(rel)
        elif p.is_file():
            overlay_files[rel] = p

    compiled_runtime = os.environ.get("U60_SIGNALING_RUNTIME_ZIP")
    if compiled_runtime:
        overlay_files['usr/lib/u60-signaling/pycrate.zip'] = pathlib.Path(compiled_runtime)

    replaced_paths = (
        set(overlay_files.keys())
        | set(overlay_symlinks.keys())
        | set(sanitized_overrides.keys())
        | set(bin_injections.keys())
        | set(REQUIRED_OPENCLASH_GEO.keys())
        | set(new_symlinks.keys())
    )
    seen_rootfs_dirs = set()

    tmp_out = OUT_TAR.with_suffix(".tar.gz.part")
    try:
        with tarfile.open(BASE_TAR, "r:gz") as src, tarfile.open(tmp_out, "w:gz", compresslevel=6) as dst:
            add_dir(dst, "boot", 0o755)
            add_dir(dst, "bin", 0o755)
            add_dir(dst, "rootfs", 0o755)

            for top_rel, src_path in sorted(TOP_BOOT_FILES.items()):
                add_bytes(dst, top_rel, src_path.read_bytes(), 0o755)

            for m in src:
                rel = m.name.removeprefix("./").rstrip("/")
                if not rel:
                    continue
                if any(rel == px or rel.startswith(f"{px}/") for px in EXCLUDED_PREFIXES):
                    continue
                if rel in excluded_exact or rel in replaced_paths:
                    continue
                mc = copy.copy(m)
                mc.name = f"./rootfs/{rel}"
                if mc.islnk():
                    lnk = mc.linkname.removeprefix("./")
                    mc.linkname = f"./rootfs/{lnk}"
                if not mc.issym():
                    perm = mc.mode & 0o777
                    if mc.isdir():
                        mc.mode &= ~0o2000
                        if perm == 0o770 or rel in {
                            "bin", "sbin", "lib", "usr", "usr/bin", "usr/sbin",
                            "usr/lib", "usr/libexec", "usr/share", "etc", "www", "rom",
                        }:
                            mc.mode = (mc.mode & ~0o777) | 0o755
                    elif mc.isfile():
                        if perm == 0o770:
                            mc.mode = (mc.mode & ~0o777) | 0o755
                        elif perm == 0o660:
                            mc.mode = (mc.mode & ~0o777) | 0o644
                if mc.isdir():
                    seen_rootfs_dirs.add(rel)
                if mc.isfile():
                    with src.extractfile(m) as f:
                        dst.addfile(mc, f)
                else:
                    dst.addfile(mc)

            extra_dirs = overlay_dirs | {
                "usr/libexec",
                "etc/hostapd",
                "etc/mihomo",
                "etc/openclash",
                "etc/openclash/core",
                "etc/openclash/config",
                "etc/openclash/rules",
                "etc/openclash/rule_provider",
            }
            for d in sorted(extra_dirs):
                if d not in seen_rootfs_dirs:
                    add_dir(dst, f"rootfs/{d}")
                    seen_rootfs_dirs.add(d)

            for rel, p in sorted(bin_injections.items()):
                add_bytes(dst, f"rootfs/{rel}", p.read_bytes(), 0o755)

            for rel, p in sorted(REQUIRED_OPENCLASH_GEO.items()):
                add_bytes(dst, f"rootfs/{rel}", p.read_bytes(), 0o644)

            for rel, data in sorted(sanitized_overrides.items()):
                add_bytes(dst, f"rootfs/{rel}", data, file_mode_for(rel))

            for rel, p in sorted(overlay_files.items()):
                if rel in bin_injections or rel in new_symlinks or rel in sanitized_overrides:
                    continue
                add_bytes(dst, f"rootfs/{rel}", p.read_bytes(), file_mode_for(rel))

            for rel, target in sorted(overlay_symlinks.items()):
                if rel in bin_injections or rel in new_symlinks or rel in sanitized_overrides:
                    continue
                add_symlink(dst, f"rootfs/{rel}", target)

            for rel, target in sorted(new_symlinks.items()):
                add_symlink(dst, f"rootfs/{rel}", target)

        os.replace(tmp_out, OUT_TAR)
    finally:
        tmp_out.unlink(missing_ok=True)

    sha = hashlib.sha256(OUT_TAR.read_bytes()).hexdigest()
    size_mib = OUT_TAR.stat().st_size / (1024 * 1024)
    OUT_SHA.write_text(f"{sha}  {PKG_FILENAME}\n", encoding="utf-8")
    render_install_sh(args.base_url, sha)

    print(f"[OK] Built universal bundle : {OUT_TAR} ({size_mib:.2f} MiB)")
    print(f"[OK] SHA256 checksum        : {sha}")
    print(f"[OK] Installer script       : {OUT_INSTALL_SH}")


if __name__ == "__main__":
    main()