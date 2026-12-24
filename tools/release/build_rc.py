"""Build the pinned local candidate from reviewed paths, independent of Git EOL settings."""
import argparse
from hashlib import sha256
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[2]
VERSION = 'v0.67-rc.1'
MANIFEST = Path(__file__).with_name(VERSION + '.sha256')


def payload():
    index = MANIFEST.read_bytes().replace(b'\r\n', b'\n')
    files = {}
    for line in index.decode('utf8').splitlines():
        expected, name = line.split('  ', 1)
        path = (ROOT / name).resolve()
        if not path.is_relative_to(ROOT) or path.relative_to(ROOT).as_posix() != name or name in files:
            raise ValueError(f'Invalid package path {name}')
        if set(path.relative_to(ROOT).parts) & {'.git', 'workspace', 'testcase_database', 'backups', '.venv'}:
            raise ValueError(f'Private or generated directory in {name}')
        data = path.read_bytes()
        lf = data.replace(b'\r\n', b'\n')
        for content in (lf, lf.replace(b'\n', b'\r\n')):
            if sha256(content).hexdigest() == expected:
                files[name] = content
                break
        else:
            raise ValueError(f'Unexpected source change: {name}')
    files['SHA256SUMS.txt'] = index
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New ZIP file outside the source tree')
    dest = parser.parse_args().output.resolve()
    if dest.is_relative_to(ROOT) or dest.suffix.lower() != '.zip':
        parser.error('Select a .zip path outside the source tree')
    files = payload()
    with zipfile.ZipFile(dest, 'x') as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo('BMCAgent/' + name, (2026, 12, 24, 0, 0, 0))
            info.create_system = 0
            archive.writestr(info, files[name], compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(dest) as archive:
        for name, data in files.items():
            if archive.read('BMCAgent/' + name) != data:
                raise ValueError(f'Archive mismatch: {name}')
    print(sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == '__main__':
    main()
