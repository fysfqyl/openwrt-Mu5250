#!/bin/sh
# 5G Data Plane Supervisor for ZTE U60 Pro (B31 / SDXPINN)
# Initializes IPA/RMNET mux channel on cold boot and maintains dual-stack QRTR QMI session.
set -u

STATE_FILE="/tmp/run/u60-5g.env"
RESOLV_AUTO="/tmp/resolv.conf.d/resolv.conf.auto"
DIAG_LOADER="/proc/1/root/lib/ld-musl-aarch64.so.1"
DIAG_LIBPATH="/proc/1/root/usr/lib:/proc/1/root/lib"
QMI_PID=""
SLP_PID=""
ETH_DHCP_PID=""

run_qmi_diag() {
	if [ -x "$DIAG_LOADER" ] && [ -x /usr/libexec/u60-qmi-diag ]; then
		"$DIAG_LOADER" --library-path "$DIAG_LIBPATH" /usr/libexec/u60-qmi-diag "$@"
	elif [ -x /usr/libexec/u60-qmi-diag ]; then
		/usr/libexec/u60-qmi-diag "$@"
	else
		return 1
	fi
}

cleanup() {
	if [ -n "$SLP_PID" ] && kill -0 "$SLP_PID" 2>/dev/null; then
		kill -TERM "$SLP_PID" 2>/dev/null || :
	fi
	if [ -n "$ETH_DHCP_PID" ] && kill -0 "$ETH_DHCP_PID" 2>/dev/null; then
		kill -TERM "$ETH_DHCP_PID" 2>/dev/null || :
	fi
	if [ -f /tmp/run/udhcpc-rmnet_eth0.pid ]; then
		kill -TERM "$(cat /tmp/run/udhcpc-rmnet_eth0.pid 2>/dev/null)" 2>/dev/null || :
		rm -f /tmp/run/udhcpc-rmnet_eth0.pid
	fi
	if [ -d /sys/class/net/rmnet_eth0 ]; then
		ip link set dev rmnet_eth0 nomaster promisc off 2>/dev/null || :
	fi
	if [ -n "$QMI_PID" ] && kill -0 "$QMI_PID" 2>/dev/null; then
		kill -TERM "$QMI_PID" 2>/dev/null || :
		wait "$QMI_PID" 2>/dev/null || :
	fi
	rm -f "$STATE_FILE"
	: > /tmp/.u60-force-slow 2>/dev/null || :
	exit 0
}
trap cleanup INT TERM

log() {
	logger -t u60-5g "$*" 2>/dev/null || :
	printf '[u60-5g] %s\n' "$*" >&2
}

optimize_modem_once() {
	[ -f /tmp/run/u60-modem-opt.done ] && return 0
	mkdir -p /tmp/run /data/openwrt-custom/state/efs-backup

	# 1. Prioritize 5GNR -> LTE acquisition order & migrate factory 3G-first mode to 5G+4G once
	if [ -x /usr/sbin/u60-nas-ctl ]; then
		nas_pref="$(qmicli --device=qrtr://3 --nas-get-system-selection-preference 2>/dev/null || :)"
		if [ ! -f /data/openwrt-custom/state/nas-5g4g-migrated ] && \
		   [ ! -f /data/openwrt-custom/state/nas-mode-user-set ] && \
		   printf '%s\n' "$nas_pref" | grep -q "Network selection preference: 'automatic'" && \
		   printf '%s\n' "$nas_pref" | grep -q "Mode preference: 'umts, lte, 5gnr'"; then
			log "Optimizing NAS default RAT mode -> 5G+4G (disabling legacy 3G fallback) & 5G-first acquisition"
			if /usr/sbin/u60-nas-ctl set-mode 5g_4g >/dev/null 2>&1; then
				: > /data/openwrt-custom/state/nas-5g4g-migrated
			fi
		elif printf '%s\n' "$nas_pref" | grep -q "Acquisition order preference: 'umts"; then
			log "Optimizing NAS acquisition order -> 5gnr, lte, umts"
			/usr/sbin/u60-nas-ctl fix-acq-order >/dev/null 2>&1 || :
		fi
	fi

	# 2. Restore factory SDX75 background IRAT search timer (300000ms = e0930400) if previously shortened to 30s (30750000),
	#    preventing 30s periodic inter-RAT measurement gaps / signal drops during multi-gNB 5G 2CC/3CC carrier aggregation.
	DIAG_LOADER="/proc/1/root/lib/ld-musl-aarch64.so.1"
	if [ -x "$DIAG_LOADER" ] && [ -x /usr/libexec/u60-qmi-diag ]; then
		rm -f /tmp/run/_irat_cur.bin
		"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
			/usr/libexec/u60-qmi-diag efs-get /nv/item_files/modem/nas/irat_search_timer /tmp/run/_irat_cur.bin >/dev/null 2>&1 || :
		if [ -s /tmp/run/_irat_cur.bin ]; then
			cur_hex="$(hexdump -ve '1/1 "%02x"' /tmp/run/_irat_cur.bin 2>/dev/null || :)"
			orig_bin="/data/openwrt-custom/state/efs-backup/irat_search_timer.orig"
			orig_hex=""
			if [ -s "$orig_bin" ]; then
				orig_hex="$(hexdump -ve '1/1 "%02x"' "$orig_bin" 2>/dev/null || :)"
			fi
			if [ -n "$orig_hex" ] && [ "$orig_hex" != "30750000" ] && [ "$cur_hex" != "$orig_hex" ]; then
				if "$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
					/usr/libexec/u60-qmi-diag efs-put /nv/item_files/modem/nas/irat_search_timer "$orig_bin" >/dev/null 2>&1; then
					log "Restored factory EFS irat_search_timer ($cur_hex -> $orig_hex)"
				fi
			elif [ "$cur_hex" = "30750000" ]; then
				# 300000 ms in uint32 LE = e0 93 04 00
				printf '\xe0\x93\x04\x00' > /tmp/run/_irat_300s.bin
				if "$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
					/usr/libexec/u60-qmi-diag efs-put /nv/item_files/modem/nas/irat_search_timer /tmp/run/_irat_300s.bin >/dev/null 2>&1; then
					log "Restored factory EFS irat_search_timer (30750000 -> e0930400 / 300s)"
				fi
				rm -f /tmp/run/_irat_300s.bin
			fi
		fi
		rm -f /tmp/run/_irat_cur.bin
	fi

	# 3. Re-apply saved LTE/NR5G cell lock across cold boot if active in modem-lock.json,
	#    or clear any stale NR5G RRC lock_type/pref_freq_list left in MPSS EFS from Stock OS
	if [ -x "$DIAG_LOADER" ] && [ -x /usr/libexec/u60-qmi-diag ]; then
		lte_lk="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.lte_locked' 2>/dev/null || :)"
		if [ "$lte_lk" = "true" ]; then
			lte_pci="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.lte_pci' 2>/dev/null || echo 0)"
			lte_earfcn="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.lte_earfcn' 2>/dev/null || echo 0)"
			if [ "${lte_earfcn:-0}" -gt 0 ] 2>/dev/null; then
				log "Restoring saved LTE cell lock (PCI=$lte_pci EARFCN=$lte_earfcn) on cold boot"
				"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
					/usr/libexec/u60-qmi-diag lock-lte "$lte_pci" "$lte_earfcn" >/dev/null 2>&1 || :
			fi
		fi
		nr_lk="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.nr_locked' 2>/dev/null || :)"
		if [ "$nr_lk" = "true" ]; then
			nr_pci="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.nr_pci' 2>/dev/null || echo 0)"
			nr_arfcn="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.nr_arfcn' 2>/dev/null || echo 0)"
			nr_scs="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.nr_scs' 2>/dev/null || echo 30)"
			nr_band="$(jsonfilter -i /data/openwrt-custom/state/modem-lock.json -e '@.nr_band' 2>/dev/null || echo 0)"
			if [ "${nr_arfcn:-0}" -gt 0 ] 2>/dev/null; then
				log "Restoring saved NR5G cell lock (PCI=$nr_pci ARFCN=$nr_arfcn SCS=$nr_scs BAND=$nr_band) on cold boot"
				"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
					/usr/libexec/u60-qmi-diag lock-nr "$nr_pci" "$nr_arfcn" "$nr_scs" "$nr_band" >/dev/null 2>&1 || :
			fi
		else
			rm -f /tmp/run/_nr_lt.bin
			"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
				/usr/libexec/u60-qmi-diag efs-get /nv/item_files/modem/nr5g/RRC/lock_type /tmp/run/_nr_lt.bin >/dev/null 2>&1 || :
			if [ -s /tmp/run/_nr_lt.bin ]; then
				lt_hex="$(hexdump -ve '1/1 "%02x"' /tmp/run/_nr_lt.bin 2>/dev/null || :)"
				if [ -n "$lt_hex" ] && [ "$lt_hex" != "02" ]; then
					log "Clearing stale MPSS EFS NR5G RRC lock_type=0x${lt_hex}"
					"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
						/usr/libexec/u60-qmi-diag unlock-nr >/dev/null 2>&1 || :
					"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
						/usr/libexec/u60-qmi-diag efs-rm /nv/item_files/modem/nr5g/RRC/pref_freq_list >/dev/null 2>&1 || :
					printf '\002' > /tmp/run/_nr_lt02.bin
					"$DIAG_LOADER" --library-path /proc/1/root/usr/lib:/proc/1/root/lib \
						/usr/libexec/u60-qmi-diag efs-put /nv/item_files/modem/nr5g/RRC/lock_type /tmp/run/_nr_lt02.bin >/dev/null 2>&1 || :
					rm -f /tmp/run/_nr_lt02.bin
				fi
			fi
			rm -f /tmp/run/_nr_lt.bin
		fi
	fi

	: > /tmp/run/u60-modem-opt.done
}

