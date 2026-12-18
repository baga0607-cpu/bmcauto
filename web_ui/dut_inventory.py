"""Build the Task inventory evidence from Linux, Redfish and IPMI readings."""
import json
import re
from collections import Counter, defaultdict
from urllib.parse import urlsplit

import dut_sources as sources


class InventoryError(Exception):
    pass


def clean(value):
    value = str(value or '').strip()
    if value.casefold().strip('.') in {
        '', '-', 'not specified', 'to be filled by o.e.m', 'unknown', 'none', 'default string',
        'aka1234567', 'n/a', 'not available', 'not provided', 'no module installed'
    }:
        return ''
    return value


def join(*parts):
    return ' '.join(filter(None, map(clean, parts)))


def fields(text):
    return {k.strip(): clean(v) for line in text.splitlines()
            for k, sep, v in [line.partition(':')] if sep and k.strip()}


def dmi_records(text):
    groups = defaultdict(list)
    for block in re.split(r'(?m)^Handle .*$|\n\s*\n', text):
        block = block.strip()
        if not block:
            continue
        heading, _, body = block.partition('\n')
        record = fields(body)
        if record:
            groups[heading].append(record)
    return groups


def component(label):
    for key, pattern in [('BL', r'\bBL\b|BOOT\s*LOADER'), ('BMCONF', 'BMCONF'),
                         ('FPGA', 'FPGA'), ('BIOS', 'BIOS'), ('NVRAM', 'NVRAM'), ('BMC', 'BMC')]:
        if re.search(pattern, label.replace('_', ' '), re.I):
            return key


def hpm_versions(text):
    versions = {}
    for line in text.splitlines():
        cols = [x.strip() for x in line.strip(' |').split('|')]
        if len(cols) < 3 or not re.fullmatch(r'\*?\s*\d+', cols[0]):
            continue
        key = component(cols[1])
        active = re.search(r'\b\d+\.\d+\b', cols[2])
        if key and active:
            versions[key] = active.group()
        elif key and len(cols) > 3 and cols[2].isdigit() and cols[3].isdigit():
            versions[key] = cols[2] + '.' + cols[3].zfill(2)
    return versions


def board(record):
    name = join(record.get('Product Name') or record.get('Model'), record.get('Version'))
    serial = clean(record.get('Serial Number') or record.get('SerialNumber'))
    return join(name, f'(S/N:{serial})' if serial else '') if name else ''


def fru_board(records, pattern):
    for row in records:
        label = join(row.get('FRU Device Description'), row.get('Board Product'))
        if re.search(pattern, label, re.I):
            value = board({'Product Name': row.get('Board Product') or row.get('Product Name'),
                           'Serial Number': row.get('Board Serial') or row.get('Product Serial')})
            if value:
                return value
    return ''


def supplies(records):
    groups = defaultdict(list)
    for row in records:
        if 'FRU Device Description' in row and not re.search(
                'PSU|POWER SUPPLY', row['FRU Device Description'], re.I):
            continue
        name = join(row.get('Product Manufacturer') or row.get('Manufacturer'),
                    row.get('Product Name') or row.get('Model Part Number') or row.get('Model'))
        if name:
            groups[name].append(clean(row.get('Product Serial') or row.get('Serial Number') or row.get('SerialNumber')))
    result = []
    for name, numbers in groups.items():
        serials = '/'.join(filter(None, numbers))
        result.append(join(name, f'(S/N:{serials})' if serials else '', 'x' + str(len(numbers))))
    return '\n'.join(result)


def counted(names):
    return '\n'.join(f'{name} *{count}' for name, count in Counter(filter(None, map(clean, names))).items())


