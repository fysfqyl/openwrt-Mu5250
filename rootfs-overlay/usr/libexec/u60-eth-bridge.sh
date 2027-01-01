#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# u60-eth-bridge.sh: L2 transparent bridge controller for 5G Ethernet PDU Session
# (5G LAN / TSN / gPTP / VLAN / non-IP industrial Ethernet passthrough).
#
# Subcommands:
#   is-enabled      Exit 0 if apn-cfg.json selects Ethernet + bridge mode, else 1
#   enter [mtu]     Back up LAN DHCP/bridge state and bridge rmnet_eth0 into br-lan
#   sync [mtu]      Re-apply br-lan enslavement & L2/TSN flags if bridge mode is active
#   leave           Detach rmnet_eth0 and restore original LAN DHCP/RA, br-lan, IPACM, OpenClash
#   status          Print active=0|1 enabled=0|1 backup=0|1
set -u

ACTION="${1:-status}"
MTU_ARG="${2:-1500}"

STATE_DIR="${U60_STATE_DIR:-/data/openwrt-custom/state}"
RUN_DIR="${U60_RUN_DIR:-/tmp/run}"
APN_CFG="${U60_APN_CFG:-$STATE_DIR/apn-cfg.json}"
BACKUP_FILE="$STATE_DIR/eth-bridge-backup.env"
ACTIVE_FLAG="$RUN_DIR/u60-eth-bridge.active"
OC_PAUSED_FLAG="$RUN_DIR/u60-eth-bridge.oc-paused"
IPA_DISABLED_FLAG="$STATE_DIR/ipa-accel.disabled"
SYS_NET="${U60_SYS_NET:-/sys/class/net}"
PROC_BRIDGE_NF="${U60_PROC_BRIDGE_NF:-/proc/sys/net/bridge}"
INIT_DIR="${U60_INIT_DIR:-/etc/init.d}"
ETH_DEV="rmnet_eth0"
BR_DEV="br-lan"
# Forward 01:80:c2:00:00:0x link-local multicast except STP(00)/Pause(01)/LACP(02),
# enabling 802.1AS gPTP & LLDP (01:80:c2:00:00:0e) and 802.1X across the bridge.
TSN_GROUP_FWD_MASK="0xfff8"

log() {
	logger -t u60-eth-bridge "$*" 2>/dev/null || :
	printf '[u60-eth-bridge] %s\n' "$*" >&2
}

is_enabled() {
	[ -s "$APN_CFG" ] || return 1
	_pdp="$(jsonfilter -i "$APN_CFG" -e '@.pdp_type' 2>/dev/null || :)"
	_emode="$(jsonfilter -i "$APN_CFG" -e '@.eth_mode' 2>/dev/null || :)"
	case "$_pdp" in
		Ethernet|ETHERNET|ethernet|ETH|eth) ;;
		*) return 1 ;;
	esac
	case "$_emode" in
		bridge|BRIDGE|l2|L2) return 0 ;;
		*) return 1 ;;
	esac
}

set_bridge_group_fwd_mask() {
	_mask="$1"
	if [ -w "$SYS_NET/$BR_DEV/bridge/group_fwd_mask" ]; then
		printf '%s\n' "$_mask" > "$SYS_NET/$BR_DEV/bridge/group_fwd_mask" 2>/dev/null || :
	fi
	ip link set dev "$BR_DEV" type bridge group_fwd_mask "$_mask" 2>/dev/null || :
}

configure_bridge_l2() {
	_mtu="${1:-1500}"
	[ "$_mtu" -ge 1280 ] 2>/dev/null || _mtu=1500

	# Disable bridge netfilter hooks so bridged IP/ARP/industrial frames bypass L3 iptables/nftables
	for _nf in bridge-nf-call-iptables bridge-nf-call-ip6tables bridge-nf-call-arptables; do
		if [ -w "$PROC_BRIDGE_NF/$_nf" ]; then
			echo 0 > "$PROC_BRIDGE_NF/$_nf" 2>/dev/null || :
		fi
	done

	if [ -d "$SYS_NET/$BR_DEV" ]; then
		ip link set dev "$BR_DEV" type bridge vlan_filtering 0 mcast_snooping 0 2>/dev/null || :
		set_bridge_group_fwd_mask "$TSN_GROUP_FWD_MASK"
		ip link set dev "$BR_DEV" up 2>/dev/null || :
	fi

	if [ -d "$SYS_NET/$ETH_DEV" ]; then
		# Keep kernel IPv6/RA silent on rmnet_eth0 so U60 Pro does not inject host RS/NS into 5G LAN
		sysctl -qw "net.ipv6.conf.$ETH_DEV.accept_ra=0" 2>/dev/null || :
		sysctl -qw "net.ipv6.conf.$ETH_DEV.disable_ipv6=1" 2>/dev/null || :
		ip -4 route del default dev "$ETH_DEV" 2>/dev/null || :
		ip -6 route del default dev "$ETH_DEV" 2>/dev/null || :
		ip -4 addr flush dev "$ETH_DEV" 2>/dev/null || :
		ip -6 addr flush dev "$ETH_DEV" 2>/dev/null || :
		ip link set dev "$ETH_DEV" mtu "$_mtu" 2>/dev/null || :
		if [ -d "$SYS_NET/$BR_DEV" ]; then
			ip link set dev "$ETH_DEV" master "$BR_DEV" 2>/dev/null || :
		fi
		ip link set dev "$ETH_DEV" promisc on up 2>/dev/null || :
	fi
}