# Ensure graceful 3s MPSS remoteproc SSR recovery instead of Sahara RAMDUMP hard-freeze
[ -w /sys/module/qcom_dload_mode/parameters/download_mode ] && { echo 0 > /sys/module/qcom_dload_mode/parameters/download_mode; } 2>/dev/null || :
[ -w /sys/class/remoteproc/remoteproc0/recovery ] && { echo enabled > /sys/class/remoteproc/remoteproc0/recovery; } 2>/dev/null || :

# 1. Wait for modem QRTR node 3 DMS online
# When handset Voice/VoNR mode (Thin_UI=0) is active in EFS, SDX75 MPSS cold-boots into
# low-power (CFUN=0) waiting for AP RIL to turn radio on. Bring it online automatically
# unless user explicitly enabled airplane mode.
attempt=0
while :; do
	dms_out="$(qmicli --device=qrtr://3 --dms-get-operating-mode 2>/dev/null || :)"
	if printf '%s\n' "$dms_out" | grep -q "Mode: 'online'"; then
		break
	fi
	if [ ! -f /data/openwrt-custom/state/airplane-mode.enabled ] && \
	   printf '%s\n' "$dms_out" | grep -qE "Mode: '(low-power|shutting-down|persistent-low-power)'"; then
		# Arm MPSS OTA QoS capture BEFORE bringing RF online so cold-boot auto-attached
		# 5G SA / LTE PDU sessions (e.g. China Telecom ctlte/ctnet) are captured on first attach.
		run_qmi_diag arm-ambr >/dev/null 2>&1 || :
		log "Modem cold-booted in CFUN=0 ($dms_out); turning radio online (CFUN=1)"
		/usr/sbin/u60-nas-ctl at "AT+CFUN=1" >/dev/null 2>&1 || \
			qmicli --device=qrtr://3 --dms-set-operating-mode=online >/dev/null 2>&1 || :
	fi
	attempt=$((attempt + 1))
	if [ "$attempt" -ge 45 ]; then
		log "Modem QRTR node 3 not online after 90s; exiting for procd retry"
		exit 1
	fi
	sleep 2
done

# Ensure MPSS OTA QoS capture is armed even when modem cold-booted directly into CFUN=1
run_qmi_diag arm-ambr >/dev/null 2>&1 || :

optimize_modem_once

# 2. Ensure rmnet_ipa0 is UP (keep native 9216 MTU) and rmnet_data0 mux_id=1 exists
attempt=0
while [ ! -d /sys/class/net/rmnet_ipa0 ]; do
	attempt=$((attempt + 1))
	[ "$attempt" -lt 20 ] || { log "rmnet_ipa0 missing"; exit 1; }
	sleep 1
done

# Never allow Linux to emit un-muxed raw IPv6 RS/MLD frames onto QMAPv5 mux parent rmnet_ipa0
sysctl -qw net.ipv6.conf.rmnet_ipa0.disable_ipv6=1 2>/dev/null || :
ip -6 addr flush dev rmnet_ipa0 2>/dev/null || :

ip link set dev rmnet_ipa0 up || {
	log "Failed to set rmnet_ipa0 UP"
	exit 1
}

if [ ! -d /sys/class/net/rmnet_data0 ]; then
	log "Creating rmnet_data0 (mux_id=1, flags=0x80000071, ul_agg=8KB/20pkts) + initializing IPAv5.5 pipes"
	/usr/sbin/u60-ipa-ctl init rmnet_ipa0 1 rmnet_data0 || log "u60-ipa-ctl init warning"
	if [ ! -d /sys/class/net/rmnet_data0 ]; then
		ip link add link rmnet_ipa0 name rmnet_data0 type rmnet mux_id 1 \
			ingress-deaggregation on ingress-mapv5-checksum on egress-mapv5-checksum on || {
			log "ip link add rmnet_data0 failed"
			exit 1
		}
		/usr/sbin/u60-ipa-ctl init rmnet_ipa0 1 rmnet_data0 || :
	fi
	rm -f /tmp/run/u60-dpm.ifindex
