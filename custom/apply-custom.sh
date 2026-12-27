#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# ==============================================================================
# U60 Pro (MU5250) 零冲突编译期定制入口脚本
# 1. 注入全部源码定制（TCP 缓冲区、纯净官方 OpenClash、智能清理与 Geo 同步）
# 2. 拉取 MetaCubeX/mihomo 最新正式版 linux-arm64 内核至 bin/mihomo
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

echo "==> [Custom 2/3] 拉取官方 MetaCubeX/mihomo (linux-arm64) 正式版内核..."
AUTH_ARGS=()
if [ -n "${GITHUB_TOKEN:-}" ]; then
    AUTH_ARGS=(-H "Authorization: Bearer ${GITHUB_TOKEN}")
fi

if [ -n "${MIHOMO_VERSION:-}" ]; then
    MIHOMO_TAG="${MIHOMO_VERSION}"
    MIHOMO_URL="https://github.com/MetaCubeX/mihomo/releases/download/${MIHOMO_TAG}/mihomo-linux-arm64-${MIHOMO_TAG}.gz"
else
    MIHOMO_API_JSON="$(curl --fail --location --silent --show-error --retry 3 \
        -H "Accept: application/vnd.github+json" \
        "${AUTH_ARGS[@]}" \
        "https://api.github.com/repos/MetaCubeX/mihomo/releases/latest")"
    read -r MIHOMO_TAG MIHOMO_URL < <(python3 -c '
import json, sys
data = json.load(sys.stdin)
tag = data.get("tag_name", "").strip()
if not tag:
    sys.exit("ERROR: 无法解析 MetaCubeX/mihomo 最新正式版 tag_name")
target_name = f"mihomo-linux-arm64-{tag}.gz"
url = ""
for a in data.get("assets", []):
    if a.get("name") == target_name:
        url = a.get("browser_download_url", "")
        break
if not url:
    url = f"https://github.com/MetaCubeX/mihomo/releases/download/{tag}/{target_name}"
print(tag, url)
' <<< "$MIHOMO_API_JSON")
fi

echo "    Mihomo 版本: $MIHOMO_TAG"
echo "    下载地址:   $MIHOMO_URL"
MIHOMO_TMP_GZ="$(mktemp "$OUT_BUILD_DIR/mihomo.XXXXXX.gz")"
trap 'rm -f "$MIHOMO_TMP_GZ"' EXIT

curl --fail --location --silent --show-error --retry 3 --retry-delay 2 \
    --proto '=https' --proto-redir '=https' \
    -o "$MIHOMO_TMP_GZ" "$MIHOMO_URL"

gzip -dc "$MIHOMO_TMP_GZ" > "$OUT_BIN_DIR/mihomo.part"
mv -f "$OUT_BIN_DIR/mihomo.part" "$OUT_BIN_DIR/mihomo"
chmod 0755 "$OUT_BIN_DIR/mihomo"
rm -f "$MIHOMO_TMP_GZ"

# 校验 Mihomo 二进制合法性（AArch64 ELF 且体积 > 5 MB）
MIHOMO_SIZE="$(wc -c < "$OUT_BIN_DIR/mihomo")"
if [ "$MIHOMO_SIZE" -lt 5000000 ]; then
    echo "ERROR: bin/mihomo 体积异常 (${MIHOMO_SIZE} bytes)" >&2
    exit 1
fi
if command -v file >/dev/null 2>&1; then
    MIHOMO_FILE_INFO="$(file -b "$OUT_BIN_DIR/mihomo")"
    echo "    内核校验:   $MIHOMO_FILE_INFO (${MIHOMO_SIZE} bytes)"
    if ! printf '%s' "$MIHOMO_FILE_INFO" | grep -qiE 'ARM aarch64|aarch64'; then
        echo "ERROR: bin/mihomo 不是 ARM64 ELF 二进制: $MIHOMO_FILE_INFO" >&2
        exit 1
    fi
fi
MIHOMO_SHA256="$(sha256sum "$OUT_BIN_DIR/mihomo" | awk '{print $1}')"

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
MIHOMO_TAG=${MIHOMO_TAG}
MIHOMO_SHA256=${MIHOMO_SHA256}
GEO_BUILD_UTC=${GEO_BUILD_TS}
COUNTRY_SHA256=${COUNTRY_SHA256}
GEOIP_SHA256=${GEOIP_SHA256}
GEOSITE_SHA256=${GEOSITE_SHA256}
ASN_SHA256=${ASN_SHA256}
EOF

echo "==> [Custom] 全部定制注入与预置资源准备完成！"
