"""Build the local 3-player CPU assets from fixed upstream releases."""
from pathlib import Path
import hashlib
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'mortal'))
import prepare as reader

UPSTREAM = ('https://raw.githubusercontent.com/shinkuan/Akagi/'
            '91cc2993e4e3682248d33d73d93afe055040e700/mjai_bot/mortal3p/')
WEIGHTS = '7b77cab4cd9782f48b0a8538b264840e5f5d20f9a8469914cdb52b7d0912f384'
ENCODER = '0a0b295e6954c7fe85765b69519c8bcfd31af19c224281b203f9c20672962523'
home = reader.root / 'artifacts' / 'sanma-data'


def main():
    if not __debug__ or sys.version_info[:2] != (3, 12):
        raise RuntimeError('Use CPython 3.12 without optimization')
    home.mkdir(exist_ok=True, parents=True)
    license_file = 'Mortal-LICENSE.txt'
    reader.acquire(home / license_file, reader.notices[license_file], None,
                   reader.catalog['notices'][license_file], reader.output / license_file)
    src = home / 'mortal3p.pth'
    reader.acquire(src, UPSTREAM + 'mortal.pth', 5024765, WEIGHTS)
    reader.acquire(home / 'libriichi3p.pyd',
                   UPSTREAM + 'libriichi/libriichi3p-3.12-x86_64-pc-windows-msvc.pyd',
                   1353728, ENCODER)
    # Parse only numeric storages. Do not unpickle or import upstream Python code.
    reader.allowed[src.name] = WEIGHTS
    arrays = reader.weights(src)
    assert arrays['brain.encoder.net.0.weight'].shape == (32, 775, 3)
    assert arrays['dqn.net.weight'].shape == (45, 1024)
    out = home / 'mortal3p.npz'
    np.savez(out, **dict(sorted(arrays.items())))
    print(out.name, hashlib.sha256(out.read_bytes()).hexdigest())


if __name__ == '__main__':
    main()