else
	# Ensure existing rmnet_data0 has QMAPv5 UL aggregation (0x80000071 + 8KB page-recycle) & GRO_HW active
	/usr/sbin/u60-ipa-ctl vnd rmnet_ipa0 1 rmnet_data0 >/dev/null 2>&1 || :
fi

# Pre-read user APN & PDP / PDU protocol configuration so IPA endpoint & mux channel match IP vs L2 Ethernet PDU
APN_CFG="/data/openwrt-custom/state/apn-cfg.json"
IP_FAM=46
cfg_mode="auto"
cfg_apn=""
cfg_pdp="IPV4V6"
cfg_eth_mode="router"
cfg_auth="NONE"
cfg_user=""
cfg_pass=""
if [ -s "$APN_CFG" ]; then
	cfg_mode="$(jsonfilter -i "$APN_CFG" -e '@.mode' 2>/dev/null || echo auto)"
	cfg_apn="$(jsonfilter -i "$APN_CFG" -e '@.apn' 2>/dev/null | tr -cd 'A-Za-z0-9._-' || :)"
	cfg_pdp="$(jsonfilter -i "$APN_CFG" -e '@.pdp_type' 2>/dev/null || echo IPV4V6)"
	cfg_eth_mode="$(jsonfilter -i "$APN_CFG" -e '@.eth_mode' 2>/dev/null || echo router)"
	cfg_auth="$(jsonfilter -i "$APN_CFG" -e '@.auth' 2>/dev/null || echo NONE)"
	cfg_user="$(jsonfilter -i "$APN_CFG" -e '@.username' 2>/dev/null | tr -d "',\"\r\n" || :)"
	cfg_pass="$(jsonfilter -i "$APN_CFG" -e '@.password' 2>/dev/null | tr -d "',\"\r\n" || :)"
	case "$cfg_pdp" in
		IP|IPV4|ip|ipv4)                 cfg_pdp="IP";       IP_FAM=4 ;;
		IPV6|ipv6)                       cfg_pdp="IPV6";     IP_FAM=6 ;;
		Ethernet|ETHERNET|ethernet|ETH|eth) cfg_pdp="Ethernet"; IP_FAM=12 ;;
		*)                               cfg_pdp="IPV4V6";   IP_FAM=46 ;;
	esac
	case "$cfg_eth_mode" in
		bridge|BRIDGE|l2|L2) cfg_eth_mode="bridge" ;;
		*)                   cfg_eth_mode="router" ;;
	esac
	[ "$IP_FAM" = "12" ] || cfg_eth_mode="router"
	case "$cfg_auth" in
		PAP|CHAP|BOTH) ;;
		*) cfg_auth="NONE" ;;
	esac
fi

# Always restore original LAN DHCP/RA, br-lan & IPACM state promptly when not in Ethernet L2 bridge mode
if [ "$IP_FAM" != "12" ] || [ "$cfg_eth_mode" != "bridge" ]; then
	[ -x /usr/libexec/u60-eth-bridge.sh ] && /usr/libexec/u60-eth-bridge.sh leave >/dev/null 2>&1 || :
fi

# 3. Resolve IPA hardware pipes & virtual RMNET / RMNET_ETH mux device
ipa_q="$(/usr/sbin/u60-ipa-ctl query rmnet_ipa0 2>/dev/null || :)"
if [ "$IP_FAM" = "12" ]; then
	WAN_DEV="rmnet_eth0"
	MUX_ID=2
	[ -d /sys/module/rmnet_eth ] || insmod /proc/1/root/lib/modules/rmnet_eth.ko 2>/dev/null || :
	if [ ! -d /sys/class/net/rmnet_eth0 ]; then
		log "Creating rmnet_eth0 (type rmnet_eth, mux_id=2) for 5G Ethernet PDU session"
		/usr/sbin/u60-ipa-ctl eth rmnet_ipa0 2 rmnet_eth0 || log "u60-ipa-ctl eth warning"
		rm -f /tmp/run/u60-dpm.ifindex
	fi
	ip -4 route del default dev rmnet_data0 2>/dev/null || :
	ip -6 route del default dev rmnet_data0 2>/dev/null || :
	ip -4 addr flush dev rmnet_data0 2>/dev/null || :
	ip -6 addr flush dev rmnet_data0 scope global 2>/dev/null || :
	ip link set dev rmnet_data0 down 2>/dev/null || :
	EP_IFACE="$(printf '%s\n' "$ipa_q" | awk -F'[= ]' '/^eth_epid=/{print $2; exit}')"
	RX_PIPE="$(printf '%s\n' "$ipa_q" | awk '/eth_consumer_pipe=/{for(i=1;i<=NF;i++) if($i ~ /^eth_consumer_pipe=/){sub(/^eth_consumer_pipe=/,"",$i); print $i; exit}}')"
	TX_PIPE="$(printf '%s\n' "$ipa_q" | awk '/eth_producer_pipe=/{for(i=1;i<=NF;i++) if($i ~ /^eth_producer_pipe=/){sub(/^eth_producer_pipe=/,"",$i); print $i; exit}}')"
	[ "${EP_IFACE:-0}" -gt 0 ] 2>/dev/null || EP_IFACE=6
	[ "${RX_PIPE:-0}" -gt 0 ] 2>/dev/null || RX_PIPE=13
	[ "${TX_PIPE:-0}" -gt 0 ] 2>/dev/null || TX_PIPE=30
else
	WAN_DEV="rmnet_data0"
	MUX_ID=1
	EP_IFACE=1
	if [ -f /tmp/run/udhcpc-rmnet_eth0.pid ]; then
		kill -TERM "$(cat /tmp/run/udhcpc-rmnet_eth0.pid 2>/dev/null)" 2>/dev/null || :
		rm -f /tmp/run/udhcpc-rmnet_eth0.pid
	fi
	if [ -d /sys/class/net/rmnet_eth0 ]; then
		ip -4 route del default dev rmnet_eth0 2>/dev/null || :
		ip -6 route del default dev rmnet_eth0 2>/dev/null || :
		ip -4 addr flush dev rmnet_eth0 2>/dev/null || :
		ip -6 addr flush dev rmnet_eth0 scope global 2>/dev/null || :
		ip link set dev rmnet_eth0 down 2>/dev/null || :
	fi
	RX_PIPE="$(printf '%s\n' "$ipa_q" | awk -F= '/^ip_consumer_pipe=/{print $2; exit}')"
	TX_PIPE="$(printf '%s\n' "$ipa_q" | awk -F= '/^ip_producer_pipe=/{print $2; exit}')"
	[ "${RX_PIPE:-0}" -gt 0 ] 2>/dev/null || RX_PIPE=2
	[ "${TX_PIPE:-0}" -gt 0 ] 2>/dev/null || TX_PIPE=30
