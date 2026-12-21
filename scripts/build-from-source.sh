#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# ==============================================================================
# End-to-End Source Build Script for ZTE U60 Pro (MU5250) Custom OpenWrt 25.12.6
#
# Usage (Ubuntu 22.04 / 24.04 x86_64 or arm64):
#   ./scripts/build-from-source.sh                 # Full build (OpenWrt + FreeType + C daemons + Installer)
#   ./scripts/build-from-source.sh --bins-only     # Rebuild C daemons + Screen UI + Installer only
#   OPENWRT_DIR=/path/to/openwrt ./scripts/build-from-source.sh
# ==============================================================================
set -euo pipefail
umask 022

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -z "${WORK_DIR:-}" ]; then
    case "$REPO_ROOT" in
        *[[:space:]]*) WORK_DIR="${HOME:-/tmp}/.cache/u60-openwrt-work" ;;
        *) WORK_DIR="$REPO_ROOT/build/work" ;;
    esac
fi
OPENWRT_DIR="${OPENWRT_DIR:-$WORK_DIR/openwrt}"
FT_DIR="${FT_DIR:-$WORK_DIR/freetype-musl}"
OUT_BIN_DIR="$REPO_ROOT/bin"
OUT_BUILD_DIR="$REPO_ROOT/build"
OPENWRT_TAG="${OPENWRT_TAG:-v25.12.6}"
FT_VER="2.13.3"
JOBS="${JOBS:-$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)}"

BINS_ONLY=0
DOWNLOAD_ONLY=0
BASE_URL="http://192.168.0.2:8000"
while [ "$#" -gt 0 ]; do
    case "$1" in
        --download-only) DOWNLOAD_ONLY=1; shift ;;
        --bins-only) BINS_ONLY=1; shift ;;
        --base-url)
            [ "$#" -ge 2 ] || { echo "--base-url requires a URL argument" >&2; exit 1; }
            BASE_URL="$2"
            shift 2
            ;;
        *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
done

mkdir -p "$WORK_DIR" "$OUT_BIN_DIR" "$OUT_BUILD_DIR"

# Verify and cache FreeType source archive before starting long OpenWrt builds
DL_DIR="${DL_DIR:-$OUT_BUILD_DIR/cache/dl}"
mkdir -p "$DL_DIR"
export DL_DIR="$(cd "$DL_DIR" && pwd)"
FT_ARCHIVE="$DL_DIR/freetype-$FT_VER.tar.xz"
FT_SHA256="0550350666d427c74daeb85d5ac7bb353acba5f76956395995311a9c6f063289"

verify_freetype() {
    if command -v sha256sum >/dev/null 2>&1; then
        printf '%s  %s\n' "$FT_SHA256" "$1" | sha256sum -c - >/dev/null 2>&1
    else
        printf '%s  %s\n' "$FT_SHA256" "$1" | shasum -a 256 -c - >/dev/null 2>&1
    fi
}

download_freetype() (
    set -e
    if [ -f "$FT_ARCHIVE" ] && verify_freetype "$FT_ARCHIVE"; then
        echo "==> FreeType download cache verified ($FT_ARCHIVE)"
        exit 0
    fi
    rm -f "$FT_ARCHIVE"
    tmp="$(mktemp "$FT_ARCHIVE.part.XXXXXX")"
    trap 'rm -f "$tmp"' EXIT
    for url in \
        "https://download.savannah.gnu.org/releases/freetype/freetype-$FT_VER.tar.xz" \
        "https://downloads.sourceforge.net/project/freetype/freetype2/$FT_VER/freetype-$FT_VER.tar.xz" \
        "https://sources.buildroot.net/freetype/freetype-$FT_VER.tar.xz"; do
        echo "==> Downloading FreeType from $url"
        if curl --fail --location --show-error --silent --proto '=https' --proto-redir '=https' \
            --connect-timeout 15 --max-time 120 --retry 3 --retry-delay 2 --retry-all-errors \
            -o "$tmp" "$url" && verify_freetype "$tmp"; then
            mv -f "$tmp" "$FT_ARCHIVE"
            exit 0
        fi
        echo "WARNING: FreeType download or checksum failed: $url" >&2
        rm -f "$tmp"
    done
    echo "ERROR: all FreeType download sources failed" >&2
    exit 1
)

