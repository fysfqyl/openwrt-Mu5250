#!/bin/sh
# Launcher + 90s Auto-Fallback Watchdog for ZTE U60 Pro (B31) OpenWrt 25.12.6 Single-Userspace
set -u
umask 022

CUSTOM_BASE="/data/openwrt-custom"
ROOTFS="$CUSTOM_BASE/current"
STATE_DIR="$CUSTOM_BASE/state"
MIHOMO_DATA="$CUSTOM_BASE/mihomo-data"
OPENCLASH_DATA="$CUSTOM_BASE/openclash-data"
if [ -x "$CUSTOM_BASE/bin/unshare" ]; then
	UNSHARE_BIN="$CUSTOM_BASE/bin/unshare"
elif [ -x "$ROOTFS/usr/bin/unshare" ]; then
	UNSHARE_BIN="$ROOTFS/usr/bin/unshare"
elif [ -x "/usr/local/lib/openssh-b31/bin/unshare" ]; then
	UNSHARE_BIN="/usr/local/lib/openssh-b31/bin/unshare"
else
	UNSHARE_BIN="unshare"
fi

klog() {
	printf '[u60-takeover] %s\n' "$*"
	printf '[u60-takeover] %s\n' "$*" > /dev/kmsg 2>/dev/null || :
}

stop_bootsplash() {
	if [ -f /tmp/.u60-bootsplash.pid ]; then
		_bspid="$(cat /tmp/.u60-bootsplash.pid 2>/dev/null || :)"
		if [ -n "$_bspid" ]; then
			kill -TERM "$_bspid" 2>/dev/null || :
			sleep 1
			kill -KILL "$_bspid" 2>/dev/null || :
		fi
		rm -f /tmp/.u60-bootsplash.pid
	fi
	killall u60-bootsplash 2>/dev/null || :
}

fallback_to_stock() {
	reason="$1"
	klog "CRITICAL: Custom OpenWrt failed ($reason) -> falling back to Stock firmware!"
	stop_bootsplash

	# Persist a permanent diagnostic snapshot BEFORE killing container processes or rolling back
	# current_rootfs, and never clear last_rollback_reason / last_rollback_report.log on subsequent
	# healthy boots so root causes of upgrade rollbacks are always inspectable afterwards.
	_rb_ts="$(date -Iseconds 2>/dev/null || date)"
	_rb_cur_rf="$(readlink "$CUSTOM_BASE/current" 2>/dev/null || echo unknown)"
	_rb_prev_rf="$(cat "$STATE_DIR/previous_rootfs" 2>/dev/null || echo none)"
	printf '%s | %s | failed_rootfs=%s\n' "$_rb_ts" "$reason" "$_rb_cur_rf" > "$STATE_DIR/last_rollback_reason" 2>/dev/null || :
	{
		echo "=== U60 ROLLBACK DIAGNOSTIC REPORT ==="
		echo "timestamp=$_rb_ts"
		echo "reason=$reason"
		echo "failed_rootfs=$_rb_cur_rf"
		echo "previous_rootfs=$_rb_prev_rf"
		echo "rollback_on_fail=$( [ -f "$STATE_DIR/rollback_on_fail" ] && echo yes || echo no )"
		echo "boot_fail_count=$(cat "$STATE_DIR/boot_fail_count" 2>/dev/null || echo ?)"
		echo "--- br-lan addr ---"
		ip -4 addr show dev br-lan 2>&1 || :
		echo "--- listening tcp/tcp6 ---"
		awk '$4 == "0A" {print FILENAME, $2, $4}' /proc/net/tcp /proc/net/tcp6 2>/dev/null || :
		echo "--- custom rootfs processes ---"
		for _dp in /proc/[0-9]*; do
			[ "$_dp/root" -ef "$ROOTFS" ] 2>/dev/null || continue
			_dpid="${_dp#/proc/}"
			_dcmd="$(tr '\0' ' ' < "$_dp/cmdline" 2>/dev/null || :)"
			_dwch="$(cat "$_dp/wchan" 2>/dev/null || :)"
			printf '  %s [wchan=%s] %s\n' "$_dpid" "${_dwch:-?}" "${_dcmd:-<kernel>}"
		done
		echo "--- rootfs & runtime dir permissions ---"
		_rb_cpid="$(cat /tmp/.u60-custom-procd.pid 2>/dev/null || :)"
		ls -ld /data "$CUSTOM_BASE" "$CUSTOM_BASE/versions" "$ROOTFS" \
			"$ROOTFS/sbin" "$ROOTFS/bin" "$ROOTFS/lib" "$ROOTFS/usr" "$ROOTFS/usr/lib" "$ROOTFS/var" \
			${_rb_cpid:+"/proc/$_rb_cpid/root/tmp" "/proc/$_rb_cpid/root/tmp/run" "/proc/$_rb_cpid/root/tmp/run/ubus"} 2>&1 || :
		echo "--- kernel dmesg (procd / ubus / hotplug / u60 / avc) ---"
		dmesg 2>/dev/null | grep -iE "procd|ubus|hotplug|u60|avc:" | tail -n 80 || :
		echo "--- tail boot.log ---"
		tail -n 80 "$STATE_DIR/boot.log" 2>/dev/null || :
		echo "--- tail procd-console.log ---"
		tail -n 80 "$STATE_DIR/procd-console.log" 2>/dev/null || :
	} > "$STATE_DIR/last_rollback_report.log" 2>/dev/null || :

	rm -f "$STATE_DIR/promote_on_healthy" "$STATE_DIR/cleanup_old_rootfs"
	if [ -f "$STATE_DIR/rollback_on_fail" ]; then
		rm -f "$STATE_DIR/rollback_on_fail"
		_prev_rf="$(cat "$STATE_DIR/previous_rootfs" 2>/dev/null || :)"
		_cur_rf="$(readlink "$CUSTOM_BASE/current" 2>/dev/null || :)"
		case "$_prev_rf" in
			"$CUSTOM_BASE/versions/"*)
				if [ "$_prev_rf" != "$_cur_rf" ] && [ -x "$_prev_rf/sbin/procd" ]; then
					ln -sfn "$_prev_rf" "$CUSTOM_BASE/current"
					echo "0" > "$STATE_DIR/boot_fail_count"
					klog "Upgrade health check failed -> rolled back $CUSTOM_BASE/current to $_prev_rf for next boot"
				fi
				;;
		esac
	fi
	echo "$reason" > "$STATE_DIR/last_fallback_reason"
	echo "FALLBACK_TO_STOCK ($reason)" > "$STATE_DIR/last_boot_status"
	sync

	if [ -f /tmp/.u60-custom-procd.pid ]; then
		cpid="$(cat /tmp/.u60-custom-procd.pid 2>/dev/null || :)"
		if [ -n "$cpid" ]; then
			kill -TERM "$cpid" 2>/dev/null || :
			sleep 2
			kill -KILL "$cpid" 2>/dev/null || :
		fi
	fi

	# Clean up any reparented custom-rootfs daemons before replaying Stock B31 init scripts
	for _p in /proc/[0-9]*; do
		_pid="${_p#/proc/}"
		[ "$_pid" = "1" ] || [ "$_pid" = "$$" ] && continue
		if [ "$_p/root" -ef "$ROOTFS" ] 2>/dev/null; then
			kill -KILL "$_pid" 2>/dev/null || :
		fi
	done
	umount -l /sbin/usb/compositions/usb_switch 2>/dev/null || :
	umount -l /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
	if [ -s "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" ] && [ -f /etc/misc/wifi/WCNSS_qcom_cfg.ini ]; then
		cp -f "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
	fi

	rm -f /tmp/.u60-boot-decision
	export U60_STOCK_FALLBACK=1

	# Restore Thin_UI=1 / MBB IMS EFS config & NAS defaults before replaying Stock B31 so Stock never hits NO_SERVICE or ps_iface assert
	if [ -x "$ROOTFS/usr/libexec/u60-qmi-diag" ]; then
		/lib/ld-musl-aarch64.so.1 --library-path /usr/lib:/lib "$ROOTFS/usr/libexec/u60-qmi-diag" unlock-nr >/dev/null 2>&1 || :
		/lib/ld-musl-aarch64.so.1 --library-path /usr/lib:/lib "$ROOTFS/usr/libexec/u60-qmi-diag" unlock-lte >/dev/null 2>&1 || :
		printf '\002' > /tmp/.u60-lt02.bin
		/lib/ld-musl-aarch64.so.1 --library-path /usr/lib:/lib "$ROOTFS/usr/libexec/u60-qmi-diag" efs-put /nv/item_files/modem/nr5g/RRC/lock_type /tmp/.u60-lt02.bin >/dev/null 2>&1 || :
		rm -f /tmp/.u60-lt02.bin
		if [ -s "$STATE_DIR/efs-backup/irat_search_timer.orig" ]; then
			/lib/ld-musl-aarch64.so.1 --library-path /usr/lib:/lib "$ROOTFS/usr/libexec/u60-qmi-diag" efs-put /nv/item_files/modem/nas/irat_search_timer "$STATE_DIR/efs-backup/irat_search_timer.orig" >/dev/null 2>&1 || :
		fi
		/lib/ld-musl-aarch64.so.1 --library-path /usr/lib:/lib "$ROOTFS/usr/libexec/u60-qmi-diag" set-voice-nv 0 >/dev/null 2>&1 || :
	fi
	if [ -x "$ROOTFS/usr/sbin/u60-nas-ctl" ]; then
		"$ROOTFS/lib/ld-musl-aarch64.so.1" --library-path "$ROOTFS/usr/lib:$ROOTFS/lib" "$ROOTFS/usr/sbin/u60-nas-ctl" reset-all >/dev/null 2>&1 || :
	fi

	# Always start emergency OpenSSH first if br-lan comes up
	if [ -f /tmp/.u60-skipped-rcd ]; then
		while IFS= read -r script; do
			[ -x "$script" ] || continue
			"$script" boot >/dev/null 2>&1 || :
		done < /tmp/.u60-skipped-rcd
	fi
	/etc/init.d/codex-openssh start >/dev/null 2>&1 || :
	klog "Stock B31 fallback replay finished."
	exit 1
}

