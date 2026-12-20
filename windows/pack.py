"""Assemble the x64 archive from an explicit list, never a local dist/ tree."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts' / 'win-package'
CACHE = ROOT / 'artifacts' / 'portable-input'
NODE = 'e3be0545990c90995d7bf3a7af5d64af1f2e0fc1bbd9b79c27f7abc1e9676e50'
LICENSE = '9ef8d3fa97d90d93543ee9e2b71394de59c09d8057625fd355d45303243527a3'


def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def pinned(name, url, sha, local=None):
    CACHE.mkdir(exist_ok=True, parents=True)
    file = CACHE / name
    for candidate in [file, local]:
        if candidate and candidate.is_file() and digest(candidate) == sha:
            return candidate
    subprocess.run([str(Path(os.environ['SystemRoot']) / 'System32' / 'curl.exe'),
                    '-q', '-fsSL', '--proto', '=https', '--proto-redir', '=https',
                    '--max-time', '300', '--retry', '2', '-o', str(file), url], check=True)
    if digest(file) != sha:
        raise ValueError('Invalid upstream file: ' + name)
    return file


def assemble():
    if os.name != 'nt' or sys.version_info < (3, 11):
        raise RuntimeError('Windows x64 and Python 3.11+ required')
    catalog = json.loads((ROOT / 'client/mortal/catalog.json').read_text('utf8'))
    entries = {
        'runtime/node.exe': pinned('node.exe', 'https://nodejs.org/dist/v24.13.1/win-x64/node.exe',
                                   NODE, Path(shutil.which('node.exe') or '.')),
        'runtime/LICENSE.txt': pinned('node-LICENSE.txt',
                                      'https://raw.githubusercontent.com/nodejs/node/v24.13.1/LICENSE', LICENSE)
    }
    for item in ['riichi.cmd', 'AGENTS.md', 'windows/launcher.cjs', 'windows/README.md',
                 '日麻自战.html', 'THIRD-PARTY-NOTICES.txt']:
        entries[item] = ROOT / item
    for folder, binaries in [('practice', ['四麻人机助手.exe']),
                             ('ranked', ['段位四人南助手.exe', '续接银之间四人南.exe', '切换策略.exe'])]:
        for name in binaries + ['decision.cjs', '使用说明.md', 'THIRD-PARTY-NOTICES.txt']:
            entries[folder + '/' + name] = OUT / folder / name
    hashes = {**catalog['notices'], **catalog['runtime']}
    hashes.update({key+'.onnx': spec['sha'] for key, spec in catalog['models'].items() if 'sha' in spec})
    # Fetch the external encoder from its author on first setup, never from a user's game folder.
    del hashes['encoder.wasm']
    for name, sha in hashes.items():
        key = 'ranked/mortal/' + name
        entries[key] = OUT / key
        if digest(entries[key]) != sha:
            raise ValueError('Asset checksum mismatch: ' + name)
    dest = OUT / 'riichi-local-win-x64.zip'
    manifest = {'version': json.loads((ROOT / 'package.json').read_text('utf8'))['version'],
                'files': {k: digest(v) for k, v in sorted(entries.items())}}
    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=3) as z:
        for name, file in sorted(entries.items()):
            if name.endswith(('.exe', '.cjs', '.cmd', '.md', '.html')) and name != 'runtime/node.exe':
                raw = file.read_bytes().lower().replace(b'\x00', b'')
                if any(s in raw for s in [b'c:\\users\\', b'c:/users/', b'ghp_', b'github_pat_', b'-----begin private key']):
                    raise ValueError('Unexpected personal or credential data: ' + name)
            z.write(file, name)
        z.writestr('ranked/strategy.txt', 'mix50\n')
        z.writestr('windows/manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    with zipfile.ZipFile(dest) as z:
        if z.testzip() or len(z.namelist()) != len(entries)+2:
            raise ValueError('Invalid archive')
    sha = digest(dest)
    (OUT / 'release.sha256').write_text(sha+'\n', encoding='ascii')
    print(dest.name, dest.stat().st_size, sha)


if __name__ == '__main__':
    assemble()
