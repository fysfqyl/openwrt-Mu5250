'use strict';
'require view';
'require dom';
'require fs';
'require poll';
'require ui';

var LTE_BANDS = [ 1, 3, 5, 7, 8, 20, 28, 34, 38, 39, 40, 41 ];
var NR_BANDS  = [ 1, 3, 5, 8, 20, 28, 38, 40, 41, 77, 78, 79 ];

/* Use <div> / <span> instead of <button> or <h3> on custom cards & pills
 * so Argon Theme's global `button { height: ... }` and `.cbi-map h3` rules never clip or distort layout. */
var LOCKS_CSS = [
	'.u60-lk-body { --lk-hero-bg:var(--surface-raised, var(--surface-color, #ffffff)); display:flex; flex-direction:column; gap:16px; }',
	'[data-darkmode="true"] .u60-lk-body { --lk-hero-bg:var(--surface-raised, var(--surface-color, #1e293b)); }',
	'.u60-lk-hero { padding:18px 22px; border-radius:14px; background-color:var(--lk-hero-bg); background-image:linear-gradient(135deg, rgba(79,70,229,0.13), rgba(14,165,233,0.10)); border:1px solid rgba(99,102,241,0.26); box-shadow:var(--section-shadow, 0 4px 12px rgba(15,23,42,0.04)); display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; }',
	'.u60-lk-sec { margin:0 !important; padding:20px 22px !important; border-radius:14px !important; display:flex; flex-direction:column; gap:14px; }',
	'.u60-lk-sec-hdr { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-bottom:10px; border-bottom:1px solid rgba(148,163,184,0.18); }',
	'.u60-lk-sec-title { font-size:16px; font-weight:700; line-height:1.35; display:flex; align-items:center; gap:8px; }',
	'.u60-lk-sub { margin:0; font-size:12.5px; opacity:0.72; line-height:1.5; }',
	'.u60-sim-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:12px; }',
	'.u60-sim-card { box-sizing:border-box; padding:14px 18px; border-radius:12px; border:1.5px solid rgba(148,163,184,0.28); background:rgba(148,163,184,0.05); cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:12px; transition:all 0.18s ease; user-select:none; }',
	'.u60-sim-card:hover { border-color:rgba(59,130,246,0.65); transform:translateY(-1px); }',
	'.u60-sim-card.is-active { border-color:#3b82f6; background:linear-gradient(135deg, rgba(59,130,246,0.16), rgba(14,165,233,0.08)); box-shadow:0 4px 14px rgba(37,99,235,0.12); }',
	'.u60-sim-card.is-disabled { opacity:0.52; cursor:not-allowed; pointer-events:none; }',
	'.u60-mode-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px; }',
	'.u60-mode-card { box-sizing:border-box; padding:14px 16px; border-radius:12px; border:1.5px solid rgba(148,163,184,0.26); background:rgba(148,163,184,0.05); cursor:pointer; display:flex; flex-direction:column; justify-content:space-between; gap:6px; min-height:74px; transition:all 0.18s ease; user-select:none; }',
	'.u60-mode-card:hover { border-color:rgba(59,130,246,0.6); background:rgba(59,130,246,0.06); transform:translateY(-1px); }',
	'.u60-mode-card.is-active { border-color:#3b82f6; background:linear-gradient(135deg, rgba(59,130,246,0.16), rgba(37,99,235,0.07)); box-shadow:0 4px 12px rgba(37,99,235,0.12); }',
	'.u60-band-group { display:flex; flex-wrap:wrap; gap:8px; }',
	'.u60-band-pill { box-sizing:border-box; display:inline-flex; align-items:center; gap:6px; padding:6px 14px; border-radius:999px; border:1.5px solid rgba(148,163,184,0.38); background:rgba(148,163,184,0.06); font-size:13px; font-weight:700; line-height:1.3; cursor:pointer; user-select:none; opacity:0.65; transition:all 0.15s ease; }',
	'.u60-band-pill:hover { opacity:0.95; border-color:#3b82f6; }',
	'.u60-band-pill.is-on { opacity:1; border-color:#2563eb; background:#2563eb; color:#ffffff !important; box-shadow:0 2px 6px rgba(37,99,235,0.22); }',
	'.u60-band-dot { width:7px; height:7px; border-radius:50%; background:rgba(148,163,184,0.55); flex-shrink:0; transition:all 0.15s ease; }',
	'.u60-band-pill.is-on .u60-band-dot { background:rgba(255,255,255,0.88); }',
	'.u60-band-pill.is-camped.is-on { border-color:#059669; background:#059669; box-shadow:0 2px 8px rgba(16,185,129,0.28); }',
	'.u60-band-pill.is-camped .u60-band-dot { background:#a7f3d0; box-shadow:0 0 0 3px rgba(255,255,255,0.28); }',
	'.u60-carrier-chip { display:inline-flex; align-items:center; gap:5px; padding:5px 12px; border-radius:999px; font-size:12px; font-weight:600; line-height:1.3; border:1px solid rgba(59,130,246,0.38); background:rgba(59,130,246,0.10); cursor:pointer; user-select:none; transition:all 0.15s ease; }',
	'.u60-carrier-chip:hover { background:rgba(59,130,246,0.20); border-color:#3b82f6; }',
	'.u60-carrier-chip.is-active { background:#2563eb; border-color:#2563eb; color:#ffffff !important; box-shadow:0 2px 6px rgba(37,99,235,0.22); }',
	'.u60-form-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:14px; align-items:end; }',
	'.u60-lock-alert { padding:10px 14px; border-radius:10px; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.42); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:13px; }'
].join('\n');

function normPdpType(v) {
	var s = String(v || 'IPV4V6').trim().toUpperCase();
	if (s === 'IPV4' || s === 'IP') return 'IP';
	if (s === 'IPV6') return 'IPV6';
	if (s === 'ETHERNET' || s === 'ETH') return 'Ethernet';
	return 'IPV4V6';
}

function pdpLabelZh(v) {
	var p = normPdpType(v);
	if (p === 'IP') return '仅 IPv4';
	if (p === 'IPV6') return '仅 IPv6';
	if (p === 'Ethernet') return 'Ethernet (二层以太网)';
	return 'IPv4/IPv6 双栈';
}

function toastInfo(msg) {
	try {
		var note = ui.addNotification(null, E('p', msg), 'info');
		window.setTimeout(function() {
			if (note && note.parentNode) note.parentNode.removeChild(note);
		}, 2400);
		return note;
	} catch (e) {
		return null;
	}
}

function parseBandNums(str) {
	var set = {};
	if (!str) return set;
	String(str).split(/[,;\s]+/).forEach(function(tok) {
		var s = tok.trim();
		if (!s) return;
		var m = s.match(/(?:^(?:eutran|nr5g(?:-band)?|band)[-_]?|^[bBnN])?(\d+)$/i);
		if (m && Number(m[1]) > 0)
			set[Number(m[1])] = true;
	});
	return set;
}

function bandMapToCsv(map) {
	return Object.keys(map)
		.map(function(k) { return Number(k); })
		.filter(function(n) { return n > 0 && !!map[n]; })
		.sort(function(a, b) { return a - b; })
		.join(',');
}

function bandMapsEqual(a, b) {
	return bandMapToCsv(a || {}) === bandMapToCsv(b || {});
}

function parseExecJson(res, fallbackErr) {
	if (!res || res.code !== 0) {
		var errOut = (res && (res.stderr || res.stdout)) ? String(res.stderr || res.stdout).trim() : '';
		var parsedErr = null;
		try { parsedErr = JSON.parse((res && res.stdout) || ''); } catch (e) {}
		throw new Error((parsedErr && parsedErr.error) || errOut || fallbackErr || '命令执行失败');
	}
	var raw = String((res && res.stdout) || '').trim();
	if (!raw)
		throw new Error(fallbackErr || '未收到后端确认响应');
	var j = null;
	try { j = JSON.parse(raw); } catch (e) {
		throw new Error(fallbackErr || '后端返回格式异常');
	}
	if (!j || typeof j !== 'object' || j.ok !== true)
		throw new Error((j && j.error) || fallbackErr || '操作未获基带确认');
	var subFails = [];
	if (j.lte != null && (!j.lte || j.lte.ok !== true))
		subFails.push('LTE 解锁未确认' + (j.lte && j.lte.error ? ' (' + j.lte.error + ')' : ''));
	if (j.nr != null && (!j.nr || j.nr.ok !== true))
		subFails.push('5G NR 解锁未确认' + (j.nr && j.nr.error ? ' (' + j.nr.error + ')' : ''));
	if (j.bands != null && (!j.bands || j.bands.ok !== true))
		subFails.push('默认频段恢复未确认' + (j.bands && j.bands.error ? ' (' + j.bands.error + ')' : ''));
	if (subFails.length > 0)
		throw new Error(subFails.join('；'));
	return j;
}