def memory(row):
    if ('Size' in row and not row['Size']) or row.get('CapacityMiB') == 0:
        return ''
    kind = clean(row.get('Type') or row.get('MemoryDeviceType'))
    rank = clean(row.get('Rank') or row.get('RankCount'))
    speed = re.search(r'\d+', clean(row.get('Speed') or row.get('Configured Memory Speed') or row.get('OperatingSpeedMhz')))
    generation = re.search(r'DDR(\d+)', kind)
    rate = f'PC{generation[1]}-{speed[0]}' if generation and speed else ''
    return join(row.get('Manufacturer'), kind, rank + 'R' if rank else '', rate) if kind else ''


def physical_disks(linux):
    try:
        drives = [r for r in json.loads(linux.get('disks', ''))['blockdevices'] if r['type'] == 'disk']
    except (KeyError, ValueError, TypeError):
        drives = []
    # Identify devices whose lsblk entry lacks a model or manufacturer.
    pci = {'0x144d': 'Samsung', '0x8086': 'Intel', '0x1344': 'Micron', '0x1c5c': 'SK hynix'}
    mmc = {'0x000015': 'Samsung', '0x000013': 'Micron', '0x000090': 'SK hynix', '0x000011': 'Toshiba'}
    for row in drives:
        name = re.escape(str(row.get('name', '')))
        props = dict(re.findall(r'^/sys/block/' + name + r'/device/(?:device/)?(\w+):(.+)$',
                                linux.get('device_ids', ''), re.M))
        if not clean(row.get('model')):
            row['model'] = props.get('name')
        if not clean(row.get('vendor')) or row['vendor'].upper() == 'NVME':
            row['vendor'] = pci.get(props.get('vendor')) or mmc.get(props.get('manfid'))
    # storcli/perccli physical-drive table: EID:Slt DID State DG Size Unit Intf Med PI SeSz Model Sp
    for model in re.findall(r'^\s*\d+:\d+\s+\d+\s+\S+\s+\S+\s+[\d.]+\s+\w+\s+\S+\s+\S+\s+\S+\s+\S+\s+(.+?)\s+[UDTF]\s*$',
                            linux.get('raid', ''), re.M):
        drives.append({'model': model, 'type': 'RAID physical drive'})
    if not any(disk(row) for row in drives):
        for model in re.findall(r'^(?:Device Model|Model Number):\s*(.+)$', linux.get('smart', ''), re.M):
            drives.append({'model': model, 'type': 'SMART'})
    return drives


def disk(row):
    model = clean(row.get('model') or row.get('Model'))
    if not model or re.search('virtual|logical|raid|volume', model, re.I):
        return ''
    vendor = clean(row.get('vendor') or row.get('Manufacturer'))
    if vendor.upper() in ('ATA', 'NVME', 'SCSI'):
        vendor = ''
    for pattern, brand in [('^SQ[FRSM]', 'Advantech'), ('SAMSUNG|^MZ', 'Samsung'),
                           ('^ST[0-9]', 'Seagate'), ('^WD', 'Western Digital'),
                           ('^MTFD', 'Micron'), ('^INTEL', 'Intel')]:
        if re.search(pattern, model, re.I):
            vendor = brand
            break
    return model if model.lower().startswith(vendor.lower()) else join(vendor, model)