klog "Preparing hardware and kernel modules for OpenWrt 25.12.6 single-userspace"

# 0. Prevent SDX75 MPSS baseband assertions from causing Sahara RAMDUMP hard-freezes:
#    Enable graceful 3-second remoteproc0 SSR recovery instead of kernel panic.
[ -w /sys/module/qcom_dload_mode/parameters/download_mode ] && { echo 0 > /sys/module/qcom_dload_mode/parameters/download_mode; } 2>/dev/null || :
[ -w /sys/class/remoteproc/remoteproc0/recovery ] && { echo enabled > /sys/class/remoteproc/remoteproc0/recovery; } 2>/dev/null || :

# 1. Stop redundant early daemons while KEEPING zte_ubus_bsp_usb so USB Type-C / ecm0 enumerates natively
ubus call service delete '{"name":"urngd"}' >/dev/null 2>&1 || :
ubus call service delete '{"name":"qti_ethphy.init"}' >/dev/null 2>&1 || :
killall urngd 2>/dev/null || :

# 2. Load signed RMNET + Sitronix Touchscreen + WCN7851 BT-power kernel modules
#    CRITICAL: btpower.ko binds soc:bt_wcn7850 so all 5 WCN7851 RPMh regulators
#    (smpb2/smpb4/smpb7/ldob15/ldob6) reach state_synced=1 for deep AOSS/CXSD/DDR sleep!
KREL="$(uname -r 2>/dev/null || echo 5.15-perf)"
KREL_BASE="${KREL%-patched}"
insmod_ko() {
	_ko="$1"
	for _cand in "/lib/modules/$_ko" "/lib/modules/bt/$_ko" "/lib/modules/5.15-perf/$_ko" "/lib/modules/$KREL/$_ko" "/lib/modules/$KREL_BASE/$_ko" "/lib/modules/5.15-perf/extra/$_ko" "/lib/modules/$KREL/extra/$_ko" "/lib/modules/$KREL_BASE/extra/$_ko"; do
		if [ -f "$_cand" ]; then
			insmod "$_cand" 2>/dev/null || :
			return 0
		fi
	done
}
insmod_ko rmnet_core.ko
insmod_ko rmnet_eth.ko
insmod_ko rmnet_sch.ko
insmod_ko sitronix-ts.ko
insmod_ko btpower.ko
[ -w /sys/power/wake_unlock ] && echo "dummy_vote_for_reboot" > /sys/power/wake_unlock 2>/dev/null || :

# Off-Mode Battery Charging Gate:
# When woken by USB VBUS while powered off (or powered off with USB attached), decide-boot.sh sets
# /tmp/.u60-offmode-charger and starts `u60-bootsplash --charger`. Keep Wi-Fi unloaded, USB UDC unbound,
# OpenWrt procd stopped, and cellular RF in low-power (airplane) mode while ADSP qti_battery_charger
# charges the battery quietly. If the user holds Power (>=1.2s), u60-bootsplash writes
# /tmp/.u60-charger-poweron and seamlessly transitions into the OpenWrt boot splash right here!
run_host_qmicli() {
	if [ -x "$ROOTFS/usr/bin/qmicli" ] && [ -x "$ROOTFS/lib/ld-musl-aarch64.so.1" ]; then
		"$ROOTFS/lib/ld-musl-aarch64.so.1" --library-path "$ROOTFS/usr/lib:$ROOTFS/lib" "$ROOTFS/usr/bin/qmicli" "$@" >/dev/null 2>&1 || :
	elif command -v qmicli >/dev/null 2>&1; then
		qmicli "$@" >/dev/null 2>&1 || :
	fi
}

