> [!IMPORTANT]
> ### 🚀 本分支专属定制说明（基于 [`Jack-bin183/openwrt-Mu5250`](https://github.com/Jack-bin183/openwrt-Mu5250) 自动同步构建）
>
> 本仓库为个人定制维护分支，采用 **「零冲突外挂定制层（`custom/`）+ GitHub Actions 每周自动同步与云编译」** 架构：在不直接修改上游源码文件的前提下，于云端编译阶段自动注入以下差异化优化并执行全量断言校验，编译完成后自动发布至 **[Releases](https://github.com/fysfqyl/openwrt-Mu5250/releases)**。

#### ✨ 核心差异化定制一览

| 定制维度 | 源仓库默认行为 | 本分支定制优化 |
| :--- | :--- | :--- |
| **自动同步与云编译** | 仅提供源码，需本地手动编译 | **每周一 04:00 (北京时间)** 自动同步上游最新代码并触发 GitHub Actions 云编译与 Release 发布（无论上游有无提交均重编以更新内核与规则库）；支持手动 `Run workflow`（同步+编译 / 仅同步 / 仅编译） |
| **TCP 缓冲区调优**<br>（兼顾 OpenClash 单线程满速与防 Issue #20 断流） | `u60-perf-tune.sh` 开机覆写为：<br>接收 `16 MB` / 发送 `4 MB`<br>`tcp_limit_output_bytes = 256 KB`<br>`tcp_notsent_lowat = 64 KB` | 同步对齐 `99-u60-perf.conf` 与 `u60-perf-tune.sh`：<br>• **接收保持 `16 MB` 满速**（`tcp_rmem = 4096 131072 16777216`）<br>• **发送放宽至 `8 MB`**（`tcp_wmem = 4096 131072 8388608`）<br>• **TSQ 单流上限 `512 KB`**（`tcp_limit_output_bytes = 524288`）<br>• **未发送水位 `128 KB`**（`tcp_notsent_lowat = 131072`）<br>保留 `BBR + fq` 拥塞控制，兼顾高延迟代理单线程吞吐并防止 5G 上行积压断流 |
| **纯净官方 OpenClash**<br>（解决私有 DNS 机场节点解析异常） | 内置 `openclash_custom_overwrite.sh`（强制覆写 DNS 为阿里/腾讯）、`openclash_custom_firewall_rules.sh`、自定义 UCI 预设，且开机强制还原；`u60-ipacm` 首次开机修改 `china_ip_route` | **100% 还原原汁原味官方 OpenClash（`vernesong/OpenClash` `dev` 开发分支）**：<br>• 彻底移除源仓库 DNS 覆写脚本与自定义防火墙脚本，解除开机强制覆写<br>• 还原官方默认 `/etc/config/openclash`（仅注入 `core_version='linux-arm64'`、`release_branch='dev'` 与 4 个 Geo 订阅源）<br>• 禁用 `u60-ipacm` 开机静默改写 OpenClash UCI<br>• **升级智能清理**：从源仓库旧固件保留配置升级时，自动识别并还原残留的源仓库 DNS/防火墙脚本为官方空白模板（不影响用户自行手写的脚本） |
| **OpenClash 开箱即用**<br>（`dev` 分支配套 Meta 内核 + 全量 Geo 数据库） | 固定拉取旧版 `mihomo v1.19.34`；未预置 Geo 数据库；UCI 默认源含精简版 `Country.mmdb` | • **OpenClash `dev` 分支配套 Meta 内核**：每次编译自动拉取 [`vernesong/OpenClash` (`core` 分支 `dev/meta`)](https://github.com/vernesong/OpenClash/tree/core/dev/meta) 的 `clash-linux-arm64.tar.gz`（附官方 `checksums.txt` SHA256 校验），解压内置并软链至 `/etc/openclash/core/clash_meta`<br>• **4 大全量 Geo 数据库预置**（来自 [`MetaCubeX/meta-rules-dat`](https://github.com/MetaCubeX/meta-rules-dat)，非 `-lite` 精简版）：编译期直接内置 `/etc/openclash/{Country.mmdb, GeoIP.dat, GeoSite.dat, ASN.mmdb}`<br>• **设备端订阅源**：UCI 4 项 `*_custom_url` 统一指向 `testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/{country.mmdb, geoip.dat, geosite.dat, GeoLite2-ASN.mmdb}`<br>• **升级自动滚更 Geo**：每次刷入新版固件首次开机自动同步最新内置 Geo 文件（同版本重启不覆写手动更新） |

> [!NOTE]
> **使用提示**
> 1. **直接刷入云编译产物**：前往本仓库 [Releases](https://github.com/fysfqyl/openwrt-Mu5250/releases) 下载最新 `u60pro-openwrt-25.12.6-universal.tar.gz` 与 `u60-install.sh`，按下方原文档「五、刷入设备」通过局域网 HTTP 或离线 `--file` 方式刷入即可。
> 2. **IPAv5.5 硬件加速与 IPv6 代理共存说明**：因本分支已移除源仓库自定义防火墙脚本以保持官方原版 OpenClash，若在设备上同时开启「IPAv5.5 硬件加速」与「OpenClash IPv6 代理」，高通 `ipacm` 可能会将部分 IPv6 流量直接硬件转发而绕过 OpenClash；如遇 IPv6 代理未命中，在后台关闭其中一项即可。
> 3. **定制源码位置**：所有定制逻辑与终验脚本位于 [`custom/apply-custom.sh`](./custom/apply-custom.sh)、[`custom/patch-sources.py`](./custom/patch-sources.py)、[`custom/verify-bundle.py`](./custom/verify-bundle.py) 与 [`.github/workflows/weekly-sync-and-build.yml`](./.github/workflows/weekly-sync-and-build.yml)。

---
