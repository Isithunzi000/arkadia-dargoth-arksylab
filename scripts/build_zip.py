#!/usr/bin/env python3
"""Deterministic flat-source ZIP package for Dargoth client plugin import."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import zipfile

ROOT_DOCS = ['LICENSE', 'README.md', 'THIRD-PARTY-NOTICES.md', 'index.ts', 'plugin.json', 'tsconfig.json']


def collect_paths(root: Path) -> list[str]:
    paths = set(ROOT_DOCS)
    for p in (root / 'src').rglob('*.ts'):
        if p.is_file():
            paths.add(p.relative_to(root).as_posix())
    for p in (root / 'vendor').rglob('*.js'):
        if p.is_file():
            paths.add(p.relative_to(root).as_posix())
    ordered = sorted(paths)
    for rel in ordered:
        full = root / rel
        if not full.is_file():
            raise FileNotFoundError(f'missing required release file: {rel}')
    return ordered


def build_zip(root: Path, out: Path, staging_dir: Path | None = None) -> dict:
    manifest = json.loads((root / 'plugin.json').read_text(encoding='utf-8'))
    rels = ['index.ts', 'plugin.json'] if staging_dir is not None else collect_paths(root)
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(out.parent), prefix='.zip-build-', suffix='.tmp')
    os.close(fd)
    try:
        with zipfile.ZipFile(tmp, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for rel in rels:
                data = ((staging_dir or root) / rel).read_bytes()
                zi = zipfile.ZipInfo(filename=rel, date_time=(1980, 1, 1, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_DEFLATED
                zi.create_system = 3
                zi.external_attr = 0o100644 << 16
                zf.writestr(zi, data)
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    raw = out.read_bytes()
    return {
        'file': out.name,
        'version': manifest['version'],
        'entries': len(rels),
        'bytes': len(raw),
        'sha256': hashlib.sha256(raw).hexdigest(),
    }


def main(argv=None) -> int:
    root_default = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description='Build deterministic plugin source ZIP')
    parser.add_argument('--root', default=str(root_default))
    parser.add_argument('--out', default=None)
    parser.add_argument('--staging-dir', default=None)
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    staging = Path(args.staging_dir).resolve() if args.staging_dir else None
    if args.out:
        out = Path(args.out).resolve()
    else:
        version = json.loads((root / 'plugin.json').read_text(encoding='utf-8'))['version']
        out = root / 'dist' / f'arksylab-dargoth-{version}.zip'
    if args.out is None and staging is not None:
        sv = json.loads((staging / 'plugin.json').read_text(encoding='utf-8'))['version']
        out = root / 'dist' / f"arksylab_{sv.replace('.', '_')}.zip"
    result = build_zip(root, out, staging)
    print(json.dumps(result))
    return 0


if __name__ == '__main__':
    sys.exit(main())
