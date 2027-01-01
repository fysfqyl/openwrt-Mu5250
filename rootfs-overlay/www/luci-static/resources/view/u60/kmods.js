'use strict';
'require view';
'require dom';
'require fs';
'require ui';
'require rpc';

var MODULE_DESC_ZH = {
	'tcp_bbr': 'TCP BBR 拥塞控制算法模块',
	'nft_fib_inet': 'nftables inet 表 FIB 路由反向路径匹配模块',
	'macvlan': 'MACVLAN 虚拟网络接口驱动',
	'r8152': 'Realtek RTL8152 / RTL8153 / RTL8156 USB 以太网卡驱动',
	'r8152_rtl': 'Realtek RTL8152 / RTL8153 / RTL8156 USB 以太网卡驱动（原厂签名模块）',
	'usbserial': 'USB 转串口核心框架驱动',
	'usb_wwan': 'USB 蜂窝通信模组串口传输层驱动',
	'option': 'USB 蜂窝调制解调器与调试串口驱动',
	'wlan': 'Qualcomm WCN7851 Wi-Fi 7 (802.11be) 无线网卡主驱动',
	'cnss2': 'Qualcomm CNSS2 PCIe 无线总线与固件加载驱动',
	'cnss_nl': 'Qualcomm CNSS Netlink 用户态通信接口模块',
	'cnss_prealloc': 'Qualcomm WCN7851 DMA 连续内存预分配池模块',
	'cnss_utils': 'Qualcomm CNSS 无线公共辅助工具模块',
	'cnss_plat_ipc_qmi_svc': 'Qualcomm CNSS 平台 IPC QMI 固件服务模块',
	'wlan_firmware_service': 'Qualcomm 无线射频校准 BDF 与固件分发服务模块',
	'btpower': 'Qualcomm WCN7851 蓝牙与 RPMh 休眠电源轨管理驱动',
	'ipam': 'Qualcomm SDX75 IPAv5.5 硬件包加速转发核心驱动',
	'gsim': 'Qualcomm GSI 通用软件接口 DMA 环形队列驱动',
	'ipa_clientsm': 'Qualcomm IPA 客户端硬件管道状态机驱动',
	'ipanetm': 'Qualcomm IPA 网络设备接口管理模块',
	'ecmipam': 'Qualcomm IPA USB ECM / NCM 硬件卸载通道模块',
	'rndisipam': 'Qualcomm IPA USB RNDIS 硬件卸载通道模块',
	'rmnet_core': 'Qualcomm QMAPv5 多路复用蜂窝数据网卡 (rmnet_data) 驱动',
	'rmnet_eth': 'Qualcomm RMNET 以太网帧桥接扩展模块',
	'rmnet_sch': 'Qualcomm RMNET 流量队列调度扩展模块',
	'spf_core_dlkm': 'Qualcomm AudioReach SPF 语音处理框架核心驱动',
	'q6_dlkm': 'Qualcomm Hexagon Q6 ADSP 音频处理器通信驱动',
	'q6_notifier_dlkm': 'Qualcomm Q6 ADSP 子系统状态通知模块',
	'q6_pdr_dlkm': 'Qualcomm Q6 进程域故障恢复 (PDR) 模块',
	'gpr_dlkm': 'Qualcomm 通用包路由 (GPR) ADSP 语音协议驱动',
	'audio_pkt_dlkm': 'Qualcomm 音频数据包字符设备通道驱动',
	'audio_prm_dlkm': 'Qualcomm 音频平台资源与时钟管理模块',
	'audpkt_ion_dlkm': 'Qualcomm 音频 DMA-BUF / ION 共享内存缓冲模块',
	'machine_dlkm': 'Qualcomm SDX75 板级 ASoC 音频声卡驱动',
	'platform_dlkm': 'Qualcomm 平台音频路由映射模块',
	'adsp_loader_dlkm': 'Qualcomm ADSP 固件镜像加载控制模块',
	'snd_event_dlkm': 'Qualcomm 音频子系统事件同步模块',
	'stub_dlkm': 'Qualcomm 音频占位桩驱动模块',
	'sitronix_ts': 'Sitronix I2C 电容触控屏驱动',
	'smcinvoke_dlkm': 'Qualcomm TrustZone 安全监控调用 (SMC Invoke) 驱动',
	'smem_mailbox': 'Qualcomm AP 与基带处理器共享内存邮箱中断驱动',
	'qce50_dlkm': 'Qualcomm Crypto Engine v5.0 硬件加密引擎驱动',
	'qcedev_mod_dlkm': 'Qualcomm 硬件加密字符设备接口驱动',
	'qrng_dlkm': 'Qualcomm 硬件真随机数发生器 (QRNG) 驱动',
	'qca_phy': 'Qualcomm 以太网 PHY 物理层驱动',
	'nat46': 'IPv4 / IPv6 无状态报文转换 (CLAT / XLAT) 模块'
};