if [ "$DOWNLOAD_ONLY" = "1" ] || [ ! -f "$FT_DIR/lib/libfreetype.a" ]; then
    echo "==> Preflight: verifying FreeType source archive"
    download_freetype
fi
if [ "$DOWNLOAD_ONLY" = "1" ]; then
    exit 0
fi

# ------------------------------------------------------------------------------
# Step 1: Build OpenWrt 25.12 Base Rootfs & Toolchain (aarch64_generic / musl)
# ------------------------------------------------------------------------------
if [ "$BINS_ONLY" = "0" ]; then
    echo "==> [1/4] Preparing OpenWrt ($OPENWRT_TAG) source tree in $OPENWRT_DIR ..."
    if [ ! -d "$OPENWRT_DIR/.git" ]; then
        git clone --depth 1 -b "$OPENWRT_TAG" https://github.com/openwrt/openwrt.git "$OPENWRT_DIR"
    fi

    pushd "$OPENWRT_DIR" >/dev/null
    ./scripts/feeds update -a
    ./scripts/feeds install -a

    if [ ! -d package/luci-theme-argon ]; then
        git clone --depth 1 https://github.com/jerrykuku/luci-theme-argon.git package/luci-theme-argon
    fi
    # 强制使用 vernesong/OpenClash dev 分支原版源码，不保留仓库定制覆盖
    OC_BRANCH="${OPENCLASH_BRANCH:-dev}"
    if [ -d package/openclash/.git ]; then
        _cur_oc_br="$(git -C package/openclash rev-parse --abbrev-ref HEAD 2>/dev/null || echo '')"
        if [ "$_cur_oc_br" != "$OC_BRANCH" ]; then
            rm -rf package/openclash
        fi
    fi
    if [ ! -d package/openclash/luci-app-openclash ] && [ ! -d package/luci-app-openclash ]; then
        if git clone --depth 1 -b "$OC_BRANCH" --filter=blob:none --sparse https://github.com/vernesong/OpenClash.git package/openclash; then
            git -C package/openclash sparse-checkout set luci-app-openclash
        else
            rm -rf package/openclash
            git clone --depth 1 -b "$OC_BRANCH" https://github.com/vernesong/OpenClash.git package/openclash
        fi
    fi
    # 写入用户指定的 MetaCubeX GEO 下载地址与 dev 分支标识（所有 config_overwrite 保持关闭）
    OC_CFG="package/openclash/luci-app-openclash/root/etc/config/openclash"
    if [ -f "$OC_CFG" ]; then
        python3 - "$OC_CFG" "$OC_BRANCH" <<'PYEOF'
import pathlib, re, sys
cfg_path = pathlib.Path(sys.argv[1])
branch = sys.argv[2]
txt = cfg_path.read_text(encoding="utf-8")
updates = {
    "release_branch": branch,
    "core_version": "linux-arm64",
    "core_type": "Meta",
    "geo_custom_url": "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/country.mmdb",
    "geoip_custom_url": "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip.dat",
    "geosite_custom_url": "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat",
    "geoasn_custom_url": "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb",
}
for k, v in updates.items():
    pat = rf"(option\s+{re.escape(k)}\s+)'[^']*'"
    if re.search(pat, txt):
        txt = re.sub(pat, rf"\g<1>'{v}'", txt)
    else:
        txt = re.sub(r"(config openclash 'config'\n)", rf"\g<1>\toption {k} '{v}'\n", txt, count=1)
