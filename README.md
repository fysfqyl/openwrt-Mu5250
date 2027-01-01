<!-- U60-CUSTOM-README:START -->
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
<!-- U60-CUSTOM-README:END -->

# ZTE U60 Pro (`MU5250`) OpenWrt 25.12.6 移植源码工程

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)

面向中兴 **U60 Pro (`MU5250`，骁龙 X75 + WCN7851)** 的单用户态无损接管 **OpenWrt `25.12.6`** 完整开源构建工程。本仓库**仅提供源代码与构建脚本，不分发预编译二进制固件**，用户可在 Linux 环境下自行完整编译打包。

---

## 一、界面预览

### 1. 网页管理后台与可视化小屏主题工作台

![网页端状态总览](./docs/assets/web-overview.jpg)

![机身屏幕管理与小屏主题工作台](./docs/assets/web-theme-studio.jpg)

### 2. 原生 60 FPS 触控小屏 (`320 × 480` 纯 C + FreeType 矢量渲染)

| 锁屏封面与通知 | 主屏仪表盘 | 5G 射频与 8 日流量 | Wi-Fi 7 与扫码一碰连 |
| :---: | :---: | :---: | :---: |
| <img src="./docs/assets/screen-cover.png" width="180" alt="锁屏封面" /> | <img src="./docs/assets/screen-home.png" width="180" alt="主屏仪表盘" /> | <img src="./docs/assets/screen-network.png" width="180" alt="网络详情" /> | <img src="./docs/assets/screen-wifi.png" width="180" alt="Wi-Fi 7" /> |
| **下拉控制与通知中心** | **网络制式 / 搜网 / APN** | **5G NR / 4G 频段锁定** | **电池健康与旁路直供** |
| <img src="./docs/assets/screen-shade.png" width="180" alt="下拉控制中心" /> | <img src="./docs/assets/screen-netmode.png" width="180" alt="网络制式与APN" /> | <img src="./docs/assets/screen-bandlock.png" width="180" alt="频段锁定" /> | <img src="./docs/assets/screen-battery.png" width="180" alt="电池与供电管理" /> |

---

## 二、核心特性与架构亮点

1. **零刷写分区、双系统随时无损切换（Single-Userspace Takeover）**
   - 不改动 `boot` / `modem` / `rootfs` 等任何只读闪存分区，保留原厂 `Linux 5.15-perf` 签名内核与底层硬件初始化，在 `S98postboot` 阶段通过挂载命名空间隔离与 `PR_SET_CHILD_SUBREAPER` 补丁版 `procd` 完整接管用户态。
   - 内置 **90 秒启动健康看门狗**（自动校验网桥、`SSH :22` 与 `Web :80`）、**首次 `once` 安全试运行自动转常驻**、**Reset 复位孔强制回原厂**，以及**机身小屏电源菜单双向一键切换原厂系统 / OpenWrt**。
2. **满血高通 SDX75 5G-A 数据面、IPAv5.5 + WDI3 硬件转发加速与射频工具链**
   - 基于 `libqmi-glib` + `libqrtr-glib` 的常驻 IPv4/IPv6 双栈拨号守护进程（`src/u60-qmi-wwan.c`），完整保留硬件 `QMAPv5` 上下行校验与聚合卸载。
   - **原生对接高通 `IPAv5.5` + `WCN7851 WDI3`（`0x6d`）硬件级数据面卸载与 OpenClash 透明分流共存**（`rootfs-overlay/etc/init.d/u60-ipacm`、`rootfs-overlay/usr/sbin/u60-ipa-accel`、`src/u60-ipacm-shim.c`）：国内直连 IPv4 NAT 与 IPv6 `/64` 流量（含 `oc-cn-domain.mrs` Real-IP 解析与 `@china_ip_route` / `@china_ip6_route` 分流）直接由 IPAv5.5 协处理器与 Wi-Fi 7 硬件环形队列零拷贝直通转发，海外代理流量自动经 `nftables` `raw notrack` 隔离与 `TPROXY` 分流至 Mihomo，互不抢占，并支持网页端免重启热切换硬件加速 / 纯软件转发与硬件直通流量实时汇总。
   - 支持 **5G/4G 制式切换、周边运营商搜网手动锁定与失败自动回滚、会话级自定义 APN（不覆写基带 IMS/SOS 专用 Profile）与单双栈承载控制**（`src/u60-nas-ctl.c`、`src/u60-qmi-wwan.c`）。
   - 基于 `libdiag` 内存回调流的**零磁盘写入实时 4G/5G 邻区监测**、**NR/LTE 实时 RRC/NAS 信令采集与 ASN.1 解码时序分析**、物理小区锁定（`PCI + ARFCN`）、载波聚合明细及 `5QI / Session-AMBR` 签约速率读取（`src/u60-qmi-diag.c`、`rootfs-overlay/usr/libexec/u60-signaling-decode.py`）。
   - **内置外插实体 eUICC (eSIM) 写卡管理**：通过 `AF_QIPCRTR` UIM 逻辑通道直连外插卡槽 `Slot 1`（`src/u60-lpac-qmi-qrtr.c` + `src/u60-lpac-http-openssl.c`），开箱即用支持 Profile 列表、下载安装、启用/停用/删除、备注修改、通知同步、四套 SM-DP+ 根证书链校验（GSMA / 中国泰尔·移动·联通 / Entrust / 系统公共 CA）、EID 厂商与卡片内置 CI 公钥识别，以及浏览器本地离线二维码图片解析（`jsQR`）。