var CSS_TEXT = [
	'.ukm-wrap { display:flex; flex-direction:column; gap:16px; color:var(--text-color-high, #1e293b); }',
	'.ukm-card { padding:20px 22px; border-radius:14px; border:1px solid rgba(148,163,184,0.24); background:var(--surface-raised, var(--background-color-high, rgba(15,23,42,0.02))); box-shadow:0 4px 14px rgba(15,23,42,0.04); }',
	'.ukm-hero { border-width:1.5px; }',
	'.ukm-row-between { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }',
	'.ukm-title { font-size:18px; font-weight:700; line-height:1.35; margin:0; }',
	'.ukm-sec-title { font-size:15.5px; font-weight:700; line-height:1.35; margin:0; }',
	'.ukm-badge { display:inline-flex; align-items:center; gap:6px; padding:3px 11px; border-radius:999px; font-size:12px; font-weight:600; line-height:1.4; white-space:nowrap; }',
	'.ukm-b-green { background:rgba(16,185,129,0.14); color:#059669; border:1px solid rgba(16,185,129,0.32); }',
	'.ukm-b-amber { background:rgba(245,158,11,0.15); color:#d97706; border:1px solid rgba(245,158,11,0.35); }',
	'.ukm-b-blue  { background:rgba(59,130,246,0.14); color:#2563eb; border:1px solid rgba(59,130,246,0.32); }',
	'.ukm-b-purp  { background:rgba(139,92,246,0.14); color:#7c3aed; border:1px solid rgba(139,92,246,0.32); }',
	'.ukm-b-gray  { background:rgba(148,163,184,0.16); color:#64748b; border:1px solid rgba(148,163,184,0.28); }',
	'.ukm-b-red   { background:rgba(239,68,68,0.14); color:#dc2626; border:1px solid rgba(239,68,68,0.32); }',
	'.ukm-grid-3 { display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px; margin-top:14px; }',
	'.ukm-stat { padding:12px 14px; border-radius:10px; background:rgba(148,163,184,0.07); border:1px solid rgba(148,163,184,0.16); }',
	'.ukm-stat-lbl { font-size:12px; opacity:0.7; margin-bottom:4px; }',
	'.ukm-stat-val { font-size:14px; font-weight:700; line-height:1.35; word-break:break-all; }',
	'.ukm-stat-sub { font-size:11.5px; opacity:0.68; margin-top:3px; line-height:1.4; word-break:break-all; }',
	'.ukm-tabs { display:flex; flex-wrap:wrap; gap:6px; padding:5px; border-radius:12px; background:rgba(148,163,184,0.12); }',
	'.ukm-tab { margin:0 !important; box-sizing:border-box; appearance:none; border:none; background:transparent; padding:8px 16px; border-radius:9px; font-family:inherit; font-size:13px; font-weight:600; line-height:1.3; cursor:pointer; color:inherit; opacity:0.78; transition:all .15s ease; }',
	'.ukm-tab:hover { opacity:1; }',
	'.ukm-tab.is-active { background:#2563eb; color:#fff !important; opacity:1; box-shadow:0 2px 8px rgba(37,99,235,0.24); }',
	'.ukm-btn { margin:0 !important; box-sizing:border-box; appearance:none; display:inline-flex; align-items:center; justify-content:center; gap:6px; height:34px; padding:0 14px; border-radius:8px; border:1px solid rgba(148,163,184,0.34); background:rgba(148,163,184,0.1); color:inherit; font-family:inherit; font-size:13px; font-weight:600; line-height:1.25; cursor:pointer; text-decoration:none; white-space:nowrap; transition:all .15s; }',
	'.ukm-btn:hover:not(:disabled) { border-color:#3b82f6; }',
	'.ukm-btn:disabled { opacity:0.45; cursor:not-allowed; }',
	'.ukm-btn-primary { background:#2563eb; border-color:#2563eb; color:#fff !important; }',
	'.ukm-btn-primary:hover:not(:disabled) { background:#1d4ed8; }',
	'.ukm-btn-success { background:#059669; border-color:#059669; color:#fff !important; }',
	'.ukm-btn-success:hover:not(:disabled) { background:#047857; }',
	'.ukm-btn-warn { background:#d97706; border-color:#d97706; color:#fff !important; }',
	'.ukm-btn-danger { background:rgba(239,68,68,0.11); border-color:rgba(239,68,68,0.36); color:#dc2626 !important; }',
	'.ukm-btn-danger:hover:not(:disabled) { background:#dc2626; color:#fff !important; }',
	'.ukm-table-wrap { overflow-x:auto; border-radius:10px; border:1px solid rgba(148,163,184,0.2); }',
	'.ukm-table { width:100%; border-collapse:collapse; font-size:13px; }',
	'.ukm-table th { text-align:left; padding:10px 12px; background:rgba(148,163,184,0.1); font-weight:600; font-size:12px; white-space:nowrap; border-bottom:1px solid rgba(148,163,184,0.2); }',
	'.ukm-table td { padding:10px 12px; border-bottom:1px solid rgba(148,163,184,0.13); vertical-align:middle; line-height:1.45; }',
	'.ukm-table tr:last-child td { border-bottom:none; }',
	'.ukm-mono { font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace; }',
	'.ukm-upload-box { border:1.5px dashed rgba(59,130,246,0.42); border-radius:12px; padding:16px 18px; background:rgba(59,130,246,0.04); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:16px; }',
	'.ukm-code { padding:14px 16px; border-radius:10px; background:#0f172a; color:#e2e8f0; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12.5px; line-height:1.65; overflow-x:auto; white-space:pre; margin:8px 0 14px; }',
	'.ukm-alert { padding:13px 16px; border-radius:11px; font-size:13px; line-height:1.65; }',
	'.ukm-alert-warn { background:rgba(245,158,11,0.10); border:1px solid rgba(245,158,11,0.36); }',
	'.ukm-alert-danger { background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.32); }',
	'.ukm-alert-info { background:rgba(59,130,246,0.08); border:1px solid rgba(59,130,246,0.28); }',
	'.ukm-input { margin:0 !important; box-sizing:border-box; height:34px; padding:0 11px; border-radius:8px; border:1px solid rgba(148,163,184,0.34); background:transparent; color:inherit; font-family:inherit; font-size:13px; min-width:230px; }'
].join('\n');

function fmtSize(b) {
	b = Number(b || 0);
	if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB';
	if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
	return b + ' B';
}

function toastMsg(msg, style) {
	try {
		var note = ui.addNotification(null, E('p', msg), style || 'info');
		if (!style || style === 'info') {
			window.setTimeout(function() {
				if (note && note.parentNode) note.parentNode.removeChild(note);
			}, 3200);
		}
		return note;
	} catch (e) {
		return null;
	}
}

function getSessionId() {
	if (typeof rpc !== 'undefined' && rpc.getSessionID) {
		var sid = rpc.getSessionID();
		if (sid) return sid;
	}
	return (window.L && L.env && L.env.sessionid) || '';
}

function describeModule(name, fallbackDesc) {
	var norm = String(name || '').replace(/-/g, '_');
	if (MODULE_DESC_ZH[norm]) return MODULE_DESC_ZH[norm];
	if (fallbackDesc) return fallbackDesc;
	if (norm.indexOf('_dlkm') > 0) return 'Qualcomm SDX75 音频与平台动态可加载驱动模块';
	return 'Linux 内核可加载扩展模块';
}

