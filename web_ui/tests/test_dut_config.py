import json
import unittest
from unittest.mock import patch, MagicMock

import test_single_case_repository as fixtures
import dut_inventory as inventory
import dut_sources as sources
import task_environment
from models import Task, DutCapture

DMI = """Handle 0x0001, DMI type 1, 27 bytes
System Information
    Product Name: SYS-1

Base Board Information
    Product Name: Main
    Version: A1
    Serial Number: AKA1234567

BIOS Information
    Version: from DMI

Memory Device
    Size: 32 GB
    Manufacturer: Samsung
    Type: DDR5
    Speed: 4800 MT/s
    Rank: 2

Memory Device
    Size: No Module Installed
    Type: DDR5
"""
FRU = """FRU Device Description : NMC2_FRU
 Device not present
FRU Device Description : NMC1_FRU
 Board Product : NMC-0108
 Board Serial : A123
FRU Device Description : PSU1
 Product Manufacturer : PSUCo
 Product Name : 1000W
 Product Serial : 123
FRU Device Description : PSU2
 Product Manufacturer : PSUCo
 Product Name : 1000W
 Product Serial : 456
"""
HPM = """| 0| BL | 0.46 00000000 | 9.00 -------- |
| 1| BMC | 1.32 00000000 | 1.32 00000000 |
| 2| BMCONF | 1 | 4 |
| 3| BIOS | 2.55 | 2.99 |
| 4| FPGA | ---.-- | 7.44 |
"""