3. **WCN7851 Wi-Fi 7 三频管理与无线中继（WISP）**
   - 内存态无损解除原厂 `6 GHz (320 MHz EHT)` 频段限制，支持 `2.4G / 5G / 6G` 双 MAC 并发组合、功率/国家码调节、NFC 一碰连、二维码扫码连接及无客户端自动休眠省电（`rootfs-overlay/usr/sbin/u60-wifi-mgr`）。
   - 支持不断网扫描连接上级 Wi-Fi 热点并发射本地热点（WISP 省流量模式）。
4. **5G VoNR / VoLTE 16 kHz 高清宽频语音、自动语音信箱与 G.722 SIP 分机**
   - 对接高通 AudioReach `agm_server` / `csd_server` 硬件音频链路，全链路升级 `16 kHz` 宽频 PCM 语音总线，内置 HTTPS/WebSocket 浏览器 `16 kHz` 网页电话、标准局域网 SIP 分机服务（支持 `ITU-T G.722` 16 kHz 高清宽频与 `G.711` 自适应回退）、未接来电提醒与 `16 kHz` 自动语音留言录制（`src/u60-voiced.c`），同时支持中英文长短信收发与多通道消息转发（企业微信 / Telegram / SMTP 邮件 / Webhook / Bark）。
5. **纯原生 C + FreeType 2.13 触控小屏 UI（仅占 ~`1.6 MiB` 内存）**
   - 彻底抛弃高内存占用的网页渲染方案，使用纯 C 2D 矢量抗锯齿渲染引擎直驱 DRM 双缓冲帧存（`native-screen/`），支持锁屏封面、PIN 锁、双击唤醒（DT2W）、浅睡/深睡零雪花屏唤醒及网页端可视化主题制作工坊。
6. **电源、旁路直供与反向快充管理**
   - 支持电池充电保护（旁路直供停充）、OTG 供电 + USB 有线网络并发、18W 纯充电宝快充输出模式，以及 macOS / Windows / iOS / Android 免驱 USB 网卡自适应。
7. **可选外部内核模块管理、BBR 拥塞控制与本机 SDK 导出（`服务 → 内核模块管理`）**
   - 提供跨 `B27 / B28 / B31`（`Linux 5.15-perf`）全版本自适应的外部 `.ko` 模块验证加载与持久化控制工具（`rootfs-overlay/usr/sbin/u60-kmod-ctl`、`rootfs-overlay/www/luci-static/resources/view/u60/kmods.js`），完整保留原厂 30+ 个闭源硬件驱动并内置活动引导槽备份与全分区回读 SHA-256 校验还原机制。
   - 预置 `tcp_bbr`（`BBR + fq` 拥塞控制）、`nft_fib_inet`、`macvlan`、`r8152`（Type-C USB 2.5GbE 有线网卡）、`usbserial / usb_wwan / option` 等常用扩展模块，支持网页端拖拽上传自定义 `.ko`（安装前自动执行 AArch64 ELF64、Android GKI `struct module` 布局及 17,000+ 内核导出符号 CRC 强校验）与一键导出本机专属模块编译 SDK。

---

## 三、仓库目录结构