return view.extend({
	activePane: 'manage',
	lsmodFilter: 'all',
	lsmodQuery: '',

	callCtlJson: function(args) {
		return fs.exec('/usr/sbin/u60-kmod-ctl', args).then(function(res) {
			var txt = (res && res.stdout) || '';
			var j = null;
			try { j = JSON.parse(txt); } catch (e) {}
			if (!j) {
				var errTxt = ((res && res.stderr) || txt || ('退出码 ' + (res ? res.code : '?'))).trim();
				throw new Error(errTxt || '命令执行失败');
			}
			if (j.ok === false) {
				throw new Error(j.error || '操作未成功');
			}
			return j;
		});
	},

	load: function() {
		var kmodP = this.callCtlJson([ 'full-status' ]).catch(function(err) {
			return { ok: false, error: err && err.message ? err.message : String(err), lsmod: [], managed_modules: [] };
		});
		var ipaP = fs.exec('/usr/bin/u60-ctl', [ 'ipa-accel', 'status' ]).then(function(res) {
			try { return JSON.parse((res && res.stdout) || '{}'); } catch (e) { return {}; }
		}).catch(function() { return {}; });
		return Promise.all([ kmodP, ipaP ]).then(function(arr) {
			var d = arr[0] || {};
			d.ipa = arr[1] || {};
			return d;
		});
	},

	refreshAll: function() {
		var self = this;
		return self.load().then(function(data) {
			self.data = data;
			self.rerenderRoot();
		});
	},

	handleToggleUnlock: function(wantEnable) {
		var self = this;
		var d = self.data || {};
		var title = wantEnable ? '确认启用外部内核模块支持' : '确认恢复原厂引导分区镜像';
		var bodyNodes = wantEnable ? [
			E('p', { 'style': 'line-height:1.65;margin-bottom:10px;' }, [
				'系统将对当前活动引导槽位 ',
				E('b', {}, [ (d.active_slot || '_a') + ' (' + (d.boot_partition || '/dev/mmcblk0p42') + ')' ]),
				' 执行以下操作：'
			]),
			E('ol', { 'style': 'line-height:1.7;padding-left:20px;margin-bottom:12px;' }, [
				E('li', {}, '备份当前未修改的原厂 boot 分区镜像至持久化存储，并执行解压与 SHA-256 完整性校验；'),
				E('li', {}, '保持备用引导槽位 ' + (d.inactive_backup_slot || '_b') + ' 原厂状态不变，保留双槽回退能力；'),
				E('li', {}, '关闭内核模块强制验签参数 (sig_enforce = 0)，并将运行内核标识更新为 ' + (d.disk_vermagic_release || '5.15-perf') + '-patched（保持模块 vermagic 不变以兼容全部原厂驱动）；'),
				E('li', {}, '完成 AVB_LE v3 RSA-2048 重签名与写入，并刷新块缓存执行全分区物理闪存回读 SHA-256 校验（若校验异常将自动回滚原厂备份）。')
			]),
			E('p', { 'style': 'font-size:12.5px;opacity:0.8;margin:0;' }, '写入校验完成后，需重启设备以使新内核配置生效。')
		] : [
			E('p', { 'style': 'line-height:1.65;margin-bottom:10px;' }, [
				'系统将把已备份的原厂引导镜像写回当前活动槽位 ',
				E('b', {}, [ (d.active_slot || '_a') + ' (' + (d.boot_partition || '/dev/mmcblk0p42') + ')' ]),
				'，并对全分区执行物理闪存回读 SHA-256 校验',
				d.stock_full_sha256 ? E('span', {}, [ '（目标校验值：', E('code', { 'class': 'ukm-mono' }, [ d.stock_full_sha256.slice(0, 16) + '...' ]), '）' ]) : '',
				'。'
			]),
			E('p', { 'style': 'font-size:12.5px;opacity:0.8;margin:0;' }, '恢复并重启后，内核将回到原厂强制签名校验模式 (sig_enforce = Y)，未签名的外部模块将停止自动加载，已上传保存在持久化目录中的模块文件不会被删除。')
		];

		ui.showModal(title, [
			E('div', {}, bodyNodes),
			E('div', { 'class': 'right', 'style': 'display:flex;justify-content:flex-end;gap:10px;margin-top:16px;' }, [
				E('button', { 'class': 'ukm-btn', 'click': ui.hideModal }, [ '取消' ]),
				E('button', {
					'class': 'ukm-btn ' + (wantEnable ? 'ukm-btn-primary' : 'ukm-btn-warn'),
					'click': function(ev) {
						var btn = ev.currentTarget;
						btn.disabled = true;
						btn.textContent = wantEnable ? '正在备份、重签名并校验闪存...' : '正在恢复原厂镜像并校验...';
						self.callCtlJson([ wantEnable ? 'enable' : 'disable' ]).then(function(res) {
							ui.hideModal();
							toastMsg(wantEnable
								? ('外部模块支持已写入并通过全分区 SHA-256 回读校验 (' + (res.disk_full_sha256 || '').slice(0, 12) + '...)')
								: ('已恢复原厂 boot 分区并通过全分区 SHA-256 回读校验 (' + (res.disk_full_sha256 || '').slice(0, 12) + '...)'));
							return self.refreshAll();
						}).catch(function(err) {
							ui.hideModal();
							toastMsg('操作失败：' + (err.message || err), 'warning');
							return self.refreshAll();
						});
					}
				}, [ wantEnable ? '确认启用' : '确认恢复' ])
			])
		]);
	},

	handleSafeReboot: function() {
		ui.showModal('确认重启设备', [
			E('p', { 'style': 'line-height:1.65;margin:0;' }, '设备将同步文件系统并重启以加载更新后的引导分区镜像，预计耗时约 45 至 65 秒。'),
			E('div', { 'style': 'display:flex;justify-content:flex-end;gap:10px;margin-top:16px;' }, [
				E('button', { 'class': 'ukm-btn', 'click': ui.hideModal }, [ '稍后重启' ]),
				E('button', {
					'class': 'ukm-btn ukm-btn-warn',
					'click': function(ev) {
						ev.currentTarget.disabled = true;
						ev.currentTarget.textContent = '正在执行重启...';
						fs.exec('/sbin/reboot', [ '-d', '2' ]).then(function() {
							ui.hideModal();
							toastMsg('重启指令已下发，请等待约 1 分钟后刷新页面重新连接。');
						}).catch(function(err) {
							ui.hideModal();
							toastMsg('重启指令下发失败：' + (err.message || err), 'warning');
						});
					}
				}, [ '立即重启' ])
			])
		]);
	},

	handleUploadKoFile: function(file, statusEl) {
		var self = this;
		if (!file) return;
		if (!/\.ko$/i.test(file.name)) {
			toastMsg('仅支持上传 .ko 格式的 Linux 内核模块文件', 'warning');
			return;
		}
		if (statusEl) statusEl.textContent = '正在上传并校验模块 ABI 与符号 CRC：' + file.name + ' ...';

		var fd = new FormData();
		fd.append('sessionid', getSessionId());
		fd.append('filename', '/tmp/.u60-kmod-upload.ko');
		fd.append('filedata', file, file.name);

		window.fetch('/cgi-bin/cgi-upload', {
			method: 'POST',
			body: fd
		}).then(function(resp) {
			if (!resp.ok) throw new Error('文件上传失败 (HTTP ' + resp.status + ')');
			return self.callCtlJson([ 'install-ko', '/tmp/.u60-kmod-upload.ko', file.name ]);
		}).then(function(res) {
			if (statusEl) statusEl.textContent = res.filename + '：' + (res.message || '安装完成');
			toastMsg(res.filename + '：' + (res.message || '安装完成'));
			return self.refreshAll();
		}).catch(function(err) {
			if (statusEl) statusEl.textContent = '校验未通过：' + (err.message || err);
			toastMsg('模块安装失败：' + (err.message || err), 'warning');
		});
	},

	handleExportSdk: function(btn) {
		var self = this;
		var origTxt = btn.textContent;
		btn.disabled = true;
		btn.textContent = '正在提取内核头文件与符号表...';

		self.callCtlJson([ 'export-sdk' ]).then(function(res) {
			btn.disabled = false;
			btn.textContent = origTxt;

			var form = E('form', {
				'method': 'post',
				'action': '/cgi-bin/cgi-download',
				'style': 'display:none;'
			}, [
				E('input', { 'type': 'hidden', 'name': 'sessionid', 'value': getSessionId() }),
				E('input', { 'type': 'hidden', 'name': 'path', 'value': res.path || '/tmp/u60pro-kmod-sdk.tar.gz' }),
				E('input', { 'type': 'hidden', 'name': 'filename', 'value': res.filename || 'u60pro-kmod-sdk.tar.gz' }),
				E('input', { 'type': 'hidden', 'name': 'mimetype', 'value': 'application/gzip' })
			]);
			document.body.appendChild(form);
			form.submit();
			window.setTimeout(function() {
				if (form.parentNode) form.parentNode.removeChild(form);
			}, 3000);
			toastMsg('SDK 归档包已生成并开始下载（' + fmtSize(res.size) + '，导出符号 ' + res.symbols + ' 项）');
		}).catch(function(err) {
			btn.disabled = false;
			btn.textContent = origTxt;
			toastMsg('导出 SDK 失败：' + (err.message || err), 'warning');
		});
	},

	renderIpaCard: function(d) {
		var self = this;
		var ipa = (d && d.ipa) || {};
		var sup = !!ipa.supported;
		var act = !!ipa.active;
		var en = ipa.enabled !== false;
		var bCls = !sup ? 'ukm-b-gray' : (act ? 'ukm-b-green' : (en ? 'ukm-b-amber' : 'ukm-b-gray'));
		var bTxt = !sup ? '当前内核未包含 IPA 驱动' : (act ? 'IPAv5.5 + WDI3 硬件卸载运行中' : (en ? '已启用 · 待就绪' : '已停用（Linux 软件转发）'));

		return E('div', { 'class': 'ukm-card' }, [
			E('div', { 'class': 'ukm-row-between' }, [
				E('div', {}, [
					E('div', { 'style': 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' }, [
						E('div', { 'class': 'ukm-sec-title' }, [ 'Qualcomm SDX75 IPAv5.5 + WCN7851 WDI3 硬件转发加速' ]),
						E('span', { 'class': 'ukm-badge ' + bCls }, [ bTxt ])
					]),
					E('div', { 'style': 'font-size:12.5px;opacity:0.75;margin-top:5px;' }, [
						'国内直连 IPv4 NAT 与 IPv6 路由流量由 IPAv5.5 硬件协处理器与 Wi-Fi 7 WDI3 环形队列零拷贝卸载；海外代理流量自动经 OpenClash TPROXY (nftables raw notrack 隔离保护) 透明分流，互不抢占。'
					])
				]),
				sup ? E('button', {
					'class': 'ukm-btn ' + (en ? 'ukm-btn-warn' : 'ukm-btn-success'),
					'click': function(ev) {
						var btn = ev.currentTarget;
						var want = en ? 'disable' : 'enable';
						btn.disabled = true;
						btn.textContent = en ? '正在切回软件转发并重载无线驱动...' : '正在启用 IPAv5.5 + WDI3 硬件加速...';
						fs.exec('/usr/bin/u60-ctl', [ 'ipa-accel', want ]).then(function(res) {
							var j = null;
							try { j = JSON.parse((res && res.stdout) || ''); } catch (e) {}
							if (!j || j.ok === false) {
								throw new Error((j && j.error) || (res && res.stderr) || '切换失败');
							}
							toastMsg(want === 'enable'
								? '已启用 Qualcomm IPAv5.5 + WDI3 硬件转发加速'
								: '已停用 IPA 硬件加速并切换至软件网桥转发');
							return self.refreshAll();
						}).catch(function(err) {
							toastMsg('切换 IPA 硬件加速失败：' + (err.message || err), 'warning');
							return self.refreshAll();
						});
					}
				}, [ en ? '停用 IPA 硬件加速' : '启用 IPA 硬件加速' ]) : ''
			]),
			sup ? E('div', { 'class': 'ukm-grid-3' }, [
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '控制守护进程与无线管道' ]),
					E('div', { 'class': 'ukm-stat-val ukm-mono' }, [
						(ipa.ipacm_running ? ('ipacm (PID ' + (ipa.ipacm_pid || '--') + ')') : 'ipacm 未运行') +
						' · WDI3 ' + (ipa.wdi3_config || '0')
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [ '硬件流触发阈值：' + (ipa.pkt_threshold || 5) + ' 个数据包后卸载' ])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ 'OpenClash 分流协同状态' ]),
					E('div', { 'class': 'ukm-stat-val' }, [
						!ipa.oc_enabled
							? '未启用代理（全流量硬件卸载）'
							: (ipa.oc_mode === 'global'
								? 'Global 全局隧道（全走代理）'
								: (ipa.oc_cn_bypass ? '国内 Real-IP 硬件直通 + 海外 TPROXY' : '请开启大陆白名单绕行'))
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [
						'硬件直通数据包：↓ ' + Number(ipa.hw_rx_pkts || 0).toLocaleString() +
						' / ↑ ' + Number(ipa.hw_tx_pkts || 0).toLocaleString() + ' 包'
					])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ 'IPA 硬件直通累计流量 (' + (ipa.wan_iface || 'rmnet_data0') + ')' ]),
					E('div', { 'class': 'ukm-stat-val ukm-mono' }, [
						'↓ ' + fmtSize(ipa.hw_rx_bytes || 0) + ' / ↑ ' + fmtSize(ipa.hw_tx_bytes || 0)
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [ '已自动合入首页实时网速与流量配额统计' ])
				])
			]) : ''
		]);
	},

	renderHero: function(d) {
		var self = this;
		var liveUnlocked = !!d.live_unlocked;
		var diskUnlocked = !!d.disk_unlocked;
		var pending = !!d.reboot_pending;
		var lsmod = Array.isArray(d.lsmod) ? d.lsmod : [];
		var extCnt = lsmod.filter(function(x) { return x.category !== 'stock'; }).length;
		var totalMem = lsmod.reduce(function(acc, x) { return acc + Number(x.size || 0); }, 0);

		var badgeCls = 'ukm-b-gray', badgeTxt = '原厂签名校验（默认）';
		var borderCol = 'rgba(148,163,184,0.28)';
		if (pending) {
			badgeCls = 'ukm-b-amber';
			badgeTxt = diskUnlocked ? '已写入解锁配置 · 待重启生效' : '已恢复原厂引导 · 待重启生效';
			borderCol = 'rgba(245,158,11,0.48)';
		} else if (liveUnlocked && diskUnlocked) {
			badgeCls = 'ukm-b-green';
			badgeTxt = '外部模块支持已启用（持久化）';
			borderCol = 'rgba(16,185,129,0.45)';
		} else if (liveUnlocked && !diskUnlocked) {
			badgeCls = 'ukm-b-blue';
			badgeTxt = '临时内存引导态（未持久化）';
			borderCol = 'rgba(59,130,246,0.45)';
		}

		return E('div', { 'class': 'ukm-card ukm-hero', 'style': 'border-color:' + borderCol + ';' }, [
			E('div', { 'class': 'ukm-row-between' }, [
				E('div', {}, [
					E('div', { 'style': 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' }, [
						E('div', { 'class': 'ukm-title' }, [ '内核模块与签名策略管理' ]),
						E('span', { 'class': 'ukm-badge ' + badgeCls }, [ badgeTxt ])
					]),
					E('div', { 'style': 'font-size:12.5px;opacity:0.75;margin-top:5px;' }, [
						'管理 Linux 5.15-perf 外部内核模块加载策略、BBR 拥塞控制参数、自定义 .ko 模块安装及本机编译 SDK 导出。'
					])
				]),
				E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;' }, [
					diskUnlocked
						? E('button', {
							'class': 'ukm-btn ukm-btn-warn',
							'click': function() { self.handleToggleUnlock(false); }
						}, [ '恢复原厂引导镜像' ])
						: E('button', {
							'class': 'ukm-btn ukm-btn-primary',
							'click': function() { self.handleToggleUnlock(true); }
						}, [ '启用外部模块支持' ]),
					E('button', {
						'class': 'ukm-btn ' + (d.bbr_active ? 'ukm-btn-success' : ''),
						'disabled': (!liveUnlocked && !d.bbr_active) ? 'disabled' : null,
						'title': liveUnlocked ? '切换 TCP BBR (fq) 与 CUBIC (fq_codel)' : '需先启用外部模块支持并重启设备',
						'click': function(ev) {
							var next = d.bbr_active ? '0' : '1';
							ev.currentTarget.disabled = true;
							self.callCtlJson([ 'set-bbr', next ]).then(function(r) {
								toastMsg(next === '1'
									? ('已启用 TCP BBR 拥塞控制 (' + r.tcp_congestion_control + ' / ' + r.default_qdisc + ')')
									: ('已切换至默认拥塞控制 (' + r.tcp_congestion_control + ' / ' + r.default_qdisc + ')'));
								return self.refreshAll();
							}).catch(function(err) {
								toastMsg('设置拥塞控制失败：' + (err.message || err), 'warning');
								return self.refreshAll();
							});
						}
					}, [ d.bbr_active ? 'BBR 拥塞控制：已启用' : '启用 BBR 拥塞控制' ]),
					E('button', {
						'class': 'ukm-btn',
						'click': function(ev) {
							ev.currentTarget.disabled = true;
							self.callCtlJson([ 'load' ]).then(function() {
								toastMsg('已重新扫描并同步扩展模块状态');
								return self.refreshAll();
							}).catch(function(err) {
								toastMsg('刷新模块状态失败：' + (err.message || err), 'warning');
								return self.refreshAll();
							});
						}
					}, [ '重新扫描模块' ])
				])
			]),

			pending ? E('div', {
				'class': 'ukm-alert ukm-alert-warn ukm-row-between',
				'style': 'margin-top:14px;'
			}, [
				E('div', {}, [
					E('b', {}, [ '引导分区变更待生效：' ]),
					'当前运行内核为 ', E('code', { 'class': 'ukm-mono' }, [ d.kernel || '--' ]),
					'，闪存引导分区目标版本为 ', E('code', { 'class': 'ukm-mono' }, [ d.disk_kernel_release || '--' ]),
					'，请重启设备以应用更改。'
				]),
				E('button', {
					'class': 'ukm-btn ukm-btn-warn',
					'click': function() { self.handleSafeReboot(); }
				}, [ '立即重启设备' ])
			]) : '',

			E('div', { 'class': 'ukm-grid-3' }, [
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '运行内核版本' ]),
					E('div', { 'class': 'ukm-stat-val ukm-mono' }, [ d.kernel || '--' ]),
					E('div', { 'class': 'ukm-stat-sub' }, [ '模块 ABI 基线：' + (d.disk_vermagic_release || '5.15-perf') ])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '模块签名校验策略' ]),
					E('div', { 'class': 'ukm-stat-val', 'style': 'color:' + (liveUnlocked ? '#059669' : '#d97706') + ';' }, [
						liveUnlocked ? 'sig_enforce = N（允许加载外部模块）' : 'sig_enforce = Y（强制原厂签名校验）'
					]),
					E('div', { 'class': 'ukm-stat-sub ukm-mono' }, [ '内核参数偏移：' + (d.sig_enforce_kernel_offset || '--') ])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '活动引导分区与硬件验签' ]),
					E('div', { 'class': 'ukm-stat-val' }, [
						'槽位 ' + (d.active_slot || '_a') + ' (' + (d.boot_partition || '--') + ') · ' +
						(d.disk_avble_sig_valid ? 'RSA-2048 校验通过' : '签名校验异常')
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [
						'备用引导槽位 ' + (d.inactive_backup_slot || '_b') + ' 保持原厂未修改'
					])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '原厂引导分区备份' ]),
					E('div', { 'class': 'ukm-stat-val', 'style': 'color:' + (d.stock_backup_verified ? '#059669' : '') + ';' }, [
						d.stock_backup_verified ? '已备份并通过 SHA-256 校验' : '未创建（首次启用时自动生成）'
					]),
					E('div', { 'class': 'ukm-stat-sub ukm-mono' }, [
						d.stock_full_sha256 ? ('出厂 SHA-256：' + d.stock_full_sha256.slice(0, 20) + '...') : '当前分区处于未修改出厂状态'
					])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ 'TCP 拥塞控制与队列算法' ]),
					E('div', { 'class': 'ukm-stat-val ukm-mono', 'style': 'color:' + (d.bbr_active ? '#059669' : '') + ';' }, [
						(d.tcp_congestion_control || '--') + ' / ' + (d.default_qdisc || '--')
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [
						'可用算法：' + ((d.available_cc && d.available_cc.join(', ')) || '--')
					])
				]),
				E('div', { 'class': 'ukm-stat' }, [
					E('div', { 'class': 'ukm-stat-lbl' }, [ '已加载模块统计' ]),
					E('div', { 'class': 'ukm-stat-val' }, [
						'共 ' + lsmod.length + ' 个（扩展模块 ' + extCnt + ' / 原厂驱动 ' + Math.max(0, lsmod.length - extCnt) + '）'
					]),
					E('div', { 'class': 'ukm-stat-sub' }, [ '常驻内存占用：' + fmtSize(totalMem) ])
				])
			])
		]);
	},

	renderManagePane: function(d) {
		var self = this;
		var list = Array.isArray(d.managed_modules) ? d.managed_modules : [];
		var statusTxt = E('div', { 'style': 'font-size:12.5px;opacity:0.78;margin-top:4px;line-height:1.5;' }, [
			'支持点击选择或拖拽上传基于本机 SDK 编译的 .ko 文件。安装前自动执行 AArch64 ELF64 架构、Android GKI 模块结构布局及内核导出符号 CRC 完整性校验。'
		]);
		var fileInput = E('input', {
			'type': 'file',
			'accept': '.ko',
			'style': 'display:none;',
			'change': function(ev) {
				var f = ev.target.files && ev.target.files[0];
				if (f) self.handleUploadKoFile(f, statusTxt);
				ev.target.value = '';
			}
		});

		return E('div', { 'class': 'ukm-card' }, [
			fileInput,
			E('div', {
				'class': 'ukm-upload-box',
				'dragover': function(ev) { ev.preventDefault(); },
				'drop': function(ev) {
					ev.preventDefault();
					var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
					if (f) self.handleUploadKoFile(f, statusTxt);
				}
			}, [
				E('div', { 'style': 'flex:1;min-width:240px;' }, [
					E('div', { 'style': 'font-size:14.5px;font-weight:700;' }, [ '上传并安装自定义内核模块 (.ko)' ]),
					statusTxt
				]),
				E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;' }, [
					E('button', {
						'class': 'ukm-btn ukm-btn-primary',
						'click': function() { fileInput.click(); }
					}, [ '选择 .ko 文件上传' ]),
					E('button', {
						'class': 'ukm-btn',
						'click': function() {
							self.activePane = 'sdk';
							self.rerenderRoot();
						}
					}, [ '查看 SDK 编译说明' ])
				])
			]),

			E('div', { 'class': 'ukm-row-between', 'style': 'margin-bottom:10px;' }, [
				E('div', { 'class': 'ukm-sec-title' }, [
					'扩展模块列表（共 ' + list.length + ' 项）'
				]),
				E('span', { 'class': 'ukm-mono', 'style': 'font-size:12px;opacity:0.7;' }, [
					'用户模块存储路径：/data/openwrt-custom/kmods/extra/'
				])
			]),

			E('div', { 'class': 'ukm-table-wrap' }, [
				E('table', { 'class': 'ukm-table' }, [
					E('thead', {}, [
						E('tr', {}, [
							E('th', {}, [ '模块名称 / 文件名' ]),
							E('th', {}, [ '类型' ]),
							E('th', {}, [ '功能描述与依赖项' ]),
							E('th', {}, [ '文件大小' ]),
							E('th', {}, [ '加载状态' ]),
							E('th', {}, [ '操作' ])
						])
					]),
					E('tbody', {}, list.map(function(m) {
						var isUser = m.source === 'user';
						return E('tr', {}, [
							E('td', {}, [
								E('div', { 'class': 'ukm-mono', 'style': 'font-weight:700;' }, [ m.name ]),
								E('div', { 'class': 'ukm-mono', 'style': 'font-size:11.5px;opacity:0.65;' }, [ m.filename ])
							]),
							E('td', {}, [
								E('span', { 'class': 'ukm-badge ' + (isUser ? 'ukm-b-purp' : 'ukm-b-blue') }, [
									isUser ? '用户安装' : '系统预置'
								])
							]),
							E('td', {}, [
								E('div', {}, [ describeModule(m.name, m.description) ]),
								m.depends ? E('div', { 'class': 'ukm-mono', 'style': 'font-size:11.5px;opacity:0.68;margin-top:2px;' }, [
									'依赖模块：' + m.depends
								]) : ''
							]),
							E('td', { 'class': 'ukm-mono', 'style': 'white-space:nowrap;' }, [ fmtSize(m.size) ]),
							E('td', { 'style': 'white-space:nowrap;' }, [
								m.loaded
									? E('span', { 'class': 'ukm-badge ukm-b-green' }, [ '已加载（引用 ' + (m.refcnt || 0) + '）' ])
									: E('span', { 'class': 'ukm-badge ukm-b-gray' }, [ d.live_unlocked ? '未加载' : '待启用支持' ])
							]),
							E('td', { 'style': 'white-space:nowrap;' }, [
								E('div', { 'style': 'display:flex;gap:6px;align-items:center;' }, [
									E('button', {
										'class': 'ukm-btn ' + (m.auto_load ? 'ukm-btn-success' : ''),
										'style': 'height:28px;padding:0 10px;font-size:12px;',
										'click': function(ev) {
											ev.currentTarget.disabled = true;
											self.callCtlJson([ 'toggle-ko', m.filename, m.auto_load ? '0' : '1' ]).then(function() {
												toastMsg(m.filename + (m.auto_load ? ' 已停用开机自启' : ' 已启用开机自启'));
												return self.refreshAll();
											}).catch(function(err) {
												toastMsg('更新状态失败：' + (err.message || err), 'warning');
												return self.refreshAll();
											});
										}
									}, [ m.auto_load ? '开机自启' : '已停用' ]),
									(m.loaded && Number(m.refcnt || 0) === 0) ? E('button', {
										'class': 'ukm-btn',
										'style': 'height:28px;padding:0 10px;font-size:12px;',
										'click': function(ev) {
											ev.currentTarget.disabled = true;
											self.callCtlJson([ 'unload-ko', m.name ]).then(function() {
												toastMsg('已卸载模块：' + m.name);
												return self.refreshAll();
											}).catch(function(err) {
												toastMsg('卸载模块失败：' + (err.message || err), 'warning');
												return self.refreshAll();
											});
										}
									}, [ '卸载' ]) : '',
									isUser ? E('button', {
										'class': 'ukm-btn ukm-btn-danger',
										'style': 'height:28px;padding:0 10px;font-size:12px;',
										'click': function(ev) {
											ev.currentTarget.disabled = true;
											self.callCtlJson([ 'remove-ko', m.filename ]).then(function() {
												toastMsg('已删除模块：' + m.filename);
												return self.refreshAll();
											}).catch(function(err) {
												toastMsg('删除模块失败：' + (err.message || err), 'warning');
												return self.refreshAll();
											});
										}
									}, [ '删除' ]) : ''
								])
							])
						]);
					}))
				])
			])
		]);
	},

	renderLsmodPane: function(d) {
		var self = this;
		var allRows = Array.isArray(d.lsmod) ? d.lsmod : [];
		var extTotal = allRows.filter(function(r) { return r.category !== 'stock'; }).length;
		var stockTotal = allRows.length - extTotal;

		var tbodyEl = E('tbody', {});
		var countLabelEl = E('span', { 'style': 'font-size:12.5px;opacity:0.75;' });

		var rebuildRows = function() {
			var qq = (self.lsmodQuery || '').trim().toLowerCase();
			var ff = self.lsmodFilter || 'all';
			var rows = allRows.filter(function(r) {
				if (ff === 'ext' && r.category === 'stock') return false;
				if (ff === 'stock' && r.category !== 'stock') return false;
				if (!qq) return true;
				var desc = describeModule(r.name, '').toLowerCase();
				var used = (r.used_by || []).join(',').toLowerCase();
				return r.name.toLowerCase().indexOf(qq) >= 0 || desc.indexOf(qq) >= 0 || used.indexOf(qq) >= 0;
			});
			countLabelEl.textContent = '显示 ' + rows.length + ' / ' + allRows.length + ' 项';
			dom.content(tbodyEl, rows.length ? rows.map(function(r) {
				var catBadge = r.category === 'user_ext'
					? E('span', { 'class': 'ukm-badge ukm-b-purp' }, [ '用户安装' ])
					: (r.category === 'builtin_ext'
						? E('span', { 'class': 'ukm-badge ukm-b-blue' }, [ '系统预置' ])
						: E('span', { 'class': 'ukm-badge ukm-b-gray' }, [ '原厂驱动' ]));
				return E('tr', {}, [
					E('td', { 'class': 'ukm-mono', 'style': 'font-weight:700;white-space:nowrap;' }, [ r.name ]),
					E('td', { 'style': 'white-space:nowrap;' }, [ catBadge ]),
					E('td', {}, [ describeModule(r.name, '') ]),
					E('td', { 'class': 'ukm-mono', 'style': 'white-space:nowrap;' }, [ fmtSize(r.size) ]),
					E('td', { 'class': 'ukm-mono', 'style': 'white-space:nowrap;' }, [ String(r.refcnt) ]),
					E('td', { 'class': 'ukm-mono', 'style': 'font-size:12px;opacity:0.8;' }, [
						(r.used_by && r.used_by.length) ? r.used_by.join(', ') : '-'
					]),
					E('td', { 'style': 'white-space:nowrap;' }, [
						r.category === 'stock'
							? E('span', { 'style': 'font-size:12px;opacity:0.55;' }, [ '系统保护' ])
							: (r.unloadable
								? E('button', {
									'class': 'ukm-btn ukm-btn-danger',
									'style': 'height:27px;padding:0 10px;font-size:12px;',
									'click': function(ev) {
										ev.currentTarget.disabled = true;
										self.callCtlJson([ 'unload-ko', r.name ]).then(function() {
											toastMsg('已卸载模块：' + r.name);
											return self.refreshAll();
										}).catch(function(err) {
											toastMsg('卸载模块失败：' + (err.message || err), 'warning');
											return self.refreshAll();
										});
									}
								}, [ '卸载' ])
								: E('span', { 'style': 'font-size:12px;opacity:0.65;' }, [ '占用中 (' + r.refcnt + ')' ]))
					])
				]);
			}) : [
				E('tr', {}, [
					E('td', { 'colspan': '7', 'style': 'text-align:center;padding:24px;opacity:0.65;' }, [ '未找到匹配的已加载模块' ])
				])
			]);
		};

		rebuildRows();

		var mkFilterBtn = function(key, label) {
			return E('button', {
				'class': 'ukm-btn ' + (self.lsmodFilter === key ? 'ukm-btn-primary' : ''),
				'style': 'height:32px;padding:0 12px;font-size:12.5px;',
				'click': function() {
					self.lsmodFilter = key;
					self.rerenderRoot();
				}
			}, [ label ]);
		};

		return E('div', { 'class': 'ukm-card' }, [
			E('div', { 'class': 'ukm-row-between', 'style': 'margin-bottom:14px;' }, [
				E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' }, [
					mkFilterBtn('all', '全部模块 (' + allRows.length + ')'),
					mkFilterBtn('ext', '扩展模块 (' + extTotal + ')'),
					mkFilterBtn('stock', '原厂驱动 (' + stockTotal + ')'),
					countLabelEl
				]),
				E('input', {
					'class': 'ukm-input',
					'type': 'search',
					'placeholder': '按模块名、描述或依赖项检索...',
					'value': self.lsmodQuery || '',
					'input': function(ev) {
						self.lsmodQuery = ev.target.value || '';
						rebuildRows();
					}
				})
			]),
			E('div', { 'class': 'ukm-table-wrap' }, [
				E('table', { 'class': 'ukm-table' }, [
					E('thead', {}, [
						E('tr', {}, [
							E('th', {}, [ '模块名称' ]),
							E('th', {}, [ '类型' ]),
							E('th', {}, [ '功能描述' ]),
							E('th', {}, [ '内存占用' ]),
							E('th', {}, [ '引用计数' ]),
							E('th', {}, [ '被依赖模块' ]),
							E('th', {}, [ '操作' ])
						])
					]),
					tbodyEl
				])
			])
		]);
	},

	renderSdkPane: function(d) {
		var self = this;
		var baseRel = d.disk_vermagic_release || '5.15.194-perf';
		return E('div', { 'class': 'ukm-card' }, [
			E('div', { 'class': 'ukm-row-between', 'style': 'margin-bottom:14px;' }, [
				E('div', { 'style': 'flex:1;min-width:260px;' }, [
					E('div', { 'class': 'ukm-sec-title' }, [ '导出本机内核模块编译环境 (SDK)' ]),
					E('div', { 'style': 'font-size:13px;opacity:0.78;margin-top:4px;line-height:1.55;' }, [
						'从当前运行内核实时提取完整内核头文件归档 (kheaders.tar.xz)、编译配置 (config.gz) 与全量导出符号 CRC 表 (Module.symvers)，无需厂商内核源码树即可构建完全匹配本机 ABI 的外部模块。'
					])
				]),
				E('button', {
					'class': 'ukm-btn ukm-btn-primary',
					'disabled': d.sdk_ready ? null : 'disabled',
					'click': function(ev) { self.handleExportSdk(ev.currentTarget); }
				}, [ '导出本机模块编译 SDK (.tar.gz)' ])
			]),

			E('div', { 'class': 'ukm-alert ukm-alert-info', 'style': 'margin-bottom:14px;' }, [
				E('b', {}, [ '构建环境要求：' ]),
				'支持 Ubuntu / Debian Linux（推荐 ARM64 Linux、WSL2 或容器环境）。SDK 内置自动化构建脚本 ',
				E('code', { 'class': 'ukm-mono' }, [ 'build-kmod.sh' ]),
				'，自动配置 Clang / LLD 工具链、ARM64 PAC/BTI 指令保护及 Android GKI 结构体头文件。'
			]),

			E('div', { 'style': 'font-weight:700;font-size:13.5px;margin-top:8px;' }, [ '1. 解压 SDK 并编译示例模块' ]),
			E('pre', { 'class': 'ukm-code' }, [
				'tar -xzf u60pro-kmod-sdk-' + baseRel + '.tar.gz\n' +
				'cd u60pro-kmod-sdk-' + baseRel + '\n' +
				'# 如在 x86_64 主机交叉编译，请预先安装：sudo apt-get install -y gcc-aarch64-linux-gnu\n' +
				'./build-kmod.sh ./example\n' +
				'# 构建产物位于 example/hello_u60.ko，可直接在「扩展模块管理」页上传加载'
			]),

			E('div', { 'style': 'font-weight:700;font-size:13.5px;margin-top:8px;' }, [ '2. 编译自定义或第三方模块源码' ]),
			E('pre', { 'class': 'ukm-code' }, [
				'# 指定包含模块源码及 Kbuild Makefile (如 obj-m += your_mod.o) 的目录：\n' +
				'./build-kmod.sh /path/to/your-kmod-source\n\n' +
				'# 注：编译文件系统类模块 (如 ntfs3、cifs) 时，需按 Android GKI 5.15 规范声明导入 VFS 命名空间：\n' +
				'# MODULE_IMPORT_NS(VFS_internal_I_am_really_a_filesystem_and_am_NOT_a_driver);'
			])
		]);
	},

	renderNoticePane: function(d) {
		return E('div', { 'class': 'ukm-card', 'style': 'display:flex;flex-direction:column;gap:14px;' }, [
			E('div', { 'class': 'ukm-sec-title' }, [ '使用说明、技术规范与免责声明' ]),

			E('div', { 'class': 'ukm-alert ukm-alert-warn' }, [
				E('div', { 'style': 'font-weight:700;margin-bottom:6px;font-size:13.5px;' }, [ '一、兼容性与操作规范' ]),
				E('ol', { 'style': 'margin:0;padding-left:20px;line-height:1.75;' }, [
					E('li', {}, [
						E('b', {}, [ '禁止直接安装 OpenWrt 官方源的二进制 kmod-* 软件包：' ]),
						'OpenWrt 25.12 官方仓库中的 kmod-* 针对主线 Linux 6.x 内核构建，与本设备 Qualcomm SDX75 Android GKI Linux 5.15-perf 内核（启用 ANDROID_KABI_RESERVE 结构体扩展、MODVERSIONS 符号 CRC 校验及 ARM64 PAC/BTI）二进制接口不兼容。所有外部 .ko 模块均须通过本页导出的 SDK 编译。'
					]),
					E('li', {}, [
						E('b', {}, [ 'A/B 双引导槽位安全规范：' ]),
						'启用外部模块支持仅修改当前活动槽位（' + (d.active_slot || '_a') + '）的引导分区并保留原厂签名校验链路，备用槽位（' + (d.inactive_backup_slot || '_b') + '）保持原厂状态不变。请勿手动刷写备用槽位或强制切换槽位，以维持硬件级双槽恢复能力。'
					]),
					E('li', {}, [
						E('b', {}, [ '卸载还原与官方固件更新 (FOTA)：' ]),
						'设备原厂增量系统更新会校验引导分区完整性。如需卸载定制系统回到原厂固件进行官方 OTA 升级，请先在本页执行「恢复原厂引导镜像」（或运行 u60-install.sh --uninstall 自动执行恢复），以确保引导分区 SHA-256 与出厂完全一致。'
					]),
					E('li', {}, [
						E('b', {}, [ '原厂核心驱动保护机制：' ]),
						'为保障系统基础通信与电源管理稳定，系统默认禁止覆盖或卸载 wlan（Wi-Fi 7）、ipam（5G IPA 硬件转发）、rmnet_core（蜂窝数据通道）、spf_core_dlkm（VoNR 语音）及 btpower（休眠电源轨管理）等核心硬件驱动。'
					])
				])
			]),

			E('div', { 'class': 'ukm-alert ukm-alert-danger' }, [
				E('div', { 'style': 'font-weight:700;margin-bottom:6px;font-size:13.5px;' }, [ '二、风险告知与免责声明' ]),
				E('ul', { 'style': 'margin:0;padding-left:20px;line-height:1.75;' }, [
					E('li', {}, 'Linux 内核模块运行于处理器最高特权级（ARM64 EL1 内核态），可直接访问物理内存、硬件寄存器与网络协议栈。'),
					E('li', {}, '系统提供的 ELF 架构校验、模块结构体布局核对、全量导出符号 CRC 预检、全分区物理闪存回读校验及启动看门狗仅能拦截二进制接口不匹配问题，无法消除第三方模块自身的空指针引用、死锁、内存越界或与硬件加速引擎冲突等逻辑缺陷。'),
					E('li', {}, '加载未经充分验证的第三方或自研内核模块可能导致内核异常重启（Kernel Panic）、无线与蜂窝网络中断、数据损坏或设备工作异常。'),
					E('li', {}, '启用外部模块支持以及编译、上传、加载自定义内核模块均属用户自愿执行的高级操作，由此引发的系统故障、数据损失、保修失效或业务中断风险均由操作者自行承担，本项目作者与贡献者不承担任何直接或间接责任。')
				])
			])
		]);
	},

	rerenderRoot: function() {
		var self = this;
		if (!self.rootEl) return;
		var d = self.data || {};

		if (d.ok === false) {
			dom.content(self.rootEl, [
				E('style', {}, [ CSS_TEXT ]),
				E('div', { 'class': 'ukm-card ukm-alert-danger' }, [
					E('div', { 'class': 'ukm-sec-title', 'style': 'margin-bottom:8px;' }, [ '读取内核模块管理状态失败' ]),
					E('div', { 'class': 'ukm-mono' }, [ d.error || '未知错误' ])
				])
			]);
			return;
		}

		var mkTab = function(key, label) {
			return E('button', {
				'class': 'ukm-tab ' + (self.activePane === key ? 'is-active' : ''),
				'click': function() {
					self.activePane = key;
					self.rerenderRoot();
				}
			}, [ label ]);
		};

		var paneNode = null;
		if (self.activePane === 'lsmod') paneNode = self.renderLsmodPane(d);
		else if (self.activePane === 'sdk') paneNode = self.renderSdkPane(d);
		else if (self.activePane === 'notice') paneNode = self.renderNoticePane(d);
		else paneNode = self.renderManagePane(d);

		dom.content(self.rootEl, [
			E('style', {}, [ CSS_TEXT ]),
			self.renderHero(d),
			self.renderIpaCard(d),
			E('div', { 'class': 'ukm-tabs' }, [
				mkTab('manage', '扩展模块管理 (' + ((d.managed_modules && d.managed_modules.length) || 0) + ')'),
				mkTab('lsmod', '已加载模块列表 (' + ((d.lsmod && d.lsmod.length) || 0) + ')'),
				mkTab('sdk', '模块编译 SDK'),
				mkTab('notice', '使用说明与免责声明')
			]),
			paneNode,
			self.activePane !== 'notice' ? E('div', {
				'class': 'ukm-alert ukm-alert-warn ukm-row-between',
				'style': 'font-size:12.5px;padding:10px 14px;'
			}, [
				E('span', {}, [
					'注意：请勿通过 apk / opkg 安装 OpenWrt 官方仓库的 Linux 6.x kmod-* 软件包，外部模块须使用本机 5.15-perf SDK 编译。加载第三方内核模块前请阅读相关规范与免责声明。'
				]),
				E('button', {
					'class': 'ukm-btn',
					'style': 'height:26px;padding:0 10px;font-size:12px;',
					'click': function() {
						self.activePane = 'notice';
						self.rerenderRoot();
					}
				}, [ '阅读说明与免责声明' ])
			]) : ''
		]);
	},

	render: function(data) {
		this.data = data || {};
		this.rootEl = E('div', { 'class': 'ukm-wrap' });
		this.rerenderRoot();
		return this.rootEl;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