class InventoryTest(unittest.TestCase):
    @patch('dut_sources.subprocess.run')
    @patch('paramiko.SSHClient')
    def test_transport_uses_task_port_and_never_password_arguments(self, client, run):
        settings = task_environment.normalize({'dut_os_host_ip': 'os.invalid', 'dut_os_ssh_port': 2222,
                                               'dut_os_username': 'ops', 'dut_os_password': 'mock-os-secret'})
        ssh = sources.Linux(settings)
        self.assertEqual(client.return_value.connect.call_args.args[0], 'os.invalid')
        self.assertEqual(client.return_value.connect.call_args.kwargs['port'], 2222)
        stdin, stdout = MagicMock(), MagicMock()
        client.return_value.exec_command.return_value = stdin, stdout, None
        stdout.channel.recv.side_effect = [DMI.encode(), b'']
        self.assertEqual(ssh.run(sources.LINUX['dmi']), DMI.strip())
        stdin.write.assert_called_once_with('mock-os-secret\n')
        self.assertNotIn('mock-os-secret', client.return_value.exec_command.call_args.args[0])
        self.assertTrue(stdout.channel.close.called)
        sources.local_ipmi(['-E', 'fru'], 'mock-lan-secret')
        self.assertNotIn('mock-lan-secret', run.call_args.args[0])
        self.assertEqual(run.call_args.kwargs['env']['IPMI_PASSWORD'], 'mock-lan-secret')

    def test_disk_brand_and_physical_raid(self):
        drives = inventory.physical_disks({
            'disks': json.dumps({'blockdevices': [{'name': 'mmcblk0', 'type': 'disk'},
                                                   {'name': 'nvme0n1', 'type': 'disk', 'model': 'SSD'},
                                                   {'name': 'sda', 'type': 'disk', 'model': 'Virtual disk'}]}),
            'device_ids': '/sys/block/mmcblk0/device/name:ABC\n/sys/block/mmcblk0/device/manfid:0x000015\n'
                          '/sys/block/nvme0n1/device/device/vendor:0x8086',
            'raid': '252:0 8 Onln 0 447.1 GB SATA SSD N 512B SQF-ABC U'})
        self.assertEqual(list(map(inventory.disk, drives)), ['Samsung ABC', 'Intel SSD', '', 'Advantech SQF-ABC'])

    def test_fields_and_precedence(self):
        summary, details = inventory.summary_data(
            {'dmi': DMI, 'kcs': 'missing tool', 'disks': json.dumps({'blockdevices': [
                {'type': 'disk', 'model': 'SQF-C8'}, {'type': 'disk', 'model': 'RAID logical volume'}]})},
            {'cpu': [{'Model': 'CPU-X'}, {'Model': 'CPU-X'}], 'system': [{'Model': 'fallback'}]},
            {'fru': FRU, 'hpm': HPM, 'mc': 'Firmware Revision : 4.33',
             'sensors': 'Temp | 90 | degrees C | cr | 0\nBIOS_POST | 2 | x | cr | 0\nOther | 3 | discrete | nr | 0'})
        self.assertEqual([x['value'] for x in summary], [
            'Advantech ESG DQA', '0.46', '4.33', '1.04', 'N/A', '2.55', 'N/A', 'SYS-1', 'Main A1',
            'N/A', 'N/A', 'NMC-0108 (S/N:A123)', 'PSUCo 1000W (S/N:123/456) x2', 'CPU-X *2',
            'Samsung DDR5 2R PC5-4800 *1', 'Advantech SQF-C8 *1', 'N/A', 'N/A'])
        self.assertEqual(next(s for s in details if s['name'] == 'SDR_info')['rows'],
                         [{'name': 'Abnormal', 'value': 'Temp | 90 | degrees C | cr | 0'}])

    @patch('dut_sources.requests.Session')
    def test_redfish_links_and_projection(self, session):
        http = session.return_value.__enter__.return_value
        data = {
            '/redfish/v1/Systems': {'Members': [{'@odata.id': '/redfish/v1/Systems/1'},
                                                {'@odata.id': 'https://other.invalid/redfish/v1/Systems/2'}]},
            '/redfish/v1/Systems/1': {'Model': 'A', 'Password': 'hidden', 'BiosVersion': 'B',
                                      'Memory': {'@odata.id': '/redfish/v1/Systems/1/Memory'}},
            '/redfish/v1/Systems/1/Memory': {'Members': [{'DeviceLocator': 'DIMM0', 'MemoryDeviceType': 'DDR5'}]},
        }
        def get(url, **kwargs):
            self.assertTrue(url.startswith('https://host.invalid:8443/'))
            self.assertFalse(kwargs['allow_redirects'])
            result = MagicMock()
            r = result.__enter__.return_value
            r.status_code = 200
            r.raw.read.return_value = json.dumps(data.get(url.split(':8443')[1], {})).encode()
            return result
        http.get.side_effect = get
        rf = sources.redfish(task_environment.normalize({'host': 'host.invalid:8443', 'verify_ssl': True}), [])
        self.assertEqual(rf['system'], [{'Model': 'A', 'BiosVersion': 'B'}])
        self.assertTrue(http.verify)
        self.assertEqual(rf['memory'][0]['DeviceLocator'], 'DIMM0')

    @patch('dut_sources.local_ipmi', return_value='error')
    def test_fallback_uses_stdin_and_kcs_only_without_bmc(self, local):
        ssh = MagicMock()
        ssh.run.side_effect = ['Firmware Revision : 4.33', HPM, FRU, 'Temp | 45 | degrees C | ok | 0'] * 2
        settings = task_environment.normalize({'host': 'bmc.invalid', 'password': 'secret-example'})
        self.assertEqual(sources.ipmi(settings, ssh, [])['mc_source'], 'IPMI · DUT LAN')
        for call in ssh.run.call_args_list:
            self.assertNotIn('secret-example', call.args[0])
            self.assertIn('lanplus', call.args[0])
            self.assertEqual(call.kwargs['secret'], 'secret-example')
        ssh.reset_mock()
        self.assertEqual(sources.ipmi(task_environment.normalize(None), ssh, [])['mc_source'], 'IPMI · DUT KCS')
        self.assertEqual(ssh.run.call_args_list[0].args[0], 'ipmitool mc info')