| 目录 / 文件 | 说明 |
| :--- | :--- |
| `boot-takeover/` | 原厂 `/etc/rc.common` 早期分流钩子、启动判定、90 秒看门狗拉起脚本、双系统切换工具 `u60-bootctl` 及一键安装模板 `u60-install.sh.in` |
| `src/` | 核心 C 守护进程源码：`u60-ipa-ctl.c`、`u60-ipacm-shim.c`、`u60-qmi-wwan.c`、`u60-nas-ctl.c`、`u60-qmi-diag.c`、`u60-voiced.c`、`u60-sim.c`、`u60-smtp-send.c`、`u60-lpac-qmi-qrtr.c`、`u60-lpac-http-openssl.c`、`u60-nsmount.c` |
| `native-screen/` | `320 × 480` 原生 60 FPS 触控屏 UI（`u60-screen-ui`）、开机画面（`u60-bootsplash`）及原厂小屏切回按钮注入库（`stock_hook.c`）源码 |
| `patches/` | OpenWrt `procd` 子进程收养补丁及 `lpac` / `libqmi` eUICC 补丁与 SGP.22 根证书组 |
| `configs/` | OpenWrt `25.12` (`armsr/armv8` `aarch64_generic` musl) 构建配置文件 |
| `rootfs-overlay/` | LuCI 扩展视图（`luci-app-u60`）、移动端 WebApp（`/www/u60/`）、`u60-modemd` / `u60-ctl` / `u60-wifi-mgr` / `u60-bark` 等系统服务脚本 |
| `scripts/` | 全自动源码构建脚本 `build-from-source.sh` 与通用安装包打包器 `package-installer.py` |
| `LICENSE` | GNU General Public License v3.0 开源许可证全文 |

---

## 四、从源码完整编译指南

推荐使用 **Ubuntu 22.04 / 24.04 LTS**（`x86_64` 或 `arm64`，预留至少 `35 GB` 磁盘空间）。

### 1. 安装基础编译依赖

```bash
sudo apt update
sudo apt install -y build-essential clang flex bison g++ gawk gcc-multilib g++-multilib \
  gettext git libncurses5-dev libssl-dev python3 python3-setuptools python3-pyelftools \
  rsync swig unzip zlib1g-dev file wget curl xz-utils pkg-config
```

### 2. 克隆本仓库并执行一键全量构建

```bash
git clone https://github.com/Jack-bin183/openwrt-Mu5250.git
cd openwrt-Mu5250

# 全自动拉取 OpenWrt 25.12 源码、打补丁、编译基础 Rootfs + FreeType + 全部自定义 C 组件并打包
./scripts/build-from-source.sh
```

> **增量重编提示**：完成首次全量编译后，若仅修改了本仓库 `src/`、`native-screen/` 或 `rootfs-overlay/` 中的代码，可执行快速增量重编（仅需数秒）：
> ```bash
> ./scripts/build-from-source.sh --bins-only
> ```

编译完成后，会在 `dist/` 目录下生成可直接安装的产物：
- `dist/u60pro-openwrt-25.12.6-universal.tar.gz`：通用脱敏系统与引导归档包
- `dist/u60pro-openwrt-25.12.6-universal.tar.gz.sha256`：SHA256 校验文件
- `dist/u60-install.sh`：WebSSH 一键安装 / 保留配置升级 / 无损卸载脚本

---

## 五、刷入设备与日常维护说明

### 1. 前提条件
- **适用机型**：国行中兴 U60 Pro（`MU5250`），原厂固件 `CN_ZTE_MU5250V1.0.0B27 / B28 / B31` 等 `Linux 5.15-perf` 同代底包均可直接安装。
- **准备条件**：目标设备已开启 **WebSSH（`root` 权限）**，且 `/data` 分区可用空间 `>= 280 MB`。

### 2. 局域网直连一键安装（推荐）
1. 将电脑通过 **USB 数据线** 或 **原厂 Wi-Fi** 连接至目标 U60 Pro（假设电脑获取到的局域网 IP 为 `192.168.0.x`）。
2. 在电脑编译产物的 `dist/` 目录启动临时 HTTP 服务：
   ```bash
   cd dist && python3 -m http.server 8000
   ```
3. 在 U60 Pro 的 **WebSSH** 中执行：
   ```bash
   U="http://192.168.0.x:8000" && wget -qO- "$U/u60-install.sh" | sh -s -- --base-url "$U"
   ```
   *(也可将 `dist/` 下的两个文件传入设备 `/data/` 目录后执行离线安装：`sh /data/u60-install.sh --file /data/u60pro-openwrt-25.12.6-universal.tar.gz`)*

### 3. 安装后默认入口
- **Wi-Fi 名称与密码**：自动继承该台 U60 Pro 原厂的 Wi-Fi 名称与密码
- **Web 管理后台 (LuCI)**：`http://192.168.0.1`
- **移动端触控控制台**：`http://192.168.0.1/u60/`
- **5G VoNR / VoLTE 网页电话**：`https://192.168.0.1/cgi-bin/luci/admin/modem/voice`
- **SSH 登录**：`ssh root@192.168.0.1`（密码为安装时设置的密码，未输入则默认为 `admin`）