if [ -f /tmp/.u60-offmode-charger ] || [ -f /tmp/.u60-charger-poweron ]; then
	_chg_mode="$(cat /tmp/.u60-offmode-charger 2>/dev/null || cat "$STATE_DIR/boot_mode" 2>/dev/null || echo persistent)"
	if [ -f /tmp/.u60-offmode-charger ]; then
		klog "Entering quiet off-mode USB battery charging (Wi-Fi/5G RF off; hold Power key to boot OpenWrt)"
		[ -d /sys/kernel/config/usb_gadget ] || mount -t configfs none /sys/kernel/config 2>/dev/null || :
		if [ -x "$ROOTFS/usr/libexec/u60-usb-switch.sh" ] && [ -f /sbin/usb/compositions/usb_switch ]; then
			umount /sbin/usb/compositions/usb_switch 2>/dev/null || :
			mount --bind "$ROOTFS/usr/libexec/u60-usb-switch.sh" /sbin/usb/compositions/usb_switch 2>/dev/null || :
		fi
		echo "" > /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :
		echo powersave > /sys/devices/system/cpu/cpufreq/policy0/scaling_governor 2>/dev/null || :
		_rf_lpm_done=0
		while [ -f /tmp/.u60-offmode-charger ]; do
			[ -f /tmp/.u60-charger-poweron ] && break
			[ -f /tmp/.u60-charger-poweroff ] && exit 0
			if [ "$_rf_lpm_done" = "0" ] && [ "$(cat /sys/class/remoteproc/remoteproc0/state 2>/dev/null || :)" = "running" ]; then
				run_host_qmicli -d qrtr://3 --dms-set-operating-mode=low-power
				_rf_lpm_done=1
			fi
			_bspid="$(cat /tmp/.u60-bootsplash.pid 2>/dev/null || :)"
			if [ -z "$_bspid" ] || ! kill -0 "$_bspid" 2>/dev/null; then
				[ -f /tmp/.u60-charger-poweron ] && break
				[ -f /tmp/.u60-charger-poweroff ] && exit 0
				for _bs in "$CUSTOM_BASE/bin/u60-bootsplash" "$ROOTFS/usr/sbin/u60-bootsplash"; do
					if [ -x "$_bs" ]; then
						"$_bs" --charger >/dev/null 2>&1 </dev/null &
						echo "$!" > /tmp/.u60-bootsplash.pid 2>/dev/null || :
						break
					fi
				done
			fi
			sleep 1
		done
		[ -f /tmp/.u60-charger-poweroff ] && exit 0
		echo schedutil > /sys/devices/system/cpu/cpufreq/policy0/scaling_governor 2>/dev/null || :
	fi

	rm -f /tmp/.u60-offmode-charger /tmp/.u60-charger-poweron
	klog "Power-key hold detected from off-mode charger -> resuming OpenWrt 25.12.6 boot!"
	run_host_qmicli -d qrtr://3 --dms-set-operating-mode=online
	if [ "$_chg_mode" = "once" ]; then
		echo "stock" > "$STATE_DIR/boot_mode"
		echo "STARTING_ONCE" > "$STATE_DIR/last_boot_status"
	else
		_cfails="$(cat "$STATE_DIR/boot_fail_count" 2>/dev/null || echo 0)"
		case "$_cfails" in ''|*[!0-9]*) _cfails=0 ;; esac
		echo "$((_cfails + 1))" > "$STATE_DIR/boot_fail_count"
		echo "STARTING_PERSISTENT (from_charger)" > "$STATE_DIR/last_boot_status"
	fi
	sync
fi

mac_2g="$(uci -q get wireless.main_2g.macaddr 2>/dev/null | tr 'A-F' 'a-f' || :)"
mac_5g="$(uci -q get wireless.main_5g.macaddr 2>/dev/null | tr 'A-F' 'a-f' || :)"
[ -n "$mac_2g" ] || mac_2g="02:52:50:00:01:fe"
[ -n "$mac_5g" ] || mac_5g="02:52:50:00:02:fe"
_m1="${mac_2g%%:*}"; _rest="${mac_2g#*:}"
_m2="${_rest%%:*}";  _rest="${_rest#*:}"
_m3="${_rest%%:*}";  _rest="${_rest#*:}"
_m4="${_rest%%:*}";  _rest="${_rest#*:}"
_m5="${_rest%%:*}"
_usb_b5="$(printf '%02x' $(( (0x${_m5:-01} + 1) & 0xff )) 2>/dev/null || echo 02)"
_usb_hb5="$(printf '%02x' $(( (0x${_m5:-01} + 2) & 0xff )) 2>/dev/null || echo 03)"
_usb_hm1="$(printf '%02x' $(( 0x${_m1:-34} & 0xfc )) 2>/dev/null || echo 34)"
[ "$_usb_hm1" = "00" ] && _usb_hm1="34"
_usb_pfx="${_m1:-02}:${_m2:-52}:${_m3:-50}:${_m4:-00}:${_usb_b5}"
_usb_hpfx="${_usb_hm1}:${_m2:-52}:${_m3:-50}:${_m4:-00}:${_usb_hb5}"
_usb_ser="$(cat /sys/kernel/config/usb_gadget/g1/strings/0x409/serialnumber 2>/dev/null || :)"
case "$_usb_ser" in ""|0123456789ABCDEF) _usb_ser="$(cat /logfs/debug.serial 2>/dev/null || :)" ;; esac
[ -n "$_usb_ser" ] || _usb_ser="MU5250ZTED0000000"
cat > /tmp/.u60-usb-ids <<EOF
USB_DEV_PFX='${_usb_pfx}'
USB_HOST_PFX='${_usb_hpfx}'
USB_SERIAL='${_usb_ser}'
EOF

# Bind-mount software-path USB gadget switcher (CDC-ECM + auto Windows RNDIS instead of gsi.ecm / diag 0x0016)
[ -d /sys/kernel/config/usb_gadget ] || mount -t configfs none /sys/kernel/config 2>/dev/null || :
if [ -x "$ROOTFS/usr/libexec/u60-usb-switch.sh" ] && [ -f /sbin/usb/compositions/usb_switch ]; then
	umount /sbin/usb/compositions/usb_switch 2>/dev/null || :
	mount --bind "$ROOTFS/usr/libexec/u60-usb-switch.sh" /sbin/usb/compositions/usb_switch 2>/dev/null || :
fi
if [ -f /sys/class/android_usb/android0/usb_op ] && [ ! -f /tmp/u60-allow-diag-usb ]; then
	[ "$(cat /sys/class/android_usb/android0/usb_op 2>/dev/null || :)" = "2" ] || \
		echo 2 > /sys/class/android_usb/android0/usb_op 2>/dev/null || :
fi

is_boot_usb_host_role() {
	[ "$(cat /sys/devices/platform/soc/a600000.ssusb/mode 2>/dev/null || :)" = "host" ] && return 0
	[ "$(cat /sys/class/usb_role/a600000.ssusb-role-switch/role 2>/dev/null || :)" = "host" ] && return 0
	case "$(cat /sys/class/typec/port0/data_role 2>/dev/null || :)" in *"[host]"*) return 0 ;; esac
	return 1
}