cfg_path.write_text(txt, encoding="utf-8")
PYEOF
    fi

    # Inject PR_SET_CHILD_SUBREAPER patch into procd for single-userspace namespace takeover
    mkdir -p package/system/procd/patches
    if ! cmp -s "$REPO_ROOT/patches/900-u60-subreaper-init.patch" package/system/procd/patches/900-u60-subreaper-init.patch; then
        cp -f "$REPO_ROOT/patches/900-u60-subreaper-init.patch" package/system/procd/patches/
        rm -rf build_dir/target-*/procd-*
    fi

    cp -f "$REPO_ROOT/configs/u60-b31-stage5.config" .config
    # 避免 OpenWrt 构建期重复拉取 vernesong core，改由 Step 3 预置 MetaCubeX/mihomo 最新正式版
    sed -i '/^CONFIG_LUCI_APP_OPENCLASH_INCLUDE_CORE=/d' .config
    echo '# CONFIG_LUCI_APP_OPENCLASH_INCLUDE_CORE is not set' >> .config
    make defconfig

    echo "==> Compiling OpenWrt toolchain, target packages & rootfs (-j$JOBS)..."
    make download -j"$JOBS" || make download -j1 V=s
    make -j"$JOBS"

    RAW_ROOTFS="$(ls -1t bin/targets/armsr/armv8/*rootfs.tar.gz 2>/dev/null | head -n 1 || true)"
    if [ -z "$RAW_ROOTFS" ]; then
        echo "ERROR: Built OpenWrt rootfs.tar.gz not found under bin/targets/armsr/armv8/" >&2
        exit 1
    fi
    cp -f "$RAW_ROOTFS" "$OUT_BUILD_DIR/openwrt-25.12.6-stage5-raw-rootfs.tar.gz"

    TGT_ROOT="$(ls -d build_dir/target-aarch64_generic_musl*/root-armsr | head -n 1)"
    cp -f "$TGT_ROOT/sbin/procd" "$OUT_BIN_DIR/procd"
    if ! grep -qa 'PROCD_SUBREAPER' "$OUT_BIN_DIR/procd"; then
        echo "ERROR: Built procd ($OUT_BIN_DIR/procd) is missing PROCD_SUBREAPER patch!" >&2
        exit 1
    fi
    if [ -f "$TGT_ROOT/usr/bin/dropbearconvert" ]; then
        cp -f "$TGT_ROOT/usr/bin/dropbearconvert" "$OUT_BIN_DIR/dropbearconvert"
    else
        DBC_BIN="$(ls -1 build_dir/target-aarch64_generic_musl*/dropbear-*/dropbearconvert 2>/dev/null | head -n 1 || true)"
        [ -n "$DBC_BIN" ] && cp -f "$DBC_BIN" "$OUT_BIN_DIR/dropbearconvert" || true
    fi
    popd >/dev/null
else
    TGT_ROOT="$(ls -d "$OPENWRT_DIR"/build_dir/target-aarch64_generic_musl*/root-armsr 2>/dev/null | head -n 1 || true)"
    if [ -n "$TGT_ROOT" ]; then
        [ -f "$OUT_BIN_DIR/procd" ] || [ ! -f "$TGT_ROOT/sbin/procd" ] || cp -f "$TGT_ROOT/sbin/procd" "$OUT_BIN_DIR/procd"
        if [ ! -f "$OUT_BIN_DIR/dropbearconvert" ]; then
            if [ -f "$TGT_ROOT/usr/bin/dropbearconvert" ]; then
                cp -f "$TGT_ROOT/usr/bin/dropbearconvert" "$OUT_BIN_DIR/dropbearconvert"
            else
                DBC_BIN="$(ls -1 "$OPENWRT_DIR"/build_dir/target-aarch64_generic_musl*/dropbear-*/dropbearconvert 2>/dev/null | head -n 1 || true)"
                [ -n "$DBC_BIN" ] && cp -f "$DBC_BIN" "$OUT_BIN_DIR/dropbearconvert" || true
            fi
        fi
    fi
fi

TC_DIR="$(ls -d "$OPENWRT_DIR"/staging_dir/toolchain-aarch64_generic_gcc-*_musl | head -n 1)"
TGT_DIR="$(ls -d "$OPENWRT_DIR"/staging_dir/target-aarch64_generic_musl* | head -n 1)"
export STAGING_DIR="$OPENWRT_DIR/staging_dir"
CC="$TC_DIR/bin/aarch64-openwrt-linux-musl-gcc"
STRIP="$TC_DIR/bin/aarch64-openwrt-linux-musl-strip"