def summary_data(linux, rf, ipmi):
    dmi = dmi_records(linux.get('dmi', ''))
    system = next(iter(rf.get('system', [])), {})
    manager = next(iter(rf.get('bmc', [])), {})
    firmware = {component(join(r.get('Name'), r.get('Id'))): clean(r.get('Version'))
                for r in rf.get('firmware', []) if clean(r.get('Version'))}
    fru = [fields(s) for s in re.split(r'(?m)(?=^FRU Device Description\s*:)', ipmi.get('fru', ''))
           if 'FRU Device Description' in s]
    versions = hpm_versions(ipmi.get('hpm', ''))
    mc = fields(ipmi.get('mc', ''))
    drives = physical_disks(linux)
    summary = []

    def add(name, *choices):
        value, source = next(((clean(v), label) for v, label in choices if clean(v)), ('N/A', '—'))
        summary.append(dict(name=name, value=value, source=source))

    def first(group):
        return next(iter(dmi.get(group, [])), {})

    def version(key, *choices):
        return ((versions.get(key), ipmi.get('hpm_source', 'IPMI') + ' · HPM'),
                *choices, (firmware.get(key), 'Redfish · FirmwareInventory'))

    ssh = 'DUT OS · DMI'
    fru_source = ipmi.get('fru_source', 'IPMI') + ' · FRU'
    add('Test Site', ('Advantech ESG DQA', 'Default'))
    add('BMC BL Version', *version('BL'))
    add('BMC Version', (mc.get('Firmware Revision'), ipmi.get('mc_source', 'IPMI') + ' · MC'),
        *version('BMC', (manager.get('FirmwareVersion'), 'Redfish · Manager')))
    add('BMCONF Version', *version('BMCONF'))
    add('FPGA Version', *version('FPGA'))
    add('BIOS Version', *version('BIOS', (first('BIOS Information').get('Version'), ssh),
                                 (system.get('BiosVersion'), 'Redfish · System')))
    add('NVRAM Version', *version('NVRAM'))
    add('Model name', (first('System Information').get('Product Name'), ssh), (system.get('Model'), 'Redfish'))
    add('Board Name/Serial Number', (board(first('Base Board Information')), ssh))
    for label, pattern in [('Management', 'MGMT|MANAGEMENT'), ('FAN', 'FAN'), ('Peripheral', r'PERI|(?:^|[^A-Z])I/?O|NMC')]:
        add(label + ' Board/Serial Number', (fru_board(fru, pattern), fru_source))
    add('Power Supply/Serial Number', (supplies(fru), fru_source),
        (supplies(dmi['System Power Supply']), ssh), (supplies(rf.get('psu', [])), 'Redfish'))
    cpu = fields(linux.get('cpu', ''))
    sockets = cpu.get('Socket(s)', '1')
    add('CPU', (counted(r.get('Version') for r in dmi['Processor Information']
                        if 'Unpopulated' not in r.get('Status', '')), ssh),
        (counted([cpu.get('Model name')] * (int(sockets) if re.fullmatch(r'\d{1,2}', sockets) else 1)), 'DUT OS · lscpu'),
        (counted(r.get('Model') for r in rf.get('cpu', [])), 'Redfish'))
    add('Memory', (counted(map(memory, dmi['Memory Device'])), ssh),
        (counted(map(memory, rf.get('memory', []))), 'Redfish'))
    add('Storage', (counted(map(disk, drives)), 'DUT OS · Storage'),
        (counted(map(disk, rf.get('storage', []))), 'Redfish'))
    for name, value, label in [('IOL', ipmi.get('iol', ''), 'Local'), ('KCS', linux.get('kcs', ''), 'DUT OS')]:
        add('ipmitool for ' + name, (value.splitlines()[0] if value.startswith('ipmitool version') else '', label))

    abnormal = []
    for line in ipmi.get('sensors', '').splitlines():
        parts = [part.strip().lower() for part in line.split('|')]
        if len(parts) > 3 and parts[3] in ('nc', 'cr', 'nr') and 'discrete' not in parts[2] and 'bios_post' not in parts[0]:
            abnormal.append(line)

    sections = []
    def section(name, **entries):
        rows = []
        for key, value in entries.items():
            for item in value if isinstance(value, list) else [value]:
                if isinstance(item, dict):
                    item = '\n'.join(f'{k}: {v}' for k, v in item.items() if clean(v))
                if item:
                    rows.append(dict(name=key, value=item))
        if rows:
            sections.append(dict(name=name, rows=rows))

    section('all_HW_info', System=dmi['System Information'], Board=dmi['Base Board Information'],
            Chassis=dmi['Chassis Information'], PSU=dmi['System Power Supply'], GPU=linux.get('gpu'),
            **{k: rf.get(k) for k in ('system', 'chassis', 'psu', 'gpu', 'ocp')})
    section('Test Condition', Tools=linux.get('tools'), **{k[:-7]: v for k, v in ipmi.items() if k.endswith('_source')})
    section('CPU_info', Processor=dmi['Processor Information'], lscpu=linux.get('cpu'), PPIN=linux.get('ppin'), Redfish=rf.get('cpu'))
    section('Memory_info', DIMM=dmi['Memory Device'], Redfish=rf.get('memory'))
    section('LAN_info', Linux=linux.get('network'), Redfish=rf.get('network'))
    section('Storage_list_and_info', Drive=drives, NVMe=linux.get('nvme'), SMART=linux.get('smart'), IDs=linux.get('device_ids'),
            RAID=linux.get('raid'), eMMC=linux.get('emmc'), Redfish=rf.get('storage'), Controller=rf.get('storage_controller'))
    section('USB_info', MassStorage=linux.get('usb'))
    section('OS_info', Linux=linux.get('os'))
    section('System_FW_info', BIOS=dmi['BIOS Information'], MC=ipmi.get('mc'), HPM=ipmi.get('hpm'),
            BMC=rf.get('bmc'), FirmwareInventory=rf.get('firmware'))
    section('PCIe_info', Slot=dmi['System Slot Information'], Linux=linux.get('pcie'), Redfish=rf.get('pcie'), I2C=linux.get('i2c'))
    for key in ['qat', 'tpm', 'upi']:
        section(key.upper() + '_info', Linux=linux.get(key))
    section('SDR_info', Abnormal=abnormal)
    section('FRU', FRU=fru)
    return summary, sections