fi
CUR_IPA_IFIDX="$(cat /sys/class/net/rmnet_ipa0/ifindex 2>/dev/null || echo 0)"
CUR_DPM_KEY="${CUR_IPA_IFIDX}:${EP_IFACE}"
SAVED_IPA_IFIDX="$(cat /tmp/run/u60-dpm.ifindex 2>/dev/null || echo none)"
COLD_FLAG=""
if [ "$CUR_DPM_KEY" != "$SAVED_IPA_IFIDX" ] && ! { [ "$EP_IFACE" = "1" ] && [ "$CUR_IPA_IFIDX" = "$SAVED_IPA_IFIDX" ]; }; then
	COLD_FLAG="--cold-init"
fi
if [ -f /tmp/run/u60-post-ssr ]; then
	COLD_FLAG="--cold-init"
fi

rm -f "$STATE_FILE"
mkdir -p /tmp/run /tmp/resolv.conf.d

# Enable IPv6 forwarding across all interfaces before bringing up rmnet_data0
sysctl -qw net.ipv4.ip_forward=1
sysctl -qw net.ipv6.conf.all.forwarding=1
sysctl -qw net.ipv6.conf.default.forwarding=1

# Arm MPSS OTA QoS capture (0xB800 5GSM + 0xB0E2 LTE ESM) BEFORE establishing PDU session
run_qmi_diag arm-ambr >/dev/null 2>&1 || :

# Honor persistent user SIM slot preference (/data/openwrt-custom/state/sim-pref) if present
SIM_PREF_FILE="/data/openwrt-custom/state/sim-pref"
if [ -s "$SIM_PREF_FILE" ] && [ -x /usr/sbin/u60-sim ]; then
	want_sim="$(tr -d ' \t\r\n' < "$SIM_PREF_FILE" 2>/dev/null || :)"
	if [ "$want_sim" = "external" ] || [ "$want_sim" = "internal" ]; then
		cur_sim="$(/usr/sbin/u60-sim current 2>/dev/null || :)"
		if [ -n "$cur_sim" ] && [ "$cur_sim" != "unknown" ] && [ "$cur_sim" != "$want_sim" ]; then
			log "Restoring preferred SIM slot: $want_sim (was $cur_sim)"
			/usr/sbin/u60-sim set "$want_sim" >/dev/null 2>&1 || :
		fi
	fi
fi

# Resolve live GW provisioning once per dial (wait peacefully if no SIM is inserted so procd never respawn-locks)
SUB=0
if [ -x /usr/sbin/u60-sim ]; then
	logged_wait=0
	while :; do
		sim_st="$(/usr/sbin/u60-sim status 2>/dev/null || echo unknown)"
		case "$sim_st" in
			external) SUB=1; break ;;
			internal) SUB=2; break ;;
			both)
				if [ "$(/usr/sbin/u60-sim current 2>/dev/null || :)" = "internal" ]; then
					SUB=2
				else
					SUB=1
				fi
				break
				;;
			*)
				if [ "$logged_wait" = "0" ]; then
					log "Waiting for an active SIM subscription (status=$sim_st)..."
					logged_wait=1
				fi
				sleep 5 &
				wait $! || exit 0
				;;
		esac
	done
	if [ "$SUB" = "2" ]; then
		/usr/sbin/u60-sim sync-dds internal >/dev/null 2>&1 || log "Warning: DSD DDS sync to internal (sub=2) did not confirm"
	elif [ "$SUB" = "1" ]; then
		/usr/sbin/u60-sim sync-dds external >/dev/null 2>&1 || log "Warning: DSD DDS sync to external (sub=1) did not confirm"
	fi
fi
PROFILE=1
[ "$SUB" = "2" ] && PROFILE=0
unset U60_CALL_USER U60_CALL_PASS U60_CALL_AUTH

# Apply user APN & PDP / PDU protocol configuration
APN_ARGS=""
auto_apn=""
if [ "$cfg_mode" != "manual" ] || [ -z "$cfg_apn" ]; then
	imsi_cur=""
	uim_slot="external"
	[ "$SUB" = "2" ] && uim_slot="internal"
	if [ -x /usr/sbin/u60-nas-ctl ]; then
		ef_hex="$(/usr/sbin/u60-nas-ctl uim-read-ef "$uim_slot" imsi 2>/dev/null || :)"
		imsi_cur="$(printf '%s\n' "$ef_hex" | awk '/^[0-9a-fA-F]{16,}$/ {
			s = substr($0, 3, 1)
			for (i = 5; i + 1 <= length($0); i += 2) {
				lo = substr($0, i + 1, 1); hi = substr($0, i, 1)
				if (lo ~ /^[0-9]$/) s = s lo
				if (hi ~ /^[0-9]$/) s = s hi
			}
			if (length(s) >= 14) print s
		}')"
	fi
	if [ -z "$imsi_cur" ] && [ -s /tmp/u60-state.json ]; then
		imsi_cur="$(jsonfilter -i /tmp/u60-state.json -e '@.modem.imsi' 2>/dev/null || :)"
	fi
	case "$imsi_cur" in
		46000*|46002*|46004*|46007*|46008*|46013*|46020*) auto_apn="cmnet" ;;
		46001*|46006*|46009*|46010*)                      auto_apn="3gnet" ;;
		46003*|46005*|46011*|46012*)                      auto_apn="ctnet" ;;
		46015*)                                           auto_apn="cbnet" ;;
		[0-9][0-9][0-9][0-9][0-9]*)                       auto_apn="" ;;
		*)
			if [ "$SUB" = "2" ] && [ -x /usr/sbin/u60-nas-ctl ]; then
				np_out="$(/usr/sbin/u60-nas-ctl nas-poll internal 2>/dev/null || :)"
				if ! printf '%s\n' "$np_out" | grep -q '"roaming":true'; then
					mcc_cur="$(printf '%s\n' "$np_out" | sed -n 's/.*"mcc":"\([0-9]*\)".*/\1/p' | head -n 1)"
					mnc_cur="$(printf '%s\n' "$np_out" | sed -n 's/.*"mnc":"\([0-9]*\)".*/\1/p' | head -n 1)"
				else
					mcc_cur=""
					mnc_cur=""
				fi
			else
				srv_out="$(qmicli -d qrtr://3 --nas-get-serving-system 2>/dev/null || :)"
				if ! printf '%s\n' "$srv_out" | grep -q "Roaming status: 'on'"; then
					mcc_cur="$(printf '%s\n' "$srv_out" | sed -n "s/.*MCC: '\([0-9]*\)'.*/\1/p" | head -n 1)"
					mnc_cur="$(printf '%s\n' "$srv_out" | sed -n "s/.*MNC: '\([0-9]*\)'.*/\1/p" | head -n 1)"
				else
					mcc_cur=""
					mnc_cur=""
				fi
			fi
			if [ "$mcc_cur" = "460" ]; then
				case "$mnc_cur" in
					0|00|2|02|4|04|7|07|8|08|13|20) auto_apn="cmnet" ;;
					1|01|6|06|9|09|10)              auto_apn="3gnet" ;;
					3|03|5|05|11|12)                auto_apn="ctnet" ;;
					15)                             auto_apn="cbnet" ;;
				esac
			fi
			;;
	esac
