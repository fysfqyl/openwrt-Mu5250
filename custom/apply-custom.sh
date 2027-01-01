#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# ==============================================================================
# U60 Pro (MU5250) 零冲突编译期定制入口脚本
# 1. 注入全部源码定制（TCP 缓冲区、纯净官方 OpenClash、智能清理与 Geo 同步）
# 2. 拉取 OpenClash dev 分支配套 Meta 内核 (vernesong/OpenClash@core dev/meta/clash-linux-arm64.tar.gz)
#    并使用官方 checksums.txt 执行 SHA256 校验后解压至 bin/mihomo
# 3. 拉取 MetaCubeX/meta-rules-dat 4 个完整版 Geo 数据库至 rootfs-overlay/etc/openclash/
# 4. 导出构建元数据 build/custom-meta.env 供 Release Notes 使用
# ==============================================================================
set -euo pipefail
umask 022

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_BIN_DIR="$REPO_ROOT/bin"
OUT_BUILD_DIR="$REPO_ROOT/build"
OC_OVERLAY_DIR="$REPO_ROOT/rootfs-overlay/etc/openclash"
META_FILE="$OUT_BUILD_DIR/custom-meta.env"

mkdir -p "$OUT_BIN_DIR" "$OUT_BUILD_DIR" "$OC_OVERLAY_DIR"

echo "==> [Custom 1/3] 应用零冲突源码定制并执行断言校验..."
python3 "$REPO_ROOT/custom/patch-sources.py"

echo "==> [Custom 2/3] 拉取 OpenClash dev 分支配套 Meta 内核 (linux-arm64)..."
CORE_REF="${OPENCLASH_CORE_REF:-core}"
CORE_BRANCH_PATH="dev/meta"
CORE_ARCHIVE_NAME="clash-linux-arm64.tar.gz"

# 获取官方 core_version（第 1 行为 Meta 内核版本号，如 alpha-gc37e1a3）
CORE_VERSION="unknown"
for ver_url in \
    "https://raw.githubusercontent.com/vernesong/OpenClash/${CORE_REF}/dev/core_version" \
    "https://testingcf.jsdelivr.net/gh/vernesong/OpenClash@${CORE_REF}/dev/core_version"; do
    _ver_raw="$(curl --fail --location --silent --retry 3 --proto '=https' --proto-redir '=https' "$ver_url" || true)"
    _ver_line="$(printf '%s\n' "$_ver_raw" | head -n 1 | tr -d '\r\n ')"
    if [ -n "$_ver_line" ]; then
        CORE_VERSION="$_ver_line"
        break
    fi
done

# 获取官方 checksums.txt 并解析 clash-linux-arm64.tar.gz 的期望 SHA256
EXPECTED_TAR_SHA256=""
for sum_url in \
    "https://raw.githubusercontent.com/vernesong/OpenClash/${CORE_REF}/${CORE_BRANCH_PATH}/checksums.txt" \
    "https://testingcf.jsdelivr.net/gh/vernesong/OpenClash@${CORE_REF}/${CORE_BRANCH_PATH}/checksums.txt"; do
    _sum_raw="$(curl --fail --location --silent --retry 3 --proto '=https' --proto-redir '=https' "$sum_url" || true)"
    _sum_val="$(printf '%s\n' "$_sum_raw" | tr -d '\r' | awk -v f="./${CORE_ARCHIVE_NAME}" -v f2="${CORE_ARCHIVE_NAME}" '$2 == f || $2 == f2 {print $1; exit}')"
    if [ -n "$_sum_val" ] && printf '%s' "$_sum_val" | grep -qE '^[0-9a-fA-F]{64}$'; then
        EXPECTED_TAR_SHA256="$_sum_val"
        break
    fi
done
if [ -z "$EXPECTED_TAR_SHA256" ]; then
    echo "ERROR: 无法从 vernesong/OpenClash@${CORE_REF}/${CORE_BRANCH_PATH}/checksums.txt 获取有效的 SHA256 校验值" >&2
    exit 1
fi

