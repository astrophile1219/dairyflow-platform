"""Stream one MySQL schema into an encrypted archive. No plaintext dump on disk."""
import argparse
import datetime as dt
import os
from pathlib import Path
import re
import subprocess
import tempfile


def backup(config, schema, output, recipient, days):
    if not re.fullmatch(r"[A-Za-z0-9_]+", schema) or days < 2:
        raise ValueError("Check schema name and retention (minimum two days)")
    if not config.is_file() or not recipient.is_file():
        raise ValueError("Missing MySQL options or public encryption key")
    output.mkdir(mode=0o700, exist_ok=True, parents=True)
    now = dt.datetime.now(dt.timezone.utc)
    target = output / f"{schema}-{now:%Y%m%dT%H%M%S%fZ}.sql.gpg"
    dump = [
        "mysqldump", f"--defaults-file={config.resolve()}", "--single-transaction",
        "--quick", "--hex-blob", "--no-tablespaces", "--set-gtid-purged=OFF",
        "--skip-add-drop-table", "--skip-add-locks", "--default-character-set=utf8mb4",
        "--column-statistics=0", schema,
    ]
    encrypt = [
        "gpg", "--batch", "--no-tty", "--recipient-file", str(recipient.resolve()),
        "--output", "-", "--encrypt",
    ]
    # Only rename a completed archive when both executables have succeeded.
    with tempfile.TemporaryDirectory(dir=output) as work:
        temp = Path(work) / "archive.part"
        with temp.open("xb") as archive, subprocess.Popen(dump, stdout=subprocess.PIPE) as source:
            try:
                subprocess.run(encrypt, stdin=source.stdout, stdout=archive, check=True)
            finally:
                source.stdout.close()
            if source.wait() != 0 or archive.tell() == 0:
                raise RuntimeError("Backup failed. Retained previous archives.")
            archive.flush()
            os.fsync(archive.fileno())
        temp.replace(target)
    # Match only files owned by this backup job. Keep at least two good archives.
    pattern = re.compile(rf"{schema}-[0-9]{{8}}T[0-9]{{12}}Z[.]sql[.]gpg")
    cutoff = (now - dt.timedelta(days=days)).timestamp()
    archives = sorted(p for p in output.iterdir() if pattern.fullmatch(p.name))
    for old in archives[:-2]:
        if not old.is_symlink() and old.is_file() and old.stat().st_mtime < cutoff:
            old.unlink()
    print("Encrypted backup complete", target.name)


if __name__ == "__main__":
    os.umask(0o077)
    cli = argparse.ArgumentParser()
    cli.add_argument("--config", type=Path, default=Path("/etc/dairyflow/backup.cnf"))
    cli.add_argument("--schema", default="dairyflow")
    cli.add_argument("--output", type=Path, default=Path("/var/backups/dairyflow"))
    cli.add_argument("--recipient", type=Path, default=Path("/etc/dairyflow/recipient.asc"))
    cli.add_argument("--days", type=int, default=30)
    backup(**vars(cli.parse_args()))
