"""Bounded reads from the Task's BMC and Linux DUT. No caller-supplied commands."""
import json
import os
import re
import shlex
import subprocess
import time
from collections import defaultdict
from urllib.parse import urlsplit

import requests


FIELDS = set("""
Id Name Manufacturer ManufacturerId Model SerialNumber PartNumber SKU UUID BiosVersion
FirmwareVersion Version Description ProcessorType TotalCores TotalThreads MaxSpeedMHz
CapacityMiB CapacityBytes OperatingSpeedMhz MemoryDeviceType RankCount DeviceLocator
MediaType Protocol Revision VendorId DeviceId DeviceType LinkStatus SpeedMbps MACAddress
PowerCapacityWatts FirmwarePackageVersion PowerSupplyType PCIeType LanesInUse
""".split())


def redfish(settings, warnings):
    """Follow only same-BMC resource links. Keep a projection, never raw responses."""
    rows = defaultdict(list)
    seen = set()
    cache = {}
    deadline = time.monotonic() + 45
    origin = urlsplit(settings['host'])
    base = f'{origin.scheme}://{origin.netloc}'
    failed = False
    with requests.Session() as http:
        http.trust_env = False
        http.auth = settings['username'], settings['password']
        http.verify = settings['verify_ssl']

        def read(ref):
            nonlocal failed
            if not isinstance(ref, dict):
                return {}
            path = ref.get('@odata.id', '')
            if not path or any(k in ref for k in ('Members', 'Model', 'FirmwareVersion', 'Version', 'SerialNumber')):
                return ref
            if not isinstance(path, str):
                return {}
            if path.startswith(base + '/'):
                path = path[len(base):]
            if not path.startswith('/redfish/v1/') or '..' in path or '\\' in path:
                return {}
            if path not in cache:
                cache[path] = {}
                if len(cache) > 256 or time.monotonic() > deadline:
                    failed = True
                    return {}
                try:
                    with http.get(base + path, timeout=(3, 6), allow_redirects=False, stream=True) as r:
                        if r.status_code == 200:
                            data = json.loads(r.raw.read(2**20, decode_content=True))
                            if isinstance(data, dict):
                                cache[path] = data
                        elif r.status_code != 404:
                            failed = True
                except (OSError, ValueError, requests.RequestException):
                    failed = True
            return cache[path]

        def members(ref):
            if not isinstance(ref, list):
                item = read(ref)
                ref = item.get('Members', [item])
            return [v for v in map(read, ref[:256]) if v]

        def save(group, obj):
            link = obj.get('@odata.id')
            if link:
                if (group, link) in seen:
                    return
                seen.add((group, link))
            if (obj.get('Status') or {}).get('State') == 'Absent':
                return
            record = {k: v for k, v in obj.items() if k in FIELDS and isinstance(v, (int, float, str))}
            if record:
                rows[group].append(record)

        for collection, group in [('Systems', 'system'), ('Chassis', 'chassis'),
                                  ('Managers', 'bmc'), ('UpdateService/FirmwareInventory', 'firmware')]:
            for obj in members({'@odata.id': '/redfish/v1/' + collection}):
                save(group, obj)
                if group == 'firmware':
                    continue
                for key, category in [('Processors', 'cpu'), ('Memory', 'memory'), ('PCIeDevices', 'pcie'),
                                      ('EthernetInterfaces', 'network'), ('NetworkAdapters', 'network'),
                                      ('PowerSupplies', 'psu')]:
                    for sub in members(obj.get(key) or obj.get('Links', {}).get(key)):
                        label = str(sub.get('Name', '')) + str(sub.get('Model', ''))
                        if sub.get('ProcessorType') == 'GPU' or 'GPU' in label:
                            save('gpu', sub)
                        else:
                            save(category, sub)
                        if 'OCP' in label.upper():
                            save('ocp', sub)
                for sub in members(obj.get('Storage')) or members(obj.get('SimpleStorage')):
                    for controller in members(sub.get('StorageControllers') or sub.get('Controllers') or [sub]):
                        save('storage_controller', controller)
                    for drive in members(sub.get('Drives') or sub.get('Devices')):
                        save('storage', drive)
                for power in [read(obj.get('Power')), read(obj.get('PowerSubsystem'))]:
                    for supply in members(power.get('PowerSupplies')):
                        save('psu', supply)
    if failed or not rows:
        warnings.append('Redfish did not return all requested resources. Check BMC access.')
    return rows