ensure_openwrt_usb_gadget() {
	if is_boot_usb_host_role; then
		echo "" > /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :
		return 0
	fi
	[ -d /sys/kernel/config/usb_gadget/g1/functions ] && mkdir -p /sys/kernel/config/usb_gadget/g1/functions/ncm.0 2>/dev/null || :
	_f1_tgt="$(readlink /sys/kernel/config/usb_gadget/g1/configs/c.1/f1 2>/dev/null || :)"
	_udc_cur="$(cat /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :)"
	_need_usb=0
	if [ -f "$STATE_DIR/usb_force_rndis" ]; then
		case "$_f1_tgt" in *rndis.rndis*) [ -z "$_udc_cur" ] && _need_usb=1 ;; *) _need_usb=1 ;; esac
		_want_vid="0x19d2"; _want_pid="0x1403"; _want_fn="rndis"
	elif [ -f "$STATE_DIR/usb_force_ecm" ]; then
		case "$_f1_tgt" in *ecm.ecm*) [ -z "$_udc_cur" ] && _need_usb=1 ;; *) _need_usb=1 ;; esac
		_want_vid="0x19d2"; _want_pid="0x1405"; _want_fn="ecm"
	else
		case "$_f1_tgt" in *ncm.0*|*ecm.ecm*|*rndis.rndis*) [ -z "$_udc_cur" ] && _need_usb=1 ;; *) _need_usb=1 ;; esac
		_want_vid="0x19d2"; _want_pid="0x1408"; _want_fn="ncm"
	fi

	if [ "$_need_usb" = "1" ] && [ ! -f /tmp/u60-allow-diag-usb ] && ! is_boot_usb_host_role; then
		udcname="$(ls -1 /sys/class/udc 2>/dev/null | head -n 1 || :)"
		if [ -n "$udcname" ] && [ -x /sbin/usb/compositions/usb_switch ]; then
			klog "Configuring USB Gadget composition ${_want_vid}:${_want_pid} (${_want_fn})"
			from_adb="y" /sbin/usb/compositions/usb_switch "$_want_vid" "$_want_pid" "$_want_fn" "$_usb_ser" >/dev/null 2>&1 || :
			for _u in 1 2 3 4 5; do
				is_boot_usb_host_role && break
				([ -d /sys/class/net/usb0 ] || [ -d /sys/class/net/usb1 ] || [ -d /sys/class/net/usb2 ] || [ -d /sys/class/net/usb3 ] || [ -d /sys/class/net/ncm0 ] || [ -d /sys/class/net/ecm0 ] || [ -d /sys/class/net/rndis0 ]) && break
				sleep 1
			done
		fi
	fi

	for _uif in usb0 usb1 usb2 usb3 ecm0 rndis0 ncm0; do
		if [ -d "/sys/class/net/$_uif" ]; then
			case "$_uif" in
				usb*)
					case "$(readlink "/sys/class/net/$_uif" 2>/dev/null || :)" in *xhci*) continue ;; esac
					;;
			esac
			case "$_uif" in
				usb0|ecm0) _umac="${_usb_pfx}:fe" ;;
				rndis0)    _umac="${_usb_pfx}:fd" ;;
				usb1|ncm0) _umac="${_usb_pfx}:fc" ;;
				usb2)      _umac="${_usb_pfx}:fa" ;;
				*)         _umac="${_usb_pfx}:f9" ;;
			esac
			ip link set dev "$_uif" down 2>/dev/null || :
			ip link set dev "$_uif" address "$_umac" 2>/dev/null || :
			# Keep USB gadget netdev DOWN until OpenWrt netifd/u60-modemd enslaves it into br-lan
			# so early frames before br-lan forwarding are not dropped outside the bridge.
		fi
	done
}

# Wait briefly for S04usb.init ConfigFS g1 creation, then immediately arm CDC-NCM gadget
for _u in 1 2 3 4 5; do
	[ -d /sys/kernel/config/usb_gadget/g1/functions ] && break
	sleep 1
done
ensure_openwrt_usb_gadget

# Strip legacy static USB gadget / eth0 ports from br-lan in /etc/config/network so netifd
# never calls br_add_if on a half-unregistered usb0 kobject during xHCI host role flips.
if [ -f "$ROOTFS/etc/config/network" ] && grep -qE "list[[:space:]]+ports[[:space:]]+'(usb[0-9]|ncm0|ecm0|rndis0|eth0)'" "$ROOTFS/etc/config/network" 2>/dev/null; then
	grep -vE "^[[:space:]]*list[[:space:]]+ports[[:space:]]+'(usb[0-9]|ncm0|ecm0|rndis0|eth0)'[[:space:]]*$" "$ROOTFS/etc/config/network" > "$ROOTFS/etc/config/network.u60tmp" 2>/dev/null && \
		mv -f "$ROOTFS/etc/config/network.u60tmp" "$ROOTFS/etc/config/network" 2>/dev/null || rm -f "$ROOTFS/etc/config/network.u60tmp" 2>/dev/null || :
fi

# 3. Tune WCN7851 Wi-Fi 7 INI (6GHz 320MHz + TSO/FISA + dp_max_clients=64 + dp_reo_dst_ring=3584 + gIPAConfig=0)
#    in RAM via bind-mount STRICTLY BEFORE loading wlan.ko!
#    CRITICAL: Keep Stock's persistent /etc/misc/wifi/WCNSS_qcom_cfg.ini at factory gIPAConfig=0x46d so booting
#    Stock ZTE OS (which uses ipacm HW offload) never crashes in ps_iface.c:5629 when registering to 5G!
echo "1|加载 WIFI 驱动" > /tmp/.u60-boot-stage 2>/dev/null || :
if [ -d /sys/module/wlan ]; then
	for _wd in /sys/class/net/wlan*; do
		[ -e "$_wd" ] && ip link set dev "${_wd##*/}" down 2>/dev/null || :
	done
	rmmod wlan 2>/dev/null || :
fi
rm -f /dev/.u60-wlan-gen3-done 2>/dev/null || :
umount -l /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
if [ ! -s "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" ]; then
	mkdir -p /tmp/.u60-ro-root
	if mount --bind / /tmp/.u60-ro-root 2>/dev/null; then
		[ -s /tmp/.u60-ro-root/etc/misc/wifi/WCNSS_qcom_cfg.ini ] && \
			cp -f /tmp/.u60-ro-root/etc/misc/wifi/WCNSS_qcom_cfg.ini "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" 2>/dev/null || :
		umount /tmp/.u60-ro-root 2>/dev/null || :
	fi
	rmdir /tmp/.u60-ro-root 2>/dev/null || :
fi
if [ -s "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" ] && [ -f /etc/misc/wifi/WCNSS_qcom_cfg.ini ]; then
	if grep -q '^gIPAConfig=0$' /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null; then
		cp -f "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
		chmod 0644 /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
	fi
	[ -s "$STATE_DIR/WCNSS_qcom_cfg.ini" ] || cp -f "$STATE_DIR/WCNSS_qcom_cfg.ini.stock" "$STATE_DIR/WCNSS_qcom_cfg.ini" 2>/dev/null || :
elif [ -f /etc/misc/wifi/WCNSS_qcom_cfg.ini ] && [ ! -s "$STATE_DIR/WCNSS_qcom_cfg.ini" ]; then
	cp -f /etc/misc/wifi/WCNSS_qcom_cfg.ini "$STATE_DIR/WCNSS_qcom_cfg.ini" 2>/dev/null || :
fi
if [ -f "$ROOTFS/usr/libexec/u60-perf-tune.sh" ]; then
	/bin/sh "$ROOTFS/usr/libexec/u60-perf-tune.sh" ini 2>/dev/null || :
