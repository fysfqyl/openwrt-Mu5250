'use strict';
'require view';
'require dom';
'require fs';
'require poll';
'require ui';

var ACTIVE_TAB_KEY = 'u60_tools_active_tab_v2';

var TOOLS_CSS = [
	'html { scrollbar-gutter: stable; }',
	'#maincontent > .container { max-width: none !important; }',
	'#view { width: 100% !important; max-width: none !important; }',
	'#u60-tools-app {',
	'  --ut-bg: #f6f8fb;',
	'  --ut-card: #ffffff;',
	'  --ut-card-sub: #f8fafc;',
	'  --ut-border: rgba(15, 23, 42, 0.08);',
	'  --ut-border-strong: rgba(15, 23, 42, 0.15);',
	'  --ut-text: #0f172a;',
	'  --ut-muted: #64748b;',
	'  --ut-subtle: #94a3b8;',
	'  --ut-hover: #f1f5f9;',
	'  --ut-tint-bg: rgba(2, 132, 199, 0.07);',
	'  --ut-tint-border: rgba(2, 132, 199, 0.35);',
	'  --ut-primary: #0284c7;',
	'  --ut-primary-hover: #0369a1;',
	'  --ut-green: #10b981;',
	'  --ut-red: #ef4444;',
	'  --ut-amber: #f59e0b;',
	'  --ut-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.03);',
	'  color: var(--ut-text);',
	'  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;',
	'  width: 100%;',
	'  display: flex;',
	'  flex-direction: column;',
	'}',
	'#u60-tools-app.ut-dark {',
	'  --ut-bg: #0f172a;',
	'  --ut-card: #1e293b;',
	'  --ut-card-sub: rgba(15, 23, 42, 0.48);',
	'  --ut-border: rgba(148, 163, 184, 0.16);',
	'  --ut-border-strong: rgba(148, 163, 184, 0.28);',
	'  --ut-text: #f1f5f9;',
	'  --ut-muted: #94a3b8;',
	'  --ut-subtle: #64748b;',
	'  --ut-hover: rgba(255, 255, 255, 0.06);',
	'  --ut-tint-bg: rgba(14, 165, 233, 0.12);',
	'  --ut-tint-border: rgba(56, 189, 248, 0.42);',
	'  --ut-primary: #0ea5e9;',
	'  --ut-primary-hover: #38bdf8;',
	'  --ut-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);',
	'}',
	'#u60-tools-app * { box-sizing: border-box; }',
	'.ut-tabs {',
	'  width: 100%;',
	'  height: 52px;',
	'  display: flex;',
	'  align-items: stretch;',
	'  gap: 6px;',
	'  border: 1px solid var(--ut-border);',
	'  background: var(--ut-card);',
	'  padding: 0 18px;',
	'  border-radius: 16px 16px 0 0;',
	'  overflow-x: auto;',
	'  scrollbar-width: none;',
	'}',
	'.ut-tabs::-webkit-scrollbar { display: none; }',
	'.ut-tab-btn {',
	'  appearance: none;',
	'  height: 100% !important;',
	'  min-height: 0 !important;',
	'  background: transparent !important;',
	'  border: none !important;',
	'  border-bottom: 2.5px solid transparent !important;',
	'  border-radius: 0 !important;',
	'  box-shadow: none !important;',
	'  color: var(--ut-muted);',
	'  font-size: 14px;',
	'  font-weight: 600;',
	'  line-height: 1.2 !important;',
	'  padding: 0 18px !important;',
	'  cursor: pointer;',
	'  display: inline-flex;',
	'  align-items: center;',
	'  gap: 8px;',
	'  white-space: nowrap;',
	'  transition: color 0.15s ease, border-color 0.15s ease;',
	'}',
	'.ut-tab-btn:hover { color: var(--ut-text); background: transparent !important; }',
	'.ut-tab-btn.is-active {',
	'  color: var(--ut-text) !important;',
	'  border-bottom-color: var(--ut-primary) !important;',
	'}',
	'.ut-tab-badge {',
	'  display: inline-flex;',
	'  align-items: center;',
	'  justify-content: center;',
	'  min-width: 18px;',
	'  height: 18px;',
	'  padding: 0 6px;',
	'  border-radius: 999px;',
	'  font-size: 11px;',
	'  font-weight: 700;',
	'  color: #fff;',
	'  background: var(--ut-red);',
	'  line-height: 1;',
	'}',
	'.ut-dot {',
	'  width: 8px;',
	'  height: 8px;',
	'  border-radius: 50%;',
	'  display: inline-block;',
	'  flex-shrink: 0;',
	'}',
	'.ut-body {',
	'  width: 100%;',
	'  background: var(--ut-bg);',
	'  border: 1px solid var(--ut-border);',
	'  border-top: none;',
	'  border-radius: 0 0 16px 16px;',
	'  padding: 24px 26px 28px;',
	'  min-height: 560px;',
	'}',
	'@media (max-width: 760px) {',
	'  .ut-body { padding: 16px 14px 22px; }',
	'}',
	'.ut-pane { display: none; flex-direction: column; gap: 18px; }',
	'.ut-pane.is-active { display: flex; }',
	'.ut-page-head {',
	'  display: flex;',
	'  justify-content: space-between;',
	'  align-items: center;',
	'  flex-wrap: wrap;',
	'  gap: 12px;',
	'}',
	'#u60-tools-app h2, #u60-tools-app h3,',
	'#u60-tools-app .ut-page-title, #u60-tools-app .ut-card-title {',
	'  padding: 0 !important;',
	'  background: transparent !important;',
	'  border: none !important;',
	'  border-radius: 0 !important;',
	'  box-shadow: none !important;',
	'}',
	'.ut-page-title {',
	'  margin: 0 0 4px 0;',
	'  font-size: 20px;',
	'  font-weight: 700;',
	'  line-height: 1.35;',
	'  color: var(--ut-text);',
	'  letter-spacing: -0.01em;',
	'}',
	'.ut-page-sub {',
	'  margin: 0;',
	'  font-size: 13px;',
	'  color: var(--ut-muted);',
	'}',
	'.ut-card {',
	'  background: var(--ut-card);',
	'  border: 1px solid var(--ut-border);',
	'  border-radius: 16px;',
	'  padding: 20px 22px;',
	'  box-shadow: var(--ut-shadow);',
	'}',
	'.ut-card-title {',
	'  margin: 0;',
	'  font-size: 15.5px;',
	'  font-weight: 700;',
	'  line-height: 1.35;',
	'  color: var(--ut-text);',
	'}',
	'.ut-card-desc {',
	'  margin: 4px 0 0;',
	'  font-size: 12.5px;',
	'  color: var(--ut-muted);',
	'  line-height: 1.5;',
	'}',
	'.ut-pill {',
	'  display: inline-flex;',
	'  align-items: center;',
	'  gap: 6px;',
	'  padding: 4px 11px;',
	'  border-radius: 999px;',
	'  font-size: 12px;',
	'  font-weight: 600;',
	'  background: var(--ut-card-sub);',
	'  border: 1px solid var(--ut-border-strong);',
	'  color: var(--ut-muted);',
	'}',
	'.ut-pill.is-green { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.32); color: #10b981; }',
	'.ut-pill.is-amber { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.36); color: #d97706; }',
	'#u60-tools-app.ut-dark .ut-pill.is-amber { color: #fbbf24; }',
	'.ut-pill.is-red { background: #ef4444; border-color: #ef4444; color: #fff; }',
	'.ut-pill.is-blue { background: rgba(2, 132, 199, 0.12); border-color: rgba(2, 132, 199, 0.3); color: var(--ut-primary); }',
	'#u60-tools-app .ut-btn {',
	'  appearance: none;',
	'  height: 38px !important;',
	'  min-height: 38px !important;',
	'  padding: 0 15px !important;',
	'  border-radius: 10px !important;',
	'  border: 1px solid var(--ut-border-strong) !important;',
	'  background: var(--ut-card) !important;',
	'  color: var(--ut-text) !important;',
	'  font-size: 13px !important;',
	'  font-weight: 600 !important;',
	'  line-height: 1.2 !important;',
	'  display: inline-flex;',
	'  align-items: center;',
	'  justify-content: center;',
	'  gap: 6px;',
	'  cursor: pointer;',
	'  white-space: nowrap;',
	'  transition: all 0.14s ease;',
	'}',
	'#u60-tools-app .ut-btn:hover { background: var(--ut-hover) !important; }',
	'#u60-tools-app .ut-btn:active { transform: scale(0.98); }',
	'#u60-tools-app .ut-btn:disabled { opacity: 0.5; cursor: not-allowed; }',
	'#u60-tools-app .ut-btn.ut-btn-sm { height: 30px !important; min-height: 30px !important; padding: 0 11px !important; font-size: 12px !important; border-radius: 8px !important; }',
	'#u60-tools-app .ut-btn.ut-btn-primary { background: var(--ut-primary) !important; border-color: var(--ut-primary) !important; color: #fff !important; }',
	'#u60-tools-app .ut-btn.ut-btn-primary:hover { background: var(--ut-primary-hover) !important; border-color: var(--ut-primary-hover) !important; }',
	'#u60-tools-app .ut-btn.ut-btn-danger { background: rgba(239, 68, 68, 0.09) !important; border-color: rgba(239, 68, 68, 0.28) !important; color: var(--ut-red) !important; }',
	'#u60-tools-app .ut-btn.ut-btn-danger:hover { background: var(--ut-red) !important; border-color: var(--ut-red) !important; color: #fff !important; }',
	'.ut-input, .ut-select, .ut-textarea {',
	'  width: 100% !important;',
	'  max-width: none !important;',
	'  border: 1px solid var(--ut-border-strong) !important;',
	'  background-color: var(--ut-card-sub) !important;',
	'  color: var(--ut-text) !important;',
	'  border-radius: 10px !important;',
	'  padding: 0 13px !important;',
	'  height: 40px !important;',
	'  font-size: 13.5px !important;',
	'  line-height: 1.35 !important;',
	'  outline: none !important;',
	'  box-shadow: none !important;',
	'  transition: border-color 0.15s ease, background-color 0.15s ease;',
	'}',
	'.ut-input, .ut-textarea { background-image: none !important; }',
	'.ut-select {',
	'  appearance: none !important;',
	'  -webkit-appearance: none !important;',
	'  padding: 0 30px 0 11px !important;',
	'  cursor: pointer;',
	'  background-image: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'14\' height=\'14\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2394a3b8\' stroke-width=\'2.4\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpolyline points=\'6 9 12 15 18 9\'/%3E%3C/svg%3E") !important;',
	'  background-repeat: no-repeat !important;',
	'  background-position: right 10px center !important;',
	'  background-size: 14px 14px !important;',
	'}',
	'.ut-textarea {',
	'  height: auto !important;',
	'  min-height: 96px !important;',
	'  padding: 10px 13px !important;',
	'  line-height: 1.55 !important;',
	'  resize: vertical;',
	'}',
	'.ut-input:focus, .ut-select:focus, .ut-textarea:focus {',
	'  border-color: var(--ut-primary) !important;',
	'  background-color: var(--ut-card) !important;',
	'}',
	'.ut-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important; font-size: 13px !important; }',
	'.ut-label {',
	'  display: block;',
	'  font-size: 12.5px;',
	'  font-weight: 600;',
	'  color: var(--ut-text);',
	'  margin-bottom: 6px;',
	'}',
	'.ut-hint {',
	'  font-size: 11.5px;',
	'  color: var(--ut-muted);',
	'  margin-top: 5px;',
	'  line-height: 1.45;',
	'}',
	'/* iOS Switch */',
	'.ut-switch {',
	'  position: relative;',
	'  display: inline-block;',
	'  width: 44px;',
	'  height: 25px;',
	'  flex-shrink: 0;',
	'  cursor: pointer;',
	'  margin: 0;',
	'}',
	'#u60-tools-app .ut-switch input[type="checkbox"] { opacity: 0 !important; width: 0 !important; height: 0 !important; min-height: 0 !important; position: absolute !important; top: 0 !important; right: 0 !important; margin: 0 !important; padding: 0 !important; pointer-events: none; }',
	'#u60-tools-app input[type="radio"] { width: 16px !important; height: 16px !important; min-height: 0 !important; padding: 0 !important; margin: 0 !important; position: static !important; top: auto !important; right: auto !important; accent-color: var(--ut-primary); cursor: pointer; }',
	'.ut-slider {',
	'  position: absolute;',
	'  inset: 0;',
	'  background: rgba(148, 163, 184, 0.38);',
	'  border-radius: 999px;',
	'  transition: background 0.2s ease;',
	'}',
	'.ut-slider::before {',
	'  content: "";',
	'  position: absolute;',
	'  width: 21px;',
	'  height: 21px;',
	'  left: 2px;',
	'  top: 2px;',
	'  border-radius: 50%;',
	'  background: #ffffff;',
	'  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);',
	'  transition: transform 0.2s cubic-bezier(0.2, 0.85, 0.32, 1.05);',
	'}',
	'.ut-switch input:checked + .ut-slider { background: var(--ut-green); }',
	'.ut-switch input:checked + .ut-slider::before { transform: translateX(19px); }',
	'/* Layouts */',
	'.ut-sms-grid {',
	'  display: grid;',
	'  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.85fr);',
	'  gap: 20px;',
	'  align-items: start;',
	'}',
	'.ut-two-col {',
	'  display: grid;',
	'  grid-template-columns: repeat(2, minmax(0, 1fr));',
	'  gap: 20px;',
	'  align-items: start;',
	'}',
	'.ut-chan-grid {',
	'  display: grid;',
	'  grid-template-columns: repeat(4, minmax(0, 1fr));',
	'  gap: 12px;',
	'  align-items: stretch;',
	'}',
	'@media (max-width: 1180px) {',
	'  .ut-chan-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }',
	'}',
	'@media (max-width: 1024px) {',
	'  .ut-sms-grid, .ut-two-col { grid-template-columns: 1fr; }',
	'}',
	'@media (max-width: 560px) {',
	'  .ut-chan-grid { grid-template-columns: 1fr; }',
	'}',
	'#u60-tools-app .ut-chan-card {',
	'  appearance: none;',
	'  text-align: left;',
	'  height: auto !important;',
	'  min-height: 76px;',
	'  padding: 14px 16px !important;',
	'  border-radius: 14px !important;',
	'  border: 1.5px solid var(--ut-border-strong) !important;',
	'  background: var(--ut-card-sub) !important;',
	'  color: var(--ut-text) !important;',
	'  cursor: pointer;',
	'  user-select: none;',
	'  display: flex;',
	'  flex-direction: column;',
	'  justify-content: space-between;',
	'  gap: 6px;',
	'  line-height: 1.4 !important;',
	'  white-space: normal !important;',
	'  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;',
	'}',
	'#u60-tools-app .ut-chan-card:hover { border-color: var(--ut-primary) !important; }',
	'#u60-tools-app .ut-chan-card.is-selected {',
	'  background: var(--ut-tint-bg) !important;',
	'  border-color: var(--ut-primary) !important;',
	'  box-shadow: 0 0 0 1px rgba(14, 165, 233, 0.14);',
	'}',
	'.ut-switch-row {',
	'  display: flex;',
	'  justify-content: space-between;',
	'  align-items: center;',
	'  gap: 14px;',
	'  padding: 12px 0;',
	'  border-bottom: 1px solid var(--ut-border);',
	'}',
	'.ut-switch-row:first-child { padding-top: 4px; }',
	'.ut-switch-row:last-child { border-bottom: none; padding-bottom: 2px; }',
	'#u60-tools-app .ut-chip {',
	'  appearance: none;',
	'  height: auto !important;',
	'  min-height: 0 !important;',
	'  padding: 5px 12px !important;',
	'  border-radius: 999px !important;',
	'  font-size: 12px !important;',
	'  font-weight: 600 !important;',
	'  line-height: 1.35 !important;',
	'  border: 1px solid var(--ut-border-strong) !important;',
	'  background: var(--ut-card-sub) !important;',
	'  color: var(--ut-muted) !important;',
	'  cursor: pointer;',
	'  transition: all 0.14s ease;',
	'}',
	'#u60-tools-app .ut-chip:hover { color: var(--ut-text) !important; border-color: var(--ut-primary) !important; }',
	'#u60-tools-app .ut-chip.is-active { background: var(--ut-primary) !important; border-color: var(--ut-primary) !important; color: #fff !important; }',
	'.ut-sms-item {',
	'  padding: 14px 16px;',
	'  border-radius: 14px;',
	'  border: 1px solid var(--ut-border);',
	'  background: var(--ut-card-sub);',
	'  display: flex;',
	'  flex-direction: column;',
	'  gap: 8px;',
	'  transition: border-color 0.15s ease, background 0.15s ease;',
	'}',
	'.ut-sms-item.is-unread {',
	'  background: var(--ut-tint-bg);',
	'  border-color: var(--ut-tint-border);',
	'  border-left: 4px solid var(--ut-primary);',
	'  cursor: pointer;',
	'}',
	'#u60-tools-app .ut-otp-btn {',
	'  appearance: none;',
	'  height: auto !important;',
	'  min-height: 0 !important;',
	'  display: inline-flex;',
	'  align-items: center;',
	'  gap: 5px;',
	'  padding: 3px 10px !important;',
	'  border-radius: 999px !important;',
	'  border: 1px solid rgba(16, 185, 129, 0.35) !important;',
	'  background: rgba(16, 185, 129, 0.12) !important;',
	'  color: #10b981 !important;',
	'  font-size: 12px !important;',
	'  font-weight: 700 !important;',
	'  line-height: 1.35 !important;',
	'  cursor: pointer;',
	'}',
	'#u60-tools-app .ut-otp-btn:hover { background: #10b981 !important; color: #fff !important; }',
	'#u60-tools-app .ut-term-bar button { height: auto !important; min-height: 0 !important; line-height: 1.35 !important; }',
	'.ut-term-win {',
	'  border-radius: 14px;',
	'  overflow: hidden;',
	'  border: 1px solid rgba(148, 163, 184, 0.22);',
	'  background: #0b1120;',
	'  color: #e2e8f0;',
	'}',
	'.ut-term-bar {',
	'  display: flex;',
	'  justify-content: space-between;',
	'  align-items: center;',
	'  padding: 9px 14px;',
	'  background: #111827;',
	'  border-bottom: 1px solid rgba(148, 163, 184, 0.15);',
	'  font-size: 12px;',
	'  color: #94a3b8;',
	'}',
	'.ut-term-pre {',
	'  margin: 0 !important;',
	'  padding: 16px 18px !important;',
	'  background: transparent !important;',
	'  border: none !important;',
	'  color: #e2e8f0 !important;',
	'  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;',
	'  font-size: 13px !important;',
	'  line-height: 1.6 !important;',
	'  min-height: 220px;',
	'  max-height: 420px;',
	'  overflow-y: auto;',
	'  white-space: pre-wrap;',
	'  word-break: break-word;',
	'}',
	'.ut-stat-box {',
	'  padding: 12px 15px;',
	'  border-radius: 12px;',
	'  background: var(--ut-card-sub);',
	'  border: 1px solid var(--ut-border);',
	'  display: flex;',
	'  flex-direction: column;',
	'  gap: 4px;',
	'}'
].join('\n');