fi

if [ "$IP_FAM" = "12" ]; then
	# Provision dedicated 3GPP Profile 24 with PDP/PDU type "Ethernet" (never overwriting CID 1..5 IMS/SOS profiles)
	eth_apn="$auto_apn"
	if [ "$cfg_mode" = "manual" ] && [ -n "$cfg_apn" ]; then
		eth_apn="$cfg_apn"
		export U60_CALL_AUTH="$cfg_auth" U60_CALL_USER="$cfg_user" U60_CALL_PASS="$cfg_pass"
	else
		export U60_CALL_AUTH=NONE
	fi
	/usr/sbin/u60-nas-ctl at "AT+CGDCONT=24,\"Ethernet\",\"${eth_apn}\"" >/dev/null 2>&1 || :
	PROFILE=24
	[ -n "$eth_apn" ] && APN_ARGS="--apn=$eth_apn"
	log "Applying 5G L2 Ethernet PDU configuration: cid=24 apn=${eth_apn:-auto} auth=$cfg_auth sub=$SUB"
elif [ -s "$APN_CFG" ]; then
	if [ "$cfg_mode" = "manual" ] && [ -n "$cfg_apn" ]; then
		# Scope custom APNs to the WDS data call; never overwrite stored 3GPP Profile 1
		# which may belong to IMS / SOS or other dedicated modem services.
		PROFILE=0
		export U60_CALL_AUTH="$cfg_auth" U60_CALL_USER="$cfg_user" U60_CALL_PASS="$cfg_pass"
		APN_ARGS="--apn=$cfg_apn"
		log "Applying custom APN configuration: apn=$cfg_apn pdp=$cfg_pdp auth=$cfg_auth sub=$SUB"
	elif [ -n "$auto_apn" ]; then
		PROFILE=0
		export U60_CALL_AUTH=NONE
		APN_ARGS="--apn=$auto_apn"
	fi
fi

# Wait for NAS PS registration before launching WDS start_network so cold-boot RF search
# never triggers transient QMI CallFailed (14) restart loops.
nas_wait=0
nas_logged=0
while [ "$nas_wait" -lt 25 ]; do
	if [ -f /data/openwrt-custom/state/mobile-data.disabled ] || [ -f /data/openwrt-custom/state/airplane-mode.enabled ]; then
		exit 0
	fi
	if [ "$SUB" = "2" ] && [ -x /usr/sbin/u60-nas-ctl ]; then
		nas_ss="$(/usr/sbin/u60-nas-ctl nas-poll internal 2>/dev/null || :)"
		if printf '%s\n' "$nas_ss" | grep -q '"registered":true'; then
			break
		fi
	else
		nas_ss="$(qmicli --device=qrtr://3 --nas-get-serving-system 2>/dev/null || :)"
		if printf '%s\n' "$nas_ss" | grep -q "Registration state: 'registered'"; then
			break
		fi
	fi
	if [ "$nas_logged" = "0" ]; then
		log "Waiting for modem NAS network registration before WDS dial..."
		nas_logged=1
	fi
	nas_wait=$((nas_wait + 1))
	sleep 1 &
	wait $! || exit 0
done

log "Starting u60-qmi-wwan 5G session manager (${COLD_FLAG:-warm} sub=$SUB ep=$EP_IFACE mux=$MUX_ID profile=$PROFILE ip-family=$IP_FAM rx=$RX_PIPE tx=$TX_PIPE)"
# shellcheck disable=SC2086
/usr/sbin/u60-qmi-wwan --node=3 --ep-iface="$EP_IFACE" --mux-id="$MUX_ID" --profile="$PROFILE" --subscription="$SUB" \
	--ip-family="$IP_FAM" $APN_ARGS \
	--rx-pipe="$RX_PIPE" --tx-pipe="$TX_PIPE" \
	$COLD_FLAG --state-file="$STATE_FILE" &
QMI_PID=$!

# 4. Wait for READY=1 in state file
ready=0
for _i in $(seq 1 60); do
	if ! kill -0 "$QMI_PID" 2>/dev/null; then
		log "u60-qmi-wwan exited prematurely during connection setup"
		wait "$QMI_PID" 2>/dev/null || :
		exit 1
	fi
	if [ -f "$STATE_FILE" ] && grep -q '^READY=1$' "$STATE_FILE" 2>/dev/null; then
		ready=1
		break
	fi
	sleep 1
done

if [ "$ready" != "1" ]; then
	log "Timed out waiting for 5G session READY=1"
	kill -TERM "$QMI_PID" 2>/dev/null || :
	exit 1
fi

# shellcheck disable=SC1090
. "$STATE_FILE"

mtu="${IPV4_MTU:-1500}"
[ "$mtu" -ge 1280 ] 2>/dev/null || mtu=1500
if [ -n "${IPV6_MTU:-}" ] && [ "${IPV6_MTU:-0}" -ge 1280 ] 2>/dev/null && [ "$IPV6_MTU" -lt "$mtu" ]; then
	mtu="$IPV6_MTU"
fi