function parseCampedBands(m) {
	var nr = {}, lte = {};
	var addTok = function(bStr, ratHint) {
		if (!bStr) return;
		String(bStr).split(/[+,\s/]+/).forEach(function(part) {
			var s = part.trim();
			if (!s) return;
			var mn = s.match(/^[nN](\d+)/);
			var mb = s.match(/^[bB](\d+)/);
			if (mn) { nr[Number(mn[1])] = true; return; }
			if (mb) { lte[Number(mb[1])] = true; return; }
			var num = parseInt(s.replace(/[^0-9]/g, ''), 10);
			if (num > 0) {
				if (String(ratHint || '').toUpperCase().indexOf('5G') >= 0 || String(ratHint || '').toUpperCase().indexOf('NR') >= 0)
					nr[num] = true;
				else
					lte[num] = true;
			}
		});
	};
	addTok(m.band, m.rat);
	if (Array.isArray(m.carriers)) {
		m.carriers.forEach(function(cc) {
			if (cc && cc.band) addTok(cc.band, cc.rat);
		});
	}
	return { nr: nr, lte: lte };
}

function inferBandByRatArfcn(rat, arfcn) {
	var a = Number(arfcn || 0);
	if (!(a > 0)) return 0;
	if (rat === 'LTE') {
		if (a <= 599) return 1;
		if (a >= 1200 && a <= 1949) return 3;
		if (a >= 2400 && a <= 2649) return 5;
		if (a >= 2750 && a <= 3449) return 7;
		if (a >= 3450 && a <= 3799) return 8;
		if (a >= 6150 && a <= 6449) return 20;
		if (a >= 9210 && a <= 9659) return 28;
		if (a >= 36200 && a <= 36349) return 34;
		if (a >= 37750 && a <= 38249) return 38;
		if (a >= 38250 && a <= 38649) return 39;
		if (a >= 38650 && a <= 39649) return 40;
		if (a >= 39650 && a <= 41589) return 41;
		return 0;
	}
	if (a >= 123400 && a <= 130400) return 71;
	if (a >= 151600 && a <= 160600) return 28;
	if (a >= 160601 && a <= 164200) return 20;
	if (a >= 173800 && a <= 178800) return 5;
	if (a >= 185000 && a <= 192000) return 8;
	if (a >= 361000 && a <= 376000) return 3;
	if (a >= 422000 && a <= 434000) return 1;
	if (a >= 460000 && a <= 480000) return 40;
	if (a >= 499200 && a <= 537999) return 41;
	if (a >= 620000 && a <= 653333) return 78;
	if (a >= 653334 && a <= 680000) return 77;
	if (a >= 693334 && a <= 733333) return 79;
	return 0;
}