backup_state_once() {
	[ -f "$BACKUP_FILE" ] && return 0
	mkdir -p "$STATE_DIR" 2>/dev/null || :
	_ig="$(uci -q get dhcp.lan.ignore 2>/dev/null || :)"
	_v4="$(uci -q get dhcp.lan.dhcpv4 2>/dev/null || :)"
	_v6="$(uci -q get dhcp.lan.dhcpv6 2>/dev/null || :)"
	_ra="$(uci -q get dhcp.lan.ra 2>/dev/null || :)"
	_gfm="0"
	if [ -r "$SYS_NET/$BR_DEV/bridge/group_fwd_mask" ]; then
		_gfm="$(tr -d ' \t\r\n' < "$SYS_NET/$BR_DEV/bridge/group_fwd_mask" 2>/dev/null || echo 0)"
	fi
	[ -n "$_gfm" ] || _gfm="0"
	_nf_ip="";  [ -r "$PROC_BRIDGE_NF/bridge-nf-call-iptables" ]  && _nf_ip="$(tr -d ' \t\r\n' < "$PROC_BRIDGE_NF/bridge-nf-call-iptables" 2>/dev/null || :)"
	_nf_ip6=""; [ -r "$PROC_BRIDGE_NF/bridge-nf-call-ip6tables" ] && _nf_ip6="$(tr -d ' \t\r\n' < "$PROC_BRIDGE_NF/bridge-nf-call-ip6tables" 2>/dev/null || :)"
	_nf_arp=""; [ -r "$PROC_BRIDGE_NF/bridge-nf-call-arptables" ] && _nf_arp="$(tr -d ' \t\r\n' < "$PROC_BRIDGE_NF/bridge-nf-call-arptables" 2>/dev/null || :)"

	_tmp="${BACKUP_FILE}.tmp.$$"
	{
		printf 'ORIG_DHCP_IGNORE=%s\n' "$_ig"
		printf 'ORIG_DHCP_V4=%s\n' "$_v4"
		printf 'ORIG_DHCP_V6=%s\n' "$_v6"
		printf 'ORIG_DHCP_RA=%s\n' "$_ra"
		printf 'ORIG_GROUP_FWD_MASK=%s\n' "$_gfm"
		printf 'ORIG_BR_NF_IPTABLES=%s\n' "$_nf_ip"
		printf 'ORIG_BR_NF_IP6TABLES=%s\n' "$_nf_ip6"
		printf 'ORIG_BR_NF_ARPTABLES=%s\n' "$_nf_arp"
	} > "$_tmp" && mv -f "$_tmp" "$BACKUP_FILE"
}