elif [ -f "$STATE_DIR/WCNSS_qcom_cfg.ini" ]; then
	_fb_ipa="0"
	_fb_fisa="0"
	if [ ! -f "$STATE_DIR/ipa-accel.disabled" ] && [ -c /dev/ipa ] && [ -c /dev/ipaNatTable ] && \
	   [ -c /dev/wwan_ioctl ] && [ -x /usr/bin/ipacm ] && [ -x "$ROOTFS/etc/init.d/u60-ipacm" ]; then
		_fb_ipa="0x6d"
		_fb_fisa="1"
	fi
	_fb_txd="2048"
	_fb_mcl="64"
	if [ "$_fb_fisa" = "1" ]; then
		_fb_txd="512"
		_fb_mcl="16"
	fi
	sed -i -e 's/^oem_6g_support_disable=.*/oem_6g_support_disable=0/' \
	       -e 's/^BandCapability=.*/BandCapability=7/' \
	       -e "s/^gIPAConfig=.*/gIPAConfig=${_fb_ipa}/" \
	       -e 's/^TxPower2g=.*/TxPower2g=30/' \
	       -e 's/^TxPower5g=.*/TxPower5g=30/' \
	       -e 's/^TSOEnable=.*/TSOEnable=0/' \
	       -e "s/^dp_rx_fisa_enable=.*/dp_rx_fisa_enable=${_fb_fisa}/" \
	       -e 's/^dp_reo_dst_ring=.*/dp_reo_dst_ring=3584/' \
	       -e "s/^dp_max_clients=.*/dp_max_clients=${_fb_mcl}/" \
	       -e "s/^dp_rx_fst_in_cmem=.*/dp_rx_fst_in_cmem=${_fb_fisa}/" \
	       -e "s/^dp_rx_fisa_lru_del_enable=.*/dp_rx_fisa_lru_del_enable=${_fb_fisa}/" \
	       -e 's/^dp_rx_refill_buff_pool=.*/dp_rx_refill_buff_pool=1/' \
	       -e "s/^dp_tx_desc=.*/dp_tx_desc=${_fb_txd}/" \
	       -e "s/^dp_tx_ext_desc=.*/dp_tx_ext_desc=${_fb_txd}/" \
	       -e "s/^dp_tx_compl_ring_size=.*/dp_tx_compl_ring_size=${_fb_txd}/" "$STATE_DIR/WCNSS_qcom_cfg.ini" 2>/dev/null || :
