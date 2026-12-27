import os
import subprocess
import tempfile
import unittest
from pathlib import Path


class DockerfileTests(unittest.TestCase):
    def test_apt_uses_reliable_debian_transport(self) -> None:
        dockerfile = Path(__file__).resolve().parents[1] / "Dockerfile"
        contents = dockerfile.read_text(encoding="utf-8")

        self.assertIn("s|http://deb.debian.org|https://deb.debian.org|g", contents)
        self.assertIn("Acquire::ForceIPv4=true", contents)

    def test_image_uses_migration_entrypoint(self) -> None:
        dockerfile = Path(__file__).resolve().parents[1] / "Dockerfile"
        contents = dockerfile.read_text(encoding="utf-8")
        self.assertIn('ENTRYPOINT ["/app/entrypoint.sh"]', contents)

    def test_entrypoint_runs_migrations_before_api(self) -> None:
        entrypoint = Path(__file__).resolve().parents[1] / "entrypoint.sh"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            log = root / "calls"
            (root / "alembic").write_text('#!/bin/sh\necho "alembic $*" >> "$TEST_CALLS"\n')
            (root / "python").write_text('#!/bin/sh\necho "python $*" >> "$TEST_CALLS"\n')
            (root / "alembic").chmod(0o755)
            (root / "python").chmod(0o755)
            result = subprocess.run(
                ["sh", str(entrypoint)], check=False, capture_output=True, text=True,
                env={**os.environ, "PATH": f"{root}:{os.environ['PATH']}", "TEST_CALLS": str(log), "PORT": "8000"},
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(log.read_text().splitlines(), [
                "alembic upgrade head",
                "python -m uvicorn main:app --host 0.0.0.0 --port 8000",
            ])

    def test_failed_migration_prevents_api_start(self) -> None:
        entrypoint = Path(__file__).resolve().parents[1] / "entrypoint.sh"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            log = root / "calls"
            (root / "alembic").write_text('#!/bin/sh\necho "alembic $*" >> "$TEST_CALLS"\nexit 7\n')
            (root / "python").write_text('#!/bin/sh\necho "python $*" >> "$TEST_CALLS"\n')
            (root / "alembic").chmod(0o755)
            (root / "python").chmod(0o755)
            result = subprocess.run(
                ["sh", str(entrypoint)], check=False, capture_output=True, text=True,
                env={**os.environ, "PATH": f"{root}:{os.environ['PATH']}", "TEST_CALLS": str(log)},
            )
            self.assertEqual(result.returncode, 7)
            self.assertEqual(log.read_text().splitlines(), ["alembic upgrade head"])


if __name__ == "__main__":
    unittest.main()