echo "    内核来源:   vernesong/OpenClash@${CORE_REF} (${CORE_BRANCH_PATH}/${CORE_ARCHIVE_NAME})"
echo "    内核版本:   $CORE_VERSION"
echo "    期望校验:   $EXPECTED_TAR_SHA256"

CORE_TMP_TGZ="$(mktemp "$OUT_BUILD_DIR/openclash-core.XXXXXX.tar.gz")"
trap 'rm -f "$CORE_TMP_TGZ"' EXIT

CORE_DL_OK=0
for core_url in \
    "https://raw.githubusercontent.com/vernesong/OpenClash/${CORE_REF}/${CORE_BRANCH_PATH}/${CORE_ARCHIVE_NAME}" \
    "https://testingcf.jsdelivr.net/gh/vernesong/OpenClash@${CORE_REF}/${CORE_BRANCH_PATH}/${CORE_ARCHIVE_NAME}"; do
    echo "    拉取内核 <- $core_url"
    if curl --fail --location --silent --show-error --retry 3 --retry-delay 2 \
        --proto '=https' --proto-redir '=https' \
        -o "$CORE_TMP_TGZ" "$core_url"; then
        ACTUAL_TAR_SHA256="$(sha256sum "$CORE_TMP_TGZ" | awk '{print $1}')"
        if [ "$ACTUAL_TAR_SHA256" = "$EXPECTED_TAR_SHA256" ]; then
            CORE_DL_OK=1
            break
        fi
        echo "    WARNING: SHA256 校验不一致 (actual=${ACTUAL_TAR_SHA256})，尝试下一个源" >&2
        rm -f "$CORE_TMP_TGZ"
    fi
done

if [ "$CORE_DL_OK" != "1" ]; then
    echo "ERROR: 下载或校验 OpenClash dev 配套 Meta 内核失败！" >&2
    exit 1
fi

# OpenClash core 分支压缩包内二进制固定名为 clash（兼容 ./clash），解压并置入 bin/mihomo（打包脚本将自动软链为 /etc/openclash/core/clash_meta）
CORE_MEMBER="$(tar -tzf "$CORE_TMP_TGZ" | grep -E '(^|/)clash$' | head -n 1 || true)"
if [ -z "$CORE_MEMBER" ]; then
    echo "ERROR: OpenClash 内核压缩包内未找到 clash 可执行文件" >&2
    exit 1
fi
tar -xzO -f "$CORE_TMP_TGZ" "$CORE_MEMBER" > "$OUT_BIN_DIR/mihomo.part"
mv -f "$OUT_BIN_DIR/mihomo.part" "$OUT_BIN_DIR/mihomo"
chmod 0755 "$OUT_BIN_DIR/mihomo"
rm -f "$CORE_TMP_TGZ"

# 校验二进制合法性（ELF64 + EM_AARCH64 且体积 > 5 MB）
CORE_SIZE="$(wc -c < "$OUT_BIN_DIR/mihomo")"
if [ "$CORE_SIZE" -lt 5000000 ]; then
    echo "ERROR: bin/mihomo 体积异常 (${CORE_SIZE} bytes)" >&2
    exit 1
fi
python3 - "$OUT_BIN_DIR/mihomo" <<'PY'
import sys
p = sys.argv[1]
with open(p, "rb") as f:
    hdr = f.read(20)
if len(hdr) < 20 or hdr[:4] != b"\x7fELF" or hdr[18:20] != b"\xb7\x00":
    sys.exit(f"ERROR: {p} 不是有效的 AArch64 ELF 二进制")
PY
CORE_SHA256="$(sha256sum "$OUT_BIN_DIR/mihomo" | awk '{print $1}')"
echo "    [OK] OpenClash dev 配套 Meta 内核就绪 (${CORE_SIZE} bytes, sha256=${CORE_SHA256:0:16}...)"