# ------------------------------------------------------------------------------
# Step 2: Cross-Compile Static FreeType 2.13.3 for Native 60 FPS LCD UI
# ------------------------------------------------------------------------------
if [ ! -f "$FT_DIR/lib/libfreetype.a" ]; then
    echo "==> [2/4] Cross-compiling FreeType $FT_VER static library..."
    FT_SRC="$WORK_DIR/freetype-$FT_VER"
    if [ ! -d "$FT_SRC" ]; then
        verify_freetype "$FT_ARCHIVE"
        tar -xJf "$FT_ARCHIVE" -C "$WORK_DIR"
    fi
    pushd "$FT_SRC" >/dev/null
    CC="$CC" CFLAGS="-O2 -ffunction-sections -fdata-sections -I$TGT_DIR/usr/include" \
    LDFLAGS="-L$TGT_DIR/usr/lib" \
    ./configure \
        --host=aarch64-openwrt-linux-musl \
        --prefix="$FT_DIR" \
        --enable-static --disable-shared \
        --with-zlib=yes --without-png --without-harfbuzz --without-bzip2 --without-brotli
    make -j"$JOBS"
    make install
    popd >/dev/null
else
    echo "==> [2/4] Reusing cached FreeType static library at $FT_DIR"
fi

# ------------------------------------------------------------------------------
# Step 3: Cross-Compile All Custom C Daemons, QMI/IPA/Voice Bridges & Screen UI
# ------------------------------------------------------------------------------
echo "==> [3/4] Cross-compiling U60 Pro custom C binaries..."
COMMON_CFLAGS=(-std=c11 -O2 -Wall -Wextra -ffunction-sections -fdata-sections -D_GNU_SOURCE)
QMI_CFLAGS=(
    "-I$TGT_DIR/usr/include/libqmi-glib"
    "-I$TGT_DIR/usr/include/libqrtr-glib"
    "-I$TGT_DIR/usr/include/libmbim-glib"
    "-I$TGT_DIR/usr/include/glib-2.0"
    "-I$TGT_DIR/usr/lib/glib-2.0/include"
    "-I$TGT_DIR/usr/include/gio-unix-2.0"
    "-I$TGT_DIR/usr/include"
)
QMI_LIBS=(
    "-L$TGT_DIR/usr/lib"
    "-Wl,-rpath-link,$TGT_DIR/usr/lib"
    -lqmi-glib -lqrtr-glib -lgio-2.0 -lgobject-2.0 -lglib-2.0 -pthread
)

"$CC" "${COMMON_CFLAGS[@]}" -static "$REPO_ROOT/src/u60-unshare.c" -Wl,--gc-sections -o "$OUT_BIN_DIR/unshare"
"$CC" "${COMMON_CFLAGS[@]}" "$REPO_ROOT/src/u60-ipa-ctl.c"  -Wl,--gc-sections -o "$OUT_BIN_DIR/u60-ipa-ctl"
"$CC" "${COMMON_CFLAGS[@]}" "$REPO_ROOT/src/u60-nsmount.c"  -Wl,--gc-sections -o "$OUT_BIN_DIR/u60-nsmount"
DIAG_CFLAGS=()
# Include the experimental DIAG reader. Captures explicitly opt in at runtime.
if [ "${U60_BUILD_DIAG_AUX:-1}" = "1" ]; then
    DIAG_CFLAGS+=(-DSIG_ENABLE_DIAG_AUX)
fi
"$CC" "${COMMON_CFLAGS[@]}" "${DIAG_CFLAGS[@]}" "$REPO_ROOT/src/u60-qmi-diag.c" -Wl,--gc-sections -ldl -lpthread -lm -o "$OUT_BIN_DIR/u60-qmi-diag"
"$CC" "${COMMON_CFLAGS[@]}" -I"$TGT_DIR/usr/include" "$REPO_ROOT/src/u60-voiced.c" \
    -Wl,--gc-sections -L"$TGT_DIR/usr/lib" -Wl,-rpath-link,"$TGT_DIR/usr/lib" \
    -lssl -lcrypto -ldl -lpthread -lm -o "$OUT_BIN_DIR/u60-voiced"
