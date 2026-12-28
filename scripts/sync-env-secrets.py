#!/usr/bin/env python3
"""
KitchKraft — non-destructive .env key sync (run via CI or the VPS).

Reads KEY=VALUE lines from stdin and updates ONLY those keys in the target .env
file. Every other line is preserved verbatim, and a timestamped backup of the
file is written first.

Usage:
  printf 'SMTP_HOST=...\nSMTP_USER=...\n' | python3 scripts/sync-env-secrets.py /var/www/kitchkraft/.env
"""
import os
import shutil
import sys
import time

ALLOWED = {
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_SECURE',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM',
    'SMTP_ALLOW_NO_AUTH',
    'GEMINI_API_KEY',
    'GEMINI_MODEL',
    'GEMINI_TIMEOUT_MS',
}


def main() -> int:
    if len(sys.argv) < 2:
        print('usage: sync-env-secrets.py <env-file>', file=sys.stderr)
        return 2
    env_file = sys.argv[1]
    if not os.path.isfile(env_file):
        print(f'No .env file at {env_file}; skipping env sync.')
        return 0

    updates = {}
    raw_stdin = sys.stdin.read().lstrip('\ufeff')
    for line in raw_stdin.splitlines():
        line = line.lstrip('\ufeff')
        if '=' not in line:
            continue
        key, value = line.split('=', 1)
        key = key.strip()
        if key.startswith('export '):
            key = key[len('export '):].strip()
        if key in ALLOWED and value:
            updates[key] = value.rstrip('\r\n')

    if not updates:
        print('No allowed env keys provided; nothing to sync.')
        return 0

    shutil.copy2(env_file, env_file + '.bak-' + time.strftime('%Y%m%d%H%M%S', time.gmtime()))

    lines = open(env_file, 'r', encoding='utf-8').read().splitlines()
    seen = set()
    out = []
    for line in lines:
        stripped = line.strip()
        matched = None
        for key in updates:
            if stripped.startswith(key + '=') or stripped.startswith('export ' + key + '='):
                matched = key
                break
        if matched:
            out.append(f'{matched}="{updates[matched].replace(chr(34), chr(92) + chr(34))}"')
            seen.add(matched)
        else:
            out.append(line)

    for key, value in updates.items():
        if key not in seen:
            out.append(f'{key}="{value.replace(chr(34), chr(92) + chr(34))}"')

    with open(env_file, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(out) + '\n')

    print('Synced env keys:', ', '.join(sorted(updates)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())