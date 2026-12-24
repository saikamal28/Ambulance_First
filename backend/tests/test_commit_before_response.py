"""Every request's database work must be committed before its answer is sent (scope="function"), or a client that
acts at once on the answer, possibly on another server, can read the old data. Found by the multi-server deploy test:
sign-in right after a password change failed now and then."""
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"


def test_every_get_conn_dependency_commits_before_the_response():
    bad = []
    for f in APP.rglob("*.py"):
        for n, line in enumerate(f.read_text().splitlines(), 1):
            for m in re.finditer(r"Depends\(get_conn([^)]*)\)", line):
                if 'scope="function"' not in m.group(1):
                    bad.append(f"{f.name}:{n}")
    assert not bad, f"use Depends(get_conn, scope=\"function\"): {bad}"