if [ "$IP_FAM" = "12" ] || [ "${PDU_TYPE:-}" = "Ethernet" ]; then
	old_pfx="$(uci -q get network.lan.ip6prefix 2>/dev/null || :)"
	if [ -n "$old_pfx" ]; then
		uci -q delete network.lan.ip6prefix || :
		uci commit network
	fi
	while ip -6 rule show 2>/dev/null | grep -q 'iif br-lan unreachable'; do
		ip -6 rule del pref 4200000000 2>/dev/null || break
	done
	if [ "$cfg_eth_mode" = "bridge" ]; then
		[ -x /usr/libexec/u60-perf-tune.sh ] && /usr/libexec/u60-perf-tune.sh runtime >/dev/null 2>&1 || :
		if [ -x /usr/libexec/u60-eth-bridge.sh ]; then
			/usr/libexec/u60-eth-bridge.sh enter "$mtu" || log "u60-eth-bridge enter warning"
		fi
		printf 'ETH_MODE=bridge\n' >> "$STATE_FILE" 2>/dev/null || :
		log "Ethernet PDU session UP on rmnet_eth0 in L2 transparent bridge mode (PDH=${PDH4:-0} mtu=$mtu)"
	else
		[ -x /usr/libexec/u60-eth-bridge.sh ] && /usr/libexec/u60-eth-bridge.sh leave >/dev/null 2>&1 || :
		sysctl -qw net.ipv6.conf.rmnet_eth0.disable_ipv6=0 2>/dev/null || :
		sysctl -qw net.ipv6.conf.rmnet_eth0.accept_ra=2 2>/dev/null || :
		ip link set dev rmnet_eth0 mtu "$mtu" up
		[ -x /usr/libexec/u60-perf-tune.sh ] && /usr/libexec/u60-perf-tune.sh runtime >/dev/null 2>&1 || :
		/etc/init.d/odhcpd restart >/dev/null 2>&1 || :
		if [ -x /sbin/udhcpc ] && [ -f /usr/share/udhcpc/default.script ]; then
			/sbin/udhcpc -i rmnet_eth0 -p /tmp/run/udhcpc-rmnet_eth0.pid \
				-s /usr/share/udhcpc/default.script -f -t 5 -T 3 -A 15 -R >/dev/null 2>&1 &
			ETH_DHCP_PID=$!
		fi
		printf 'ETH_MODE=router\n' >> "$STATE_FILE" 2>/dev/null || :
		log "Ethernet PDU session UP on rmnet_eth0 in L3 router mode (PDH=${PDH4:-0} mtu=$mtu)"
	fi
else
ip link set dev rmnet_data0 mtu "$mtu" up
# Apply sdxpinn dual-stage RPS (8/6), IPAv5.5 hardware offloads (rx-gro-hw, GSO, csum), fq_codel ECN & GRO batching
[ -x /usr/libexec/u60-perf-tune.sh ] && /usr/libexec/u60-perf-tune.sh runtime >/dev/null 2>&1 || :

if [ -n "${IPV4_ADDR:-}" ]; then
	ip -4 addr flush dev rmnet_data0 2>/dev/null || :
	ip -4 addr replace "${IPV4_ADDR}/${IPV4_PREFIX:-30}" dev rmnet_data0
	if [ -n "${IPV4_GW:-}" ]; then
		ip -4 route replace "${IPV4_GW}/32" dev rmnet_data0
		ip -4 route replace default via "$IPV4_GW" dev rmnet_data0 metric 20
	else
		ip -4 route replace default dev rmnet_data0 metric 20
	fi
	ip -4 route del default dev rmnet_data0 metric 10 2>/dev/null || :
	log "IPv4 configured: ${IPV4_ADDR}/${IPV4_PREFIX:-30} gw ${IPV4_GW:-none}"
else
	ip -4 route del default dev rmnet_data0 2>/dev/null || :
	ip -4 addr flush dev rmnet_data0 2>/dev/null || :
fi