fi
# One-time upgrade of legacy factory-40% (14 dBm) / pre-30dBm default txpower in u60_wifi to 30 dBm (1000 mW ceiling)
if [ ! -f "$STATE_DIR/wifi-txpower-30dbm.migrated" ] && [ -f "$ROOTFS/etc/config/u60_wifi" ]; then
	awk '
		/^[[:space:]]*option[[:space:]]+txpower[[:space:]]+/ {
			v = $3
			gsub(/[\x27"\r]/, "", v)
			if (v ~ /^[0-9]+$/ && (v + 0) <= 23) {
				sub(/txpower[[:space:]]+.*/, "txpower \x2730\x27")
			}
		}
		{ print }
	' "$ROOTFS/etc/config/u60_wifi" > "$ROOTFS/etc/config/u60_wifi.txmig" 2>/dev/null && \
		[ -s "$ROOTFS/etc/config/u60_wifi.txmig" ] && \
		mv -f "$ROOTFS/etc/config/u60_wifi.txmig" "$ROOTFS/etc/config/u60_wifi" 2>/dev/null || \
		rm -f "$ROOTFS/etc/config/u60_wifi.txmig" 2>/dev/null || :
	echo 1 > "$STATE_DIR/wifi-txpower-30dbm.migrated" 2>/dev/null || :
fi
if [ -s "$STATE_DIR/WCNSS_qcom_cfg.ini" ] && [ -f /etc/misc/wifi/WCNSS_qcom_cfg.ini ]; then
	mount --bind "$STATE_DIR/WCNSS_qcom_cfg.ini" /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || :
fi

# Bring up Qualcomm CNSS + wlan.ko and create wlan2 AP vdev
attempt=0
while [ ! -d /sys/module/cnss2 ] && [ "$attempt" -lt 20 ]; do
	attempt=$((attempt + 1))
	sleep 1
done

if [ -e /sys/devices/platform/soc/b0000000.qcom,cnss-qca-converged/recovery ]; then
	echo 3 > /sys/devices/platform/soc/b0000000.qcom,cnss-qca-converged/recovery 2>/dev/null || :
fi

if [ ! -d /sys/module/wlan ]; then
	_wlan_ko="/lib/modules/5.15-perf/extra/wlan.ko"
	[ -f "$_wlan_ko" ] || _wlan_ko="/lib/modules/$KREL/extra/wlan.ko"
	[ -f "$_wlan_ko" ] || _wlan_ko="$(find /lib/modules -name wlan.ko 2>/dev/null | head -n 1 || :)"
	_wlan_cc="$(awk '
		/^config / { sec = $3; gsub(/[\x27"]/, "", sec) }
		sec == "global" && $1 == "option" && $2 == "country_code" { cc = $3; gsub(/[\x27"]/, "", cc) }
		sec == "radio_6g" && $1 == "option" && $2 == "enabled" { e6 = $3; gsub(/[\x27"]/, "", e6) }
		END {
			if (e6 == "1" && (cc == "" || cc == "CN" || cc == "00")) cc = "US"
			if (cc ~ /^[A-Z][A-Z]$/) print cc
		}
	' "$ROOTFS/etc/config/u60_wifi" 2>/dev/null || :)"
	_loaded_ipa_cfg="$(awk -F= '/^gIPAConfig=/{gsub(/[ \t\r]/,"",$2); print $2; exit}' /etc/misc/wifi/WCNSS_qcom_cfg.ini 2>/dev/null || echo 0)"
	klog "Loading signed vendor Wi-Fi 7 driver $_wlan_ko (country=${_wlan_cc:-default}, gIPAConfig=${_loaded_ipa_cfg:-0})"
	if [ -n "$_wlan_ko" ]; then
		if insmod "$_wlan_ko" ${_wlan_cc:+country_code=$_wlan_cc} 2>/dev/null || insmod "$_wlan_ko"; then
			printf '%s\n' "${_loaded_ipa_cfg:-0}" > /dev/.u60-wlan-gipaconfig 2>/dev/null || :
		else
			klog "Warning: insmod wlan.ko returned $?"
		fi
	fi
fi

attempt=0
while [ ! -d /sys/class/net/wlan0 ] && [ "$attempt" -lt 25 ]; do
	attempt=$((attempt + 1))
	sleep 1
done

if [ -d /sys/class/net/wlan0 ]; then
	ip link set dev wlan0 down 2>/dev/null || :
	# Trigger PCIe Gen3 (8.0 GT/s) speed upgrade ONLY in pure software mode (gIPAConfig=0);
	# in WDI3 HW offload mode (0x6d), Stock avoids psoc_idle_restart and uses gIPAForceVotingEnable=1.
	if [ "${_loaded_ipa_cfg:-0}" = "0" ] && [ -w /sys/module/wlan/parameters/pcie_gen_speed ]; then
		echo 3 > /sys/module/wlan/parameters/pcie_gen_speed 2>/dev/null && \
			echo 1 > /dev/.u60-wlan-gen3-done 2>/dev/null || :
		usleep 300000 2>/dev/null || sleep 1
	fi
	ip link set dev wlan0 address "$mac_2g" 2>/dev/null || :
	if [ ! -d /sys/class/net/wlan2 ]; then
		iw dev wlan0 interface add wlan2 type __ap 2>/dev/null || :
	fi
	if [ -d /sys/class/net/wlan2 ]; then
		ip link set dev wlan2 down 2>/dev/null || :
		ip link set dev wlan2 address "$mac_5g" 2>/dev/null || :
	fi
fi
[ -f "$ROOTFS/usr/libexec/u60-perf-tune.sh" ] && /bin/sh "$ROOTFS/usr/libexec/u60-perf-tune.sh" runtime 2>/dev/null || :

# Disable raw IPv6 link-local/RS on physical QMAPv5 parent rmnet_ipa0 before OpenWrt starts
# so un-muxed IPv6 headers never corrupt IPAv5.5 uplink QMAPv5 packet-length framing!
[ -f /proc/sys/net/ipv6/conf/rmnet_ipa0/disable_ipv6 ] && echo 1 > /proc/sys/net/ipv6/conf/rmnet_ipa0/disable_ipv6 2>/dev/null || :

# Sync factory br-lan MAC into custom network UCI and mark rmnet_ipa0/rmnet_data0 external=1
# so OpenWrt netifd NEVER calls __ipa_wwan_close on rmnet_ipa0 after IPA pipe setup!
if [ -f "$ROOTFS/etc/config/network" ]; then
	awk -v mac="$mac_2g" '
		/^config / { in_br = 0 }
		/^[[:space:]]*option name '\''br-lan'\''/ { in_br = 1 }
		in_br && /^[[:space:]]*option macaddr / { sub(/option macaddr '\''[^'\'']*'\''/, "option macaddr \x27" mac "\x27") }
		{ print }
	' "$ROOTFS/etc/config/network" > "$ROOTFS/etc/config/network.tmp" 2>/dev/null && \
		mv "$ROOTFS/etc/config/network.tmp" "$ROOTFS/etc/config/network" 2>/dev/null || rm -f "$ROOTFS/etc/config/network.tmp"
	if ! grep -q "option name 'rmnet_ipa0'" "$ROOTFS/etc/config/network" 2>/dev/null; then
		cat >> "$ROOTFS/etc/config/network" <<'EOF'

config device 'ipa_dev'
	option name 'rmnet_ipa0'
	option external '1'
EOF
	fi
	if ! grep -q "config device 'wan_dev'" "$ROOTFS/etc/config/network" 2>/dev/null; then
		cat >> "$ROOTFS/etc/config/network" <<'EOF'

config device 'wan_dev'
	option name 'rmnet_data0'
	option external '1'
EOF
	fi
fi

# Ensure Dropbear preserves the exact same ED25519 SSH host key as Stock OpenSSH :22
if [ -f "$STATE_DIR/dropbear_ed25519_host_key" ]; then
	mkdir -p "$ROOTFS/etc/dropbear"
	cp -pf "$STATE_DIR/dropbear_ed25519_host_key" "$ROOTFS/etc/dropbear/dropbear_ed25519_host_key"
	chmod 600 "$ROOTFS/etc/dropbear/dropbear_ed25519_host_key"
fi

# 初始化持久化 OpenClash 数据目录（/data/openwrt-custom/openclash-data）：
# 按新固件版本标识一次性刷新预置内核、4 个 GEO 数据与原版自定义脚本，完整保留用户订阅与策略缓存
mkdir -p "$OPENCLASH_DATA/config" "$OPENCLASH_DATA/core" "$OPENCLASH_DATA/custom" "$OPENCLASH_DATA/rule_provider" "$OPENCLASH_DATA/rules" "$OPENCLASH_DATA/proxy_provider" "$OPENCLASH_DATA/history"
if [ -d "$ROOTFS/etc/openclash" ]; then
	cp -rn "$ROOTFS/etc/openclash/." "$OPENCLASH_DATA/" 2>/dev/null || :
	_oc_core_sha="$(sha256sum "$ROOTFS/etc/openclash/core/clash_meta" 2>/dev/null | awk '{print $1}' || :)"
	_oc_rf_id="$(readlink "$ROOTFS" 2>/dev/null || echo "$ROOTFS")-${_oc_core_sha:-none}"
	_oc_seeded_id="$(cat "$STATE_DIR/openclash-bundled-seeded" 2>/dev/null || :)"
	if [ "$_oc_rf_id" != "$_oc_seeded_id" ]; then
		klog "Refreshing bundled OpenClash core, GEO databases and vanilla custom scripts for $_oc_rf_id"
		# 1. 刷新实文件内核 clash_meta（清除旧版软链，方便 LuCI 后续直接在线更新）
		if [ -f "$ROOTFS/etc/openclash/core/clash_meta" ] && [ ! -L "$ROOTFS/etc/openclash/core/clash_meta" ]; then
			rm -f "$OPENCLASH_DATA/core/clash_meta" 2>/dev/null || :
			cp -pf "$ROOTFS/etc/openclash/core/clash_meta" "$OPENCLASH_DATA/core/clash_meta" 2>/dev/null || :
			chmod 0755 "$OPENCLASH_DATA/core/clash_meta" 2>/dev/null || :
			ln -sf /etc/openclash/core/clash_meta "$OPENCLASH_DATA/clash" 2>/dev/null || :
		fi
		# 2. 刷新 4 个 MetaCubeX GEO 数据库
		for _oc_geo in Country.mmdb GeoIP.dat GeoSite.dat ASN.mmdb; do
			if [ -s "$ROOTFS/etc/openclash/$_oc_geo" ]; then
				cp -pf "$ROOTFS/etc/openclash/$_oc_geo" "$OPENCLASH_DATA/$_oc_geo" 2>/dev/null || :
				chmod 0644 "$OPENCLASH_DATA/$_oc_geo" 2>/dev/null || :
			fi
		done
		# 3. 刷新为 vernesong/OpenClash dev 原版自定义脚本模板
		for _oc_sh in openclash_custom_overwrite.sh openclash_custom_firewall_rules.sh; do
			if [ -f "$ROOTFS/etc/openclash/custom/$_oc_sh" ]; then
				cp -pf "$ROOTFS/etc/openclash/custom/$_oc_sh" "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
				chmod 0755 "$OPENCLASH_DATA/custom/$_oc_sh" 2>/dev/null || :
			fi
		done
		# 4. 同步 release_branch=dev 与 4 个 MetaCubeX GEO URL 到 OpenWrt rootfs 配置（避免调用原厂 uci）
		if [ -f "$ROOTFS/etc/config/openclash" ] && [ -x "$ROOTFS/sbin/uci" ]; then
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.release_branch='dev' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.core_version='linux-arm64' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.geo_custom_url='https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/country.mmdb' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.geoip_custom_url='https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip.dat' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.geosite_custom_url='https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q set openclash.config.geoasn_custom_url='https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb' 2>/dev/null || :
			chroot "$ROOTFS" /sbin/uci -q commit openclash 2>/dev/null || :
		fi
		mkdir -p "$STATE_DIR" 2>/dev/null || :
		printf '%s\n' "$_oc_rf_id" > "$STATE_DIR/openclash-bundled-seeded" 2>/dev/null || :
	fi
fi
if [ ! -s "$OPENCLASH_DATA/config/u60.yaml" ] && [ -s "$MIHOMO_DATA/config.yaml" ]; then
	klog "Migrating existing Mihomo subscription & rules into OpenClash persistent storage"
	sed -e 's/\t/  /g' -e '/^authentication:[[:space:]]*\[""\][[:space:]]*$/d' "$MIHOMO_DATA/config.yaml" > "$OPENCLASH_DATA/config/u60.yaml"
	cp -pf "$MIHOMO_DATA/rules/"*.mrs "$OPENCLASH_DATA/rule_provider/" 2>/dev/null || :
	cp -pf "$MIHOMO_DATA/rules/"*.mrs "$OPENCLASH_DATA/rules/" 2>/dev/null || :
	[ -s "$MIHOMO_DATA/GeoSite.dat" ] && cp -pf "$MIHOMO_DATA/GeoSite.dat" "$OPENCLASH_DATA/GeoSite.dat" 2>/dev/null || :
	[ -s "$MIHOMO_DATA/geoip.metadb" ] && cp -pf "$MIHOMO_DATA/geoip.metadb" "$OPENCLASH_DATA/geoip.metadb" 2>/dev/null || :
fi

mkdir -p "$ROOTFS/proc" "$ROOTFS/sys" "$ROOTFS/dev" "$ROOTFS/tmp" "$ROOTFS/etc/mihomo" "$ROOTFS/etc/openclash" "$ROOTFS/data/openwrt-custom" "$MIHOMO_DATA"
ensure_openwrt_usb_gadget

# 4. Launch OpenWrt 25.12.6 subreaper procd inside private mount namespace
if [ ! -x "$ROOTFS/sbin/procd" ] || ! grep -qa 'PROCD_SUBREAPER' "$ROOTFS/sbin/procd" 2>/dev/null; then
	fallback_to_stock "procd_missing_subreaper_patch"
fi
echo "2|启动服务" > /tmp/.u60-boot-stage 2>/dev/null || :
if [ -f "$STATE_DIR/procd-console.log" ] && [ "$(wc -c < "$STATE_DIR/procd-console.log" 2>/dev/null || echo 0)" -gt 524288 ]; then
	mv -f "$STATE_DIR/procd-console.log" "$STATE_DIR/procd-console.log.prev" 2>/dev/null || :
fi
klog "Starting OpenWrt 25.12.6 procd from $ROOTFS"
"$UNSHARE_BIN" --mount --propagation private -- /bin/sh -c '
	set -eu
	umask 022
	R="'"$ROOTFS"'"
	chmod 0755 "$R" 2>/dev/null || :
	mount --bind "$R" "$R"
	mount -t tmpfs -o mode=1777,nosuid,nodev,noatime,size=256M tmpfs "$R/tmp"
	mkdir -p -m 0755 "$R/tmp/run" "$R/tmp/lock" "$R/tmp/log" "$R/tmp/state"
	chmod 0755 "$R/tmp/run" "$R/tmp/lock" "$R/tmp/log" "$R/tmp/state" 2>/dev/null || :
	[ -f /tmp/.u60-usb-ids ] && cp -pf /tmp/.u60-usb-ids "$R/tmp/.u60-usb-ids" 2>/dev/null || :
	mount --bind /proc "$R/proc"
	mount --rbind /sys "$R/sys"
	mount --rbind /dev "$R/dev"
	chmod 0666 "$R/dev/null" "$R/dev/zero" "$R/dev/random" "$R/dev/urandom" 2>/dev/null || :
	mount --bind "'"$MIHOMO_DATA"'" "$R/etc/mihomo"
	mount --bind "'"$OPENCLASH_DATA"'" "$R/etc/openclash"
	mount --bind "'"$CUSTOM_BASE"'" "$R/data/openwrt-custom"
	echo "$$" > /tmp/.u60-custom-procd.pid
	exec env -i \
		PATH=/usr/sbin:/usr/bin:/sbin:/bin \
		HOME=/root \
		TERM=xterm-256color \
		container=u60 \
		PROCD_SUBREAPER=1 \
		chroot "$R" /sbin/procd
' >> "$STATE_DIR/procd-console.log" 2>&1 < /dev/null &
RUNNER_PID=$!

# 5. 90-second Health Watchdog (verifies container procd + br-lan IPv4 + configured SSH & Web ports)
_has_rc_glob() {
	for _f in $1; do
		[ -e "$_f" ] && return 0
	done
	return 1
}

_collect_ssh_ports() {
	_hex=""
	_dec=""
	if _has_rc_glob "$ROOTFS/etc/rc.d/S*dropbear*" && [ -f "$ROOTFS/etc/config/dropbear" ]; then
		_out="$(awk '
			function flush_sec(    i, p) {
				if (!in_sec || !sec_en) return
				if (sec_np == 0) {
					printf "%04X %d\n", 22, 22
				} else {
					for (i = 1; i <= sec_np; i++) {
						p = sec_ports[i] + 0
						if (p >= 1 && p <= 65535) printf "%04X %d\n", p, p
					}
				}
			}
			{
				line = $0
				sub(/#.*/, "", line)
				if (line ~ /^[[:space:]]*config[[:space:]]+/) {
					flush_sec()
					in_sec = (line ~ /^[[:space:]]*config[[:space:]]+['\''"]?dropbear['\''"]?([[:space:]]|$)/) ? 1 : 0
					sec_en = 1
					sec_np = 0
					next
				}
				if (!in_sec) next
				if (line ~ /^[[:space:]]*option[[:space:]]+enable[[:space:]]+/) {
					v = line
					sub(/^[[:space:]]*option[[:space:]]+enable[[:space:]]+/, "", v)
					gsub(/['\''" \t\r]/, "", v)
					v = tolower(v)
					if (v == "0" || v == "off" || v == "no" || v == "false") sec_en = 0
					next
				}
				if (line ~ /^[[:space:]]*(option|list)[[:space:]]+Port[[:space:]]+/) {
					v = line
					sub(/^[[:space:]]*(option|list)[[:space:]]+Port[[:space:]]+/, "", v)
					gsub(/['\''"\r]/, "", v)
					n = split(v, arr, /[[:space:]]+/)
					for (i = 1; i <= n; i++) {
						tok = arr[i]
						sub(/^.*:/, "", tok)
						if (tok ~ /^[0-9]+$/) {
							sec_np++
							sec_ports[sec_np] = tok + 0
						}
					}
				}
			}
			END { flush_sec() }
		' "$ROOTFS/etc/config/dropbear" 2>/dev/null || :)"
		for _h in $(printf '%s\n' "$_out" | awk '{print $1}'); do
			case " $_hex " in *" $_h "*) ;; *) _hex="${_hex:+$_hex }$_h" ;; esac
		done
		for _d in $(printf '%s\n' "$_out" | awk '{print $2}'); do
			case ",$_dec," in *",$_d,"*) ;; *) _dec="${_dec:+$_dec,}$_d" ;; esac
		done
	elif _has_rc_glob "$ROOTFS/etc/rc.d/S*dropbear*"; then
		_hex="0016"
		_dec="22"
	fi
	if _has_rc_glob "$ROOTFS/etc/rc.d/S*sshd*"; then
		_sout=""
		if [ -f "$ROOTFS/etc/ssh/sshd_config" ]; then
			_sout="$(awk '
				{
					line = $0
					sub(/#.*/, "", line)
					if (line ~ /^[[:space:]]*Port[[:space:]]+[0-9]+/) {
						sub(/^[[:space:]]*Port[[:space:]]+/, "", line)
						gsub(/[[:space:]\r].*$/, "", line)
						p = line + 0
						if (p >= 1 && p <= 65535) printf "%04X %d\n", p, p
					} else if (line ~ /^[[:space:]]*ListenAddress[[:space:]]+/) {
						sub(/^[[:space:]]*ListenAddress[[:space:]]+/, "", line)
						gsub(/[[:space:]\r].*$/, "", line)
						sub(/^.*:/, "", line)
						if (line ~ /^[0-9]+$/) {
							p = line + 0
							if (p >= 1 && p <= 65535) printf "%04X %d\n", p, p
						}
					}
				}
			' "$ROOTFS/etc/ssh/sshd_config" 2>/dev/null || :)"
		fi
		[ -n "$_sout" ] || _sout="0016 22"
		for _h in $(printf '%s\n' "$_sout" | awk '{print $1}'); do
			case " $_hex " in *" $_h "*) ;; *) _hex="${_hex:+$_hex }$_h" ;; esac
		done
		for _d in $(printf '%s\n' "$_sout" | awk '{print $2}'); do
			case ",$_dec," in *",$_d,"*) ;; *) _dec="${_dec:+$_dec,}$_d" ;; esac
		done
	fi
	_ssh_ports_hex="$_hex"
	_ssh_ports_label="${_dec:-disabled}"
}

_collect_http_ports() {
	_hex=""
	_dec=""
	if _has_rc_glob "$ROOTFS/etc/rc.d/S*uhttpd*"; then
		_uout=""
		if [ -f "$ROOTFS/etc/config/uhttpd" ]; then
			_uout="$(awk '
				{
					line = $0
					sub(/#.*/, "", line)
					if (line ~ /^[[:space:]]*(option|list)[[:space:]]+listen_https?[[:space:]]+/) {
						v = line
						sub(/^[[:space:]]*(option|list)[[:space:]]+listen_https?[[:space:]]+/, "", v)
						gsub(/['\''"\r]/, "", v)
						n = split(v, arr, /[[:space:]]+/)
						for (i = 1; i <= n; i++) {
							tok = arr[i]
							sub(/^.*:/, "", tok)
							if (tok ~ /^[0-9]+$/) {
								p = tok + 0
								if (p >= 1 && p <= 65535) printf "%04X %d\n", p, p
							}
						}
					}
				}
			' "$ROOTFS/etc/config/uhttpd" 2>/dev/null || :)"
		fi
		[ -n "$_uout" ] || _uout="$(printf '0050 80\n01BB 443\n')"
		for _h in $(printf '%s\n' "$_uout" | awk '{print $1}'); do
			case " $_hex " in *" $_h "*) ;; *) _hex="${_hex:+$_hex }$_h" ;; esac
		done
		for _d in $(printf '%s\n' "$_uout" | awk '{print $2}'); do
			case ",$_dec," in *",$_d,"*) ;; *) _dec="${_dec:+$_dec,}$_d" ;; esac
		done
	fi
	if _has_rc_glob "$ROOTFS/etc/rc.d/S*nginx*" && [ -z "$_hex" ]; then
		_hex="0050 01BB"
		_dec="80,443"
	fi
	_http_ports_hex="$_hex"
	_http_ports_label="${_dec:-disabled}"
}

_tcp_listen_any() {
	[ -n "$1" ] || return 0
	awk -v ports=" $1 " '
		$4 == "0A" {
			p = toupper($2)
			sub(/^.*:/, "", p)
			if (index(ports, " " p " ") > 0) { found = 1; exit 0 }
		}
		END { exit(found ? 0 : 1) }
	' /proc/net/tcp /proc/net/tcp6 2>/dev/null
}

healthy=0
for _sec in $(seq 1 45); do
	sleep 2
	if ! kill -0 "$RUNNER_PID" 2>/dev/null; then
		fallback_to_stock "custom_procd_exited_early"
	fi
	_expect_lan_ip="$(awk '
		/^config / { in_lan = 0 }
		/^config interface '\''lan'\''/ || /^config interface "lan"/ || /^config interface lan$/ { in_lan = 1; next }
		in_lan && /^[[:space:]]*option ipaddr / {
			gsub(/^[[:space:]]*option ipaddr[[:space:]]+/, "")
			gsub(/['\''"]/, "")
			gsub(/[[:space:]].*$/, "")
			print
			exit
		}
	' "$ROOTFS/etc/config/network" 2>/dev/null || :)"
	[ -n "$_expect_lan_ip" ] || _expect_lan_ip="192.168.0.1"
	_collect_ssh_ports
	_collect_http_ports

	has_lan=0
	if ip -4 -o addr show dev br-lan scope global 2>/dev/null | grep -qF "inet ${_expect_lan_ip}/" || \
	   ip -4 -o addr show dev br-lan scope global 2>/dev/null | grep -q 'inet [0-9]'; then
		has_lan=1
	fi
	has_ssh=0
	_tcp_listen_any "$_ssh_ports_hex" && has_ssh=1
	has_http=0
	_tcp_listen_any "$_http_ports_hex" && has_http=1

	if [ "$has_lan" = "1" ] && [ "$has_ssh" = "1" ] && [ "$has_http" = "1" ]; then
		healthy=1
		break
	fi
done

if [ "$healthy" != "1" ]; then
	fallback_to_stock "health_watchdog_timeout_90s_lan${has_lan}_ssh${has_ssh}_http${has_http}"
fi

# Ensure live USB Ethernet interfaces (peripheral Gadget or xHCI Host NIC) are enslaved to br-lan
if ! is_boot_usb_host_role && [ -n "$(cat /sys/kernel/config/usb_gadget/g1/UDC 2>/dev/null || :)" ]; then
	for _uif in usb0 usb1 usb2 usb3 ecm0 rndis0 ncm0; do
		if [ -d "/sys/class/net/$_uif" ]; then
			case "$_uif" in
				usb*)
					case "$(readlink "/sys/class/net/$_uif" 2>/dev/null || :)" in *xhci*) continue ;; esac
					;;
			esac
			ip link set dev "$_uif" master br-lan 2>/dev/null || :
			ip link set dev "$_uif" up 2>/dev/null || :
		fi
	done
fi
for _eif in /sys/class/net/eth[0-9]*; do
	[ -d "$_eif" ] || continue
	case "$(readlink "$_eif" 2>/dev/null || :)" in
		*xhci*|*usb*)
			ip link set dev "${_eif##*/}" master br-lan txqueuelen 2000 up 2>/dev/null || :
			;;
	esac
done

# Confirm A/B boot slot healthy in GPT attributes (replaces skipped S97ab-updater.init)
if [ -x /sbin/abctl ]; then
	_bslot="$(/sbin/abctl --boot_slot 2>/dev/null || :)"
	if [ "$_bslot" = "_a" ] || [ "$_bslot" = "_b" ]; then
		/sbin/abctl --set_success >/dev/null 2>&1 || :
	fi
fi

if [ -f "$STATE_DIR/promote_on_healthy" ]; then
	rm -f "$STATE_DIR/promote_on_healthy"
	echo "persistent" > "$STATE_DIR/boot_mode"
	klog "First-boot trial verified healthy -> auto-promoted boot_mode to persistent"
fi
rm -f "$STATE_DIR/rollback_on_fail" 2>/dev/null || :
if [ -f "$STATE_DIR/cleanup_old_rootfs" ]; then
	_old_rf="$(cat "$STATE_DIR/cleanup_old_rootfs" 2>/dev/null || :)"
	_cur_rf="$(readlink "$CUSTOM_BASE/current" 2>/dev/null || :)"
	case "$_old_rf" in
		"$CUSTOM_BASE/versions/"*)
			if [ "$_old_rf" != "$_cur_rf" ] && [ -d "$_old_rf" ]; then
				rm -rf "$_old_rf" 2>/dev/null || :
				if [ "$(cat "$STATE_DIR/previous_rootfs" 2>/dev/null || :)" = "$_old_rf" ]; then
					rm -f "$STATE_DIR/previous_rootfs" 2>/dev/null || :
				fi
				klog "Post-healthcheck cleanup removed deferred old rootfs $_old_rf"
			fi
			;;
	esac
	rm -f "$STATE_DIR/cleanup_old_rootfs" 2>/dev/null || :
fi
echo "0" > "$STATE_DIR/boot_fail_count"
echo "HEALTHY $(date -Iseconds 2>/dev/null || date)" > "$STATE_DIR/last_boot_status"
echo "none" > "$STATE_DIR/last_fallback_reason"
sync
klog "U60_CUSTOM_OPENWRT_BOOT_HEALTHY (br-lan ${_expect_lan_ip} + SSH :${_ssh_ports_label} + LuCI :${_http_ports_label} UP)"
exit 0