return view.extend({
	simPending: false,
	simTarget: '',

	fetchState: function() {
		return L.resolveDefault(fs.read('/tmp/u60-state.json'), '{}').then(function(raw) {
			try { return JSON.parse(raw || '{}'); }
			catch (e) { return {}; }
		});
	},

	fetchApnCfg: function() {
		return fs.exec('/usr/bin/u60-ctl', [ 'apn-get' ]).then(function(res) {
			try { return JSON.parse((res && res.stdout) || '{}') || {}; }
			catch (e) { return {}; }
		}).catch(function() { return {}; });
	},

	load: function() {
		return Promise.all([ this.fetchState(), this.fetchApnCfg() ]);
	},

	buildOperatorSection: function() {
		var self = this;
		var writable = L.hasViewPermission();
		var statusEl = E('p', { 'class': 'u60-lk-sub', 'aria-live': 'polite' }, [
			'用于国际/港澳台漫游或边境多网覆盖场景下手动扫描并指定驻留运营商；若所选运营商拒绝注册，基带将自动回滚恢复原网络配置。'
		]);
		var stateEl = E('span', { 'style': 'font-size:12px;opacity:0.84;' });
		var choiceEl = E('select', {
			'class': 'cbi-input-select',
			'id': 'u60-operator-plmn',
			'style': 'width:100%;'
		}, [ E('option', { 'value': '' }, [ '请先点击「扫描周边运营商」获取可用基站列表' ]) ]);

		var scanBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-neutral' }, [ '扫描周边运营商' ]);
		var lockBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-save' }, [ '锁定所选运营商' ]);
		var autoBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-neutral' }, [ '恢复自动选网' ]);
		var pending = false, loadedScan = '', expectedSlot = '', reported = '';

		function invoke(args) {
			return fs.exec('/usr/bin/u60-ctl', args).then(function(res) {
				return JSON.parse((res && res.stdout) || '{}');
			});
		}
		function currentSlot() {
			var latest = self.lastState || {};
			return (latest.modem || {}).current_sim || latest.current_sim || 'external';
		}
		function syncControls(busy) {
			scanBtn.disabled = autoBtn.disabled = choiceEl.disabled = !!(busy || !writable);
			lockBtn.disabled = !!(busy || !writable || !choiceEl.value || expectedSlot !== currentSlot());
		}
		function refreshPlmn() {
			return invoke([ 'plmn-scan', 'status' ]).then(function(found) {
				var job = found.selection || {}, slot = currentSlot();
				var busy = !!(pending || found.scanning || job.selecting || found.confirming);
				var serving = found.serving;
				var reportKey = [ job.ts, serving && serving.plmn, found.selection_mode ].join('/');
				self.operatorServing = serving || null;
				self.operatorChecking = !!(job.selecting || found.confirming);
				var heroName = document.getElementById('u60-lk-serving-name');
				if (heroName) heroName.textContent = self.servingNetworkLabel(self.lastState || {});

				var marker = [ found.ts, found.scanning, found.slot, slot, serving && serving.plmn ].join('/');
				if (marker !== loadedScan && !found.scanning) {
					loadedScan = marker;
					var selected = expectedSlot === slot ? choiceEl.value : '';
					expectedSlot = found.ok && (!found.slot || found.slot === slot) ? slot : '';
					var entries = expectedSlot && Array.isArray(found.items) ? found.items : [];
					dom.content(choiceEl, [ E('option', { 'value': '' }, [
						entries.length ? ('请选择目标运营商（共扫到 ' + entries.length + ' 个网络）') : '请先点击「扫描周边运营商」获取可用基站列表'
					]) ].concat(
						entries.filter(function(item) {
							return /^[0-9]{3}$/.test(item.mcc) && /^[0-9]{2,3}$/.test(item.mnc);
						}).map(function(item) {
							var plmn = item.mcc + item.mnc;
							var name = item.name ? (item.name + ' · ') : '';
							var ratTag = item.rat ? (' (' + item.rat + ')') : '';
							var note = item.forbidden ? ' [禁止注册]' : (item.current ? ' [当前驻留]' : '');
							var option = E('option', { 'value': plmn }, [ name + plmn + ratTag + note ]);
							option.disabled = !!item.forbidden;
							return option;
						})
					));
					if (selected) choiceEl.value = selected;
					if (found.ts && found.ok === false)
						statusEl.textContent = '运营商基站扫描未成功，请确认未开启飞行模式后重试。';
				}

				if (found.scanning) {
					statusEl.textContent = '⏳ 正在全频段扫描周边运营商基站（约需 15～45 秒，期间蜂窝数据短暂挂起，扫描结束后自动恢复）…';
				} else if (job.selecting || found.confirming) {
					statusEl.textContent = '⏳ 正在向所选运营商发起注册并等待 NAS 驻留确认（若被拒将自动回滚恢复原网络）…';
				} else if (job.ts && reported !== reportKey && (!job.slot || job.slot === slot)) {
					reported = reportKey;
					if (!job.ok) {
						statusEl.textContent = job.restored
							? '⚠ 目标运营商拒绝注册或选网超时，已自动回滚恢复原网络配置。'
							: '⚠ 无法确认选网结果，请点击「恢复自动选网」重试。';
					} else if (job.mode === 'auto') {
						statusEl.textContent = '✓ 已恢复自动选网模式。';
					} else if (serving && serving.plmn === job.plmn) {
						statusEl.textContent = '✓ 已成功锁定并驻留至 ' + (serving.name ? (serving.name + ' (' + job.plmn + ')') : job.plmn) + '。';
					} else {
						statusEl.textContent = '⚠ 尚未确认驻留于所选运营商，请稍候查看驻留状态。';
					}
				} else if (statusEl.textContent.indexOf('正在全频段扫描') >= 0) {
					statusEl.textContent = choiceEl.options.length > 1
						? '✓ 周边运营商扫描完成，可在下拉框中选择目标网络进行锁定。'
						: '扫描完成，未发现可用的运营商网络。';
				}

				var selectionMode = found.selection_mode;
				var modeLabel = selectionMode === 'manual' ? '手动锁网' :
					(selectionMode === 'auto' ? '自动选网' : '等待基带回报选网模式');
				if (!busy && job.ok && job.mode === 'manual' && selectionMode === 'auto')
					statusEl.textContent = '当前基带已恢复为自动选网模式。';
				var regTxt = serving ? [ serving.name, serving.plmn ].filter(Boolean).join(' · ') : '';
				stateEl.textContent = modeLabel + ' · ' +
					(regTxt ? ('当前驻留：' + regTxt) : (busy ? '正在确认驻网…' : '暂未驻留'));
				syncControls(busy);
			}).catch(function() {
				syncControls(pending);
			});
		}
		function submitPlmn(args, hintMsg) {
			pending = true;
			syncControls(true);
			if (hintMsg) toastInfo(hintMsg);
			return invoke(args).then(function(result) {
				if (!result || !result.ok) {
					var msg = (result && result.error === 'busy')
						? '当前正在执行扫描或选网操作，请稍候完成后再试'
						: '无法启动运营商选网操作';
					statusEl.textContent = '⚠ ' + msg;
					ui.addNotification(null, E('p', msg), 'warning');
				}
			}).catch(function() {
				statusEl.textContent = '⚠ 请求发送异常，无法启动操作。';
			}).finally(function() {
				pending = false;
				return refreshPlmn();
			});
		}

		scanBtn.addEventListener('click', function() {
			return submitPlmn([ 'plmn-scan' ], '已启动周边运营商扫描，请等待 15～45 秒...');
		});
		lockBtn.addEventListener('click', function() {
			var plmn = choiceEl.value;
			if (/^[0-9]{5,6}$/.test(plmn) && expectedSlot === currentSlot())
				return submitPlmn([ 'plmn-select', 'manual', plmn.slice(0, 3), plmn.slice(3), expectedSlot ],
					'正在锁定运营商 ' + plmn + ' 并验证驻留...');
		});
		autoBtn.addEventListener('click', function() {
			return submitPlmn([ 'plmn-select', 'auto', '', '', currentSlot() ], '正在恢复自动选网模式...');
		});
		choiceEl.addEventListener('change', function() { syncControls(false); });
		syncControls(true);
		poll.add(refreshPlmn, 3);

		return E('div', { 'class': 'cbi-section u60-lk-sec', 'id': 'u60-operator-lock' }, [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ '运营商搜索与手动锁定 (PLMN)' ]),
				stateEl
			]),
			E('div', { 'class': 'u60-form-grid' }, [
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '周边可用运营商 (MCC / MNC)' ]),
					choiceEl
				]),
				E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' }, [ scanBtn, lockBtn, autoBtn ])
			]),
			statusEl
		]);
	},

	servingNetworkLabel: function(st) {
		var m = (st && st.modem) || {};
		if (st && st.airplane_mode) return '蜂窝射频已关闭';
		if (this.operatorChecking) return '正在确认驻网…';
		if (m.operator_zh) return m.operator_zh;
		if (this.operatorServing) return this.operatorServing.name || this.operatorServing.plmn;
		if (m.registered) return m.serving_name || m.registered_plmn || m.plmn || '已注册';
		return '搜索网络中';
	},

	buildHeroContent: function(st) {
		var self = this;
		var m = st.modem || {};
		var cl = m.cell_lock || {};
		var airMode = !!st.airplane_mode;
		var hasIntSim = !!(m.has_internal_sim || st.has_internal_sim);
		var curSim = m.current_sim || st.current_sim || 'external';
		var rsrp = Number(m.rsrp != null ? m.rsrp : -110);
		var ratCol = airMode ? '#f59e0b' : (!m.registered ? '#64748b' : ((rsrp >= -85) ? '#10b981' : ((rsrp >= -100) ? '#3b82f6' : '#f59e0b')));

		var netTitle = this.servingNetworkLabel(st);
		var badges = [
			E('span', {
				'style': 'padding:4px 12px;border-radius:999px;font-weight:700;font-size:12.5px;color:#fff;background:' + ratCol
			}, [ airMode ? '飞行模式' : (m.rat || '5G') ]),
			E('span', { 'id': 'u60-lk-serving-name', 'style': 'font-size:20px;font-weight:800;' }, [ netTitle ])
		];
		if (!airMode && m.spn && netTitle.indexOf(m.spn) < 0) {
			badges.push(E('span', {
				'style': 'padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:rgba(148,163,184,0.14);border:1px solid rgba(148,163,184,0.32);'
			}, [ 'SIM 品牌：' + m.spn ]));
		}

		if (hasIntSim) {
			var simTxt = self.simPending
				? ('正在切换至' + (self.simTarget === 'internal' ? '内置贴片卡' : '外插实体卡') + '…')
				: (curSim === 'internal' ? '当前数据卡：内置贴片卡' : '当前数据卡：外插实体卡');
			badges.push(E('span', {
				'style': 'padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(59,130,246,0.16);border:1px solid rgba(59,130,246,0.4);'
			}, [ simTxt ]));
		}
		if (cl.nr_locked || cl.lte_locked) {
			badges.push(E('span', {
				'style': 'padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#f59e0b;color:#fff;'
			}, [ cl.nr_locked ? ('已锁 NR PCI ' + cl.nr_pci) : ('已锁 LTE PCI ' + cl.lte_pci) ]));
		}

		return [
			E('div', { 'style': 'display:flex;flex-direction:column;gap:6px;' }, [
				E('div', { 'style': 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' }, badges),
				E('div', { 'style': 'font-size:13px;opacity:0.84;' }, [
					'主载波 ', E('b', {}, [ airMode ? '--' : (m.band || '--') ]),
					' · 聚合带宽 ', E('b', {}, [ airMode ? '--' : ((m.bandwidth_mhz || 0) + ' MHz') ]),
					' · PCI ', E('b', {}, [ (!airMode && m.registered && m.pci != null) ? String(m.pci) : '--' ]),
					' · ARFCN ', E('b', {}, [ (!airMode && m.registered && m.arfcn != null) ? String(m.arfcn) : '--' ]),
					(m.rsrp != null && !airMode && m.registered)
						? E('span', {}, [ ' · RSRP ', E('b', {}, [ m.rsrp + ' dBm' ]), ' / SINR ', E('b', {}, [ (m.sinr != null ? m.sinr : '--') + ' dB' ]) ])
						: ''
				])
			]),
			E('button', {
				'type': 'button',
				'class': 'cbi-button cbi-button-reset',
				'click': function() {
					ui.showModal('恢复默认全频段并解除小区锁定？', [
						E('p', {}, [ '该操作将清除所有 LTE / 5G 物理小区锁定规则，并将 4G / 5G SA / 5G NSA 频段掩码恢复为出厂默认全频段配置。' ]),
						E('div', { 'class': 'right', 'style': 'display:flex;justify-content:flex-end;gap:8px;' }, [
							E('button', { 'class': 'btn', 'click': ui.hideModal }, [ '取消' ]),
							E('button', {
								'class': 'btn cbi-button-action important',
								'click': function() {
									ui.hideModal();
									toastInfo('正在发送恢复默认全频段与解除小区锁定指令...');
									return fs.exec('/usr/bin/u60-ctl', [ 'reset-locks' ]).then(function(res) {
										parseExecJson(res, '恢复默认全频段或解除小区锁定失败');
										toastInfo('已受理恢复默认全频段与解锁指令，正在刷新驻留状态...');
										window.setTimeout(function() {
											fs.exec('/usr/bin/u60-ctl', [ 'refresh' ]).finally(function() {
												self.refreshAllFromState(true);
											});
										}, 3500);
									}).catch(function(err) {
										ui.addNotification(null, E('p', '恢复默认配置失败：' + (err && err.message ? err.message : err)), 'warning');
									});
								}
							}, [ '确认恢复' ])
						])
					]);
				}
			}, [ '恢复默认全频段并解锁小区' ])
		];
	},

	buildSimSectionContent: function(st) {
		var self = this;
		var m = st.modem || {};
		var hasIntSim = !!(m.has_internal_sim || st.has_internal_sim);
		if (!hasIntSim) return null;

		var hasExtSim = (m.has_external_sim != null) ? !!m.has_external_sim : (st.has_external_sim !== false);
		var curSim = self.simPending ? self.simTarget : (m.current_sim || st.current_sim || 'external');
		var airMode = !!st.airplane_mode;
		var iccidTail = (m.iccid && m.iccid.length >= 6) ? ('尾号 ' + m.iccid.slice(-6)) : '';

		var slots = [
			{
				key: 'external',
				title: '外插实体卡',
				sub: !hasExtSim
					? '物理卡槽 1 · 未检测到外插卡'
					: (curSim === 'external'
						? ('物理卡槽 1 · ' + (m.operator_zh || '当前数据卡') + (iccidTail ? ' · ' + iccidTail : ''))
						: '物理卡槽 1 · 已在位，点击切换为主数据卡'),
				avail: hasExtSim
			},
			{
				key: 'internal',
				title: '内置贴片卡',
				sub: curSim === 'internal'
					? ('主板内置卡槽 2 · ' + (m.operator_zh || '当前数据卡') + (iccidTail ? ' · ' + iccidTail : ''))
					: '主板内置卡槽 2 · 贴片卡在位，点击切换为主数据卡',
				avail: true
			}
		];

		var grid = E('div', { 'class': 'u60-sim-grid' });
		slots.forEach(function(item) {
			var isAct = (curSim === item.key);
			var disabled = !!(self.simPending || !item.avail || airMode);
			var badgeTxt = (self.simPending && self.simTarget === item.key)
				? '正在切卡重拨…'
				: (!item.avail ? '未插卡' : (isAct ? '当前使用' : '点击切换'));
			var badgeStyle = isAct
				? 'padding:4px 11px;border-radius:999px;font-size:12px;font-weight:700;background:#2563eb;color:#fff;white-space:nowrap;'
				: 'padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;background:rgba(148,163,184,0.18);white-space:nowrap;';

			var card = E('div', {
				'role': 'button',
				'tabindex': disabled ? '-1' : '0',
				'class': 'u60-sim-card' + (isAct ? ' is-active' : '') + (disabled ? ' is-disabled' : ''),
				'click': function() {
					if (disabled || isAct) return;
					ui.showModal('切换当前蜂窝数据卡？', [
						E('p', {}, [ '即将切换至「' + item.title + '」，切换期间蜂窝网络连接会短暂中断数秒并自动重新拨号。' ]),
						E('div', { 'class': 'right', 'style': 'display:flex;justify-content:flex-end;gap:8px;' }, [
							E('button', { 'class': 'btn', 'click': ui.hideModal }, [ '取消' ]),
							E('button', {
								'class': 'btn cbi-button-action important',
								'click': function() {
									ui.hideModal();
									self.simPending = true;
									self.simTarget = item.key;
									self.updateLiveRegions(st);
									toastInfo('正在切换至' + item.title + '并重新拨号...');
									return fs.exec('/usr/bin/u60-ctl', [ 'set-sim', item.key ]).then(function(res) {
										var j = {};
										try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
										if (!j.ok) {
											throw new Error(j.error || (res && res.stderr) || '切换指令未确认');
										}
										toastInfo('已切换至' + item.title + '，正在等待网络注册...');
										window.setTimeout(function() {
											self.simPending = false;
											self.refreshAllFromState(false);
										}, 3500);
									}).catch(function(err) {
										self.simPending = false;
										self.simTarget = '';
										self.refreshAllFromState(false);
										ui.addNotification(null, E('p', '切换 SIM 卡失败：' + (err && err.message ? err.message : err)), 'warning');
									});
								}
							}, [ '确认切换' ])
						])
					]);
				}
			}, [
				E('div', { 'style': 'display:flex;flex-direction:column;gap:4px;' }, [
					E('div', { 'style': 'font-size:15px;font-weight:700;' }, [ item.title ]),
					E('div', { 'style': 'font-size:12px;opacity:0.78;line-height:1.4;' }, [ item.sub ])
				]),
				E('span', { 'style': badgeStyle }, [ badgeTxt ])
			]);
			grid.appendChild(card);
		});

		return [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ '双卡数据切换' ]),
				E('span', { 'style': 'font-size:12px;opacity:0.7;' }, [ '切换选择将持久保存，重启后自动保持当前数据卡' ])
			]),
			grid
		];
	},

	buildCarrierQuickFill: function(m) {
		if (!Array.isArray(m.carriers) || m.carriers.length === 0) return E('span');
		var pillItems = [];
		var self = this;
		m.carriers.forEach(function(cc, idx) {
			if (!cc || !cc.arfcn || cc.pci == null) return;
			var isNr = String(cc.rat || '').toLowerCase().indexOf('5g') >= 0 || Number(cc.arfcn) >= 100000;
			var cRat = isNr ? 'NR5G' : 'LTE';
			var cScs = isNr ? ((Number(cc.arfcn) < 460000) ? '15' : '30') : '15';
			var role = (idx === 0) ? '主载波 PCC' : ('辅载波 SCC' + idx);
			var bwTxt = cc.bandwidth_mhz ? (' · ' + cc.bandwidth_mhz + 'MHz') : '';
			pillItems.push(E('span', {
				'role': 'button',
				'tabindex': '0',
				'class': 'u60-carrier-chip',
				'click': function() {
					var ratEl = document.getElementById('u60-lock-rat');
					var pciEl = document.getElementById('u60-lock-pci');
					var arEl  = document.getElementById('u60-lock-arfcn');
					var scsEl = document.getElementById('u60-lock-scs');
					if (ratEl) ratEl.value = cRat;
					if (pciEl) pciEl.value = String(cc.pci);
					if (arEl)  arEl.value  = String(cc.arfcn);
					if (scsEl) scsEl.value = cScs;
					self.updateArfcnPreview();
				}
			}, [ role + ' · ' + (cc.band || '--') + bwTxt + ' · PCI ' + cc.pci + ' · ' + cc.arfcn ]));
		});
		if (pillItems.length === 0) return E('span');
		return E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' },
			[ E('span', { 'style': 'font-size:12.5px;opacity:0.75;font-weight:600;' }, [ '点击快速填入当前载波：' ]) ].concat(pillItems));
	},

	buildCellLockBanner: function(st) {
		var self = this;
		var m = st.modem || {};
		var cl = m.cell_lock || {};
		if (!cl.nr_locked && !cl.lte_locked) return E('span');
		var desc = cl.nr_locked
			? ('当前已启用 5G NR 物理小区锁定：PCI ' + cl.nr_pci + ' · 频点 ' + cl.nr_arfcn + ' · SCS ' + (cl.nr_scs || 30) + ' kHz')
			: ('当前已启用 4G LTE 物理小区锁定：PCI ' + cl.lte_pci + ' · 频点 ' + cl.lte_earfcn);
		return E('div', { 'class': 'u60-lock-alert' }, [
			E('span', { 'style': 'font-weight:700;' }, [ desc ]),
			E('button', {
				'type': 'button',
				'class': 'cbi-button cbi-button-reset',
				'click': function() { return self.doUnlockCell(cl); }
			}, [ '立即解除锁定' ])
		]);
	},

	doUnlockCell: function(cl) {
		var self = this;
		toastInfo('正在发送解除物理小区锁定指令...');
		var waitMs = (cl && cl.lte_locked) ? 4500 : 2500;
		return fs.exec('/usr/bin/u60-ctl', [ 'unlock-cell' ]).then(function(res) {
			parseExecJson(res, '解除物理小区锁定未获确认');
			toastInfo('已受理解除小区锁定指令，正在等待基带刷新驻留状态...');
			window.setTimeout(function() {
				fs.exec('/usr/bin/u60-ctl', [ 'refresh' ]).finally(function() {
					self.refreshAllFromState(true);
				});
			}, waitMs);
		}).catch(function(err) {
			ui.addNotification(null, E('p', '解除小区锁定失败：' + (err && err.message ? err.message : err)), 'danger');
		});
	},

	updateArfcnPreview: function() {
		var arEl = document.getElementById('u60-lock-arfcn');
		var ratEl = document.getElementById('u60-lock-rat');
		var scsEl = document.getElementById('u60-lock-scs');
		var hintEl = document.getElementById('u60-lock-band-hint');
		if (!arEl || !ratEl || !scsEl) return;
		var v = Number(arEl.value || 0);
		if (v > 0 && v < 100000) {
			ratEl.value = 'LTE';
		} else if (v >= 100000) {
			ratEl.value = 'NR5G';
			scsEl.value = (v < 460000) ? '15' : '30';
		}
		if (hintEl) {
			var b = inferBandByRatArfcn(ratEl.value, v);
			hintEl.textContent = (v > 0 && b > 0)
				? ('自动识别频段：' + (ratEl.value === 'LTE' ? ('4G B' + b) : ('5G n' + b + ' · SCS ' + scsEl.value + ' kHz')))
				: '输入频点后将自动推断所属 4G/5G 频段与子载波间隔';
		}
	},

	updateLiveRegions: function(st) {
		var m = st.modem || {};
		var hasIntSim = !!(m.has_internal_sim || st.has_internal_sim);

		var h2El = document.getElementById('u60-lk-h2');
		if (h2El) {
			h2El.textContent = hasIntSim
				? '双卡切换 · 网络制式 · 频段与小区锁定'
				: '网络制式 · 频段锁定 · 小区锁定';
		}

		var heroEl = document.getElementById('u60-lk-hero');
		if (heroEl) dom.content(heroEl, this.buildHeroContent(st));

		var simHost = document.getElementById('u60-lk-sim-host');
		if (simHost) {
			var simContent = this.buildSimSectionContent(st);
			if (simContent) {
				simHost.style.display = '';
				dom.content(simHost, simContent);
			} else {
				simHost.style.display = 'none';
				dom.content(simHost, []);
			}
		}

		var curMode = m.mode_pref || 'auto';
		document.querySelectorAll('.u60-mode-card').forEach(function(card) {
			var isCur = (card.getAttribute('data-mode') === curMode);
			card.classList.toggle('is-active', isCur);
			var tag = card.querySelector('.u60-mode-tag');
			if (tag) tag.style.display = isCur ? 'inline-block' : 'none';
		});

		var camped = parseCampedBands(m);
		document.querySelectorAll('.u60-nr-pill').forEach(function(el) {
			var b = Number(el.getAttribute('data-band'));
			el.classList.toggle('is-camped', !!camped.nr[b]);
		});
		document.querySelectorAll('.u60-lte-pill').forEach(function(el) {
			var b = Number(el.getAttribute('data-band'));
			el.classList.toggle('is-camped', !!camped.lte[b]);
		});

		var campMeta = document.getElementById('u60-lk-camp-meta');
		if (campMeta) {
			campMeta.textContent = (m.band || '--') + ' (' + (m.bandwidth_mhz || 0) + ' MHz)';
		}

		var apnLiveEl = document.getElementById('u60-apn-live-meta');
		if (apnLiveEl) {
			var curPdp = normPdpType(m.cfg_pdp || st.cfg_pdp || 'IPV4V6');
			var curEth = (String(m.cfg_eth_mode || st.cfg_eth_mode || 'router').toLowerCase() === 'bridge') ? 'bridge' : 'router';
			var pdpMeta = (curPdp === 'Ethernet')
				? (curEth === 'bridge' ? 'Ethernet · L2 透传桥接 (5G LAN/TSN)' : 'Ethernet · 三层 NAT 路由')
				: pdpLabelZh(curPdp);
			apnLiveEl.textContent = (m.data_apn || m.dnn || '自动默认') + ' · ' + pdpMeta;
		}

		var lockBanner = document.getElementById('u60-lk-cell-banner');
		if (lockBanner) dom.content(lockBanner, this.buildCellLockBanner(st));

		var carrierHost = document.getElementById('u60-lk-carriers');
		if (carrierHost) dom.content(carrierHost, this.buildCarrierQuickFill(m));
	},

	refreshAllFromState: function(syncBandSelection) {
		var self = this;
		return this.fetchState().then(function(st) {
			self.lastState = st;
			self.updateLiveRegions(st);
			if (syncBandSelection) {
				var m = st.modem || {};
				var activeLte = parseBandNums(m.lte_bands || '');
				var activeSa  = parseBandNums(m.nr_sa_bands || '');
				var activeNsa = parseBandNums(m.nr_nsa_bands || '');
				self.bandBaseline = { lte: activeLte, sa: activeSa, nsa: activeNsa };
				self.nrPresetApplied = false;
				var hasLteBase = Object.keys(activeLte).length > 0;
				var hasSaBase  = Object.keys(activeSa).length > 0;
				document.querySelectorAll('.u60-nr-pill').forEach(function(el) {
					var b = Number(el.getAttribute('data-band'));
					var on = hasSaBase ? !!activeSa[b] : false;
					el.classList.toggle('is-on', on);
				});
				document.querySelectorAll('.u60-lte-pill').forEach(function(el) {
					var b = Number(el.getAttribute('data-band'));
					var on = hasLteBase ? !!activeLte[b] : false;
					el.classList.toggle('is-on', on);
				});
			}
		});
	},

	render: function(loadData) {
		var self = this;
		var st = Array.isArray(loadData) ? (loadData[0] || {}) : (loadData || {});
		var apnCfg = Array.isArray(loadData) ? (loadData[1] || {}) : {};
		this.lastState = st;
		this.apnHasPassword = !!apnCfg.has_password;
		var m = st.modem || {};
		var cl = m.cell_lock || {};
		var curMode = m.mode_pref || 'auto';
		var hasIntSim = !!(m.has_internal_sim || st.has_internal_sim);

		var activeLte = parseBandNums(m.lte_bands || '');
		var activeSa  = parseBandNums(m.nr_sa_bands || '');
		var activeNsa = parseBandNums(m.nr_nsa_bands || '');
		this.bandBaseline = { lte: activeLte, sa: activeSa, nsa: activeNsa };
		this.nrPresetApplied = false;
		var camped    = parseCampedBands(m);

		var body = E('div', { 'class': 'u60-lk-body' }, [
			E('div', { 'id': 'u60-lk-hero', 'class': 'u60-lk-hero' }, this.buildHeroContent(st))
		]);

		/* First child of div.cbi-map MUST be <h2> so Argon Theme renders it cleanly in the top header banner! */
		var root = E('div', { 'id': 'u60-locks-root', 'class': 'cbi-map' }, [
			E('h2', { 'id': 'u60-lk-h2' }, [
				hasIntSim ? '双卡切换 · 网络制式 · 频段与小区锁定' : '网络制式 · 频段锁定 · 小区锁定'
			]),
			E('style', {}, [ LOCKS_CSS ]),
			body
		]);

		// 0. Conditional Dual-SIM Selector (Hidden automatically when device has no internal SIM)
		var simContent = this.buildSimSectionContent(st);
		var simSec = E('div', {
			'id': 'u60-lk-sim-host',
			'class': 'cbi-section u60-lk-sec',
			'style': hasIntSim ? '' : 'display:none !important;'
		}, simContent || []);
		body.appendChild(simSec);

		// 1. Network RAT Mode Selection
		var modeSec = E('div', { 'class': 'cbi-section u60-lk-sec' }, [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ '首选网络制式 (RAT)' ]),
				E('span', { 'style': 'font-size:12px;opacity:0.7;' }, [ '切换制式后基带将在数秒内重新驻留恢复连接' ])
			])
		]);
		var modeModes = [
			[ '5g_4g',   '5G / 4G 自动切换',       '推荐 · 屏蔽废弃 3G 防弱网掉线假死' ],
			[ 'auto',    '全制式含 3G (5G/4G/3G)', '国际漫游或老旧 3G 网络兼容' ],
			[ '5g_sa',   '仅 5G SA 独立组网',      '强制驻留纯 5G 核心网，拒绝回落 4G' ],
			[ '4g_only', '仅 4G LTE 网络',         '无 5G 覆盖区域降低基带搜网功耗' ]
		];
		var modeGrid = E('div', { 'class': 'u60-mode-grid' });
		modeModes.forEach(function(item) {
			var isCur = (curMode === item[0]);
			modeGrid.appendChild(E('div', {
				'role': 'button',
				'tabindex': '0',
				'class': 'u60-mode-card' + (isCur ? ' is-active' : ''),
				'data-mode': item[0],
				'click': function() {
					toastInfo('正在切换网络制式：' + item[1] + '...');
					return fs.exec('/usr/bin/u60-ctl', [ 'set-mode', item[0] ]).then(function(res) {
						var reply = JSON.parse((res && res.stdout) || '{}');
						if (!res || res.code !== 0 || !reply.ok)
							throw new Error(reply.error || '基带未接受制式设置');
						toastInfo('网络制式已更新为 ' + item[1]);
						window.setTimeout(function() { self.refreshAllFromState(false); }, 1200);
					}).catch(function(err) {
						ui.addNotification(null, E('p', '网络制式设置失败：' + (err && err.message ? err.message : err)), 'warning');
					});
				}
			}, [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;' }, [
					E('span', { 'style': 'font-weight:700;font-size:14px;line-height:1.3;' }, [ item[1] ]),
					E('span', {
						'class': 'u60-mode-tag',
						'style': 'display:' + (isCur ? 'inline-block' : 'none') + ';padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;background:#2563eb;color:#fff;white-space:nowrap;'
					}, [ '当前生效' ])
				]),
				E('div', { 'style': 'font-size:12px;opacity:0.75;line-height:1.45;' }, [ item[2] ])
			]));
		});
		modeSec.appendChild(modeGrid);
		body.appendChild(modeSec);
		body.appendChild(this.buildOperatorSection());

		// 1.5 APN Access Point & PDP / PDU Bearer Protocol Stack
		var initApnMode = (apnCfg.mode || m.apn_mode || st.apn_mode || 'auto') === 'manual' ? 'manual' : 'auto';
		var initApnVal  = String(apnCfg.apn != null ? apnCfg.apn : (m.cfg_apn || st.cfg_apn || ''));
		var initPdpVal  = normPdpType(apnCfg.pdp_type || m.cfg_pdp || st.cfg_pdp || 'IPV4V6');
		var initEthMode = (String(apnCfg.eth_mode || m.cfg_eth_mode || st.cfg_eth_mode || 'router').toLowerCase() === 'bridge') ? 'bridge' : 'router';
		var initAuthVal = String(apnCfg.auth || 'NONE').toUpperCase();
		if (initAuthVal !== 'PAP' && initAuthVal !== 'CHAP' && initAuthVal !== 'BOTH') initAuthVal = 'NONE';
		var initUserVal = String(apnCfg.username || '');
		var livePdpZh   = (initPdpVal === 'Ethernet')
			? (initEthMode === 'bridge' ? 'Ethernet · L2 透传桥接 (5G LAN/TSN)' : 'Ethernet · 三层 NAT 路由')
			: pdpLabelZh(initPdpVal);

		var apnPresets = [
			[ '',      '自动默认 (随卡匹配)' ],
			[ 'cmnet', '移动 cmnet' ],
			[ '3gnet', '联通 3gnet' ],
			[ 'ctnet', '电信 ctnet' ],
			[ 'cbnet', '广电 cbnet' ],
			[ 'cmiot', '物联卡 cmiot' ]
		];

		var syncApnUi = function() {
			var modeEl = document.getElementById('u60-apn-mode');
			var nameEl = document.getElementById('u60-apn-name');
			var pdpEl  = document.getElementById('u60-apn-pdp');
			var ethRow = document.getElementById('u60-apn-eth-row');
			var ethModeEl = document.getElementById('u60-apn-eth-mode');
			var ethHintEl = document.getElementById('u60-apn-eth-hint');
			var authEl = document.getElementById('u60-apn-auth');
			var authRow = document.getElementById('u60-apn-auth-row');
			var md = modeEl ? modeEl.value : 'auto';
			var nm = nameEl ? nameEl.value.trim().toLowerCase() : '';
			var isEth = !!(pdpEl && pdpEl.value === 'Ethernet');
			if (nameEl) {
				nameEl.placeholder = (md === 'auto') ? '自动匹配当前运营商默认 APN' : '例如 cmnet / 3gnet / ctnet / 专网 APN';
			}
			if (ethRow) {
				ethRow.style.display = isEth ? '' : 'none';
			}
			if (ethHintEl && ethModeEl) {
				ethHintEl.style.display = (isEth && ethModeEl.value === 'bridge') ? '' : 'none';
			}
			if (authRow && authEl) {
				authRow.style.display = (authEl.value === 'NONE') ? 'none' : '';
			}
			document.querySelectorAll('.u60-apn-preset').forEach(function(chip) {
				var pv = chip.getAttribute('data-apn') || '';
				var on = (pv === '') ? (md === 'auto') : (md === 'manual' && nm === pv);
				chip.classList.toggle('is-active', on);
			});
		};

		var presetRow = E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' }, [
			E('span', { 'style': 'font-size:12.5px;opacity:0.75;font-weight:600;' }, [ '快捷预设：' ])
		]);
		apnPresets.forEach(function(pr) {
			var pv = pr[0];
			var isAct = (pv === '') ? (initApnMode === 'auto') : (initApnMode === 'manual' && initApnVal.toLowerCase() === pv);
			presetRow.appendChild(E('span', {
				'role': 'button',
				'tabindex': '0',
				'class': 'u60-carrier-chip u60-apn-preset' + (isAct ? ' is-active' : ''),
				'data-apn': pv,
				'click': function() {
					var modeEl = document.getElementById('u60-apn-mode');
					var nameEl = document.getElementById('u60-apn-name');
					if (pv === '') {
						if (modeEl) modeEl.value = 'auto';
						if (nameEl) nameEl.value = '';
					} else {
						if (modeEl) modeEl.value = 'manual';
						if (nameEl) nameEl.value = pv;
					}
					syncApnUi();
				}
			}, [ pr[1] ]));
		});

		var submitApnConfig = function(payload, msgStart) {
			toastInfo(msgStart || '正在保存 APN 与 PDP 承载配置并重拨蜂窝网络...');
			return fs.exec('/usr/bin/u60-ctl', [ 'apn-set', JSON.stringify(payload) ]).then(function(res) {
				var j = {};
				try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
				if (j && j.ok) {
					self.apnHasPassword = !!j.has_password;
					var passEl = document.getElementById('u60-apn-pass');
					if (passEl) {
						passEl.value = '';
						passEl.placeholder = self.apnHasPassword ? '已保存密码（留空保持不变）' : '无密码可留空';
					}
					var pdpTxt = (j.pdp_type === 'Ethernet')
						? (j.eth_mode === 'bridge' ? 'Ethernet · L2 透传桥接' : 'Ethernet · 三层 NAT 路由')
						: pdpLabelZh(j.pdp_type);
					var apnTxt = (j.mode === 'manual' && j.apn) ? j.apn : '自动默认';
					if (j.profile_sync === 'session_only' && j.mode === 'manual' && j.pdp_type !== 'Ethernet') {
						toastInfo('已保存拨号 APN；未确认可安全写入的默认数据配置，未修改基带 CID。');
					} else if (j.apply === 'unchanged') {
						toastInfo('APN 与承载配置未变更，保持当前连接无需重拨');
					} else if (j.apply === 'deferred') {
						toastInfo('APN [' + apnTxt + '] 已保存，将在恢复移动数据后自动应用');
					} else {
						toastInfo('已应用 APN [' + apnTxt + '] · 承载协议 [' + pdpTxt + ']，正在重新拨号...');
						window.setTimeout(function() { self.refreshAllFromState(false); }, 3200);
					}
				} else {
					ui.addNotification(null, E('p', 'APN / PDP 配置保存失败：' + ((j && j.error) || (res && res.stderr) || '')), 'warning');
				}
			}).catch(function(err) {
				ui.addNotification(null, E('p', 'APN / PDP 请求异常：' + (err && err.message ? err.message : err)), 'danger');
			});
		};

		var apnSec = E('div', { 'class': 'cbi-section u60-lk-sec' }, [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ 'APN 接入点与 PDP 承载协议' ]),
				E('span', { 'style': 'font-size:12px;opacity:0.84;' }, [
					'当前生效：',
					E('b', { 'id': 'u60-apn-live-meta' }, [ (m.data_apn || apnCfg.live_apn || m.dnn || '自动默认') + ' · ' + livePdpZh ])
				])
			]),
			presetRow,
			E('div', { 'class': 'u60-form-grid' }, [
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ 'APN 匹配模式' ]),
					E('select', {
						'id': 'u60-apn-mode',
						'class': 'cbi-input-select',
						'style': 'width:100%;',
						'change': function() {
							var nameEl = document.getElementById('u60-apn-name');
							if (this.value === 'auto' && nameEl) nameEl.value = '';
							syncApnUi();
						}
					}, [
						E('option', { 'value': 'auto',   'selected': initApnMode === 'auto'   ? '' : null }, [ '自动默认 (随 SIM 卡匹配)' ]),
						E('option', { 'value': 'manual', 'selected': initApnMode === 'manual' ? '' : null }, [ '手动指定自定义 APN' ])
					])
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '接入点名称 (APN)' ]),
					E('input', {
						'id': 'u60-apn-name',
						'type': 'text',
						'class': 'cbi-input-text',
						'style': 'width:100%;',
						'placeholder': initApnMode === 'auto' ? '自动匹配当前运营商默认 APN' : '例如 cmnet / 3gnet / ctnet / 专网 APN',
						'value': initApnMode === 'manual' ? initApnVal : '',
						'input': function() {
							var modeEl = document.getElementById('u60-apn-mode');
							if (this.value.trim() !== '' && modeEl && modeEl.value !== 'manual') {
								modeEl.value = 'manual';
							}
							syncApnUi();
						}
					})
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ 'PDP 承载协议栈' ]),
					E('select', {
						'id': 'u60-apn-pdp',
						'class': 'cbi-input-select',
						'style': 'width:100%;',
						'change': syncApnUi
					}, [
						E('option', { 'value': 'IPV4V6',   'selected': initPdpVal === 'IPV4V6'   ? '' : null }, [ 'IPv4 / IPv6 双栈 (推荐)' ]),
						E('option', { 'value': 'IP',       'selected': initPdpVal === 'IP'       ? '' : null }, [ '仅 IPv4 (单栈)' ]),
						E('option', { 'value': 'IPV6',     'selected': initPdpVal === 'IPV6'     ? '' : null }, [ '仅 IPv6 (单栈)' ]),
						E('option', { 'value': 'Ethernet', 'selected': initPdpVal === 'Ethernet' ? '' : null }, [ 'Ethernet (5G 二层以太网承载)' ])
					])
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '专网鉴权方式' ]),
					E('select', {
						'id': 'u60-apn-auth',
						'class': 'cbi-input-select',
						'style': 'width:100%;',
						'change': syncApnUi
					}, [
						E('option', { 'value': 'NONE', 'selected': initAuthVal === 'NONE' ? '' : null }, [ '无鉴权 (NONE · 常规手机卡)' ]),
						E('option', { 'value': 'PAP',  'selected': initAuthVal === 'PAP'  ? '' : null }, [ 'PAP 鉴权' ]),
						E('option', { 'value': 'CHAP', 'selected': initAuthVal === 'CHAP' ? '' : null }, [ 'CHAP 鉴权' ]),
						E('option', { 'value': 'BOTH', 'selected': initAuthVal === 'BOTH' ? '' : null }, [ 'PAP / CHAP 自动' ])
					])
				])
			]),
			E('div', {
				'id': 'u60-apn-eth-row',
				'style': (initPdpVal === 'Ethernet') ? 'margin-top:8px;' : 'display:none;margin-top:8px;'
			}, [
				E('div', { 'class': 'u60-form-grid' }, [
					E('div', {}, [
						E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ 'Ethernet 业务转发模式' ]),
						E('select', {
							'id': 'u60-apn-eth-mode',
							'class': 'cbi-input-select',
							'style': 'width:100%;',
							'change': syncApnUi
						}, [
							E('option', { 'value': 'router', 'selected': initEthMode !== 'bridge' ? '' : null }, [ '三层 NAT 路由（默认 · rmnet_eth0 DHCP 上网）' ]),
							E('option', { 'value': 'bridge', 'selected': initEthMode === 'bridge' ? '' : null }, [ 'L2 二层透明桥接（5G LAN / TSN / 非 IP 工业协议）' ])
						])
					])
				]),
				E('p', {
					'id': 'u60-apn-eth-hint',
					'class': 'u60-lk-sub',
					'style': (initPdpVal === 'Ethernet' && initEthMode === 'bridge') ? 'margin-top:6px;color:#d97706;' : 'display:none;margin-top:6px;color:#d97706;'
				}, [
					'提示：L2 透明桥接会将 rmnet_eth0 直接桥入 br-lan（自动开启 promisc、group_fwd_mask=0xfff8 透传 gPTP/LLDP 及 VLAN/工业非 IP 帧），同时暂停本地 LAN DHCP/RA、IPA 硬件 NAT 与 OpenClash。设备仍保留 192.168.0.1 管理 IP（需切回时可在终端设静态 192.168.0.x 访问），切回路由模式或 IP 协议栈将自动还原。'
				])
			]),
			E('div', {
				'id': 'u60-apn-auth-row',
				'class': 'u60-form-grid',
				'style': (initAuthVal === 'NONE') ? 'display:none;' : ''
			}, [
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '鉴权用户名 (Username)' ]),
					E('input', {
						'id': 'u60-apn-user',
						'type': 'text',
						'class': 'cbi-input-text',
						'style': 'width:100%;',
						'placeholder': '专网 / 物联卡 APN 用户名',
						'value': initUserVal
					})
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '鉴权密码 (Password)' ]),
					E('input', {
						'id': 'u60-apn-pass',
						'type': 'password',
						'class': 'cbi-input-text',
						'style': 'width:100%;',
						'placeholder': this.apnHasPassword ? '已保存密码（留空保持不变）' : '专网 / 物联卡 APN 密码',
						'value': ''
					})
				])
			]),
			E('div', { 'style': 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:4px;' }, [
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-save',
					'click': function() {
						var mode = document.getElementById('u60-apn-mode').value;
						var apn  = document.getElementById('u60-apn-name').value.trim();
						var pdp  = document.getElementById('u60-apn-pdp').value;
						var ethModeEl = document.getElementById('u60-apn-eth-mode');
						var ethMode = (pdp === 'Ethernet' && ethModeEl && ethModeEl.value === 'bridge') ? 'bridge' : 'router';
						var auth = document.getElementById('u60-apn-auth').value;
						var user = document.getElementById('u60-apn-user').value.trim();
						var pass = document.getElementById('u60-apn-pass').value;
						if (mode === 'manual' && !apn) {
							ui.addNotification(null, E('p', '手动指定模式下请填写接入点名称 (APN)，或切换回自动默认'), 'warning');
							return;
						}
						if (apn && !/^[A-Za-z0-9._-]+$/.test(apn)) {
							ui.addNotification(null, E('p', 'APN 名称仅允许包含字母、数字、点 (.)、下划线 (_) 与连字符 (-)'), 'warning');
							return;
						}
						return submitApnConfig({
							mode: mode,
							apn: (mode === 'manual') ? apn : '',
							pdp_type: pdp,
							eth_mode: ethMode,
							auth: auth,
							username: (auth === 'NONE') ? '' : user,
							password: (auth === 'NONE') ? '' : pass,
							keep_password: (auth !== 'NONE' && pass === '' && self.apnHasPassword)
						});
					}
				}, [ '应用 APN 与承载配置' ]),
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-neutral',
					'click': function() {
						document.getElementById('u60-apn-mode').value = 'auto';
						document.getElementById('u60-apn-name').value = '';
						document.getElementById('u60-apn-pdp').value  = 'IPV4V6';
						var emEl = document.getElementById('u60-apn-eth-mode');
						if (emEl) emEl.value = 'router';
						document.getElementById('u60-apn-auth').value = 'NONE';
						document.getElementById('u60-apn-user').value = '';
						document.getElementById('u60-apn-pass').value = '';
						syncApnUi();
						return submitApnConfig({
							mode: 'auto',
							apn: '',
							pdp_type: 'IPV4V6',
							eth_mode: 'router',
							auth: 'NONE',
							username: '',
							password: ''
						}, '正在恢复默认自动 APN 与 IPv4/IPv6 双栈承载...');
					}
				}, [ '恢复默认自动双栈' ])
			]),
			E('p', { 'class': 'u60-lk-sub' }, [
				'修改 APN 或 PDP 承载协议栈后，蜂窝数据会话将自动重拨生效；支持 IPv4/IPv6 双栈、单栈以及 3GPP 5G SA 二层 Ethernet PDU 会话承载 (rmnet_eth0)。'
			])
		]);
		body.appendChild(apnSec);

		// 2. Interactive Band Lock
		var makeBandPills = function(bands, prefix, activeMap, campedMap, clsName) {
			var box = E('div', { 'class': 'u60-band-group' });
			var hasBase = Object.keys(activeMap).length > 0;
			bands.forEach(function(b) {
				var isOn = hasBase ? !!activeMap[b] : false;
				var isCamp = !!campedMap[b];
				var pill = E('span', {
					'role': 'checkbox',
					'tabindex': '0',
					'class': 'u60-band-pill ' + clsName + (isOn ? ' is-on' : '') + (isCamp ? ' is-camped' : ''),
					'data-band': String(b),
					'title': isCamp ? ('当前正在驻留/聚合频段 ' + prefix + b) : ('点击启用或禁用 ' + prefix + b),
					'click': function() {
						pill.classList.toggle('is-on');
					}
				}, [
					E('span', { 'class': 'u60-band-dot' }),
					E('span', {}, [ prefix + b ])
				]);
				box.appendChild(pill);
			});
			return box;
		};

		var visLteMap = {}, visNrMap = {};
		LTE_BANDS.forEach(function(b) { visLteMap[b] = true; });
		NR_BANDS.forEach(function(b) { visNrMap[b] = true; });

		var bandSec = E('div', { 'class': 'cbi-section u60-lk-sec' }, [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ '4G LTE / 5G NR 频段锁定' ]),
				E('div', { 'style': 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;opacity:0.84;' }, [
					E('span', {}, [ '当前主载波：', E('b', { 'id': 'u60-lk-camp-meta' }, [ (m.band || '--') + ' (' + (m.bandwidth_mhz || 0) + ' MHz)' ]) ]),
					E('span', { 'style': 'display:inline-flex;align-items:center;gap:5px;' }, [
						E('span', { 'style': 'width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block;' }),
						'绿框绿点代表当前驻留/聚合频段'
					])
				])
			]),
			E('div', { 'style': 'font-weight:700;font-size:13px;' }, [ '5G NR 频段（自动保留未展示频段与独立 NSA 偏好）' ]),
			makeBandPills(NR_BANDS, 'n', activeSa, camped.nr, 'u60-nr-pill'),
			E('div', { 'style': 'font-weight:700;font-size:13px;margin-top:4px;' }, [ '4G LTE 频段' ]),
			makeBandPills(LTE_BANDS, 'B', activeLte, camped.lte, 'u60-lte-pill'),
			E('div', { 'style': 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:4px;' }, [
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-save',
					'click': function() {
						var base = self.bandBaseline || { lte: {}, sa: {}, nsa: {} };
						var hasLteBase = Object.keys(base.lte || {}).length > 0;
						var hasSaBase  = Object.keys(base.sa || {}).length > 0;
						var hasNsaBase = Object.keys(base.nsa || {}).length > 0;
						if (!hasLteBase && !hasSaBase && !hasNsaBase) {
							ui.addNotification(null, E('p', '当前尚未读取到基带现有频段掩码，已停止套用以免覆盖原有频段偏好。请等待状态刷新后再试。'), 'warning');
							return;
						}

						var selNrMap = {}, selLteMap = {};
						document.querySelectorAll('.u60-nr-pill.is-on').forEach(function(el) {
							var b = Number(el.getAttribute('data-band'));
							if (b > 0) selNrMap[b] = true;
						});
						document.querySelectorAll('.u60-lte-pill.is-on').forEach(function(el) {
							var b = Number(el.getAttribute('data-band'));
							if (b > 0) selLteMap[b] = true;
						});

						var lteVisChanged = hasLteBase && LTE_BANDS.some(function(b) { return !!selLteMap[b] !== !!base.lte[b]; });
						var nrVisChanged  = hasSaBase  && NR_BANDS.some(function(b) { return !!selNrMap[b] !== !!base.sa[b]; });

						if ((!hasLteBase && Object.keys(selLteMap).length > 0) || (!hasSaBase && Object.keys(selNrMap).length > 0)) {
							ui.addNotification(null, E('p', '部分频段列表基线缺漏，无法安全合并未展示频段，请刷新页面后再试。'), 'warning');
							return;
						}

						if (!lteVisChanged && !nrVisChanged && !self.nrPresetApplied) {
							toastInfo('频段勾选未发生变更，已保持基带现有 LTE / SA / NSA 频段偏好');
							return;
						}

						var nextLteMap = {};
						Object.keys(base.lte || {}).forEach(function(k) {
							var b = Number(k);
							if (b > 0 && !visLteMap[b]) nextLteMap[b] = true;
						});
						LTE_BANDS.forEach(function(b) { if (selLteMap[b]) nextLteMap[b] = true; });

						var nextSaMap = {};
						Object.keys(base.sa || {}).forEach(function(k) {
							var b = Number(k);
							if (b > 0 && !visNrMap[b]) nextSaMap[b] = true;
						});
						NR_BANDS.forEach(function(b) { if (selNrMap[b]) nextSaMap[b] = true; });

						var nextNsaMap = {};
						if (hasNsaBase) {
							Object.keys(base.nsa).forEach(function(k) {
								var b = Number(k);
								if (b > 0 && (!visNrMap[b] || !self.nrPresetApplied))
									nextNsaMap[b] = true;
							});
							NR_BANDS.forEach(function(b) {
								if (self.nrPresetApplied) {
									if (selNrMap[b]) nextNsaMap[b] = true;
								} else if (!!selNrMap[b] !== !!base.sa[b]) {
									if (selNrMap[b]) nextNsaMap[b] = true;
									else delete nextNsaMap[b];
								}
							});
						}

						var lteArg = (!bandMapsEqual(nextLteMap, base.lte)) ? bandMapToCsv(nextLteMap) : 'keep';
						var saArg  = (!bandMapsEqual(nextSaMap, base.sa))   ? bandMapToCsv(nextSaMap)  : 'keep';
						var nsaArg = (hasNsaBase && (nrVisChanged || self.nrPresetApplied) && !bandMapsEqual(nextNsaMap, base.nsa))
							? bandMapToCsv(nextNsaMap)
							: 'keep';

						if ((lteArg === '') || (saArg === '') || (nsaArg === '')) {
							ui.addNotification(null, E('p', '每一类工作制式请至少保留一个可用频段（若只需纯 5G SA 或纯 4G，请在上方切换首选网络制式）'), 'warning');
							return;
						}
						if (lteArg === 'keep' && saArg === 'keep' && nsaArg === 'keep') {
							toastInfo('频段配置未发生变更，无需写入');
							return;
						}

						toastInfo('正在写入 QMI NAS 频段掩码...');
						return fs.exec('/usr/bin/u60-ctl', [ 'set-bands', lteArg, saArg, nsaArg ]).then(function(res) {
							parseExecJson(res, '频段掩码写入失败');
							if (lteArg !== 'keep') base.lte = nextLteMap;
							if (saArg !== 'keep')  base.sa  = nextSaMap;
							if (nsaArg !== 'keep') base.nsa = nextNsaMap;
							self.bandBaseline = base;
							self.nrPresetApplied = false;
							toastInfo('频段配置已生效：LTE=[' + lteArg + '] · SA=[' + saArg + '] · NSA=[' + nsaArg + ']');
							window.setTimeout(function() { self.refreshAllFromState(true); }, 1800);
						}).catch(function(err) {
							ui.addNotification(null, E('p', '频段配置失败：' + (err && err.message ? err.message : err)), 'warning');
						});
					}
				}, [ '应用频段配置' ]),
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-neutral',
					'click': function() {
						self.nrPresetApplied = true;
						document.querySelectorAll('.u60-nr-pill, .u60-lte-pill').forEach(function(el) { el.classList.add('is-on'); });
					}
				}, [ '全选常用频段' ]),
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-neutral',
					'click': function() {
						self.nrPresetApplied = true;
						var goldNr = { 1: 1, 28: 1, 41: 1, 78: 1 };
						var goldLte = { 1: 1, 3: 1, 5: 1, 8: 1 };
						document.querySelectorAll('.u60-nr-pill').forEach(function(el) {
							el.classList.toggle('is-on', !!goldNr[Number(el.getAttribute('data-band'))]);
						});
						document.querySelectorAll('.u60-lte-pill').forEach(function(el) {
							el.classList.toggle('is-on', !!goldLte[Number(el.getAttribute('data-band'))]);
						});
					}
				}, [ '国内主力频段预设' ])
			]),
			E('p', { 'class': 'u60-lk-sub' }, [
				'仅展示国内常用频段并随 SIM 卡策略回显生效项；如需启用含海外漫游在内的全部硬件频段，请点击右上角「恢复默认全频段并解锁小区」。'
			])
		]);
		body.appendChild(bandSec);

		// 3. Physical Cell Lock (PCI + ARFCN)
		var defRat = cl.lte_locked ? 'LTE' : (cl.nr_locked ? 'NR5G' : (String(m.rat || '').indexOf('4G') >= 0 ? 'LTE' : 'NR5G'));
		var initArfcn = cl.nr_locked ? Number(cl.nr_arfcn || 0) : (cl.lte_locked ? Number(cl.lte_earfcn || 0) : Number(m.arfcn || 0));
		var defScs = cl.nr_locked ? Number(cl.nr_scs || 30) : ((initArfcn >= 100000 && initArfcn < 460000) ? 15 : 30);
		var initBand = inferBandByRatArfcn(defRat, initArfcn);

		var cellSec = E('div', { 'class': 'cbi-section u60-lk-sec' }, [
			E('div', { 'class': 'u60-lk-sec-hdr' }, [
				E('div', { 'class': 'u60-lk-sec-title' }, [ '物理小区锁定 (PCI + ARFCN)' ]),
				E('span', { 'id': 'u60-lock-band-hint', 'style': 'font-size:12px;opacity:0.75;' }, [
					(initArfcn > 0 && initBand > 0)
						? ('自动识别频段：' + (defRat === 'LTE' ? ('4G B' + initBand) : ('5G n' + initBand + ' · SCS ' + defScs + ' kHz')))
						: '输入频点后将自动推断所属 4G/5G 频段与子载波间隔'
				])
			]),
			E('div', { 'id': 'u60-lk-cell-banner' }, [ this.buildCellLockBanner(st) ]),
			E('div', { 'id': 'u60-lk-carriers' }, [ this.buildCarrierQuickFill(m) ]),
			E('div', { 'class': 'u60-form-grid' }, [
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '接入制式' ]),
					E('select', {
						'id': 'u60-lock-rat',
						'class': 'cbi-input-select',
						'style': 'width:100%;',
						'change': function() { self.updateArfcnPreview(); }
					}, [
						E('option', { 'value': 'NR5G', 'selected': defRat === 'NR5G' ? '' : null }, [ '5G NR (SA)' ]),
						E('option', { 'value': 'LTE',  'selected': defRat === 'LTE'  ? '' : null }, [ '4G LTE' ])
					])
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '物理小区标识 (PCI)' ]),
					E('input', {
						'id': 'u60-lock-pci',
						'type': 'number',
						'class': 'cbi-input-text',
						'style': 'width:100%;',
						'placeholder': String(m.pci != null ? m.pci : 0),
						'value': cl.nr_locked ? String(cl.nr_pci) : (cl.lte_locked ? String(cl.lte_pci) : String(m.pci != null ? m.pci : ''))
					})
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '下行频点 (NR-ARFCN / EARFCN)' ]),
					E('input', {
						'id': 'u60-lock-arfcn',
						'type': 'number',
						'class': 'cbi-input-text',
						'style': 'width:100%;',
						'placeholder': String(m.arfcn || 504990),
						'value': cl.nr_locked ? String(cl.nr_arfcn) : (cl.lte_locked ? String(cl.lte_earfcn) : String(m.arfcn || '')),
						'input': function() { self.updateArfcnPreview(); },
						'change': function() { self.updateArfcnPreview(); }
					})
				]),
				E('div', {}, [
					E('label', { 'style': 'display:block;font-size:12px;margin-bottom:6px;font-weight:600;' }, [ '5G 子载波间隔 (SCS)' ]),
					E('select', {
						'id': 'u60-lock-scs',
						'class': 'cbi-input-select',
						'style': 'width:100%;',
						'change': function() { self.updateArfcnPreview(); }
					}, [
						E('option', { 'value': '30', 'selected': defScs === 30 ? '' : null }, [ '30 kHz (TDD n41/n78/n79)' ]),
						E('option', { 'value': '15', 'selected': defScs === 15 ? '' : null }, [ '15 kHz (FDD n1/n3/n8/n28)' ])
					])
				])
			]),
			E('div', { 'style': 'display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;' }, [
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-action',
					'click': function() {
						var rat = document.getElementById('u60-lock-rat').value;
						var pci = document.getElementById('u60-lock-pci').value.trim();
						var arfcn = document.getElementById('u60-lock-arfcn').value.trim();
						var scs = document.getElementById('u60-lock-scs').value;
						if (pci === '' || !arfcn) {
							ui.addNotification(null, E('p', '请填写完整的 PCI 与 ARFCN 频点'), 'warning');
							return;
						}
						var band = inferBandByRatArfcn(rat, arfcn);
						toastInfo('正在写入物理小区锁 (频段 + PCI + 频点) 并触发基带重搜驻留...');
						return fs.exec('/usr/bin/u60-ctl', [ 'lock-cell', rat, pci, arfcn, scs, String(band) ]).then(function(res) {
							var j = {};
							try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
							if (j.ok) {
								var useArfcn = j.arfcn || arfcn;
								var waitMs = (j.via === 'qmi_nas') ? 2600 : 4800;
								toastInfo('已锁定 ' + rat + ' 小区 (PCI ' + pci + ' / 频点 ' + useArfcn + ')，正在切换驻留...');
								window.setTimeout(function() {
									fs.exec('/usr/bin/u60-ctl', [ 'refresh' ]).finally(function() {
										self.refreshAllFromState(false);
									});
								}, waitMs);
							} else {
								ui.addNotification(null, E('p', '小区锁定失败：' + ((j && j.error) || (res && res.stdout) || '')), 'warning');
							}
						}).catch(function(err) {
							ui.addNotification(null, E('p', '小区锁定请求异常：' + (err && err.message ? err.message : err)), 'danger');
						});
					}
				}, [ '锁定指定小区' ]),
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-reset',
					'click': function() { self.doUnlockCell((self.lastState && self.lastState.modem && self.lastState.modem.cell_lock) || {}); }
				}, [ '解除小区锁定' ])
			])
		]);
		body.appendChild(cellSec);

		poll.add(function() {
			return self.fetchState().then(function(fresh) {
				self.lastState = fresh;
				if (self.simPending) {
					var fm = fresh.modem || {};
					var fcur = fm.current_sim || fresh.current_sim || '';
					if (fcur === self.simTarget && fm.registered) {
						self.simPending = false;
					}
				}
				self.updateLiveRegions(fresh);
			});
		}, 4);

		return root;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