function detectDarkTheme() {
	try {
		if (document.documentElement.getAttribute('data-darkmode') === 'true' ||
		    document.body.classList.contains('dark'))
			return true;
		var bg = window.getComputedStyle(document.body).backgroundColor || '';
		var m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
		if (m) {
			var lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
			if (lum > 0 && lum < 0.36) return true;
		}
	} catch (e) {}
	return false;
}

function calcLuhnCheckDigit(imei14) {
	var sum = 0;
	for (var i = 0; i < 14; i++) {
		var d = parseInt(imei14.charAt(i), 10);
		if (i % 2 === 1) {
			d *= 2;
			if (d > 9) d -= 9;
		}
		sum += d;
	}
	return String((10 - (sum % 10)) % 10);
}

function isValidImei(imei) {
	if (!/^\d{15}$/.test(imei)) return false;
	return calcLuhnCheckDigit(imei.slice(0, 14)) === imei.charAt(14);
}

function toastInfo(msg) {
	try {
		var note = ui.addNotification(null, E('p', msg), 'info');
		window.setTimeout(function() {
			if (note && note.parentNode) note.parentNode.removeChild(note);
		}, 2000);
		return note;
	} catch (e) {
		return null;
	}
}

function makeSwitch(id, checked, onChange) {
	var inp = E('input', {
		'id': id,
		'type': 'checkbox',
		'checked': checked ? '' : null,
		'change': onChange || null
	});
	return E('label', { 'class': 'ut-switch' }, [
		inp,
		E('span', { 'class': 'ut-slider' })
	]);
}

function parseCurlCmdText(raw) {
	var s = String(raw || '').trim();
	if (!/^curl[\s\t]/i.test(s)) return null;
	s = s.replace(/\\\r?\n/g, ' ');
	var toks = [], cur = '', inSq = false, inDq = false;
	for (var i = 0; i < s.length; i++) {
		var ch = s.charAt(i);
		if (inSq) {
			if (ch === "'") inSq = false; else cur += ch;
		} else if (inDq) {
			if (ch === '\\' && i + 1 < s.length) {
				var nx = s.charAt(i + 1);
				if (nx === '"' || nx === '\\' || nx === '$') { cur += nx; i++; } else cur += ch;
			} else if (ch === '"') inDq = false;
			else cur += ch;
		} else {
			if (ch === "'") inSq = true;
			else if (ch === '"') inDq = true;
			else if (ch === '\\' && i + 1 < s.length) { cur += s.charAt(++i); }
			else if (/\s/.test(ch)) { if (cur.length) { toks.push(cur); cur = ''; } }
			else cur += ch;
		}
	}
	if (cur.length) toks.push(cur);
	var url = '', method = '', ctype = '', hdrs = [], data = [], forceGet = false;
	for (var j = 1; j < toks.length; j++) {
		var t = toks[j];
		if ((t === '-X' || t === '--request') && j + 1 < toks.length) method = toks[++j].trim().toUpperCase();
		else if ((t === '-H' || t === '--header') && j + 1 < toks.length) {
			var hv = toks[++j].trim();
			var cm = hv.match(/^content-type\s*:\s*(.+)$/i);
			if (cm) ctype = cm[1].split(';')[0].trim();
			else if (hv) hdrs.push(hv);
		} else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary' || t === '--data-urlencode' || t === '--json') && j + 1 < toks.length) {
			if (t === '--json' && !ctype) ctype = 'application/json';
			data.push(toks[++j]);
		} else if (t === '--url' && j + 1 < toks.length) url = toks[++j].trim();
		else if (t === '-G' || t === '--get') forceGet = true;
		else if (/^https?:\/\//i.test(t) && !url) url = t.trim();
	}
	if (!url) return null;
	var body = data.join('&');
	if (forceGet && body) {
		url += (url.indexOf('?') >= 0 ? '&' : '?') + body;
		body = '';
		method = 'GET';
	}
	if (!method) method = body ? 'POST' : 'GET';
	if (!ctype) {
		var bt = body.trim();
		ctype = (bt.charAt(0) === '{' || bt.charAt(0) === '[') ? 'application/json' : (bt ? 'application/x-www-form-urlencoded' : 'application/json');
	}
	if (!/\{(text|body|title|content|code|sender|time|subtitle)\}/.test(body) &&
	    /(qyapi\.weixin\.qq\.com|oapi\.dingtalk\.com|open\.feishu\.cn|open\.larksuite\.com|sctapi\.ftqq\.com|pushplus\.plus)/i.test(url)) {
		body = '';
	}
	return { url: url, method: method === 'GET' ? 'GET' : 'POST', content_type: ctype, headers: hdrs.join('\n'), body: body };
}

function splitBarkUrlIfPasted() {
	var keyEl = document.getElementById('u60-bark-key');
	var srvEl = document.getElementById('u60-bark-server');
	if (!keyEl || !srvEl) return;
	var v = (keyEl.value || '').trim();
	var pc = parseCurlCmdText(v);
	if (pc && pc.url) v = pc.url;
	var m = v.match(/^(https?:\/\/[^\/]+)\/+([^\/\?\s]+)/);
	if (m) {
		srvEl.value = m[1];
		keyEl.value = m[2];
	}
	if (keyEl.value.trim()) {
		var chk = document.getElementById('u60-ch-bark-en');
		if (chk) chk.checked = true;
	}
}