do_enter() {
	mkdir -p "$STATE_DIR" "$RUN_DIR" 2>/dev/null || :
	backup_state_once

	# 1. Stop any L3 DHCP client on rmnet_eth0
	if [ -f "$RUN_DIR/udhcpc-rmnet_eth0.pid" ]; then
		kill -TERM "$(cat "$RUN_DIR/udhcpc-rmnet_eth0.pid" 2>/dev/null)" 2>/dev/null || :
		rm -f "$RUN_DIR/udhcpc-rmnet_eth0.pid"
	fi

	# 2. Disable local LAN DHCPv4 / DHCPv6 / RA so U60 Pro never conflicts with upstream 5G LAN / N6 DHCP
	#    (br-lan keeps its static management IP e.g. 192.168.0.1/24 for local SSH/LuCI recovery)
	_dhcp_chg=0
	if [ "$(uci -q get dhcp.lan.ignore 2>/dev/null || :)" != "1" ]; then
		uci -q set dhcp.lan.ignore='1' && _dhcp_chg=1
	fi
	if [ "$(uci -q get dhcp.lan.dhcpv4 2>/dev/null || :)" != "disabled" ]; then
		uci -q set dhcp.lan.dhcpv4='disabled' && _dhcp_chg=1
	fi
	if [ "$(uci -q get dhcp.lan.dhcpv6 2>/dev/null || :)" != "disabled" ]; then
		uci -q set dhcp.lan.dhcpv6='disabled' && _dhcp_chg=1
	fi
	if [ "$(uci -q get dhcp.lan.ra 2>/dev/null || :)" != "disabled" ]; then
		uci -q set dhcp.lan.ra='disabled' && _dhcp_chg=1
	fi
	if [ "$_dhcp_chg" = "1" ]; then
		uci -q commit dhcp 2>/dev/null || :
		[ -x "$INIT_DIR/dnsmasq" ] && "$INIT_DIR/dnsmasq" restart >/dev/null 2>&1 || :
		[ -x "$INIT_DIR/odhcpd" ] && "$INIT_DIR/odhcpd" restart >/dev/null 2>&1 || :
	fi

	# 3. Stop IPA hardware router offload (IPACM_cfg.xml treats rmnet_eth0 as WAN/ROUTER)
	if [ -x "$INIT_DIR/u60-ipacm" ]; then
		"$INIT_DIR/u60-ipacm" stop >/dev/null 2>&1 || :
	fi
	[ -x /usr/sbin/u60-ipa-ctl ] && /usr/sbin/u60-ipa-ctl cleanup >/dev/null 2>&1 || :

	# 4. Pause L3 TPROXY / OpenClash without mutating user's persistent enable switch
	[ -x /usr/libexec/mihomo-tproxy.sh ] && /usr/libexec/mihomo-tproxy.sh clean >/dev/null 2>&1 || :
	if [ -x "$INIT_DIR/openclash" ] && [ "$(uci -q get openclash.config.enable 2>/dev/null || echo 0)" = "1" ]; then
		if pidof clash clash_meta mihomo >/dev/null 2>&1; then
			: > "$OC_PAUSED_FLAG" 2>/dev/null || :
			"$INIT_DIR/openclash" stop >/dev/null 2>&1 || :
		fi
	fi

	# 5. Configure br-lan for transparent L2/TSN passthrough and enslave rmnet_eth0
	configure_bridge_l2 "$MTU_ARG"

	printf 'ACTIVE=1\nMTU=%s\n' "$MTU_ARG" > "$ACTIVE_FLAG" 2>/dev/null || :
	log "L2 transparent bridge UP ($ETH_DEV <-> $BR_DEV, promisc=on, group_fwd_mask=$TSN_GROUP_FWD_MASK, local LAN DHCP/RA paused)"
}

do_sync() {
	if [ -f "$ACTIVE_FLAG" ] || is_enabled; then
		_mtu="$MTU_ARG"
		if [ -f "$ACTIVE_FLAG" ]; then
			_saved_mtu="$(awk -F= '/^MTU=/{print $2; exit}' "$ACTIVE_FLAG" 2>/dev/null || :)"
			[ "${_saved_mtu:-0}" -ge 1280 ] 2>/dev/null && _mtu="$_saved_mtu"
		fi
		configure_bridge_l2 "$_mtu"
	fi
}