"$CC" "${COMMON_CFLAGS[@]}" "${QMI_CFLAGS[@]}" "$REPO_ROOT/src/u60-qmi-wwan.c" -Wl,--gc-sections "${QMI_LIBS[@]}" -o "$OUT_BIN_DIR/u60-qmi-wwan"
"$CC" "${COMMON_CFLAGS[@]}" "${QMI_CFLAGS[@]}" "$REPO_ROOT/src/u60-nas-ctl.c"  -Wl,--gc-sections "${QMI_LIBS[@]}" -o "$OUT_BIN_DIR/u60-nas-ctl"
"$CC" "${COMMON_CFLAGS[@]}" "$REPO_ROOT/src/u60-sim.c"                         -Wl,--gc-sections -o "$OUT_BIN_DIR/u60-sim"
"$CC" "${COMMON_CFLAGS[@]}" "$REPO_ROOT/src/u60-smtp-send.c"                   -Wl,--gc-sections -ldl -o "$OUT_BIN_DIR/u60-smtp-send"
"$CC" "${COMMON_CFLAGS[@]}" -shared -fPIC "$REPO_ROOT/src/u60-ipacm-shim.c"    -Wl,--gc-sections -ldl -lpthread -o "$OUT_BIN_DIR/libu60_ipacm_shim.so"

# Build built-in eUICC LPA (u60-lpac = lpac 2.3.0 + AF_QIPCRTR UIM APDU + OpenSSL 3 HTTPS)
LPAC_VER="2.3.0"
LPAC_SHA256="661dffbd1e9e5732dab4a0bb0a9837d4906c8c66bd748bda262fe3e8d3e420f6"
LPAC_TAR="$DL_DIR/lpac-$LPAC_VER.tar.gz"
if [ ! -f "$LPAC_TAR" ]; then
    curl --fail --location --silent --show-error --retry 3 \
        --proto '=https' --proto-redir '=https' \
        -o "$LPAC_TAR" "https://codeload.github.com/estkme-group/lpac/tar.gz/refs/tags/v$LPAC_VER"