# The shell sees only constant commands or quoted, validated BMC arguments.
LINUX = {
    'dmi': 'dmidecode -t 0,1,2,3,4,9,17,39',
    'os': 'cat /etc/os-release; uname -r; hostname',
    'cpu': 'lscpu',
    'disks': 'lsblk -J -d -o NAME,TYPE,TRAN,VENDOR,MODEL,SERIAL,SIZE',
    'nvme': 'nvme list; grep . /sys/class/nvme/*/model /sys/class/nvme/*/serial /sys/class/nvme/*/firmware_rev',
    'device_ids': 'for d in /sys/block/nvme*n* /sys/block/mmcblk*; do test -d "$d" || continue; '
                  'echo "$d"; grep . "$d"/device/name "$d"/device/manfid "$d"/device/device/vendor; done',
    'smart': 'smartctl --scan | while read -r disk rest; do smartctl -i "$disk"; done',
    'raid': 'storcli /call/eall/sall show || perccli /call/eall/sall show || ssacli ctrl all show config detail',
    'pcie': 'lspci -vmm -nn; lspci -vv | grep -E "^[0-9a-f]|Lnk(Cap|Sta):"',
    'network': 'ip -br link; for dev in /sys/class/net/*; do test -e "$dev/device" || continue; '
               'echo "$dev"; ethtool -i "${dev##*/}"; ethtool -m "${dev##*/}" | grep -Ei "vendor|identifier|connector"; done',
    'gpu': 'nvidia-smi --query-gpu=name,serial,vbios_version --format=csv',
    'ppin': 'grep . /sys/devices/system/cpu/cpu*/topology/ppin',
    'upi': 'pcm 1 -i=1 | grep -i UPI',
    'tpm': 'journalctl -k -b --no-pager | grep -iE " tpm[0-9_ :]"',
    'i2c': 'i2cdetect -l',
    'qat': 'lsmod | grep qat; modinfo intel_qat | grep -E "^(version|filename):"',
    'emmc': 'dmesg | grep -iE "mmc[0-9]|emmc"',
    'usb': 'lsusb -t | grep -i "Mass Storage"',
    'tools': 'dmidecode -V; lspci --version; smartctl -V | head -1',
    'kcs': 'ipmitool -V',
}


class Linux:
    def __init__(self, settings):
        import paramiko
        self.client = paramiko.SSHClient()
        self.client.load_system_host_keys()
        self.client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        self.user = settings['dut_os_username']
        self.password = settings['dut_os_password']
        self.end = time.monotonic() + 90
        try:
            self.client.connect(settings['dut_os_host_ip'].strip(), port=settings['dut_os_ssh_port'],
                                username=self.user, password=self.password, look_for_keys=False,
                                allow_agent=False, timeout=5, auth_timeout=6, banner_timeout=6)
        except Exception:
            self.client.close()
            raise

    def run(self, command, *, privileged=True, secret=None):
        if time.monotonic() >= self.end:
            return ''
        if privileged and self.user != 'root':
            command = "sudo -S -p '' sh -c " + shlex.quote(command)
            secret = self.password
        try:
            stdin, stdout, _ = self.client.exec_command('(' + command + ') 2>/dev/null', timeout=10)
            try:
                if secret is not None:
                    stdin.write(secret + '\n')
                    stdin.flush()
                stdin.channel.shutdown_write()
                channel = stdout.channel
                end = min(self.end, time.monotonic() + 12)
                buf = bytearray()
                while len(buf) < 131072 and time.monotonic() < end:
                    channel.settimeout(max(.1, end - time.monotonic()))
                    chunk = channel.recv(8192)
                    if not chunk:
                        return buf.decode('utf-8', 'replace').strip()
                    buf.extend(chunk)
                # Do not parse truncated tables or JSON as complete readings.
                return ''
            finally:
                stdout.channel.close()
        except Exception:
            return ''


def local_ipmi(args, password=None):
    env = os.environ.copy()
    if password is not None:
        env['IPMI_PASSWORD'] = password
    try:
        r = subprocess.run(['ipmitool', *args], env=env, stderr=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, timeout=12, stdin=subprocess.DEVNULL)
        return r.stdout[:65536].decode('utf-8', 'replace').strip() if not r.returncode else ''
    except (OSError, subprocess.TimeoutExpired):
        return ''


def ipmi(settings, ssh, warnings):
    host = urlsplit(settings['host']).hostname
    args = ['-I', 'lanplus', '-H', host, '-U', settings['username'], '-E']
    values = {'iol': local_ipmi(['-V'])}
    for name, command, pattern in [
        ('mc', 'mc info', r'Firmware Revision\s*:\s*\d'),
        ('hpm', 'hpm check', r'\|\s*\*?\s*\d+\s*\|[^|]+\|\s*\d+\s*[.|]'),
        ('fru', 'fru', r'(Board Product|Product Name|Board Serial)\s*:\s*\S'),
        ('sensors', 'sensor list', r'^[^|\n]+\|[^|\n]*\|[^|\n]*\|\s*(?:ok|nc|cr|nr|na|ns|0x\w+)\s*\|'),
    ]:
        def valid(value):
            return re.search(pattern, value, re.I | re.M)

        source = 'IPMI · local LAN'
        value = local_ipmi(args + command.split(), settings['password']) if host else ''
        if ssh and not valid(value):
            if host:
                source = 'IPMI · DUT LAN'
                value = ssh.run('IFS= read -r IPMI_PASSWORD; export IPMI_PASSWORD; ' +
                                shlex.join(['ipmitool', *args, *command.split()]),
                                privileged=False, secret=settings['password'])
            else:
                source = 'IPMI · DUT KCS'
                value = ssh.run('ipmitool ' + command)
        if valid(value):
            values[name] = value
            values[name + '_source'] = source
        else:
            warnings.append('IPMI unavailable for ' + command + '.')
    return values