class CaptureTest(unittest.TestCase):
    setUp = fixtures.SingleCaseRepositoryTest.setUp
    url = '/api/tasks/task1/dut-config'

    def capture(self, latest=None):
        return self.client.post(self.url, json={'latest': latest})

    @patch('dut_sources.local_ipmi', return_value='')
    @patch('dut_sources.Linux')
    @patch('dut_sources.redfish')
    def test_dut_only_and_deleted_task(self, rf, linux, local):
        with self.Session() as s:
            s.get(Task, 'task1').environment_config = json.dumps({'dut_os_host_ip': 'linux.invalid'})
            s.commit()
        linux.return_value.run.side_effect = lambda cmd, **kw: DMI if cmd == sources.LINUX['dmi'] else ''
        r = self.capture()
        self.assertEqual(r.status_code, 200, r.json)
        self.assertEqual(r.json['capture']['summary'][7]['value'], 'SYS-1')
        self.assertNotIn('BMC', r.json['capture']['targets'])
        rf.assert_not_called()
        linux.return_value.client.close.assert_called_once()
        with self.Session() as s:
            s.get(Task, 'task1').task_metadata = json.dumps({'task_status': 'Deleted'})
            s.commit()
        self.assertEqual(self.client.get(self.url).status_code, 409)
        self.assertEqual(self.capture(r.json['latest']).status_code, 409)
        linux.assert_called_once()

    @patch('dut_sources.Linux')
    @patch('dut_sources.local_ipmi', return_value='')
    @patch('dut_sources.redfish')
    def test_history_saved_connection_partial_and_failure(self, rf, local, linux):
        settings = {'lan_ports': [{'ip': 'bmc.invalid:8443'}, {'ip': 'other.invalid'}], 'username': 'operator',
                    'password': 'example-secret', 'dut_os_host_ip': 'os.invalid', 'dut_os_ssh_port': 2200,
                    'dut_os_username': 'ops', 'dut_os_password': 'example-pass'}
        self.assertEqual(self.client.put('/api/tasks/task1/settings', json=settings).status_code, 200)
        linux.side_effect = RuntimeError('example-pass')
        rf.return_value = {'system': [{'Model': 'A', 'SerialNumber': 'example-secret'}]}
        self.assertIsNone(self.client.get(self.url).json['capture'])
        self.assertEqual(self.client.post(self.url, json={'host': 'bad'}).status_code, 400)
        self.assertFalse(rf.called)
        first = self.capture()
        self.assertEqual(first.status_code, 200, first.json)
        self.assertEqual(rf.call_args.args[0]['host'], 'https://bmc.invalid:8443')
        self.assertEqual(linux.call_args.args[0]['dut_os_ssh_port'], 2200)
        self.assertNotIn('example-', first.text)
        self.assertTrue(first.json['capture']['warnings'])
        self.assertEqual(first.json['capture']['summary'][7]['value'], 'A')
        key = first.json['latest']
        self.assertEqual(self.capture().status_code, 409)
        rf.return_value = {'system': [{'Model': 'B'}]}
        second = self.capture(key).json
        self.assertEqual(second['capture']['summary'][7]['value'], 'B')
        self.assertEqual(len(second['history']), 2)
        self.assertEqual(self.client.get(self.url + '?capture=' + str(key)).json['capture'], first.json['capture'])
        self.assertEqual(self.client.get(self.url.replace('task1', 'task2') + '?capture=' + str(key)).status_code, 404)
        rf.return_value = {}
        self.assertEqual(self.capture(second['latest']).status_code, 422)
        self.assertEqual(self.client.get(self.url).json, second)

    @patch('dut_inventory.collect')
    def test_race_and_plan_lock(self, collect):
        def changed(_):
            with self.Session() as s:
                s.get(Task, 'task1').environment_config = None
                s.commit()
            return {}
        collect.side_effect = changed
        self.assertEqual(self.capture().status_code, 409)
        with self.Session() as s:
            self.assertEqual(s.query(DutCapture).count(), 0)
            s.get(Task, 'task2').execution_active = True
            s.commit()
        self.assertTrue(self.client.get(self.url).json['active'])
        self.assertEqual(self.capture().status_code, 409)
        collect.assert_called_once()