def collect(settings):
    warnings = []
    host = settings['host']
    dut = settings['dut_os_host_ip'].strip()
    if not host and not dut:
        raise InventoryError('Save a BMC or DUT OS address in Connection first.')
    if host:
        url = urlsplit(host)
        if url.scheme not in ('http', 'https') or not url.hostname or url.username is not None:
            raise InventoryError('Check the BMC address in Connection.')
    if dut and not re.fullmatch(r'[\w.:%-]+', dut):
        raise InventoryError('Check the DUT OS host in Connection.')
    if any('\n' in settings[k] or '\r' in settings[k] for k in ('password', 'dut_os_password')):
        raise InventoryError('Connection passwords cannot contain line breaks.')
    rf, linux, ssh = {}, {}, None
    if host:
        try:
            rf = sources.redfish(settings, warnings)
        except Exception:
            warnings.append('Redfish unavailable. Check BMC Connection.')
    else:
        warnings.append('BMC not configured. Only DUT OS and in-band IPMI are available.')
    if dut and settings['dut_os_type'].lower() == 'linux':
        try:
            ssh = sources.Linux(settings)
        except Exception:
            warnings.append('SSH unavailable. Check DUT OS Connection.')
    else:
        warnings.append('Linux DUT OS not configured. SSH skipped.')
    try:
        ipmi = sources.ipmi(settings, ssh, warnings)
        if ssh:
            for key, command in sources.LINUX.items():
                linux[key] = ssh.run(command, privileged=key not in ('os', 'cpu', 'disks', 'kcs', 'tools'))
            if not linux['dmi']:
                warnings.append('DMI unavailable. Check dmidecode and sudo access on the DUT.')
    finally:
        if ssh:
            ssh.client.close()
    summary, sections = summary_data(linux, rf, ipmi)
    if not any(s['name'] != 'Test Condition' for s in sections):
        raise InventoryError('No inventory returned. Check Connection and device access. ' + ' '.join(warnings))
    result = dict(summary=summary, sections=sections, warnings=warnings)
    # Avoid retaining credentials even if device output unexpectedly echoes a secret.
    def redact(obj):
        if isinstance(obj, dict):
            return {key: redact(v) for key, v in obj.items()}
        if isinstance(obj, list):
            return [redact(v) for v in obj]
        if isinstance(obj, str):
            for key in ('dut_os_password', 'password'):
                if settings[key] and (len(settings[key]) >= 4 or settings[key] == obj):
                    obj = obj.replace(settings[key], '[redacted]')
        return obj
    return redact(result)
