#!/usr/bin/env python3
"""Regression tests for 5G Ethernet PDU L2 transparent bridge (5G LAN / TSN) lifecycle."""
import json
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BRIDGE_SH = ROOT / "rootfs-overlay/usr/libexec/u60-eth-bridge.sh"
DAEMON_SH = ROOT / "rootfs-overlay/usr/libexec/u60-5g-daemon.sh"
INIT_5G = ROOT / "rootfs-overlay/etc/init.d/u60-5g"
INIT_IPACM = ROOT / "rootfs-overlay/etc/init.d/u60-ipacm"
HOTPLUG_USB = ROOT / "rootfs-overlay/etc/hotplug.d/net/20-u60-usb-lan"
U60_CTL = ROOT / "rootfs-overlay/usr/bin/u60-ctl"
LOCKS_JS = ROOT / "rootfs-overlay/www/luci-static/resources/view/u60/locks.js"


def write_exe(path: Path, content: str) -> None:
    path.write_text(content, encoding="utf-8", newline="\n")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


class EthBridgeLifecycleTests(unittest.TestCase):
    def setUp(self) -> None:
        self.td = tempfile.TemporaryDirectory()
        self.base = Path(self.td.name)
        self.bin_dir = self.base / "bin"
        self.state_dir = self.base / "state"
        self.run_dir = self.base / "run"
        self.sys_net = self.base / "sys_net"
        self.proc_br = self.base / "proc_br"
        self.init_dir = self.base / "init.d"
        self.uci_db = self.base / "uci.json"
        self.cmd_log = self.base / "cmd.log"

        for d in (
            self.bin_dir,
            self.state_dir,
            self.run_dir,
            self.sys_net / "br-lan/bridge",
            self.sys_net / "rmnet_eth0",
            self.proc_br,
            self.init_dir,
        ):
            d.mkdir(parents=True, exist_ok=True)

        (self.sys_net / "br-lan/bridge/group_fwd_mask").write_text("0\n", encoding="utf-8")
        for nf in ("bridge-nf-call-iptables", "bridge-nf-call-ip6tables", "bridge-nf-call-arptables"):
            (self.proc_br / nf).write_text("1\n", encoding="utf-8")

        self.uci_db.write_text(
            json.dumps(
                {
                    "dhcp.lan.dhcpv4": "server",
                    "dhcp.lan.dhcpv6": "server",
                    "dhcp.lan.ra": "server",
                    "openclash.config.enable": "1",
                }
            ),
            encoding="utf-8",
        )

        # Mock jsonfilter
        write_exe(
            self.bin_dir / "jsonfilter",
            """#!/usr/bin/env python3
import json, sys
args = sys.argv[1:]
fpath, expr = None, None
i = 0
while i < len(args):
    if args[i] == '-i' and i + 1 < len(args):
        fpath = args[i + 1]; i += 2
    elif args[i] == '-e' and i + 1 < len(args):
        expr = args[i + 1]; i += 2
    else:
        i += 1
data = json.loads(open(fpath, encoding='utf-8').read())
key = expr.replace('@.', '')
val = data.get(key)
if val is not None:
    print(val)
else:
    sys.exit(1)
""",
        )

        # Mock uci
        write_exe(
            self.bin_dir / "uci",
            f"""#!/usr/bin/env python3
import json, sys
db_path = {str(self.uci_db)!r}
log_path = {str(self.cmd_log)!r}
args = [a for a in sys.argv[1:] if a != '-q']
with open(log_path, 'a', encoding='utf-8') as lf:
    lf.write('uci ' + ' '.join(args) + '\\n')
db = json.loads(open(db_path, encoding='utf-8').read())
if not args:
    sys.exit(1)
cmd = args[0]
if cmd == 'get':
    k = args[1]
    if k in db:
        print(db[k])
    else:
        sys.exit(1)
elif cmd == 'set':
    k, v = args[1].split('=', 1)
    db[k] = v
    open(db_path, 'w', encoding='utf-8').write(json.dumps(db))
elif cmd == 'delete':
    db.pop(args[1], None)
    open(db_path, 'w', encoding='utf-8').write(json.dumps(db))
elif cmd == 'commit':
    pass
""",
        )

        # Mock ip, sysctl, logger, pidof
        for tool in ("ip", "sysctl", "logger"):
            write_exe(
                self.bin_dir / tool,
                f"""#!/bin/sh
printf '%s %s\\n' "{tool}" "$*" >> "{self.cmd_log}"
exit 0
""",
            )
        write_exe(
            self.bin_dir / "pidof",
            f"""#!/bin/sh
[ -f "{self.base}/oc.running" ] && echo 9999 && exit 0
exit 1
""",
        )

        # Mock init scripts
        for svc in ("dnsmasq", "odhcpd", "u60-ipacm", "openclash"):
            write_exe(
                self.init_dir / svc,
                f"""#!/bin/sh
printf 'init:{svc} %s\\n' "$*" >> "{self.cmd_log}"
if [ "{svc}" = "openclash" ] && [ "$1" = "stop" ]; then
    rm -f "{self.base}/oc.running"
fi
exit 0
""",
            )

        self.env = os.environ.copy()
        self.env["PATH"] = f"{self.bin_dir}:{self.env['PATH']}"
        self.env["U60_STATE_DIR"] = str(self.state_dir)
        self.env["U60_RUN_DIR"] = str(self.run_dir)
        self.env["U60_SYS_NET"] = str(self.sys_net)
        self.env["U60_PROC_BRIDGE_NF"] = str(self.proc_br)
        self.env["U60_INIT_DIR"] = str(self.init_dir)

    def tearDown(self) -> None:
        self.td.cleanup()

    def run_bridge(self, *args: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            ["sh", str(BRIDGE_SH), *args],
            env=self.env,
            text=True,
            capture_output=True,
        )

    def test_is_enabled_matrix(self) -> None:
        apn = self.state_dir / "apn-cfg.json"
        self.assertNotEqual(self.run_bridge("is-enabled").returncode, 0)

        apn.write_text(json.dumps({"pdp_type": "Ethernet", "eth_mode": "router"}), encoding="utf-8")
        self.assertNotEqual(self.run_bridge("is-enabled").returncode, 0)

        apn.write_text(json.dumps({"pdp_type": "IPV4V6", "eth_mode": "bridge"}), encoding="utf-8")
        self.assertNotEqual(self.run_bridge("is-enabled").returncode, 0)

        apn.write_text(json.dumps({"pdp_type": "Ethernet", "eth_mode": "bridge"}), encoding="utf-8")
        self.assertEqual(self.run_bridge("is-enabled").returncode, 0)

    def test_enter_sync_and_exact_restore_on_leave(self) -> None:
        (self.state_dir / "apn-cfg.json").write_text(
            json.dumps({"pdp_type": "Ethernet", "eth_mode": "bridge"}), encoding="utf-8"
        )
        (self.base / "oc.running").write_text("1", encoding="utf-8")

        # Enter L2 bridge mode
        res = self.run_bridge("enter", "1500")
        self.assertEqual(res.returncode, 0, res.stderr)

        db = json.loads(self.uci_db.read_text(encoding="utf-8"))
        self.assertEqual(db.get("dhcp.lan.ignore"), "1")
        self.assertEqual(db.get("dhcp.lan.dhcpv4"), "disabled")
        self.assertEqual(db.get("dhcp.lan.dhcpv6"), "disabled")
        self.assertEqual(db.get("dhcp.lan.ra"), "disabled")
        self.assertEqual((self.sys_net / "br-lan/bridge/group_fwd_mask").read_text().strip(), "0xfff8")
        for nf in ("bridge-nf-call-iptables", "bridge-nf-call-ip6tables", "bridge-nf-call-arptables"):
            self.assertEqual((self.proc_br / nf).read_text().strip(), "0")
        self.assertTrue((self.state_dir / "eth-bridge-backup.env").is_file())
        self.assertTrue((self.run_dir / "u60-eth-bridge.active").is_file())
        self.assertTrue((self.run_dir / "u60-eth-bridge.oc-paused").is_file())

        log_text = self.cmd_log.read_text(encoding="utf-8")
        self.assertIn("ip link set dev rmnet_eth0 master br-lan", log_text)
        self.assertIn("ip link set dev rmnet_eth0 promisc on up", log_text)
        self.assertIn("init:u60-ipacm stop", log_text)
        self.assertIn("init:openclash stop", log_text)

        # Idempotent second enter must NOT overwrite the original backup with 'disabled' values
        self.assertEqual(self.run_bridge("enter", "1500").returncode, 0)
        backup_text = (self.state_dir / "eth-bridge-backup.env").read_text(encoding="utf-8")
        self.assertIn("ORIG_DHCP_V4=server", backup_text)
        self.assertIn("ORIG_DHCP_IGNORE=\n", backup_text)

        # Sync preserves enslavement and group_fwd_mask
        (self.sys_net / "br-lan/bridge/group_fwd_mask").write_text("0\n", encoding="utf-8")
        self.assertEqual(self.run_bridge("sync").returncode, 0)
        self.assertEqual((self.sys_net / "br-lan/bridge/group_fwd_mask").read_text().strip(), "0xfff8")

        # Leave restores everything cleanly
        self.cmd_log.write_text("", encoding="utf-8")
        res = self.run_bridge("leave")
        self.assertEqual(res.returncode, 0, res.stderr)

        db_after = json.loads(self.uci_db.read_text(encoding="utf-8"))
        self.assertNotIn("dhcp.lan.ignore", db_after)
        self.assertEqual(db_after.get("dhcp.lan.dhcpv4"), "server")
        self.assertEqual(db_after.get("dhcp.lan.dhcpv6"), "server")
        self.assertEqual(db_after.get("dhcp.lan.ra"), "server")
        self.assertEqual((self.sys_net / "br-lan/bridge/group_fwd_mask").read_text().strip(), "0")
        for nf in ("bridge-nf-call-iptables", "bridge-nf-call-ip6tables", "bridge-nf-call-arptables"):
            self.assertEqual((self.proc_br / nf).read_text().strip(), "1")
        self.assertFalse((self.state_dir / "eth-bridge-backup.env").exists())
        self.assertFalse((self.run_dir / "u60-eth-bridge.active").exists())
        self.assertFalse((self.run_dir / "u60-eth-bridge.oc-paused").exists())

        leave_log = self.cmd_log.read_text(encoding="utf-8")
        self.assertIn("ip link set dev rmnet_eth0 nomaster", leave_log)
        self.assertIn("ip link set dev rmnet_eth0 promisc off", leave_log)
        self.assertIn("init:dnsmasq restart", leave_log)
        self.assertIn("init:odhcpd restart", leave_log)
        self.assertIn("init:u60-ipacm start", leave_log)
        self.assertIn("init:openclash restart", leave_log)

    def test_leave_respects_user_ipa_disabled_flag(self) -> None:
        (self.state_dir / "ipa-accel.disabled").write_text("1\n", encoding="utf-8")
        self.assertEqual(self.run_bridge("enter", "1500").returncode, 0)
        self.cmd_log.write_text("", encoding="utf-8")
        self.assertEqual(self.run_bridge("leave").returncode, 0)
        self.assertNotIn("init:u60-ipacm start", self.cmd_log.read_text(encoding="utf-8"))

    def test_integration_hooks_and_shell_syntax(self) -> None:
        for sh_file in (BRIDGE_SH, DAEMON_SH, INIT_5G, INIT_IPACM, HOTPLUG_USB):
            cp = subprocess.run(["sh", "-n", str(sh_file)], text=True, capture_output=True)
            self.assertEqual(cp.returncode, 0, f"{sh_file}: {cp.stderr}")

        self.assertIn("u60-eth-bridge.sh is-enabled", INIT_IPACM.read_text(encoding="utf-8"))
        self.assertIn("u60-eth-bridge.sh sync", HOTPLUG_USB.read_text(encoding="utf-8"))
        self.assertIn("u60-eth-bridge.sh leave", U60_CTL.read_text(encoding="utf-8"))
        self.assertIn("u60-apn-eth-mode", LOCKS_JS.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