do_leave() {
	_had_state=0
	[ -f "$BACKUP_FILE" ] && _had_state=1
	[ -f "$ACTIVE_FLAG" ] && _had_state=1
	if [ -d "$SYS_NET/$ETH_DEV" ] && [ -L "$SYS_NET/$ETH_DEV/master" ]; then
		_had_state=1
	fi

	# 1. Always detach rmnet_eth0 from bridge and clear promisc
	if [ -d "$SYS_NET/$ETH_DEV" ]; then
		ip link set dev "$ETH_DEV" nomaster 2>/dev/null || :
		ip link set dev "$ETH_DEV" promisc off 2>/dev/null || :
	fi

	# 2. Restore br-lan group_fwd_mask & dhcp.lan UCI from backup
	if [ -f "$BACKUP_FILE" ]; then
		ORIG_DHCP_IGNORE=""
		ORIG_DHCP_V4="server"
		ORIG_DHCP_V6="server"
		ORIG_DHCP_RA="server"
		ORIG_GROUP_FWD_MASK="0"
		ORIG_BR_NF_IPTABLES=""
		ORIG_BR_NF_IP6TABLES=""
		ORIG_BR_NF_ARPTABLES=""
		# shellcheck disable=SC1090
		. "$BACKUP_FILE"

		if [ -d "$SYS_NET/$BR_DEV" ]; then
			set_bridge_group_fwd_mask "${ORIG_GROUP_FWD_MASK:-0}"
		fi
		[ -n "${ORIG_BR_NF_IPTABLES:-}" ]  && [ -w "$PROC_BRIDGE_NF/bridge-nf-call-iptables" ]  && printf '%s\n' "$ORIG_BR_NF_IPTABLES"  > "$PROC_BRIDGE_NF/bridge-nf-call-iptables" 2>/dev/null || :
		[ -n "${ORIG_BR_NF_IP6TABLES:-}" ] && [ -w "$PROC_BRIDGE_NF/bridge-nf-call-ip6tables" ] && printf '%s\n' "$ORIG_BR_NF_IP6TABLES" > "$PROC_BRIDGE_NF/bridge-nf-call-ip6tables" 2>/dev/null || :
		[ -n "${ORIG_BR_NF_ARPTABLES:-}" ] && [ -w "$PROC_BRIDGE_NF/bridge-nf-call-arptables" ] && printf '%s\n' "$ORIG_BR_NF_ARPTABLES" > "$PROC_BRIDGE_NF/bridge-nf-call-arptables" 2>/dev/null || :

		if [ -n "${ORIG_DHCP_IGNORE:-}" ]; then
			uci -q set "dhcp.lan.ignore=$ORIG_DHCP_IGNORE" 2>/dev/null || :
		else
			uci -q delete dhcp.lan.ignore 2>/dev/null || :
		fi
		if [ -n "${ORIG_DHCP_V4:-}" ]; then
			uci -q set "dhcp.lan.dhcpv4=$ORIG_DHCP_V4" 2>/dev/null || :
		else
			uci -q delete dhcp.lan.dhcpv4 2>/dev/null || :
		fi
		if [ -n "${ORIG_DHCP_V6:-}" ]; then
			uci -q set "dhcp.lan.dhcpv6=$ORIG_DHCP_V6" 2>/dev/null || :
		else
			uci -q delete dhcp.lan.dhcpv6 2>/dev/null || :
		fi
		if [ -n "${ORIG_DHCP_RA:-}" ]; then
			uci -q set "dhcp.lan.ra=$ORIG_DHCP_RA" 2>/dev/null || :
		else
			uci -q delete dhcp.lan.ra 2>/dev/null || :
		fi
		uci -q commit dhcp 2>/dev/null || :
		rm -f "$BACKUP_FILE"

		[ -x "$INIT_DIR/dnsmasq" ] && "$INIT_DIR/dnsmasq" restart >/dev/null 2>&1 || :
		[ -x "$INIT_DIR/odhcpd" ] && "$INIT_DIR/odhcpd" restart >/dev/null 2>&1 || :
	elif [ "$_had_state" = "1" ]; then
		if [ -d "$SYS_NET/$BR_DEV" ]; then
			set_bridge_group_fwd_mask "0"
		fi
	fi

	rm -f "$ACTIVE_FLAG"

	# 3. Restore IPACM hardware offload if user has not disabled it
	if [ "$_had_state" = "1" ] && [ ! -f "$IPA_DISABLED_FLAG" ] && [ -x "$INIT_DIR/u60-ipacm" ]; then
		"$INIT_DIR/u60-ipacm" start >/dev/null 2>&1 || :
	fi

	# 4. Restore OpenClash if it was paused solely for L2 bridge mode
	if [ -f "$OC_PAUSED_FLAG" ]; then
		rm -f "$OC_PAUSED_FLAG"
		if [ -x "$INIT_DIR/openclash" ] && [ "$(uci -q get openclash.config.enable 2>/dev/null || echo 0)" = "1" ]; then
			"$INIT_DIR/openclash" restart >/dev/null 2>&1 &
		fi
	fi

	if [ "$_had_state" = "1" ]; then
		log "L2 transparent bridge OFF; restored original LAN DHCP/RA, br-lan, and IPACM state"
	fi
}

case "$ACTION" in
	is-enabled) is_enabled ;;
	enter)      do_enter ;;
	sync)       do_sync ;;
	leave)      do_leave ;;
	status)
		_act=0; [ -f "$ACTIVE_FLAG" ] && _act=1
		_en=0;  is_enabled && _en=1
		_bk=0;  [ -f "$BACKUP_FILE" ] && _bk=1
		printf 'active=%d enabled=%d backup=%d\n' "$_act" "$_en" "$_bk"
		;;
	*)
		printf 'Usage: %s {is-enabled|enter [mtu]|sync [mtu]|leave|status}\n' "$0" >&2
		exit 2
		;;
esac