fi
printf '%s  %s\n' "$LPAC_SHA256" "$LPAC_TAR" | sha256sum -c -
LPAC_WORK=$(mktemp -d)
tar -xzf "$LPAC_TAR" --strip-components=1 -C "$LPAC_WORK"
patch -d "$LPAC_WORK" -p1 < "$REPO_ROOT/patches/euicc/lpac-2.3.0-stdin-and-verified-https.patch"
printf '#ifndef LPAC_VERSION_H_\n#define LPAC_VERSION_H_\n#define LPAC_VERSION "%s"\n#endif\n' "$LPAC_VER" > "$LPAC_WORK/src/version.h"
mkdir -p "$LPAC_WORK/obj"
lpac_idx=0
for lf in \
    "$LPAC_WORK"/cjson/*.c \
    "$LPAC_WORK"/euicc/*.c \
    "$LPAC_WORK"/utils/lpac/utils.c \
    "$LPAC_WORK"/driver/driver.c \
    "$LPAC_WORK"/driver/apdu/stdio.c \
    "$LPAC_WORK"/driver/apdu/at_common.c \
    "$LPAC_WORK"/driver/apdu/at.c \
    "$LPAC_WORK"/driver/http/stdio.c \
    "$LPAC_WORK"/src/*.c \
    "$LPAC_WORK"/src/applet/*.c \
    "$LPAC_WORK"/src/applet/chip/*.c \
    "$LPAC_WORK"/src/applet/notification/*.c \
    "$LPAC_WORK"/src/applet/profile/*.c \
    "$REPO_ROOT/src/u60-lpac-qmi-qrtr.c" \
    "$REPO_ROOT/src/u60-lpac-http-openssl.c"
do
    lpac_idx=$((lpac_idx + 1))
    "$CC" "${COMMON_CFLAGS[@]}" -std=gnu99 \
        -DLPAC_WITH_APDU_QMI_QRTR -DLPAC_WITH_APDU_AT -DLPAC_WITH_HTTP_CURL \
        -I"$LPAC_WORK" -I"$LPAC_WORK/euicc" -I"$LPAC_WORK/cjson" -I"$LPAC_WORK/utils" \
        -I"$LPAC_WORK/driver" -I"$LPAC_WORK/src" -I"$TGT_DIR/usr/include" \
        -c "$lf" -o "$LPAC_WORK/obj/o_${lpac_idx}.o"
done
"$CC" "${COMMON_CFLAGS[@]}" "$LPAC_WORK"/obj/*.o \
    -Wl,--gc-sections -L"$TGT_DIR/usr/lib" -Wl,-rpath-link,"$TGT_DIR/usr/lib" \
    -lssl -lcrypto -o "$OUT_BIN_DIR/u60-lpac"
rm -rf "$LPAC_WORK"

for b in unshare u60-ipa-ctl u60-nsmount u60-qmi-diag u60-voiced u60-qmi-wwan u60-nas-ctl u60-sim u60-smtp-send libu60_ipacm_shim.so u60-lpac; do
    [ -f "$OUT_BIN_DIR/$b" ] && "$STRIP" "$OUT_BIN_DIR/$b" && chmod 0755 "$OUT_BIN_DIR/$b"
done
for b in procd dropbearconvert; do
    if [ -f "$OUT_BIN_DIR/$b" ]; then
        "$STRIP" "$OUT_BIN_DIR/$b" 2>/dev/null || true
        chmod 0755 "$OUT_BIN_DIR/$b"
    fi
done
if [ -f "$OUT_BIN_DIR/procd" ] && ! grep -qa 'PROCD_SUBREAPER' "$OUT_BIN_DIR/procd"; then
    echo "ERROR: $OUT_BIN_DIR/procd is missing PROCD_SUBREAPER patch!" >&2
    exit 1
fi

    # 下载并校验 MetaCubeX/mihomo 官方最新正式版（linux-arm64，对应 U60 aarch64 架构）
    if [ -z "${MIHOMO_VER:-}" ]; then
        MIHOMO_VER="$(curl --fail --location --silent --connect-timeout 15 --max-time 30 \
            "https://api.github.com/repos/MetaCubeX/mihomo/releases/latest" \
            | python3 -c 'import sys, json; print(json.load(sys.stdin).get("tag_name", ""))' 2>/dev/null || true)"
        [ -n "$MIHOMO_VER" ] || MIHOMO_VER="v1.19.35"
    fi
    echo "==> Bundling OpenClash Meta core (mihomo $MIHOMO_VER, linux-arm64)..."
    MIHOMO_GZ="$DL_DIR/mihomo-linux-arm64-$MIHOMO_VER.gz"
    if [ ! -s "$MIHOMO_GZ" ]; then
        curl --fail --location --silent --show-error --retry 3 --retry-delay 2 --retry-all-errors \
            --proto '=https' --proto-redir '=https' \
            -o "$MIHOMO_GZ.part" "https://github.com/MetaCubeX/mihomo/releases/download/$MIHOMO_VER/mihomo-linux-arm64-$MIHOMO_VER.gz"
        mv -f "$MIHOMO_GZ.part" "$MIHOMO_GZ"
    fi
    gzip -dc "$MIHOMO_GZ" > "$OUT_BIN_DIR/clash_meta.part"
    if ! head -c 4 "$OUT_BIN_DIR/clash_meta.part" | grep -q 'ELF'; then
        echo "ERROR: Downloaded mihomo binary is not a valid ELF executable!" >&2
        rm -f "$OUT_BIN_DIR/clash_meta.part" "$MIHOMO_GZ"
        exit 1
    fi
    mv -f "$OUT_BIN_DIR/clash_meta.part" "$OUT_BIN_DIR/clash_meta"
    chmod 0755 "$OUT_BIN_DIR/clash_meta"

    # 下载并校验 MetaCubeX/meta-rules-dat 4 个 GEO 数据库，做到开箱即用
    GEO_CACHE_DIR="$DL_DIR/openclash-geo"
    GEO_OUT_DIR="$OUT_BIN_DIR/openclash-geo"
    mkdir -p "$GEO_CACHE_DIR" "$GEO_OUT_DIR"

    fetch_and_verify_geo() {
        _name="$1"
        _url="$2"
        _pattern="$3"
        _dst="$GEO_OUT_DIR/$_name"
        _cache="$GEO_CACHE_DIR/$_name"
        echo "==> Downloading GEO database $_name from $_url"
        curl --fail --location --silent --show-error --retry 3 --retry-delay 2 --retry-all-errors \
            --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 180 \
            -o "$_cache.part" "$_url"
        if [ ! -s "$_cache.part" ]; then
            echo "ERROR: Empty GEO file downloaded: $_name" >&2
            rm -f "$_cache.part"
            exit 1
        fi
        if head -c 512 "$_cache.part" | grep -qiE '<!doctype|<html|<head|<body'; then
            echo "ERROR: HTML response detected for GEO file: $_name" >&2
            rm -f "$_cache.part"
            exit 1
        fi
        if ! grep -qaE "$_pattern" "$_cache.part"; then
            echo "ERROR: Content validation failed for GEO file $_name (missing pattern: $_pattern)" >&2
            rm -f "$_cache.part"
            exit 1
        fi
        mv -f "$_cache.part" "$_cache"
        cp -f "$_cache" "$_dst"
        chmod 0644 "$_dst"
    }

    fetch_and_verify_geo "Country.mmdb" "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/country.mmdb" "MaxMind.com"
    fetch_and_verify_geo "GeoIP.dat"    "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip.dat"    "CLOUDFLARE|CLOUDFRONT|FACEBOOK|TELEGRAM|TWITTER|NETFLIX|GOOGLE|PRIVATE"
    fetch_and_verify_geo "GeoSite.dat"  "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat"  "CATEGORY-"
    fetch_and_verify_geo "ASN.mmdb"     "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb" "MaxMind.com"

    BS_VER="${BS_VER:-v0.0.3}"
    BS_SHA256="5b0c00a642e60226348706f6d0cc4948c268909cbd7dab983518eb730806ed0e"
    BS_BIN="$DL_DIR/better-speedtest-linux-arm64-$BS_VER"
    if [ ! -f "$BS_BIN" ]; then
        curl --fail --location --silent --show-error --retry 3 \
            --proto '=https' --proto-redir '=https' \
            -o "$BS_BIN" "https://github.com/Gaimoydev/better-speedtest/releases/download/$BS_VER/better-speedtest-linux-arm64"
    fi
    if command -v sha256sum >/dev/null 2>&1; then
        printf '%s  %s\n' "$BS_SHA256" "$BS_BIN" | sha256sum -c -
    else
        printf '%s  %s\n' "$BS_SHA256" "$BS_BIN" | shasum -a 256 -c -
    fi
    cp -f "$BS_BIN" "$OUT_BIN_DIR/better-speedtest"
    chmod 0755 "$OUT_BIN_DIR/better-speedtest"

OPENWRT_DIR="$OPENWRT_DIR" FT_DIR="$FT_DIR" bash "$REPO_ROOT/native-screen/build.sh" \
    "$REPO_ROOT/native-screen" \
    "$OUT_BIN_DIR/u60-screen-ui" \
    "$OUT_BIN_DIR/u60-bootsplash" \
    "$OUT_BIN_DIR/libu60_stock_hook.so"

# ------------------------------------------------------------------------------
# Step 4: Assemble Universal Installer Bundle in dist/
# ------------------------------------------------------------------------------
echo "==> [4/4] Packaging universal OpenWrt installer bundle..."
# Use the native interpreter built by the target SDK (matching target bytecode format).
SDK_PYTHON="$OPENWRT_DIR/staging_dir/hostpkg/bin/python3"
RUNTIME_SRC="$REPO_ROOT/rootfs-overlay/usr/lib/u60-signaling/pycrate.zip"
if [ -x "$SDK_PYTHON" ]; then
    "$SDK_PYTHON" -W ignore::SyntaxWarning "$REPO_ROOT/scripts/compile-signaling-runtime.py" \
        "$RUNTIME_SRC" "$REPO_ROOT/build/pycrate-runtime.zip"
    export U60_SIGNALING_RUNTIME_ZIP="$REPO_ROOT/build/pycrate-runtime.zip"
fi
python3 "$REPO_ROOT/scripts/package-installer.py" --base-url "$BASE_URL"
echo "==> Build complete! Output artifacts are ready in $REPO_ROOT/dist/"