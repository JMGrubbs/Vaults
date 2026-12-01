import unittest
from pathlib import Path


class DockerfileTests(unittest.TestCase):
    def test_apt_uses_reliable_debian_transport(self) -> None:
        dockerfile = Path(__file__).resolve().parents[1] / "Dockerfile"
        contents = dockerfile.read_text(encoding="utf-8")

        self.assertIn("s|http://deb.debian.org|https://deb.debian.org|g", contents)
        self.assertIn("Acquire::ForceIPv4=true", contents)
        self.assertIn('CMD ["/app/entrypoint.sh"]', contents)

    def test_entrypoint_runs_migrations_before_api(self) -> None:
        entrypoint = Path(__file__).resolve().parents[1] / "entrypoint.sh"
        contents = entrypoint.read_text(encoding="utf-8")

        self.assertIn("alembic upgrade head", contents)
        self.assertLess(contents.index("alembic upgrade head"), contents.index("uvicorn"))


if __name__ == "__main__":
    unittest.main()