echo "==> [Custom 3/3] 预置 MetaCubeX 4 大完整版 Geo 数据库..."
download_and_verify_geo() {
    local remote_name="$1"
    local local_name="$2"
    local required_re="$3"
    local min_bytes="$4"
    local dst="$OC_OVERLAY_DIR/$local_name"
    local tmp
    tmp="$(mktemp "$OUT_BUILD_DIR/geo.${local_name}.XXXXXX")"

    local ok=0
    for url in \
        "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/${remote_name}" \
        "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/${remote_name}"; do
        echo "    拉取 $local_name <- $url"
        if curl --fail --location --silent --show-error --retry 3 --retry-delay 2 \
            --proto '=https' --proto-redir '=https' \
            -o "$tmp" "$url"; then
            local sz
            sz="$(wc -c < "$tmp")"
            if [ "$sz" -lt "$min_bytes" ]; then
                echo "    WARNING: $local_name 体积偏小 (${sz} < ${min_bytes})，尝试下一个源" >&2
                rm -f "$tmp"
                continue
            fi
            if head -c 512 "$tmp" | grep -qiE '<!doctype|<html|<head|<body'; then
                echo "    WARNING: $local_name 返回 HTML 内容，尝试下一个源" >&2
                rm -f "$tmp"
                continue
            fi
            if ! grep -qaE "$required_re" "$tmp"; then
                echo "    WARNING: $local_name 特征校验未通过 ($required_re)，尝试下一个源" >&2
                rm -f "$tmp"
                continue
            fi
            mv -f "$tmp" "$dst"
            chmod 0644 "$dst"
            echo "    [OK] $local_name 就绪 (${sz} bytes)"
            ok=1
            break
        fi
        rm -f "$tmp"
    done

    if [ "$ok" != "1" ]; then
        echo "ERROR: 下载或校验 $local_name (${remote_name}) 全部源均失败！" >&2
        exit 1
    fi
}

# 与 vernesong/OpenClash openclash_geo.sh 校验特征保持一致，全部拉取完整版（非 -lite）
download_and_verify_geo "country.mmdb"      "Country.mmdb" 'MaxMind\.com'                                                           2000000
download_and_verify_geo "geoip.dat"         "GeoIP.dat"    'CLOUDFLARE|CLOUDFRONT|FACEBOOK|TELEGRAM|TWITTER|NETFLIX|GOOGLE|PRIVATE' 2000000
download_and_verify_geo "geosite.dat"       "GeoSite.dat"  'CATEGORY-'                                                              1000000
download_and_verify_geo "GeoLite2-ASN.mmdb" "ASN.mmdb"     'MaxMind\.com'                                                           2000000

GEO_BUILD_TS="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
COUNTRY_SHA256="$(sha256sum "$OC_OVERLAY_DIR/Country.mmdb" | awk '{print $1}')"
GEOIP_SHA256="$(sha256sum "$OC_OVERLAY_DIR/GeoIP.dat" | awk '{print $1}')"
GEOSITE_SHA256="$(sha256sum "$OC_OVERLAY_DIR/GeoSite.dat" | awk '{print $1}')"
ASN_SHA256="$(sha256sum "$OC_OVERLAY_DIR/ASN.mmdb" | awk '{print $1}')"

cat > "$OC_OVERLAY_DIR/.u60-custom-geo.stamp" <<EOF
geo_build_utc=${GEO_BUILD_TS}
Country.mmdb=${COUNTRY_SHA256}
GeoIP.dat=${GEOIP_SHA256}
GeoSite.dat=${GEOSITE_SHA256}
ASN.mmdb=${ASN_SHA256}
EOF
chmod 0644 "$OC_OVERLAY_DIR/.u60-custom-geo.stamp"

cat > "$META_FILE" <<EOF
CORE_REF=${CORE_REF}
CORE_VERSION=${CORE_VERSION}
CORE_SHA256=${CORE_SHA256}
CORE_TAR_SHA256=${EXPECTED_TAR_SHA256}
GEO_BUILD_UTC=${GEO_BUILD_TS}
COUNTRY_SHA256=${COUNTRY_SHA256}
GEOIP_SHA256=${GEOIP_SHA256}
GEOSITE_SHA256=${GEOSITE_SHA256}
ASN_SHA256=${ASN_SHA256}
EOF

echo "==> [Custom] 全部定制注入与预置资源准备完成！"
