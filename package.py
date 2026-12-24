"""Build a versioned Edge archive and a digest for the update checker."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

root = Path(__file__).resolve().parent
source = root / "extension"
version = json.loads((source / "manifest.json").read_text())["version"]
assert re.fullmatch(r"\d+\.\d+\.\d+", version)
output = root / "downloads"
output.mkdir(exist_ok=True)
archive = output / f"Multiplatform-Game-Library-{version}-Edge.zip"
with zipfile.ZipFile(archive, "w") as package:
    for path in sorted(source.iterdir()):
        if path.name == "_metadata":
            continue
        if path.is_symlink() or not re.fullmatch(r"[a-z0-9_-]+\.(js|html|css|json|png)", path.name):
            raise ValueError(path)
        info = zipfile.ZipInfo("extension/" + path.name)
        info.external_attr = 0o100644 << 16
        package.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)

data = {"version": version, "sha256": hashlib.sha256(archive.read_bytes()).hexdigest()}
(output / "latest.json").write_text(json.dumps(data, indent=2) + "\n")
print(archive, data)