### 4. 双系统切换与无损卸载还原
- **切换回中兴原厂系统**：长按小屏电源键点击 **【切回原厂系统】**，或终端执行 `u60-bootctl stock && reboot`
- **从原厂切回 OpenWrt**：在原厂系统长按电源键点击小屏底部的 **【重启至 OpenWrt】**，或原厂 WebSSH 执行 `/data/openwrt-custom/bin/u60-bootctl persistent && reboot`
- **彻底卸载并还原出厂引导与基带参数**：
  ```bash
  sh u60-install.sh --uninstall
  ```

### 5. 常见问题：辅载波（SCC）显示「未激活」、测上传时不激活是否正常？
正常，这是基站调度行为，与原厂固件一致：
- 辅载波由基站通过 RRC 预先「配置」，再按**下行**数据量用 MAC-CE 动态「激活 / 去激活」。空闲或纯上传时没有下行需求，基带会把 SCC 置为未激活，此时不跟踪该载波信号、只回报占位值 `-140 dBm`，界面统一显示为「未激活」。
- 运营商下发的 SCC 通常只配置下行（`ul=0`），**上行只走主载波（PCC）**，即使激活 SCC 也不会提升上传速率。
- 真机实测：下行测速开始约 1 秒内 SCC0 即被激活（`n41 · 60 MHz`，`RSRP` 恢复真实值，下行 `350–790 Mbps`），测速结束约 2 秒后自动去激活；纯上传测速全程保持未激活，上行 `50–98 Mbps` 不受影响。

### 6. 常见问题：为什么 Wi-Fi 7 走 IPAv5.5 硬件加速，而 USB 有线共享默认走内核软件转发？
这是针对高通 SDX75 底层 `f_gsi` 硬件驱动协议边界与跨平台吞吐/兼容性做出的工程取舍：
- **Wi-Fi 7（`wlan0` / `wlan2`）已默认启用 `WCN7851 WDI3 (0x6d) <-> IPAv5.5` 硬件加速**：无线客户端的国内直连双栈流量在完成前 5 个包连接跟踪握手后，直接由 Wi-Fi 7 硬件环形队列与 IPAv5.5 协处理器零拷贝转发。
- **高通 SDX75 原厂内核没有硬件 `gsi.ncm`**：原厂 `5.15.194-perf` 内核的 `CONFIG_USB_F_GSI=y` 硬件 GSI 管道仅支持 `gsi.rndis`（`rndisipam`）与 `gsi.ecm`（`ecmipam`）（以及直通基带的 `gsi.mbim` / `gsi.rmnet`），**不支持 `CDC-NCM`**。
- **跨平台单配置免驱与速率权衡**：
  - **当前默认软件 `CDC-NCM`（`functions/ncm.0` -> `usb0` -> `br-lan`）**：唯一能在 **macOS / iOS / iPadOS / Windows 11 / Android 12+ / Linux** 全平台单配置原生免驱的协议，支持 `16 KB` NTB 多包帧聚合与 `qmult=32`，依靠 SDX75 四核 Cortex-A55 软转发实测同样可稳定跑满 **1.2+ Gbps**。
  - **硬件 `gsi.ecm`（macOS / iOS / Linux 可用）**：虽走 IPA 硬件加速（零 CPU 占用），但 CDC-ECM 协议不支持帧聚合（每个以太网帧占用一次 USB 传输事务），极速通常受限于 **300–500 Mbps**，反而不如软件 `CDC-NCM` 快，且 Windows 无内置驱动。
  - **硬件 `gsi.rndis`（Windows 可用）**：兼具帧聚合与 IPA 硬件直通（Windows 下可达千兆以上且零 CPU 占用），但 **macOS / iOS / iPadOS 原生完全不支持 RNDIS**。

---

## 六、开源协议与免责声明

本项目基于 **[GNU General Public License v3.0 (GPL-3.0-or-later)](./LICENSE)** 协议开源（仓库内引用的第三方开源组件如 LuCI 模板、`qrcodegen`、`jsQR`（[Apache-2.0](./LICENSES/jsQR-1.4.0.txt)）与 `pycrate`（[LGPL-2.1+](./rootfs-overlay/usr/share/licenses/u60-signaling/pycrate.txt)）保留其各自兼容的开源许可声明）。本项目仅供无线通信与嵌入式 Linux 技术学习研究使用；请严格遵守所在地法律法规使用无线电与通信设备，使用者需自行承担编译、修改与运行本项目所产生的一切风险。