if [ -n "${IPV6_ADDR:-}" ]; then
	# Extract 3GPP /64 prefix (first 4 hextets) so br-lan gets native global SLAAC /64
	# while rmnet_data0 holds its /128 address + default route via carrier gateway.
	# IMPORTANT: When Wi-Fi Repeater (wlan0 STA) is actively connected, keep IPV6_ADDR/128 on rmnet_data0
	# for fast fallback, but DO NOT install cellular IPv6 default route or LAN SLAAC /64 prefix!
	lan6="$(/usr/libexec/u60-ipv6-lan-prefix "$IPV6_ADDR" 2>/dev/null)" || lan6=""
	pfx64="${lan6% *}"
	lan_addr="${lan6#* }"
	rep_active=0
	grep -q '"active":true' /tmp/run/u60-repeater.json 2>/dev/null && rep_active=1
	ip -6 route flush dev rmnet_data0 scope global 2>/dev/null || :
	ip -6 addr flush dev rmnet_data0 scope global 2>/dev/null || :
	[ -n "$pfx64" ] && ip -6 route del "$pfx64" dev rmnet_data0 2>/dev/null || :
	ip -6 addr replace "${IPV6_ADDR}/128" dev rmnet_data0
	if [ -n "${IPV6_GW:-}" ]; then
		ip -6 route replace "${IPV6_GW}/128" dev rmnet_data0
	fi
	if [ "$rep_active" = "0" ]; then
		if [ -n "${IPV6_GW:-}" ]; then
			ip -6 route replace default via "$IPV6_GW" dev rmnet_data0 metric 20
		else
			ip -6 route replace default dev rmnet_data0 metric 20
		fi
	else
		ip -6 route del default dev rmnet_data0 2>/dev/null || :
		log "IPv6 session ready (${IPV6_ADDR}/128); default route & LAN SLAAC suppressed while Wi-Fi Repeater is active"
	fi

	# Delegate the 3GPP /64 prefix to br-lan for native LAN/Wi-Fi SLAAC (only when Wi-Fi Repeater is NOT active)
	# IMPORTANT:
	#   1. Do NOT call `ubus call network reload` (rebuilding br-lan bounces USB NCM / Wi-Fi bridge ports).
	#   2. Never persist `network.lan.ip6prefix` into /etc/config/network (on next boot netifd would load the
	#      rotated prefix and install a stale `4200000000: from <old_pfx>::1/64 iif br-lan unreachable` rule).
	#   3. Always run `/etc/init.d/odhcpd restart` (not `reload`) so odhcpd re-scans br-lan kernel addresses
	#      and immediately broadcasts SLAAC RAs with the live /64 prefix + valid default router lifetime!
	if [ -n "$pfx64" ] && [ "$rep_active" = "0" ]; then
		old_pfx="$(uci -q get network.lan.ip6prefix 2>/dev/null || :)"
		if [ -n "$old_pfx" ]; then
			[ "$old_pfx" != "$pfx64" ] && ip -6 route del "$old_pfx" dev br-lan 2>/dev/null || :
			ip -6 route del unreachable "$old_pfx" dev lo 2>/dev/null || :
			uci -q delete network.lan.ip6prefix || :
			uci commit network
		fi
		while ip -6 rule show 2>/dev/null | grep -q 'iif br-lan unreachable'; do
			ip -6 rule del pref 4200000000 2>/dev/null || break
		done
		# Purge any rotated global IPv6 address on br-lan (keep ULA fd*/fc* and current pfx64)
		ip -6 -o addr show dev br-lan scope global 2>/dev/null | awk '{print $4}' | while read -r a6; do
			case "$a6" in
				fd*|fc*|"$lan_addr") ;;
				*) existing="$(/usr/libexec/u60-ipv6-lan-prefix "${a6%/*}" 2>/dev/null)" || continue
				   if [ "${existing% *}" != "$pfx64" ]; then
					   ip -6 addr del "$a6" dev br-lan 2>/dev/null || :
					   ip -6 route del "${existing% *}" dev br-lan 2>/dev/null || :
				   fi ;;
			esac
		done
		for _bp in usb0 usb1 usb2 usb3 ecm0 rndis0 ncm0 wlan2; do
			[ -d "/sys/class/net/$_bp" ] || continue
			case "$_bp" in
				usb*|ecm0|rndis0|ncm0)
					[ -f /dev/.u60-usb-bind.lock ] && continue
					[ "$(cat /sys/class/power/zte_power/powerbank_zte/online_mbb 2>/dev/null || echo 0)" = "1" ] && continue
					[ "$(cat /sys/devices/platform/soc/a600000.ssusb/mode 2>/dev/null || :)" = "host" ] && continue
					case "$(cat /sys/class/typec/port0/data_role 2>/dev/null || :)" in *"[host]"*) continue ;; esac
					[ -n "$(cat /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :)" ] || continue
					_act_uif="$(cat /sys/kernel/config/usb_gadget/g1/configs/c.1/f1/ifname 2>/dev/null || :)"
					case "$_act_uif" in ""|*"("*|*" "*) ;; *) [ "$_bp" = "$_act_uif" ] || continue ;; esac
					case "$(readlink "/sys/class/net/$_bp" 2>/dev/null || :)" in *xhci*) continue ;; esac
					;;
			esac
			ip link set dev "$_bp" master br-lan 2>/dev/null || :
			ip link set dev "$_bp" up 2>/dev/null || :
		done
		[ "$(uci -q get u60_wifi.repeater.enabled 2>/dev/null)" != "1" ] && [ -d /sys/class/net/wlan0 ] && ip link set dev wlan0 master br-lan 2>/dev/null || :
		ip -6 addr replace "$lan_addr" dev br-lan 2>/dev/null || :
		ip -6 route replace "$pfx64" dev br-lan metric 256 2>/dev/null || :
		/etc/init.d/odhcpd restart >/dev/null 2>&1 || :
		log "IPv6 configured: WAN ${IPV6_ADDR}/128 gw ${IPV6_GW:-none}, LAN SLAAC $pfx64"
	fi
else
	# Carrier PDU is IPv4-only (e.g. CMHK roaming): purge any stale global IPv6 routes/prefixes
	# so LAN/Wi-Fi clients never blackhole dual-stack traffic over dead IPv6.
	ip -6 route del default dev rmnet_data0 2>/dev/null || :
	ip -6 addr flush dev rmnet_data0 scope global 2>/dev/null || :
	old_pfx="$(uci -q get network.lan.ip6prefix 2>/dev/null || :)"
	if [ -n "$old_pfx" ]; then
		uci -q delete network.lan.ip6prefix || :
		uci commit network
	fi
	while ip -6 rule show 2>/dev/null | grep -q 'iif br-lan unreachable'; do
		ip -6 rule del pref 4200000000 2>/dev/null || break
	done
	for _bp in usb0 usb1 usb2 usb3 ecm0 rndis0 ncm0 wlan2; do
		[ -d "/sys/class/net/$_bp" ] || continue
		case "$_bp" in
			usb*|ecm0|rndis0|ncm0)
				[ -f /dev/.u60-usb-bind.lock ] && continue
				[ "$(cat /sys/class/power/zte_power/powerbank_zte/online_mbb 2>/dev/null || echo 0)" = "1" ] && continue
				[ "$(cat /sys/devices/platform/soc/a600000.ssusb/mode 2>/dev/null || :)" = "host" ] && continue
				case "$(cat /sys/class/typec/port0/data_role 2>/dev/null || :)" in *"[host]"*) continue ;; esac
				[ -n "$(cat /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :)" ] || continue
				_act_uif="$(cat /sys/kernel/config/usb_gadget/g1/configs/c.1/f1/ifname 2>/dev/null || :)"
				case "$_act_uif" in ""|*"("*|*" "*) ;; *) [ "$_bp" = "$_act_uif" ] || continue ;; esac
				case "$(readlink "/sys/class/net/$_bp" 2>/dev/null || :)" in *xhci*) continue ;; esac
				;;
		esac
		ip link set dev "$_bp" master br-lan 2>/dev/null || :
		ip link set dev "$_bp" up 2>/dev/null || :
	done
	[ "$(uci -q get u60_wifi.repeater.enabled 2>/dev/null)" != "1" ] && [ -d /sys/class/net/wlan0 ] && ip link set dev wlan0 master br-lan 2>/dev/null || :
	ip -6 -o addr show dev br-lan scope global 2>/dev/null | awk '{print $4}' | while read -r a6; do
		case "$a6" in
			fd*|fc*) ;;
			*) existing="$(/usr/libexec/u60-ipv6-lan-prefix "${a6%/*}" 2>/dev/null || :)"
			   ip -6 addr del "$a6" dev br-lan 2>/dev/null || :
			   [ -n "${existing% *}" ] && ip -6 route del "${existing% *}" dev br-lan 2>/dev/null || : ;;
		esac
	done
	/etc/init.d/odhcpd restart >/dev/null 2>&1 || :
	log "Carrier session is IPv4-only (PDH6=0); cleared stale global IPv6 routes/SLAAC"
fi

# Update upstream DNS resolv.conf.5g and resolv.conf.auto (preserving active Wi-Fi Repeater DNS if connected)
{
	[ -n "${IPV4_DNS1:-}" ] && [ "$IPV4_DNS1" != "0.0.0.0" ] && printf 'nameserver %s\n' "$IPV4_DNS1"
	[ -n "${IPV4_DNS2:-}" ] && [ "$IPV4_DNS2" != "0.0.0.0" ] && printf 'nameserver %s\n' "$IPV4_DNS2"
	[ -n "${IPV6_DNS1:-}" ] && [ "$IPV6_DNS1" != "::" ] && printf 'nameserver %s\n' "$IPV6_DNS1"
	[ -n "${IPV6_DNS2:-}" ] && [ "$IPV6_DNS2" != "::" ] && printf 'nameserver %s\n' "$IPV6_DNS2"
} > "/tmp/resolv.conf.d/resolv.conf.5g"
if ! grep -q '^# u60-repeater$' "$RESOLV_AUTO" 2>/dev/null; then
	cp -f "/tmp/resolv.conf.d/resolv.conf.5g" "$RESOLV_AUTO"
fi
fi # end non-Ethernet L3 IP configuration
if [ "$IP_FAM" != "12" ] || [ "$cfg_eth_mode" != "bridge" ]; then
	/usr/libexec/mihomo-tproxy.sh clean >/dev/null 2>&1 || :
	/etc/init.d/firewall reload >/dev/null 2>&1 || :
	if [ -x /etc/init.d/openclash ] && [ "$(uci -q get openclash.config.enable 2>/dev/null)" = "1" ]; then
		if pidof clash clash_meta mihomo >/dev/null 2>&1; then
			[ -x /etc/openclash/custom/openclash_custom_firewall_rules.sh ] && \
				/etc/openclash/custom/openclash_custom_firewall_rules.sh --no-sync >/dev/null 2>&1 || :
		elif [ ! -f /tmp/u60-oc-paused-sleep ]; then
			/etc/init.d/openclash restart >/dev/null 2>&1 &
		fi
	elif [ -x /usr/libexec/mihomo-tproxy.sh ] && pidof mihomo >/dev/null 2>&1; then
		grep -qE '^[[:space:]]*tproxy-port:' /etc/mihomo/config.yaml 2>/dev/null && \
			/usr/libexec/mihomo-tproxy.sh setup >/dev/null 2>&1 || :
	fi
fi

if [ -n "${CUR_IPA_IFIDX:-}" ] && [ "$CUR_IPA_IFIDX" != "0" ]; then
	printf '%s\n' "$CUR_DPM_KEY" > /tmp/run/u60-dpm.ifindex 2>/dev/null || :
fi

# Signal u60-modemd to refresh QCI / AMBR / SIM / WAN state immediately on PDU session up
: > /tmp/.u60-force-slow 2>/dev/null || :
if [ -f /tmp/run/u60-post-ssr ]; then
	rm -f /tmp/run/u60-post-ssr
	if [ -x /etc/init.d/u60-voice ] && [ -S /tmp/u60-voiced.sock ]; then
		log "Rebinding u60-voiced QMI_VOICE/IMSA handles after MPSS SSR recovery"
		/etc/init.d/u60-voice restart >/dev/null 2>&1 &
	fi
fi

# Supervise resident u60-qmi-wwan + zero-overhead passive cellular data-stall watchdog:
#   - 0 probe packets & 0 RRC wakeups whenever rx_packets advances OR device is idle (<8 TX pkts/15s)
#   - Only probes directly over rmnet_data0 when active TX sees 0 RX progress, recycling stuck PDU after 3 strikes
prev_rx="$(cat "/sys/class/net/$WAN_DEV/statistics/rx_packets" 2>/dev/null || echo 0)"
prev_tx="$(cat "/sys/class/net/$WAN_DEV/statistics/tx_packets" 2>/dev/null || echo 0)"
stall_strikes=0

while kill -0 "$QMI_PID" 2>/dev/null; do
	sleep 15 &
	SLP_PID=$!
	wait "$SLP_PID" 2>/dev/null || :
	SLP_PID=""
	kill -0 "$QMI_PID" 2>/dev/null || break

	# If MPSS underwent an SSR recovery ($WAN_DEV disappeared when rmnet_ipa0 reset), recycle immediately
	if [ ! -d "/sys/class/net/$WAN_DEV" ] || [ "$(cat /sys/class/remoteproc/remoteproc0/state 2>/dev/null)" != "running" ]; then
		log "Detected MPSS SSR / $WAN_DEV reset; recycling u60-qmi-wwan to re-establish 5G session"
		rm -f /tmp/run/u60-modem-opt.done /tmp/run/u60-dpm.ifindex
		: > /tmp/run/u60-post-ssr
		kill -TERM "$QMI_PID" 2>/dev/null || :
		wait "$QMI_PID" 2>/dev/null || :
		rm -f "$STATE_FILE"
		: > /tmp/.u60-force-slow 2>/dev/null || :
		exit 1
	fi

	# Skip L3 public-DNS ping watchdog on L2 Ethernet PDU sessions (may carry private/non-IP L2 traffic)
	if [ "$IP_FAM" = "12" ]; then
		continue
	fi

	cur_rx="$(cat /sys/class/net/rmnet_data0/statistics/rx_packets 2>/dev/null || echo 0)"
	cur_tx="$(cat /sys/class/net/rmnet_data0/statistics/tx_packets 2>/dev/null || echo 0)"
	drx=$((cur_rx - prev_rx))
	dtx=$((cur_tx - prev_tx))
	prev_rx="$cur_rx"
	prev_tx="$cur_tx"

	if [ "$drx" -gt 0 ] || [ "$dtx" -lt 8 ] || \
	   [ -f /tmp/u60-nbr-sweep ] || \
	   [ -f /data/openwrt-custom/state/airplane-mode.enabled ] || \
	   [ -f /data/openwrt-custom/state/mobile-data.disabled ] || \
	   grep -q '^# u60-repeater$' "$RESOLV_AUTO" 2>/dev/null; then
		stall_strikes=0
		continue
	fi

	# Active TX (>=8 pkts) with 0 RX in last 15s: send 1 lightweight direct WAN probe bypassing TPROXY
	probe_ok=0
	for _pt in "${IPV4_GW:-}" 223.5.5.5 119.29.29.29; do
		[ -n "$_pt" ] || continue
		if run_qmi_diag run-direct ping -4 -I rmnet_data0 -c 1 -W 2 "$_pt" >/dev/null 2>&1; then
			probe_ok=1
			break
		fi
	done
	if [ "$probe_ok" != "1" ] && [ -n "${IPV6_ADDR:-}" ]; then
		if run_qmi_diag run-direct ping -6 -I rmnet_data0 -c 1 -W 2 "${IPV6_GW:-2400:3200::1}" >/dev/null 2>&1; then
			probe_ok=1
		fi
	fi

	post_rx="$(cat /sys/class/net/rmnet_data0/statistics/rx_packets 2>/dev/null || echo 0)"
	if [ "$probe_ok" = "1" ] || [ "$post_rx" -gt "$cur_rx" ]; then
		prev_rx="$post_rx"
		prev_tx="$(cat /sys/class/net/rmnet_data0/statistics/tx_packets 2>/dev/null || echo "$cur_tx")"
		stall_strikes=0
		continue
	fi

	stall_strikes=$((stall_strikes + 1))
	log "Passive watchdog: 0 RX on rmnet_data0 despite active TX (strike ${stall_strikes}/3)"
	if [ "$stall_strikes" -ge 3 ]; then
		log "Confirmed silent cellular PDU data stall; recycling u60-qmi-wwan for clean session"
		rm -f /tmp/run/u60-dpm.ifindex
		kill -TERM "$QMI_PID" 2>/dev/null || :
		wait "$QMI_PID" 2>/dev/null || :
		rm -f "$STATE_FILE"
		: > /tmp/.u60-force-slow 2>/dev/null || :
		exit 1
	fi
done

wait "$QMI_PID" 2>/dev/null
rc=$?
rm -f "$STATE_FILE"
: > /tmp/.u60-force-slow 2>/dev/null || :
log "u60-qmi-wwan exited with status $rc"
exit "$rc"