function splitTgUrlIfPasted() {
	var tokEl = document.getElementById('u60-tg-token');
	var cidEl = document.getElementById('u60-tg-chatid');
	var apiEl = document.getElementById('u60-tg-api');
	if (!tokEl) return;
	var v = (tokEl.value || '').trim();
	var pc = parseCurlCmdText(v);
	if (pc && pc.url) {
		v = pc.url;
		if (cidEl && !cidEl.value.trim() && pc.body) {
			var bm = pc.body.match(/chat_id["'=:\s]+(-?[0-9A-Za-z_@]+)/);
			if (bm) cidEl.value = bm[1];
		}
	}
	var m = v.match(/^(https?:\/\/[^\/]+)\/+bot([0-9]+:[A-Za-z0-9_-]+)(?:\/[^?]*)?(?:\?(.*))?$/i);
	if (m) {
		if (apiEl) apiEl.value = m[1];
		tokEl.value = m[2];
		if (cidEl && !cidEl.value.trim() && m[3]) {
			var qm = m[3].match(/(?:^|&)chat_id=([^&]+)/);
			if (qm) cidEl.value = decodeURIComponent(qm[1]);
		}
	} else if (/^bot[0-9]+:/i.test(v)) {
		tokEl.value = v.slice(3);
	}
	if (tokEl.value.trim() && cidEl && cidEl.value.trim()) {
		var chk = document.getElementById('u60-ch-tg-en');
		if (chk) chk.checked = true;
	}
}

function normalizeWecomInput() {
	var el = document.getElementById('u60-wecom-url');
	if (!el) return;
	var v = (el.value || '').trim();
	var pc = parseCurlCmdText(v);
	if (pc && pc.url) v = pc.url;
	if (/^[A-Za-z0-9_-]{16,}$/.test(v)) {
		v = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=' + v;
	}
	el.value = v;
	if (v) {
		var chk = document.getElementById('u60-ch-wecom-en');
		if (chk) chk.checked = true;
	}
}

function parseWebhookCurlInput() {
	var urlEl = document.getElementById('u60-wh-url');
	var mthEl = document.getElementById('u60-wh-method');
	var ctEl  = document.getElementById('u60-wh-ctype');
	var hdrEl = document.getElementById('u60-wh-headers');
	var bdyEl = document.getElementById('u60-wh-body');
	if (!urlEl) return;
	var pc = parseCurlCmdText(urlEl.value);
	if (pc) {
		urlEl.value = pc.url;
		if (mthEl) mthEl.value = pc.method;
		if (ctEl && pc.content_type) ctEl.value = pc.content_type;
		if (hdrEl && pc.headers && !hdrEl.value.trim()) hdrEl.value = pc.headers;
		if (bdyEl && pc.body && !bdyEl.value.trim()) bdyEl.value = pc.body;
	}
	if (urlEl.value.trim()) {
		var chk = document.getElementById('u60-ch-wh-en');
		if (chk) chk.checked = true;
	}
}

var EMAIL_SMTP_PRESETS = {
	'qq.com':         { host: 'smtp.qq.com',        port: '465', sec: 'ssl' },
	'foxmail.com':    { host: 'smtp.qq.com',        port: '465', sec: 'ssl' },
	'vip.qq.com':     { host: 'smtp.qq.com',        port: '465', sec: 'ssl' },
	'163.com':        { host: 'smtp.163.com',       port: '465', sec: 'ssl' },
	'126.com':        { host: 'smtp.126.com',       port: '465', sec: 'ssl' },
	'yeah.net':       { host: 'smtp.yeah.net',      port: '465', sec: 'ssl' },
	'139.com':        { host: 'smtp.139.com',       port: '465', sec: 'ssl' },
	'189.cn':         { host: 'smtp.189.cn',        port: '465', sec: 'ssl' },
	'wo.cn':          { host: 'smtp.wo.cn',         port: '465', sec: 'ssl' },
	'aliyun.com':     { host: 'smtp.aliyun.com',    port: '465', sec: 'ssl' },
	'gmail.com':      { host: 'smtp.gmail.com',     port: '465', sec: 'ssl' },
	'googlemail.com': { host: 'smtp.gmail.com',     port: '465', sec: 'ssl' },
	'outlook.com':    { host: 'smtp.office365.com', port: '587', sec: 'starttls' },
	'hotmail.com':    { host: 'smtp.office365.com', port: '587', sec: 'starttls' },
	'live.com':       { host: 'smtp.office365.com', port: '587', sec: 'starttls' },
	'office365.com':  { host: 'smtp.office365.com', port: '587', sec: 'starttls' },
	'icloud.com':     { host: 'smtp.mail.me.com',   port: '587', sec: 'starttls' },
	'me.com':         { host: 'smtp.mail.me.com',   port: '587', sec: 'starttls' },
	'mac.com':        { host: 'smtp.mail.me.com',   port: '587', sec: 'starttls' }
};

function normalizeEmailInput() {
	var userEl = document.getElementById('u60-email-user');
	var hostEl = document.getElementById('u60-email-host');
	var portEl = document.getElementById('u60-email-port');
	var secEl  = document.getElementById('u60-email-sec');
	var passEl = document.getElementById('u60-email-pass');
	var toEl   = document.getElementById('u60-email-to');
	if (!userEl || !hostEl) return;

	var hv = (hostEl.value || '').trim();
	var hm = hv.match(/^(?:smtps?:\/\/)?([^:\/\s]+):(\d{1,5})\/?$/i);
	if (hm) {
		hostEl.value = hm[1];
		if (portEl) portEl.value = hm[2];
		if (secEl && hm[2] === '587') secEl.value = 'starttls';
		else if (secEl && hm[2] === '465') secEl.value = 'ssl';
	}

	if (!(hostEl.value || '').trim()) {
		var um = (userEl.value || '').trim().toLowerCase().match(/@([a-z0-9.-]+)$/);
		var pr = um && EMAIL_SMTP_PRESETS[um[1]];
		if (pr) {
			hostEl.value = pr.host;
			if (portEl) portEl.value = pr.port;
			if (secEl) secEl.value = pr.sec;
		}
	}

	if ((hostEl.value || '').trim() && toEl && (toEl.value || '').trim() &&
	    (userEl.value || '').trim() && passEl && (passEl.value || '').trim()) {
		var chk = document.getElementById('u60-ch-email-en');
		if (chk) chk.checked = true;
	}
}

function makeSmsKey(id, tm) {
	var idp = (id && String(id).length > 0) ? String(id) : '0';
	return (tm && String(tm).length > 0) ? ('sms:' + idp + ':' + tm) : ('sms:' + idp);
}

function isSmsObjRead(m, readLines) {
	if (!m) return false;
	var rset = Object.create(null);
	for (var i = 0; i < readLines.length; i++) rset[readLines[i]] = true;
	var idp = (m.id && String(m.id).length > 0) ? String(m.id) : '0';
	var kbuf = makeSmsKey(idp, m.time || '');
	if (rset[kbuf]) return true;
	if (idp !== '0' && rset['sms:' + idp]) return true;
	var ids = Array.isArray(m.ids) ? m.ids : [];
	for (var j = 0; j < ids.length; j++) {
		if (rset[makeSmsKey(ids[j], m.time || '')] || rset['sms:' + ids[j]])
			return true;
	}
	if (m.time && String(m.time).length > 0) {
		if (rset['sms_lat:' + m.time]) return true;
		if (idp === '0') {
			var suf = ':' + m.time;
			for (var k = 0; k < readLines.length; k++) {
				var rk = readLines[k];
				if (rk.indexOf('sms:') === 0 && rk.length > suf.length + 4 && rk.slice(-suf.length) === suf)
					return true;
			}
		}
	}
	return false;
}

function parseReadLines(raw) {
	if (!raw) return [];
	return String(raw).split(/\r?\n/).map(function(s) { return s.trim(); }).filter(Boolean);
}

return view.extend({
	smsCache: null,
	smsFilter: 'all',
	smsSearch: '',
	activeTab: 'sms',
	lastSmsReadRaw: null,
	lastSmsCount: -1,
	lastSmsLatestTime: null,

	load: function() {
		return Promise.all([
			L.resolveDefault(fs.read('/tmp/u60-state.json'), '{}'),
			L.resolveDefault(fs.exec('/usr/bin/u60-ctl', [ 'sms-list' ]), { stdout: '{}' }),
			L.resolveDefault(fs.exec('/usr/sbin/u60-bark', [ 'status' ]), { stdout: '{}' }),
			L.resolveDefault(fs.exec('/usr/bin/u60-ctl', [ 'speedtest-get' ]), { stdout: '{}' }),
			L.resolveDefault(fs.read('/data/openwrt-custom/state/sms_read.dat'), null)
		]).then(function(res) {
			var st = {}, sms = {}, bark = {}, spdt = {};
			try { st = JSON.parse(res[0] || '{}'); } catch (e) {}
			try { sms = JSON.parse((res[1] && res[1].stdout) || '{}'); } catch (e) {}
			try { bark = JSON.parse((res[2] && res[2].stdout) || '{}'); } catch (e) {}
			try { spdt = JSON.parse((res[3] && res[3].stdout) || '{}'); } catch (e) {}
			return [ st, sms, bark, spdt, res[4] ];
		});
	},

	switchMainTab: function(tabName) {
		this.activeTab = tabName;
		try { window.sessionStorage.setItem(ACTIVE_TAB_KEY, tabName); } catch (e) {}
		document.querySelectorAll('#u60-tools-app .ut-tab-btn').forEach(function(btn) {
			btn.classList.toggle('is-active', btn.getAttribute('data-ut-tab') === tabName);
		});
		document.querySelectorAll('#u60-tools-app .ut-pane').forEach(function(p) {
			p.classList.toggle('is-active', p.getAttribute('data-ut-pane') === tabName);
		});
	},

	buildBarkHistBox: function(hist) {
		if (!hist || !hist.length) {
			return E('div', { 'style': 'padding:28px 16px;text-align:center;color:var(--ut-muted);font-size:13px;border:1px dashed var(--ut-border-strong);border-radius:12px;' }, [
				'暂无推送记录 · 配置任一通道后点击「发送测试」即可验证连通性'
			]);
		}
		return E('div', { 'style': 'display:flex;flex-direction:column;gap:8px;' },
			hist.slice(0, 8).map(function(h) {
				var shortTime = String(h.push_time || '');
				if (shortTime.length >= 19 && shortTime.charAt(4) === '-') shortTime = shortTime.slice(5);
				return E('div', {
					'style': 'display:flex;flex-direction:column;gap:5px;padding:10px 13px;border-radius:11px;background:var(--ut-card-sub);border:1px solid var(--ut-border);font-size:12.5px;'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;' }, [
							E('span', {
								'style': 'padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;background:' + (h.ok ? '#10b981' : '#ef4444')
							}, [ h.ok ? '成功' : ('失败' + (h.http_code ? (' ' + h.http_code) : '')) ]),
							h.channel ? E('span', {
								'style': 'padding:1px 7px;border-radius:6px;font-size:11px;font-weight:600;background:var(--ut-tint-bg);color:var(--ut-primary);'
							}, [ h.channel ]) : '',
							E('b', { 'style': 'color:var(--ut-text);' }, [ h.sender || '' ]),
							h.code ? E('span', { 'style': 'color:#10b981;font-weight:700;font-size:11.5px;' }, [ '验证码 ' + h.code ]) : ''
						]),
						E('span', { 'class': 'ut-mono', 'style': 'color:var(--ut-subtle);font-size:11.5px !important;' }, [ shortTime ])
					]),
					E('div', { 'style': 'color:var(--ut-muted);line-height:1.45;word-break:break-word;' }, [
						h.preview || h.detail || ''
					])
				]);
			})
		);
	},

	hasFormAnyChannel: function(form) {
		if (!form) return false;
		var emailReady = !!(form.email_enabled && form.email_smtp_host && form.email_to &&
			(form.email_user || form.email_from) && (form.email_security === 'none' || form.email_pass));
		return !!(
			(form.bark_enabled && form.device_key) ||
			(form.wecom_enabled && form.wecom_webhook) ||
			(form.tg_enabled && form.tg_bot_token && form.tg_chat_id) ||
			emailReady ||
			(form.webhook_enabled && form.webhook_url)
		);
	},

	refreshBarkHist: function() {
		var self = this;
		return fs.exec('/usr/sbin/u60-bark', [ 'status' ]).then(function(res) {
			var b = {};
			try { b = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
			var el = document.getElementById('u60-bark-hist-box');
			if (el) dom.content(el, self.buildBarkHistBox(b.history || []));
			if (b.config) {
				var chs = Array.isArray(b.active_channels) ? b.active_channels : [];
				var on = !!(b.config.enabled && chs.length > 0);
				var lbl = b.channel_label || '未配置';
				var badge = document.getElementById('u60-bark-status-badge');
				if (badge) {
					badge.className = 'ut-pill ' + (on ? 'is-green' : (chs.length > 0 ? 'is-amber' : ''));
					badge.textContent = on ? ('已启用 · ' + lbl) : (chs.length > 0 ? ('待开启总开关 (' + lbl + ')') : '未配置通道');
				}
				var tabDot = document.getElementById('u60-tab-push-dot');
				if (tabDot) tabDot.style.background = on ? '#10b981' : 'rgba(148,163,184,0.45)';
			}
			self.syncChannelDots();
		});
	},

	syncChannelDots: function() {
		var f = this.collectBarkForm(true);
		var emailHas = !!(f.email_smtp_host && f.email_to && (f.email_user || f.email_from) && (f.email_security === 'none' || f.email_pass));
		var states = {
			wecom: { on: !!(f.wecom_enabled && f.wecom_webhook), has: !!f.wecom_webhook },
			tg: { on: !!(f.tg_enabled && f.tg_bot_token && f.tg_chat_id), has: !!(f.tg_bot_token && f.tg_chat_id) },
			email: { on: !!(f.email_enabled && emailHas), has: emailHas },
			webhook: { on: !!(f.webhook_enabled && f.webhook_url), has: !!f.webhook_url },
			bark: { on: !!(f.bark_enabled && f.device_key), has: !!f.device_key }
		};
		Object.keys(states).forEach(function(k) {
			var st = states[k];
			var dot = document.getElementById('u60-ch-dot-' + k);
			var tag = document.getElementById('u60-ch-tag-' + k);
			if (dot) dot.style.background = st.on ? '#10b981' : (st.has ? '#f59e0b' : 'rgba(148,163,184,0.4)');
			if (tag) {
				tag.textContent = st.on ? '已启用' : (st.has ? '已填待启用' : '未配置');
				tag.style.color = st.on ? '#10b981' : 'var(--ut-muted)';
			}
		});
	},

	collectBarkForm: function(skipNormalize) {
		if (!skipNormalize) {
			splitBarkUrlIfPasted();
			splitTgUrlIfPasted();
			normalizeWecomInput();
			normalizeEmailInput();
			parseWebhookCurlInput();
		}
		var g = function(id) { return document.getElementById(id); };
		return {
			enabled: !!(g('u60-bark-en') && g('u60-bark-en').checked),
			bark_enabled: !!(g('u60-ch-bark-en') && g('u60-ch-bark-en').checked),
			device_key: ((g('u60-bark-key') && g('u60-bark-key').value) || '').trim(),
			server: ((g('u60-bark-server') && g('u60-bark-server').value) || 'https://api.day.app').trim(),
			level: (g('u60-bark-level') && g('u60-bark-level').value) || 'timeSensitive',
			sound: (g('u60-bark-sound') && g('u60-bark-sound').value) || '',
			group: ((g('u60-bark-group') && g('u60-bark-group').value) || 'U60Pro短信').trim(),

			wecom_enabled: !!(g('u60-ch-wecom-en') && g('u60-ch-wecom-en').checked),
			wecom_webhook: ((g('u60-wecom-url') && g('u60-wecom-url').value) || '').trim(),

			tg_enabled: !!(g('u60-ch-tg-en') && g('u60-ch-tg-en').checked),
			tg_bot_token: ((g('u60-tg-token') && g('u60-tg-token').value) || '').trim(),
			tg_chat_id: ((g('u60-tg-chatid') && g('u60-tg-chatid').value) || '').trim(),
			tg_api_base: ((g('u60-tg-api') && g('u60-tg-api').value) || 'https://api.telegram.org').trim(),

			email_enabled: !!(g('u60-ch-email-en') && g('u60-ch-email-en').checked),
			email_smtp_host: ((g('u60-email-host') && g('u60-email-host').value) || '').trim(),
			email_smtp_port: parseInt((g('u60-email-port') && g('u60-email-port').value) || '465', 10) || 465,
			email_security: (g('u60-email-sec') && g('u60-email-sec').value) || 'ssl',
			email_user: ((g('u60-email-user') && g('u60-email-user').value) || '').trim(),
			email_pass: ((g('u60-email-pass') && g('u60-email-pass').value) || '').trim(),
			email_from: ((g('u60-email-from') && g('u60-email-from').value) || '').trim(),
			email_to: ((g('u60-email-to') && g('u60-email-to').value) || '').trim(),
			email_insecure: !!(g('u60-email-insecure') && g('u60-email-insecure').checked),

			webhook_enabled: !!(g('u60-ch-wh-en') && g('u60-ch-wh-en').checked),
			webhook_url: ((g('u60-wh-url') && g('u60-wh-url').value) || '').trim(),
			webhook_method: (g('u60-wh-method') && g('u60-wh-method').value) || 'POST',
			webhook_content_type: (g('u60-wh-ctype') && g('u60-wh-ctype').value) || 'application/json',
			webhook_headers: ((g('u60-wh-headers') && g('u60-wh-headers').value) || '').trim(),
			webhook_body: ((g('u60-wh-body') && g('u60-wh-body').value) || '').trim(),

			auto_copy_code: !!(g('u60-bark-autocopy') && g('u60-bark-autocopy').checked),
			auto_delete_pushed: !!(g('u60-bark-autodel') && g('u60-bark-autodel').checked),
			auto_read_sms: !!(g('u60-bark-autoreadsms') && g('u60-bark-autoreadsms').checked),
			auto_read_missed_call: !!(g('u60-bark-autoreadmc') && g('u60-bark-autoreadmc').checked)
		};
	},

	syncSmsHeaderUi: function(smsObj) {
		var msgs = (smsObj && smsObj.messages) || [];
		var unread = 0;
		for (var i = 0; i < msgs.length; i++) {
			if (!msgs[i].read) unread++;
		}
		var badge = document.getElementById('u60-sms-unread-badge');
		if (badge) {
			if (unread > 0) {
				badge.className = 'ut-pill is-red';
				badge.textContent = unread + ' 条未读';
			} else if (msgs.length > 0) {
				badge.className = 'ut-pill is-green';
				badge.textContent = '共 ' + msgs.length + ' 条 · 全部已读';
			} else {
				badge.className = 'ut-pill';
				badge.textContent = '0 条短信';
			}
		}
		var tabBadge = document.getElementById('u60-tab-sms-badge');
		if (tabBadge) {
			tabBadge.style.display = unread > 0 ? '' : 'none';
			tabBadge.textContent = unread > 99 ? '99+' : String(unread);
		}
		var readAllBtn = document.getElementById('u60-sms-readall-btn');
		if (readAllBtn) {
			readAllBtn.style.display = unread > 0 ? '' : 'none';
		}
	},

	setSmsReadState: function(msg, markRead, silent) {
		var self = this;
		if (!msg) return Promise.resolve();
		var key = msg.key || makeSmsKey(msg.id, msg.time);
		var subcmd = markRead ? 'sms-read' : 'sms-unread';
		return fs.exec('/usr/bin/u60-ctl', [ subcmd, key ]).then(function(res) {
			var j = {};
			try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
			if (j && Array.isArray(j.messages)) {
				self.smsCache = j;
			} else if (self.smsCache && Array.isArray(self.smsCache.messages)) {
				self.smsCache.messages.forEach(function(it) {
					if ((it.key || makeSmsKey(it.id, it.time)) === key) it.read = !!markRead;
				});
			}
			var box = document.getElementById('u60-sms-list-box');
			if (box && self.smsCache) dom.content(box, self.buildSmsBox(self.smsCache));
			if (self.smsCache) self.syncSmsHeaderUi(self.smsCache);
			if (!silent) {
				toastInfo(markRead ? '已标为已读（机身小屏已同步）' : '已标为未读（机身小屏已同步）');
			}
		});
	},

	buildSmsBox: function(smsObj) {
		var self = this;
		var allMsgs = (smsObj && smsObj.messages) || [];
		var q = (self.smsSearch || '').trim().toLowerCase();
		var flt = self.smsFilter || 'all';
		var msgs = allMsgs.filter(function(m) {
			if (flt === 'unread' && m.read) return false;
			if (flt === 'otp' && !m.code) return false;
			if (q) {
				var hay = ((m.sender || '') + ' ' + (m.text || '') + ' ' + (m.code || '')).toLowerCase();
				if (hay.indexOf(q) < 0) return false;
			}
			return true;
		});

		var wrap = E('div', { 'style': 'display:flex;flex-direction:column;gap:10px;' });

		if (msgs.length === 0) {
			wrap.appendChild(E('div', {
				'style': 'padding:36px 18px;text-align:center;color:var(--ut-muted);border:1px dashed var(--ut-border-strong);border-radius:14px;font-size:13.5px;'
			}, [
				allMsgs.length === 0
					? '收件箱暂无短信（支持长短信自动合并与验证码识别）'
					: '当前筛选条件下没有匹配的短信'
			]));
			return wrap;
		}

		msgs.forEach(function(msg) {
			var idsCsv = (msg.ids || [ msg.id ]).join(',');
			var unread = !msg.read;

			wrap.appendChild(E('div', {
				'class': 'ut-sms-item' + (unread ? ' is-unread' : ''),
				'click': function(ev) {
					if (!unread) return;
					if (ev.target && ev.target.closest && ev.target.closest('button')) return;
					var sel = window.getSelection ? String(window.getSelection()) : '';
					if (sel && sel.length > 0) return;
					self.setSmsReadState(msg, true, true);
				}
			}, [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
					E('div', { 'style': 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' }, [
						unread ? E('span', { 'class': 'ut-dot', 'style': 'background:var(--ut-primary);' }) : '',
						E('b', { 'style': 'font-size:14.5px;color:var(--ut-text);' }, [ msg.sender || '未知号码' ]),
						unread ? E('span', {
							'style': 'padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--ut-primary);color:#fff;'
						}, [ '未读' ]) : '',
						E('span', { 'class': 'ut-mono', 'style': 'font-size:12px !important;color:var(--ut-muted);' }, [ msg.time || '' ]),
						msg.code ? E('button', {
							'type': 'button',
							'class': 'ut-otp-btn',
							'click': function(ev) {
								ev.stopPropagation();
								if (navigator.clipboard) navigator.clipboard.writeText(msg.code);
								toastInfo('已复制验证码：' + msg.code);
								if (unread) self.setSmsReadState(msg, true, true);
							}
						}, [ '复制验证码 ' + msg.code ]) : ''
					]),
					E('div', { 'style': 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;' }, [
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-sm',
							'click': function(ev) {
								ev.stopPropagation();
								var toEl = document.getElementById('u60-sms-to');
								var bdEl = document.getElementById('u60-sms-body');
								if (toEl) toEl.value = msg.sender || '';
								if (bdEl) bdEl.focus();
								if (unread) self.setSmsReadState(msg, true, true);
							}
						}, [ '回复' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-sm',
							'click': function(ev) {
								ev.stopPropagation();
								return self.setSmsReadState(msg, unread, false);
							}
						}, [ unread ? '标为已读' : '标为未读' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-sm',
							'click': function(ev) {
								ev.stopPropagation();
								return fs.exec('/usr/sbin/u60-bark', [ 'push-msg', JSON.stringify({
									sender: msg.sender || '',
									time: msg.time || '',
									text: msg.text || '',
									code: msg.code || ''
								}) ]).then(function(res) {
									var j = {};
									try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
									if (j.ok) {
										toastInfo('已转发该条短信 (' + (j.channel || '消息推送') + ')');
										self.refreshBarkHist();
									} else {
										ui.addNotification(null, E('p', '推送失败：' + (j.error || j.message || '请先在「消息推送」页配置通道')), 'warning');
									}
								});
							}
						}, [ '转发' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-sm ut-btn-danger',
							'click': function(ev) {
								ev.stopPropagation();
								return fs.exec('/usr/bin/u60-ctl', [ 'sms-delete', idsCsv ]).then(function() {
									return self.refreshSms();
								});
							}
						}, [ '删除' ])
					])
				]),
				E('div', {
					'style': 'font-size:13.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word;color:var(--ut-text);' + (unread ? '' : 'opacity:0.88;')
				}, [ msg.text || '' ])
			]));
		});
		return wrap;
	},

	refreshSms: function() {
		var self = this;
		return Promise.all([
			fs.exec('/usr/bin/u60-ctl', [ 'sms-list' ]),
			L.resolveDefault(fs.read('/data/openwrt-custom/state/sms_read.dat'), null)
		]).then(function(res) {
			var sms = {};
			try { sms = JSON.parse((res[0] && res[0].stdout) || '{}'); } catch (e) {}
			self.smsCache = sms;
			self.lastSmsReadRaw = res[1] || '';
			var box = document.getElementById('u60-sms-list-box');
			if (box) dom.content(box, self.buildSmsBox(sms));
			self.syncSmsHeaderUi(sms);
		});
	},

	render: function(loaded) {
		var self = this;
		var st = loaded[0] || {};
		var smsObj = loaded[1] || {};
		var barkObj = loaded[2] || {};
		var spdtObj = loaded[3] || {};
		var initReadRaw = loaded[4] || '';
		var bcfg = barkObj.config || {};
		var bhist = barkObj.history || [];
		var m = st.modem || {};

		this.smsCache = smsObj;
		this.lastSmsReadRaw = initReadRaw;
		this.lastSmsCount = Number(m.sms_count || 0);
		this.lastSmsLatestTime = st.sms_latest_time || '';

		var savedTab = 'sms';
		try {
			var stTab = window.sessionStorage.getItem(ACTIVE_TAB_KEY);
			if (stTab && [ 'sms', 'push', 'at', 'device' ].indexOf(stTab) >= 0) savedTab = stTab;
		} catch (e) {}
		this.activeTab = savedTab;

		var initMsgs = (smsObj && smsObj.messages) || [];
		var initUnread = 0;
		for (var si = 0; si < initMsgs.length; si++) {
			if (!initMsgs[si].read) initUnread++;
		}

		var initChs = Array.isArray(barkObj.active_channels) ? barkObj.active_channels : [];
		var initChLbl = barkObj.channel_label || '未配置';
		var barkActive = !!(bcfg.enabled && initChs.length > 0);

		var wrapper = E('div', { 'id': 'u60-tools-app', 'class': detectDarkTheme() ? 'ut-dark' : '' }, [
			E('style', {}, [ TOOLS_CSS ])
		]);

		// Top Navigation Bar
		var tabBar = E('div', { 'class': 'ut-tabs' }, [
			E('button', {
				'type': 'button',
				'class': 'ut-tab-btn' + (savedTab === 'sms' ? ' is-active' : ''),
				'data-ut-tab': 'sms',
				'click': function() { self.switchMainTab('sms'); }
			}, [
				'短信收发',
				E('span', {
					'id': 'u60-tab-sms-badge',
					'class': 'ut-tab-badge',
					'style': initUnread > 0 ? '' : 'display:none;'
				}, [ initUnread > 99 ? '99+' : String(initUnread) ])
			]),
			E('button', {
				'type': 'button',
				'class': 'ut-tab-btn' + (savedTab === 'push' ? ' is-active' : ''),
				'data-ut-tab': 'push',
				'click': function() { self.switchMainTab('push'); }
			}, [
				E('span', {
					'id': 'u60-tab-push-dot',
					'class': 'ut-dot',
					'style': 'background:' + (barkActive ? '#10b981' : 'rgba(148,163,184,0.45)') + ';'
				}),
				'消息推送'
			]),
			E('button', {
				'type': 'button',
				'class': 'ut-tab-btn' + (savedTab === 'at' ? ' is-active' : ''),
				'data-ut-tab': 'at',
				'click': function() { self.switchMainTab('at'); }
			}, [ 'AT 调试终端' ]),
			E('button', {
				'type': 'button',
				'class': 'ut-tab-btn' + (savedTab === 'device' ? ' is-active' : ''),
				'data-ut-tab': 'device',
				'click': function() { self.switchMainTab('device'); }
			}, [ '设备与测速源' ])
		]);
		wrapper.appendChild(tabBar);

		var body = E('div', { 'class': 'ut-body' });
		wrapper.appendChild(body);

		// =====================================================================
		// PANE 1: 短信收发 (Two-Column Inbox + Compose)
		// =====================================================================
		var setSmsFilter = function(flt) {
			self.smsFilter = flt;
			document.querySelectorAll('.ut-sms-flt').forEach(function(b) {
				b.classList.toggle('is-active', b.getAttribute('data-flt') === flt);
			});
			var box = document.getElementById('u60-sms-list-box');
			if (box && self.smsCache) dom.content(box, self.buildSmsBox(self.smsCache));
		};

		var paneSms = E('div', {
			'class': 'ut-pane' + (savedTab === 'sms' ? ' is-active' : ''),
			'data-ut-pane': 'sms'
		}, [
			E('div', { 'class': 'ut-page-head' }, [
				E('div', {}, [
					E('h2', { 'class': 'ut-page-title' }, [ '短信收发中心' ]),
					E('p', { 'class': 'ut-page-sub' }, [ '支持 GSM 7-bit 与 UCS-2 中文长短信自动拼接、验证码智能提取及机身屏幕已读同步。' ])
				]),
				E('div', { 'style': 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
					E('span', {
						'id': 'u60-sms-unread-badge',
						'class': 'ut-pill ' + (initUnread > 0 ? 'is-red' : (initMsgs.length > 0 ? 'is-green' : ''))
					}, [ initUnread > 0 ? (initUnread + ' 条未读') : (initMsgs.length > 0 ? ('共 ' + initMsgs.length + ' 条 · 全部已读') : '0 条短信') ]),
					E('button', {
						'id': 'u60-sms-readall-btn',
						'type': 'button',
						'class': 'ut-btn',
						'style': initUnread > 0 ? '' : 'display:none;',
						'click': function() {
							return fs.exec('/usr/bin/u60-ctl', [ 'sms-read', 'all' ]).then(function(res) {
								var j = {};
								try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
								if (j && Array.isArray(j.messages)) {
									self.smsCache = j;
									var box = document.getElementById('u60-sms-list-box');
									if (box) dom.content(box, self.buildSmsBox(j));
									self.syncSmsHeaderUi(j);
								} else {
									self.refreshSms();
								}
								toastInfo('已将全部短信标为已读');
							});
						}
					}, [ '全部标为已读' ]),
					E('button', {
						'type': 'button',
						'class': 'ut-btn',
						'click': function() { return self.refreshSms(); }
					}, [ '刷新收件箱' ])
				])
			]),

			E('div', { 'class': 'ut-sms-grid' }, [
				// Left: Inbox Card
				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:14px;' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;' }, [
						E('div', { 'style': 'display:flex;gap:6px;flex-wrap:wrap;' }, [
							E('button', { 'type': 'button', 'class': 'ut-chip ut-sms-flt is-active', 'data-flt': 'all', 'click': function() { setSmsFilter('all'); } }, [ '全部短信' ]),
							E('button', { 'type': 'button', 'class': 'ut-chip ut-sms-flt', 'data-flt': 'unread', 'click': function() { setSmsFilter('unread'); } }, [ '仅看未读' ]),
							E('button', { 'type': 'button', 'class': 'ut-chip ut-sms-flt', 'data-flt': 'otp', 'click': function() { setSmsFilter('otp'); } }, [ '验证码' ])
						]),
						E('div', { 'style': 'width:220px;max-width:100%;' }, [
							E('input', {
								'type': 'text',
								'class': 'ut-input',
								'style': 'height:34px !important;font-size:12.5px !important;',
								'placeholder': '搜索号码或内容...',
								'input': function(ev) {
									self.smsSearch = ev.target.value || '';
									var box = document.getElementById('u60-sms-list-box');
									if (box && self.smsCache) dom.content(box, self.buildSmsBox(self.smsCache));
								}
							})
						])
					]),
					E('div', { 'id': 'u60-sms-list-box' }, [ this.buildSmsBox(smsObj) ])
				]),

				// Right: Compose Card
				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:14px;position:sticky;top:16px;' }, [
					E('div', {}, [
						E('h3', { 'class': 'ut-card-title' }, [ '发送新短信' ]),
						E('p', { 'class': 'ut-card-desc' }, [ '点击左侧短信的「回复」可自动填入号码，支持长短信自动分段发送。' ])
					]),
					E('div', { 'style': 'display:flex;gap:6px;flex-wrap:wrap;' },
						[ [ '10086', '移动 10086' ], [ '10010', '联通 10010' ], [ '10000', '电信 10000' ] ].map(function(p) {
							return E('button', {
								'type': 'button',
								'class': 'ut-chip',
								'click': function() {
									var toEl = document.getElementById('u60-sms-to');
									if (toEl) toEl.value = p[0];
									var bdEl = document.getElementById('u60-sms-body');
									if (bdEl) bdEl.focus();
								}
							}, [ p[1] ]);
						})
					),
					E('div', {}, [
						E('label', { 'class': 'ut-label' }, [ '收件人号码' ]),
						E('input', {
							'id': 'u60-sms-to',
							'type': 'tel',
							'class': 'ut-input ut-mono',
							'placeholder': '输入手机号码或服务号（如 10086）'
						})
					]),
					E('div', {}, [
						E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;' }, [
							E('label', { 'class': 'ut-label', 'style': 'margin:0;' }, [ '短信正文' ]),
							E('span', { 'id': 'u60-sms-char-cnt', 'style': 'font-size:11.5px;color:var(--ut-muted);' }, [ '0 字' ])
						]),
						E('textarea', {
							'id': 'u60-sms-body',
							'class': 'ut-textarea',
							'placeholder': '输入要发送的短信内容...',
							'input': function(ev) {
								var cntEl = document.getElementById('u60-sms-char-cnt');
								var len = (ev.target.value || '').length;
								if (cntEl) cntEl.textContent = len + ' 字';
							}
						})
					]),
					E('button', {
						'type': 'button',
						'class': 'ut-btn ut-btn-primary',
						'style': 'width:100%;height:42px;font-size:14px;',
						'click': function(ev) {
							var btn = ev.currentTarget;
							var num = document.getElementById('u60-sms-to').value.trim();
							var txt = document.getElementById('u60-sms-body').value.trim();
							if (!num || !txt) {
								ui.addNotification(null, E('p', '请填写收件人号码与短信正文'), 'warning');
								return;
							}
							btn.disabled = true;
							btn.textContent = '正在发送...';
							return fs.exec('/usr/bin/u60-ctl', [ 'sms-send', num, txt ]).then(function(res) {
								btn.disabled = false;
								btn.textContent = '发送短信';
								var j = {};
								try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
								if (j.ok) {
									document.getElementById('u60-sms-body').value = '';
									var cntEl = document.getElementById('u60-sms-char-cnt');
									if (cntEl) cntEl.textContent = '0 字';
									toastInfo('短信已成功发送至 ' + num);
								} else {
									ui.addNotification(null, E('p', '发送失败：' + (j.output || j.error || res.stdout || '')), 'warning');
								}
							});
						}
					}, [ '发送短信' ])
				])
			])
		]);
		body.appendChild(paneSms);

		// =====================================================================
		// PANE 2: 消息推送 (Multi-Channel Push Notification Center)
		// =====================================================================
		var emailInitHas = !!(bcfg.email_smtp_host && bcfg.email_to && (bcfg.email_user || bcfg.email_from) &&
			(bcfg.email_security === 'none' || bcfg.email_pass));
		var initChan = 'wecom';
		if (bcfg.wecom_enabled && bcfg.wecom_webhook) initChan = 'wecom';
		else if (bcfg.tg_enabled && bcfg.tg_bot_token) initChan = 'tg';
		else if (bcfg.email_enabled && emailInitHas) initChan = 'email';
		else if (bcfg.webhook_enabled && bcfg.webhook_url) initChan = 'webhook';
		else if (bcfg.device_key) initChan = 'bark';

		var switchChanCard = function(chKey) {
			[ 'wecom', 'tg', 'email', 'webhook', 'bark' ].forEach(function(k) {
				var card = document.getElementById('u60-ch-tab-' + k);
				var pane = document.getElementById('u60-ch-pane-' + k);
				if (card) card.classList.toggle('is-selected', k === chKey);
				if (pane) pane.style.display = (k === chKey) ? 'block' : 'none';
			});
		};

		var runSingleChanTest = function(chKey, chTitle) {
			var form = self.collectBarkForm();
			if (chKey === 'wecom' && !form.wecom_webhook) {
				ui.addNotification(null, E('p', '请先填写企业微信群机器人 Webhook 地址或 Key'), 'warning');
				return;
			}
			if (chKey === 'tg' && (!form.tg_bot_token || !form.tg_chat_id)) {
				ui.addNotification(null, E('p', '请先填写完整的 Telegram Bot Token 与 Chat ID'), 'warning');
				return;
			}
			if (chKey === 'email' && (!form.email_smtp_host || !form.email_to || (!form.email_user && !form.email_from) || (form.email_security !== 'none' && !form.email_pass))) {
				ui.addNotification(null, E('p', '请先填写完整的发件邮箱账号、SMTP 授权码、SMTP 服务器与收件邮箱'), 'warning');
				return;
			}
			if (chKey === 'webhook' && !form.webhook_url) {
				ui.addNotification(null, E('p', '请先填写 Webhook 请求地址或粘贴 curl 命令'), 'warning');
				return;
			}
			if (chKey === 'bark' && !form.device_key) {
				ui.addNotification(null, E('p', '请先填写 Bark Device Key 或完整推送链接'), 'warning');
				return;
			}
			form.test_channel = chKey;
			return fs.exec('/usr/sbin/u60-bark', [ 'test', JSON.stringify(form) ]).then(function(res) {
				var j = {};
				try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
				self.refreshBarkHist();
				if (j.ok) toastInfo(chTitle + ' 测试通知发送成功');
				else ui.addNotification(null, E('p', chTitle + ' 测试失败：' + (j.message || j.error || res.stdout || '')), 'danger');
			});
		};

		var savePushAll = function() {
			var form = self.collectBarkForm();
			if (form.enabled && !self.hasFormAnyChannel(form)) {
				ui.addNotification(null, E('p', '开启总开关前，请至少启用并填写一个推送通道'), 'warning');
				return;
			}
			return fs.exec('/usr/sbin/u60-bark', [ 'set', JSON.stringify(form) ]).then(function(res) {
				var j = {};
				try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
				self.refreshBarkHist();
				if (j.ok) {
					toastInfo(form.enabled ? ('推送配置已保存并启用 (' + (j.channel_label || '') + ')') : '推送配置已保存');
				} else {
					ui.addNotification(null, E('p', '保存失败：' + (j.error || res.stdout || '')), 'danger');
				}
			});
		};

		var makeChanSelectorCard = function(key, title, desc, isOn, hasVal) {
			return E('div', {
				'id': 'u60-ch-tab-' + key,
				'role': 'button',
				'tabindex': '0',
				'class': 'ut-chan-card' + (key === initChan ? ' is-selected' : ''),
				'click': function() { switchChanCard(key); },
				'keydown': function(ev) {
					if (ev.key === 'Enter' || ev.key === ' ') {
						ev.preventDefault();
						switchChanCard(key);
					}
				}
			}, [
				E('div', { 'style': 'display:flex;justify-content:space-between;align-items:flex-start;width:100%;gap:8px;' }, [
					E('span', { 'style': 'font-size:14px;font-weight:700;line-height:1.35;min-width:0;' }, [ title ]),
					E('span', { 'style': 'display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;white-space:nowrap;flex-shrink:0;padding-top:1px;' }, [
						E('span', {
							'id': 'u60-ch-dot-' + key,
							'class': 'ut-dot',
							'style': 'background:' + (isOn ? '#10b981' : (hasVal ? '#f59e0b' : 'rgba(148,163,184,0.4)')) + ';'
						}),
						E('span', {
							'id': 'u60-ch-tag-' + key,
							'style': 'color:' + (isOn ? '#10b981' : 'var(--ut-muted)') + ';'
						}, [ isOn ? '已启用' : (hasVal ? '已填待启用' : '未配置') ])
					])
				]),
				E('span', { 'style': 'font-size:12px;color:var(--ut-muted);line-height:1.45;' }, [ desc ])
			]);
		};

		var panePush = E('div', {
			'class': 'ut-pane' + (savedTab === 'push' ? ' is-active' : ''),
			'data-ut-pane': 'push'
		}, [
			// Top Master Switch & Action Header
			E('div', { 'class': 'ut-card', 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;' }, [
				E('div', { 'style': 'display:flex;flex-direction:column;gap:5px;' }, [
					E('div', { 'style': 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' }, [
						E('h2', { 'class': 'ut-page-title', 'style': 'margin:0;' }, [ '多通道消息实时推送' ]),
						E('span', {
							'id': 'u60-bark-status-badge',
							'class': 'ut-pill ' + (barkActive ? 'is-green' : (initChs.length > 0 ? 'is-amber' : ''))
						}, [ barkActive ? ('已启用 · ' + initChLbl) : (initChs.length > 0 ? ('待开启总开关 (' + initChLbl + ')') : '未配置通道') ])
					]),
					E('p', { 'class': 'ut-page-sub' }, [ '收到新短信、来电或新语音留言时，自动并发转发至已启用的一个或多个通道（支持企业微信、Telegram、SMTP 邮件、Webhook 与 Bark）。' ])
				]),
				E('div', { 'style': 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;' }, [
					E('div', { 'style': 'display:inline-flex;align-items:center;gap:9px;padding-right:6px;' }, [
						E('span', { 'style': 'font-size:13.5px;font-weight:600;' }, [ '自动推送总开关' ]),
						makeSwitch('u60-bark-en', bcfg.enabled, function(ev) {
							var form = self.collectBarkForm();
							if (form.enabled && !self.hasFormAnyChannel(form)) {
								ev.target.checked = false;
								ui.addNotification(null, E('p', '请先在下方至少启用并填写一个推送通道'), 'warning');
								return;
							}
							savePushAll();
						})
					]),
					E('button', {
						'type': 'button',
						'class': 'ut-btn',
						'click': function() {
							var form = self.collectBarkForm();
							if (!self.hasFormAnyChannel(form)) {
								ui.addNotification(null, E('p', '请先启用并填写至少一个推送通道'), 'warning');
								return;
							}
							return fs.exec('/usr/sbin/u60-bark', [ 'test', JSON.stringify(form) ]).then(function(res) {
								var j = {};
								try { j = JSON.parse((res && res.stdout) || '{}'); } catch (e) {}
								self.refreshBarkHist();
								if (j.ok) toastInfo('全通道测试已发送 (' + (j.channel || 'OK') + ')');
								else ui.addNotification(null, E('p', '测试失败：' + (j.message || j.error || res.stdout || '')), 'danger');
							});
						}
					}, [ '测试全部已启用通道' ]),
					E('button', {
						'type': 'button',
						'class': 'ut-btn ut-btn-primary',
						'click': savePushAll
					}, [ '保存推送配置' ])
				])
			]),

			// Channel Selector Grid + Active Channel Editor Card
			E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:18px;' }, [
				E('div', {}, [
					E('h3', { 'class': 'ut-card-title' }, [ '选择并配置推送通道' ]),
					E('p', { 'class': 'ut-card-desc' }, [ '点击下方卡片切换配置对应渠道；支持单通道独立使用，也可同时开启多个渠道并发推送。' ])
				]),

				E('div', { 'class': 'ut-chan-grid' }, [
					makeChanSelectorCard('wecom', '企业微信', '群机器人 Webhook · 兼容微信插件', !!(bcfg.wecom_enabled && bcfg.wecom_webhook), !!bcfg.wecom_webhook),
					makeChanSelectorCard('tg', 'Telegram', 'TG Bot 推送 · 验证码一键复制', !!(bcfg.tg_enabled && bcfg.tg_bot_token && bcfg.tg_chat_id), !!(bcfg.tg_bot_token && bcfg.tg_chat_id)),
					makeChanSelectorCard('email', '邮件 (SMTP)', 'SSL 465 / STARTTLS 587 · 多收件人', !!(bcfg.email_enabled && emailInitHas), emailInitHas),
					makeChanSelectorCard('webhook', '自定义 Webhook', '支持 curl · 钉钉 · 飞书 · 自建接口', !!(bcfg.webhook_enabled && bcfg.webhook_url), !!bcfg.webhook_url),
					makeChanSelectorCard('bark', 'iOS Bark', '苹果 APNs 推送 · 自动复制验证码', !!(bcfg.bark_enabled !== false && bcfg.device_key), !!bcfg.device_key)
				]),

				// Editor 1: WeCom
				E('div', {
					'id': 'u60-ch-pane-wecom',
					'style': 'display:' + (initChan === 'wecom' ? 'block' : 'none') + ';padding:18px;border-radius:14px;background:var(--ut-card-sub);border:1px solid var(--ut-border);'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--ut-border);' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:10px;' }, [
							makeSwitch('u60-ch-wecom-en', bcfg.wecom_enabled, function() { self.syncChannelDots(); }),
							E('div', {}, [
								E('div', { 'style': 'font-size:14px;font-weight:700;' }, [ '启用企业微信群机器人推送' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '采用纯文本消息格式，同时兼容企业微信客户端与个人微信插件接收' ])
							])
						]),
						E('button', { 'type': 'button', 'class': 'ut-btn ut-btn-sm', 'click': function() { runSingleChanTest('wecom', '企业微信'); } }, [ '单独测试企业微信' ])
					]),
					E('label', { 'class': 'ut-label' }, [ 'Webhook 地址或 Key' ]),
					E('input', {
						'id': 'u60-wecom-url',
						'type': 'text',
						'class': 'ut-input ut-mono',
						'placeholder': 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...（支持粘贴完整链接、Key 或官方 curl 示例）',
						'value': bcfg.wecom_webhook || '',
						'blur': function() { normalizeWecomInput(); self.syncChannelDots(); }
					}),
					E('div', { 'class': 'ut-hint' }, [ '提示：在企业微信群聊「添加群机器人」后复制 Webhook 地址粘贴即可，也可直接粘贴企业微信后台提供的整段 curl 命令。' ])
				]),

				// Editor 2: Telegram
				E('div', {
					'id': 'u60-ch-pane-tg',
					'style': 'display:' + (initChan === 'tg' ? 'block' : 'none') + ';padding:18px;border-radius:14px;background:var(--ut-card-sub);border:1px solid var(--ut-border);'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--ut-border);' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:10px;' }, [
							makeSwitch('u60-ch-tg-en', bcfg.tg_enabled, function() { self.syncChannelDots(); }),
							E('div', {}, [
								E('div', { 'style': 'font-size:14px;font-weight:700;' }, [ '启用 Telegram 机器人推送' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '支持自动复用本机代理链路直连官方 API，验证码在 TG 内点按即可复制' ])
							])
						]),
						E('button', { 'type': 'button', 'class': 'ut-btn ut-btn-sm', 'click': function() { runSingleChanTest('tg', 'Telegram'); } }, [ '单独测试 Telegram' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;' }, [
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'Bot Token' ]),
							E('input', {
								'id': 'u60-tg-token',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ',
								'value': bcfg.tg_bot_token || '',
								'blur': function() { splitTgUrlIfPasted(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'Chat ID（多个以逗号分隔）' ]),
							E('input', {
								'id': 'u60-tg-chatid',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': '个人 ID 或群组/频道 -100...',
								'value': bcfg.tg_chat_id || '',
								'blur': function() { splitTgUrlIfPasted(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'API 接口域名（可选自建反代）' ]),
							E('input', {
								'id': 'u60-tg-api',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'https://api.telegram.org',
								'value': bcfg.tg_api_base || 'https://api.telegram.org'
							})
						])
					])
				]),

				// Editor 3: SMTP Email
				E('div', {
					'id': 'u60-ch-pane-email',
					'style': 'display:' + (initChan === 'email' ? 'block' : 'none') + ';padding:18px;border-radius:14px;background:var(--ut-card-sub);border:1px solid var(--ut-border);'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--ut-border);' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:10px;' }, [
							makeSwitch('u60-ch-email-en', bcfg.email_enabled, function() { self.syncChannelDots(); }),
							E('div', {}, [
								E('div', { 'style': 'font-size:14px;font-weight:700;' }, [ '启用 SMTP 电子邮件推送' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '输入 QQ / 163 / 139 / Gmail / Outlook / iCloud 等邮箱可自动填充服务器参数，多收件人用逗号分隔' ])
							])
						]),
						E('button', { 'type': 'button', 'class': 'ut-btn ut-btn-sm', 'click': function() { runSingleChanTest('email', '邮件 (SMTP)'); } }, [ '单独测试邮件推送' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;' }, [
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '发件邮箱账号（SMTP 登录用户名）' ]),
							E('input', {
								'id': 'u60-email-user',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'your_name@qq.com / @163.com / @gmail.com',
								'value': bcfg.email_user || '',
								'blur': function() { normalizeEmailInput(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'SMTP 授权码 / 密码' ]),
							E('input', {
								'id': 'u60-email-pass',
								'type': 'password',
								'class': 'ut-input ut-mono',
								'placeholder': 'QQ / 163 / Gmail 等请填写客户端专用授权码',
								'value': bcfg.email_pass || '',
								'blur': function() { normalizeEmailInput(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '收件人邮箱（多个以逗号分隔）' ]),
							E('input', {
								'id': 'u60-email-to',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'dest@example.com（可填发件邮箱发给自己）',
								'value': bcfg.email_to || '',
								'blur': function() { normalizeEmailInput(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'SMTP 服务器地址' ]),
							E('input', {
								'id': 'u60-email-host',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'smtp.qq.com（留空可根据邮箱后缀自动识别）',
								'value': bcfg.email_smtp_host || '',
								'blur': function() { normalizeEmailInput(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '端口与加密方式' ]),
							E('div', { 'style': 'display:grid;grid-template-columns:92px 1fr;gap:8px;' }, [
								E('input', {
									'id': 'u60-email-port',
									'type': 'number',
									'class': 'ut-input ut-mono',
									'placeholder': '465',
									'value': String(bcfg.email_smtp_port || 465)
								}),
								E('select', {
									'id': 'u60-email-sec',
									'class': 'ut-select',
									'change': function(ev) {
										var pEl = document.getElementById('u60-email-port');
										if (pEl) {
											if (ev.target.value === 'ssl' && (pEl.value === '587' || pEl.value === '25')) pEl.value = '465';
											else if (ev.target.value === 'starttls' && (pEl.value === '465' || pEl.value === '25')) pEl.value = '587';
											else if (ev.target.value === 'none' && (pEl.value === '465' || pEl.value === '587')) pEl.value = '25';
										}
										self.syncChannelDots();
									}
								}, [
									E('option', { 'value': 'ssl', 'selected': (!bcfg.email_security || bcfg.email_security === 'ssl') ? '' : null }, [ 'SSL / TLS (默认 465)' ]),
									E('option', { 'value': 'starttls', 'selected': bcfg.email_security === 'starttls' ? '' : null }, [ 'STARTTLS (默认 587)' ]),
									E('option', { 'value': 'none', 'selected': bcfg.email_security === 'none' ? '' : null }, [ '无加密明文 (内网 25)' ])
								])
							])
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '发件显示邮箱（可选，留空同登录账号）' ]),
							E('input', {
								'id': 'u60-email-from',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': '默认与登录邮箱一致（自建中继可自定义）',
								'value': bcfg.email_from || ''
							})
						])
					]),
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;' }, [
						E('div', { 'class': 'ut-hint', 'style': 'margin:0;' }, [ '提示：国内 QQ / 163 邮箱需在网页端「设置 → 账户/POP3/SMTP」开启 SMTP 服务并生成授权码；Gmail / Outlook 支持自动复用本机代理链路。' ]),
						E('label', { 'style': 'display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ut-muted);cursor:pointer;user-select:none;' }, [
							E('input', { 'id': 'u60-email-insecure', 'type': 'checkbox', 'checked': bcfg.email_insecure ? '' : null }),
							'跳过自签 TLS 证书校验'
						])
					])
				]),

				// Editor 3: Custom curl / Webhook
				E('div', {
					'id': 'u60-ch-pane-webhook',
					'style': 'display:' + (initChan === 'webhook' ? 'block' : 'none') + ';padding:18px;border-radius:14px;background:var(--ut-card-sub);border:1px solid var(--ut-border);'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--ut-border);' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:10px;' }, [
							makeSwitch('u60-ch-wh-en', bcfg.webhook_enabled, function() { self.syncChannelDots(); }),
							E('div', {}, [
								E('div', { 'style': 'font-size:14px;font-weight:700;' }, [ '启用自定义 curl / 通用 Webhook 推送' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '零模板自动识别钉钉、飞书、Server酱、PushPlus；支持直接粘贴整段 curl 命令自动拆解' ])
							])
						]),
						E('button', { 'type': 'button', 'class': 'ut-btn ut-btn-sm', 'click': function() { runSingleChanTest('webhook', '自定义 Webhook'); } }, [ '单独测试此接口' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;' }, [
						E('div', { 'style': 'grid-column: 1 / -1;' }, [
							E('label', { 'class': 'ut-label' }, [ '请求 URL（或直接粘贴整段 curl 命令自动解析）' ]),
							E('input', {
								'id': 'u60-wh-url',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'https://open.feishu.cn/open-apis/bot/v2/hook/... 或粘贴 curl -X POST \'https://...\' -d \'...\'',
								'value': bcfg.webhook_url || '',
								'blur': function() { parseWebhookCurlInput(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '请求方式与格式' ]),
							E('div', { 'style': 'display:grid;grid-template-columns:104px 1fr;gap:8px;' }, [
								E('select', { 'id': 'u60-wh-method', 'class': 'ut-select' }, [
									E('option', { 'value': 'POST', 'selected': (!bcfg.webhook_method || bcfg.webhook_method === 'POST') ? '' : null }, [ 'POST' ]),
									E('option', { 'value': 'GET', 'selected': bcfg.webhook_method === 'GET' ? '' : null }, [ 'GET' ])
								]),
								E('select', { 'id': 'u60-wh-ctype', 'class': 'ut-select' }, [
									E('option', { 'value': 'application/json', 'selected': (!bcfg.webhook_content_type || bcfg.webhook_content_type === 'application/json') ? '' : null }, [ 'JSON (application/json)' ]),
									E('option', { 'value': 'application/x-www-form-urlencoded', 'selected': bcfg.webhook_content_type === 'application/x-www-form-urlencoded' ? '' : null }, [ '表单 (form-urlencoded)' ]),
									E('option', { 'value': 'text/plain', 'selected': bcfg.webhook_content_type === 'text/plain' ? '' : null }, [ '纯文本 (text/plain)' ])
								])
							])
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '自定义请求头（可选）' ]),
							E('input', {
								'id': 'u60-wh-headers',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'Authorization: Bearer your_token',
								'value': bcfg.webhook_headers || ''
							})
						]),
						E('div', { 'style': 'grid-column: 1 / -1;' }, [
							E('label', { 'class': 'ut-label' }, [ '请求体模板（留空即可自动适配；可用变量：{text} {title} {body} {code} {sender} {time}）' ]),
							E('input', {
								'id': 'u60-wh-body',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': '留空自动识别钉钉/飞书/Server酱/PushPlus/标准 JSON；自定义示例：{"text":"{text}"}',
								'value': bcfg.webhook_body || ''
							})
						])
					])
				]),

				// Editor 4: iOS Bark
				E('div', {
					'id': 'u60-ch-pane-bark',
					'style': 'display:' + (initChan === 'bark' ? 'block' : 'none') + ';padding:18px;border-radius:14px;background:var(--ut-card-sub);border:1px solid var(--ut-border);'
				}, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--ut-border);' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:10px;' }, [
							makeSwitch('u60-ch-bark-en', bcfg.bark_enabled !== false, function() { self.syncChannelDots(); }),
							E('div', {}, [
								E('div', { 'style': 'font-size:14px;font-weight:700;' }, [ '启用 iOS Bark 推送' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '通过苹果 APNs 秒级送达 iPhone，收到验证码时支持自动写入手机剪贴板' ])
							])
						]),
						E('button', { 'type': 'button', 'class': 'ut-btn ut-btn-sm', 'click': function() { runSingleChanTest('bark', 'iOS Bark'); } }, [ '单独测试 Bark' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fit, minmax(238px, 1fr));gap:14px;' }, [
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'Bark Device Key（多设备逗号分隔）' ]),
							E('input', {
								'id': 'u60-bark-key',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': '粘贴 Key 或 https://api.day.app/AbCd...',
								'value': bcfg.device_key || '',
								'blur': function() { splitBarkUrlIfPasted(); self.syncChannelDots(); }
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ 'Bark 服务器地址' ]),
							E('input', {
								'id': 'u60-bark-server',
								'type': 'text',
								'class': 'ut-input ut-mono',
								'placeholder': 'https://api.day.app',
								'value': bcfg.server || 'https://api.day.app'
							})
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '通知提醒级别' ]),
							E('select', { 'id': 'u60-bark-level', 'class': 'ut-select' }, [
								E('option', { 'value': 'timeSensitive', 'selected': (!bcfg.level || bcfg.level === 'timeSensitive') ? '' : null }, [ '时效性通知 (Time Sensitive)' ]),
								E('option', { 'value': 'active', 'selected': bcfg.level === 'active' ? '' : null }, [ '默认通知 (Active)' ]),
								E('option', { 'value': 'critical', 'selected': bcfg.level === 'critical' ? '' : null }, [ '重要提醒 (Critical)' ]),
								E('option', { 'value': 'passive', 'selected': bcfg.level === 'passive' ? '' : null }, [ '静默通知 (Passive)' ])
							])
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '提示音与通知分组' ]),
							E('div', { 'style': 'display:grid;grid-template-columns:minmax(122px, 1.15fr) minmax(104px, 1fr);gap:8px;' }, [
								E('select', { 'id': 'u60-bark-sound', 'class': 'ut-select' }, [
									E('option', { 'value': '', 'selected': !bcfg.sound ? '' : null }, [ '默认提示音' ]),
									E('option', { 'value': 'bell', 'selected': bcfg.sound === 'bell' ? '' : null }, [ 'Bell' ]),
									E('option', { 'value': 'glass', 'selected': bcfg.sound === 'glass' ? '' : null }, [ 'Glass' ]),
									E('option', { 'value': 'calypso', 'selected': bcfg.sound === 'calypso' ? '' : null }, [ 'Calypso' ]),
									E('option', { 'value': 'telegraph', 'selected': bcfg.sound === 'telegraph' ? '' : null }, [ 'Telegraph' ]),
									E('option', { 'value': 'silence', 'selected': bcfg.sound === 'silence' ? '' : null }, [ '静音' ])
								]),
								E('input', {
									'id': 'u60-bark-group',
									'type': 'text',
									'class': 'ut-input',
									'placeholder': '分组名',
									'value': bcfg.group || 'U60Pro短信'
								})
							])
						])
					])
				])
			]),

			// Bottom Two-Column: Rules Card + Push History Card
			E('div', { 'class': 'ut-two-col' }, [
				E('div', { 'class': 'ut-card' }, [
					E('div', { 'style': 'margin-bottom:10px;' }, [
						E('h3', { 'class': 'ut-card-title' }, [ '转发联动规则' ]),
						E('p', { 'class': 'ut-card-desc' }, [ '对所有已启用推送通道统一生效，修改后点击右上角「保存推送配置」或自动即时保存。' ])
					]),
					E('div', {}, [
						E('div', { 'class': 'ut-switch-row' }, [
							E('div', {}, [
								E('div', { 'style': 'font-size:13.5px;font-weight:600;' }, [ '自动识别并提取验证码' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);margin-top:2px;' }, [ 'Bark 自动附带复制参数，Telegram 支持点按一键复制验证码' ])
							]),
							makeSwitch('u60-bark-autocopy', bcfg.auto_copy_code !== false, savePushAll)
						]),
						E('div', { 'class': 'ut-switch-row' }, [
							E('div', {}, [
								E('div', { 'style': 'font-size:13.5px;font-weight:600;' }, [ '短信转发成功后自动标为已读' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);margin-top:2px;' }, [ '推送成功后本机小屏幕与网页不再亮屏提醒未读；失败则保留提醒' ])
							]),
							makeSwitch('u60-bark-autoreadsms', !!bcfg.auto_read_sms, savePushAll)
						]),
						E('div', { 'class': 'ut-switch-row' }, [
							E('div', {}, [
								E('div', { 'style': 'font-size:13.5px;font-weight:600;' }, [ '未接来电转发成功后自动已读' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);margin-top:2px;' }, [ '推送成功后自动消除本机未接来电锁屏通知与未读红点' ])
							]),
							makeSwitch('u60-bark-autoreadmc', !!bcfg.auto_read_missed_call, savePushAll)
						]),
						E('div', { 'class': 'ut-switch-row' }, [
							E('div', {}, [
								E('div', { 'style': 'font-size:13.5px;font-weight:600;' }, [ '转发成功后自动清理 SIM 卡短信' ]),
								E('div', { 'style': 'font-size:12px;color:var(--ut-muted);margin-top:2px;' }, [ '推送成功后自动删除 SIM 卡内原短信，防止卡存储槽位写满' ])
							]),
							makeSwitch('u60-bark-autodel', !!bcfg.auto_delete_pushed, savePushAll)
						])
					])
				]),

				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:12px;' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;' }, [
						E('div', {}, [
							E('h3', { 'class': 'ut-card-title' }, [ '最近推送记录' ]),
							E('p', { 'class': 'ut-card-desc' }, [ '保留最近发送状态，便于快速排查网络或密钥配置' ])
						]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-sm',
							'click': function() { return self.refreshBarkHist(); }
						}, [ '刷新' ])
					]),
					E('div', { 'id': 'u60-bark-hist-box' }, [ this.buildBarkHistBox(bhist) ])
				])
			])
		]);
		body.appendChild(panePush);

		// =====================================================================
		// PANE 3: AT 调试终端 (Clean Modem Console)
		// =====================================================================
		var presets = [
			[ 'ATI', '模块信息 ATI' ],
			[ 'AT+ICCID', 'SIM 卡号 ICCID' ],
			[ 'AT+CIMI', '国际识别码 IMSI' ],
			[ 'AT+CGSN', '查询 IMEI' ],
			[ 'AT+CNUM', '本机号码 CNUM' ],
			[ 'AT+COPS?', '当前运营商' ],
			[ 'AT$QCSYSMODE', '网络制式' ],
			[ 'AT+C5GREG?', '5G 注册状态' ],
			[ 'AT+CGACT?', '承载激活状态' ],
			[ 'AT+CGPADDR', '承载 IP 地址' ],
			[ 'AT+CGDCONT?', 'APN 列表' ],
			[ 'AT+CGCONTRDP', '激活会话详情' ],
			[ 'AT+CEER', '拨号失败原因' ]
		];

		var paneAt = E('div', {
			'class': 'ut-pane' + (savedTab === 'at' ? ' is-active' : ''),
			'data-ut-pane': 'at'
		}, [
			E('div', { 'class': 'ut-page-head' }, [
				E('div', {}, [
					E('h2', { 'class': 'ut-page-title' }, [ '基带 AT 调试终端' ]),
					E('p', { 'class': 'ut-page-sub' }, [ '直接向高通 SDX75 5G 调制解调器发送 AT 指令并查看原始返回报文。' ])
				])
			]),

			E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:14px;' }, [
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;' },
					presets.map(function(it) {
						return E('button', {
							'type': 'button',
							'class': 'ut-chip ut-mono',
							'click': function() {
								document.getElementById('u60-at-input').value = it[0];
								document.getElementById('u60-at-send-btn').click();
							}
						}, [ it[1] ]);
					})
				),
				E('div', { 'style': 'display:flex;gap:10px;' }, [
					E('input', {
						'id': 'u60-at-input',
						'type': 'text',
						'class': 'ut-input ut-mono',
						'value': 'ATI',
						'placeholder': '输入 AT 命令后按回车执行...',
						'keydown': function(ev) {
							if (ev.key === 'Enter') document.getElementById('u60-at-send-btn').click();
						}
					}),
					E('button', {
						'id': 'u60-at-send-btn',
						'type': 'button',
						'class': 'ut-btn ut-btn-primary',
						'style': 'padding:0 22px;',
						'click': function() {
							var cmd = document.getElementById('u60-at-input').value.trim();
							var outPre = document.getElementById('u60-at-output');
							if (!cmd) return;
							var appendMode = false;
							try { appendMode = (localStorage.getItem('u60_at_append') === '1'); } catch (e) {}
							var now = new Date();
							var ts = [ now.getHours(), now.getMinutes(), now.getSeconds() ].map(function(n) {
								return (n < 10 ? '0' : '') + n;
							}).join(':');
							var prevText = '';
							if (appendMode) {
								var cur = outPre.textContent || '';
								if (cur && cur.indexOf('# ') !== 0) prevText = cur.replace(/\s+$/, '');
								outPre.textContent = (prevText ? prevText + '\n\n' : '') + '[' + ts + '] $ ' + cmd + '\n正在等待基带响应...';
							} else {
								outPre.textContent = '$ ' + cmd + '\n正在等待基带响应...';
							}
							outPre.scrollTop = outPre.scrollHeight;
							var pre = /^AT\+CG(PADDR|CONTRDP)\b/i.test(cmd)
								? fs.exec('/usr/bin/u60-ctl', [ 'at', 'AT+CGPIAF=1,1,0,1' ]).catch(function() {})
								: Promise.resolve();
							return pre.then(function() {
								return fs.exec('/usr/bin/u60-ctl', [ 'at', cmd ]);
							}).then(function(res) {
								var j = {};
								try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
								var body = j.response || j.error || res.stdout || '无返回';
								if (appendMode) {
									var next = (prevText ? prevText + '\n\n' : '') + '[' + ts + '] $ ' + cmd + '\n' + body;
									if (next.length > 120000) next = next.slice(next.length - 120000);
									outPre.textContent = next;
								} else {
									outPre.textContent = '$ ' + cmd + '\n\n' + body;
								}
								outPre.scrollTop = outPre.scrollHeight;
							});
						}
					}, [ '执行指令' ])
				]),
				E('div', { 'class': 'ut-term-win' }, [
					E('div', { 'class': 'ut-term-bar' }, [
						E('div', { 'style': 'display:flex;align-items:center;gap:7px;' }, [
							E('span', { 'style': 'width:10px;height:10px;border-radius:50%;background:#ef4444;display:inline-block;' }),
							E('span', { 'style': 'width:10px;height:10px;border-radius:50%;background:#f59e0b;display:inline-block;' }),
							E('span', { 'style': 'width:10px;height:10px;border-radius:50%;background:#10b981;display:inline-block;' }),
							E('span', { 'class': 'ut-mono', 'style': 'margin-left:6px;font-size:12px !important;' }, [ 'SDX75 Modem AT Console' ])
						]),
						E('div', { 'style': 'display:flex;gap:8px;align-items:center;' }, [
							(function() {
								var initApp = false;
								try { initApp = (localStorage.getItem('u60_at_append') === '1'); } catch (e) {}
								var applyBtnStyle = function(el, on) {
									el.textContent = on ? '持续显示' : '读清模式';
									el.style.background = on ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.08)';
									el.style.color = on ? '#6ee7b7' : '#cbd5e1';
									el.title = on ? '当前：保留历史输出（点击切换为每次执行清空）' : '当前：每次执行清空旧输出（点击切换为持续追加显示）';
								};
								var btn = E('button', {
									'id': 'u60-at-mode-btn',
									'type': 'button',
									'style': 'border:none;padding:3px 10px;border-radius:6px;font-size:11.5px;cursor:pointer;',
									'click': function() {
										var curOn = false;
										try { curOn = (localStorage.getItem('u60_at_append') === '1'); } catch (e) {}
										var nextOn = !curOn;
										try { localStorage.setItem('u60_at_append', nextOn ? '1' : '0'); } catch (e) {}
										applyBtnStyle(this, nextOn);
										toastInfo(nextOn ? 'AT 终端已切换为：持续显示（保留历史）' : 'AT 终端已切换为：读清模式（每次清空）');
									}
								});
								applyBtnStyle(btn, initApp);
								return btn;
							})(),
							E('button', {
								'type': 'button',
								'style': 'background:rgba(255,255,255,0.08);border:none;color:#cbd5e1;padding:3px 10px;border-radius:6px;font-size:11.5px;cursor:pointer;',
								'click': function() {
									var t = document.getElementById('u60-at-output').textContent || '';
									if (navigator.clipboard) navigator.clipboard.writeText(t);
									toastInfo('已复制终端输出');
								}
							}, [ '复制' ]),
							E('button', {
								'type': 'button',
								'style': 'background:rgba(255,255,255,0.08);border:none;color:#cbd5e1;padding:3px 10px;border-radius:6px;font-size:11.5px;cursor:pointer;',
								'click': function() {
									document.getElementById('u60-at-output').textContent = '# 已清空，点击上方预设指令或输入命令按回车执行...';
								}
							}, [ '清屏' ])
						])
					]),
					E('pre', { 'id': 'u60-at-output', 'class': 'ut-term-pre' }, [
						'# 点击上方快捷按钮或输入 AT 指令按回车即可查询基带实时状态...'
					])
				])
			])
		]);
		body.appendChild(paneAt);

		// =====================================================================
		// PANE 4: 设备与测速引擎 (IMEI + Better-Speedtest Small-Screen Defaults)
		// =====================================================================
		var curSrc = [ 'cnspeed', 'auto', 'ookla', 'cdn' ].indexOf(spdtObj.source) >= 0 ? spdtObj.source : 'cnspeed';
		var curMode = [ 'both', 'down', 'up' ].indexOf(spdtObj.mode) >= 0 ? spdtObj.mode : 'both';
		var curDur = [ 5, 10, 15, 30 ].indexOf(Number(spdtObj.duration)) >= 0 ? Number(spdtObj.duration) : 10;

		var paneDevice = E('div', {
			'class': 'ut-pane' + (savedTab === 'device' ? ' is-active' : ''),
			'data-ut-pane': 'device'
		}, [
			E('div', { 'class': 'ut-page-head' }, [
				E('div', {}, [
					E('h2', { 'class': 'ut-page-title' }, [ '设备识别码与网络测速' ]),
					E('p', { 'class': 'ut-page-sub' }, [ '管理基带 NV 识别码（自动备份出厂值）及机身 320×480 小屏 Better-Speedtest 默认测速参数。' ])
				])
			]),

			E('div', { 'class': 'ut-two-col' }, [
				// Card A: IMEI
				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:16px;' }, [
					E('div', {}, [
						E('h3', { 'class': 'ut-card-title' }, [ '设备识别码配置 (IMEI)' ]),
						E('p', { 'class': 'ut-card-desc' }, [ '支持输入 14 位自动补全第 15 位 Luhn 校验码；写入基带 NV 后重启设备生效。' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;' }, [
						E('div', { 'class': 'ut-stat-box' }, [
							E('span', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '当前生效 IMEI' ]),
							E('b', { 'class': 'ut-mono', 'style': 'font-size:15px !important;color:var(--ut-text);' }, [ m.imei || '--' ])
						]),
						E('div', { 'class': 'ut-stat-box' }, [
							E('span', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '出厂安全备份' ]),
							E('b', { 'class': 'ut-mono', 'style': 'font-size:15px !important;color:#10b981;' }, [ m.original_imei || m.imei || '--' ])
						])
					]),
					E('div', {}, [
						E('label', { 'class': 'ut-label' }, [ '目标 15 位 IMEI' ]),
						E('input', {
							'id': 'u60-imei-input',
							'type': 'text',
							'maxlength': '15',
							'class': 'ut-input ut-mono',
							'placeholder': '输入 14 位（自动算校验位）或完整 15 位数字',
							'value': m.imei || ''
						})
					]),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;' }, [
						E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;' }, [
							E('button', {
								'type': 'button',
								'class': 'ut-btn',
								'click': function() {
									var inp = document.getElementById('u60-imei-input');
									var v = (inp.value || '').replace(/\D/g, '');
									if (v.length === 14) {
										inp.value = v + calcLuhnCheckDigit(v);
										toastInfo('已自动补全校验位：' + inp.value);
									} else {
										var base = '86824507';
										for (var i = 0; i < 6; i++) base += String(Math.floor(Math.random() * 10));
										inp.value = base + calcLuhnCheckDigit(base);
									}
								}
							}, [ '随机生成 / 补全校验位' ]),
							E('button', {
								'type': 'button',
								'class': 'ut-btn',
								'click': function() {
									return fs.exec('/usr/bin/u60-ctl', [ 'restore-imei' ]).then(function(res) {
										var j = {};
										try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
										if (j.ok) toastInfo('已恢复出厂备份 IMEI，重启设备后生效');
										else ui.addNotification(null, E('p', '恢复失败：' + (j.error || res.stdout || '')), 'warning');
									});
								}
							}, [ '恢复出厂' ])
						]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-primary',
							'click': function() {
								var raw = (document.getElementById('u60-imei-input').value || '').replace(/\D/g, '');
								if (raw.length === 14) raw += calcLuhnCheckDigit(raw);
								if (!isValidImei(raw)) {
									ui.addNotification(null, E('p', 'IMEI 长度或 Luhn 校验位不合法，请检查后重试'), 'warning');
									return;
								}
								ui.showModal('确认写入新 IMEI？', [
									E('p', {}, [ '即将向基带 NV 写入新 IMEI：', E('b', {}, [ raw ]), '。写入完成后重启设备生效。' ]),
									E('div', { 'class': 'right', 'style': 'display:flex;justify-content:flex-end;gap:8px;' }, [
										E('button', { 'class': 'btn', 'click': ui.hideModal }, [ '取消' ]),
										E('button', {
											'class': 'btn cbi-button-action important',
											'click': function() {
												ui.hideModal();
												return fs.exec('/usr/bin/u60-ctl', [ 'set-imei', raw ]).then(function(res) {
													var j = {};
													try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
													if (j.ok) toastInfo('IMEI 写入完成 (' + raw + ')，重启设备后生效');
													else ui.addNotification(null, E('p', 'IMEI 写入失败：' + (res.stdout || '')), 'warning');
												});
											}
										}, [ '确认写入' ])
									])
								]);
							}
						}, [ '写入新 IMEI' ])
					])
				]),

				// Card A2: IMEI2 (second slot)
				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:16px;' }, [
					E('div', {}, [
						E('h3', { 'class': 'ut-card-title' }, [ '第二卡槽 IMEI (IMEI2)' ]),
						E('p', { 'class': 'ut-card-desc' }, [ '写入 [NV_EFS0] filepath=/nvm/context1/550，与卡槽1互不影响；重启设备生效。' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;' }, [
						E('div', { 'class': 'ut-stat-box' }, [
							E('span', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '当前 IMEI2' ]),
							E('b', { 'id': 'u60-imei2-cur', 'class': 'ut-mono', 'style': 'font-size:15px !important;color:var(--ut-text);' }, [ m.imei2 || '--' ])
						]),
						E('div', { 'class': 'ut-stat-box' }, [
							E('span', { 'style': 'font-size:12px;color:var(--ut-muted);' }, [ '出厂备份 IMEI2' ]),
							E('b', { 'class': 'ut-mono', 'style': 'font-size:15px !important;color:#10b981;' }, [ m.original_imei2 || m.imei2 || '--' ])
						])
					]),
					E('div', {}, [
						E('label', { 'class': 'ut-label' }, [ '目标 15 位 IMEI2' ]),
						E('input', {
							'id': 'u60-imei2-input',
							'type': 'text',
							'maxlength': '15',
							'class': 'ut-input ut-mono',
							'placeholder': '输入 14 位（自动算校验位）或完整 15 位数字',
							'value': m.imei2 || ''
						})
					]),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;' }, [
						E('button', {
							'type': 'button',
							'class': 'ut-btn',
							'click': function() {
								var inp = document.getElementById('u60-imei2-input');
								var v = (inp.value || '').replace(/\D/g, '');
								if (v.length === 14) {
									inp.value = v + calcLuhnCheckDigit(v);
									toastInfo('已自动补全校验位：' + inp.value);
								} else {
									var base = '86824507';
									for (var i = 0; i < 6; i++) base += String(Math.floor(Math.random() * 10));
									inp.value = base + calcLuhnCheckDigit(base);
								}
							}
						}, [ '随机生成 / 补全' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn',
							'click': function() {
								return fs.exec('/usr/bin/u60-ctl', [ 'get-imei2' ]).then(function(res) {
									var j = {};
									try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
									var el = document.getElementById('u60-imei2-cur');
									if (j.ok && j.imei2) {
										if (el) el.textContent = j.imei2;
										toastInfo('IMEI2：' + j.imei2 + '（' + (j.source || 'nv') + '）');
									} else {
										ui.addNotification(null, E('p', '读取 IMEI2 失败：' + (j.error || res.stdout || '')), 'warning');
									}
								});
							}
						}, [ '读取 IMEI2' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn',
							'click': function() {
								return fs.exec('/usr/bin/u60-ctl', [ 'restore-imei2' ]).then(function(res) {
									var j = {};
									try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
									if (j.ok) toastInfo('已恢复出厂备份 IMEI2，重启设备后生效');
									else ui.addNotification(null, E('p', '恢复失败：' + (j.error || res.stdout || '')), 'warning');
								});
							}
						}, [ '恢复出厂' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-primary',
							'click': function() {
								var raw = (document.getElementById('u60-imei2-input').value || '').replace(/\D/g, '');
								if (raw.length === 14) raw += calcLuhnCheckDigit(raw);
								if (!isValidImei(raw)) {
									ui.addNotification(null, E('p', 'IMEI2 长度或 Luhn 校验位不合法'), 'warning');
									return;
								}
								if (m.imei && raw === m.imei) {
									ui.addNotification(null, E('p', 'IMEI2 不能与 IMEI1 相同'), 'warning');
									return;
								}
								ui.showModal('确认写入 IMEI2？', [
									E('p', {}, [ '即将向第二卡槽 NV 写入 IMEI2：', E('b', {}, [ raw ]), '。与卡槽1互不影响，重启后生效。' ]),
									E('div', { 'class': 'right', 'style': 'display:flex;justify-content:flex-end;gap:8px;' }, [
										E('button', { 'class': 'btn', 'click': ui.hideModal }, [ '取消' ]),
										E('button', {
											'class': 'btn cbi-button-action important',
											'click': function() {
												ui.hideModal();
												return fs.exec('/usr/bin/u60-ctl', [ 'set-imei2', raw ]).then(function(res) {
													var j = {};
													try { j = JSON.parse(res.stdout || '{}'); } catch (e) {}
													if (j.ok) toastInfo('IMEI2 写入完成 (' + raw + ')，重启设备后生效');
													else ui.addNotification(null, E('p', 'IMEI2 写入失败：' + (res.stdout || '')), 'warning');
												});
											}
										}, [ '确认写入' ])
									])
								]);
							}
						}, [ '写入 IMEI2' ])
					])
				]),

				// Card B: Better-Speedtest Engine & Small-Screen Defaults
				E('div', { 'class': 'ut-card', 'style': 'display:flex;flex-direction:column;gap:16px;' }, [
					E('div', { 'style': 'display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;' }, [
						E('div', { 'style': 'flex:1;min-width:200px;' }, [
							E('h3', { 'class': 'ut-card-title' }, [ '网络测速引擎 (Better-Speedtest)' ]),
							E('p', { 'class': 'ut-card-desc' }, [ '机身小屏与网页后台共用 Better-Speedtest 核心（支持全球网测、Ookla、多源 CDN 上下行、延迟与抖动测试）。' ])
						]),
						E('a', {
							'href': L.url('admin', 'network', 'speedtest'),
							'class': 'ut-btn ut-btn-primary',
							'style': 'text-decoration:none;white-space:nowrap;'
						}, [ '打开网页测速面板' ])
					]),
					E('div', { 'style': 'display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:12px;' }, [
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '小屏默认测速源' ]),
							E('select', { 'id': 'u60-st-src', 'class': 'ut-input' }, [
								E('option', { 'value': 'cnspeed', 'selected': curSrc === 'cnspeed' ? '' : null }, [ '全球网测 (推荐)' ]),
								E('option', { 'value': 'auto', 'selected': curSrc === 'auto' ? '' : null }, [ '自动择优' ]),
								E('option', { 'value': 'ookla', 'selected': curSrc === 'ookla' ? '' : null }, [ 'Speedtest (Ookla)' ]),
								E('option', { 'value': 'cdn', 'selected': curSrc === 'cdn' ? '' : null }, [ '国内 / 全球 CDN' ])
							])
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '小屏测速方向' ]),
							E('select', { 'id': 'u60-st-mode', 'class': 'ut-input' }, [
								E('option', { 'value': 'both', 'selected': curMode === 'both' ? '' : null }, [ '下载 + 上传 (上下行)' ]),
								E('option', { 'value': 'down', 'selected': curMode === 'down' ? '' : null }, [ '仅测下载' ]),
								E('option', { 'value': 'up', 'selected': curMode === 'up' ? '' : null }, [ '仅测上传' ])
							])
						]),
						E('div', {}, [
							E('label', { 'class': 'ut-label' }, [ '单向测速时长' ]),
							E('select', { 'id': 'u60-st-dur', 'class': 'ut-input' }, [
								E('option', { 'value': '5', 'selected': curDur === 5 ? '' : null }, [ '5 秒 (快速)' ]),
								E('option', { 'value': '10', 'selected': curDur === 10 ? '' : null }, [ '10 秒 (标准)' ]),
								E('option', { 'value': '15', 'selected': curDur === 15 ? '' : null }, [ '15 秒' ]),
								E('option', { 'value': '30', 'selected': curDur === 30 ? '' : null }, [ '30 秒' ])
							])
						])
					]),
					E('div', { 'style': 'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;' }, [
						E('button', {
							'type': 'button',
							'class': 'ut-btn',
							'click': function() {
								document.getElementById('u60-st-src').value = 'cnspeed';
								document.getElementById('u60-st-mode').value = 'both';
								document.getElementById('u60-st-dur').value = '10';
								return fs.exec('/usr/bin/u60-ctl', [ 'speedtest-set', JSON.stringify({ source: 'cnspeed', mode: 'both', duration: 10 }) ]).then(function() {
									toastInfo('已恢复默认测速参数（全球网测 · 上下行 · 10 秒）');
								});
							}
						}, [ '恢复默认' ]),
						E('button', {
							'type': 'button',
							'class': 'ut-btn ut-btn-primary',
							'click': function() {
								var payload = {
									source: document.getElementById('u60-st-src').value || 'cnspeed',
									mode: document.getElementById('u60-st-mode').value || 'both',
									duration: Number(document.getElementById('u60-st-dur').value || 10)
								};
								return fs.exec('/usr/bin/u60-ctl', [ 'speedtest-set', JSON.stringify(payload) ]).then(function() {
									toastInfo('测速参数已保存并同步至机身小屏');
								});
							}
						}, [ '保存同步至小屏' ])
					])
				])
			])
		]);
		body.appendChild(paneDevice);

		if (window.requestAnimationFrame) {
			window.requestAnimationFrame(function() {
				wrapper.classList.toggle('ut-dark', detectDarkTheme());
			});
		}

		poll.add(function() {
			wrapper.classList.toggle('ut-dark', detectDarkTheme());
			return Promise.all([
				L.resolveDefault(fs.read('/tmp/u60-state.json'), '{}'),
				L.resolveDefault(fs.read('/data/openwrt-custom/state/sms_read.dat'), null)
			]).then(function(res) {
				var pst = {};
				try { pst = JSON.parse(res[0] || '{}'); } catch (e) {}
				var pm = pst.modem || {};
				var cnt = Number(pm.sms_count || 0);
				var ltm = pst.sms_latest_time || '';
				var readRaw = res[1] || '';

				if (cnt !== self.lastSmsCount || ltm !== self.lastSmsLatestTime) {
					self.lastSmsCount = cnt;
					self.lastSmsLatestTime = ltm;
					self.lastSmsReadRaw = readRaw;
					return self.refreshSms();
				}

				if (readRaw !== self.lastSmsReadRaw) {
					self.lastSmsReadRaw = readRaw;
					if (self.smsCache && Array.isArray(self.smsCache.messages)) {
						var rlines = parseReadLines(readRaw);
						var unr = 0;
						self.smsCache.messages.forEach(function(it) {
							it.read = isSmsObjRead(it, rlines);
							if (!it.read) unr++;
						});
						self.smsCache.unread_count = unr;
						var box = document.getElementById('u60-sms-list-box');
						if (box) dom.content(box, self.buildSmsBox(self.smsCache));
						self.syncSmsHeaderUi(self.smsCache);
					}
				}
			});
		}, 2);

		return wrapper;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
