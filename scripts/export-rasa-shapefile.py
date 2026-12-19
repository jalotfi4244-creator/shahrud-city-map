#!/usr/bin/env python3
"""Export the project's single-feature WGS84 AOI GeoJSON as an ESRI Shapefile ZIP.

Uses only the Python standard library. The output contains .shp, .shx, .dbf,
.prj and .cpg files and is intended for the NCC Rasa one-polygon vector upload.
"""
from __future__ import annotations

import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUT = ROOT / "data/queries/shahrud-rasa-search-envelope.geojson"
DEFAULT_OUTPUT = ROOT / "data/queries/shahrud-rasa-search-envelope-shapefile.zip"
WGS84_WKT = (
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",'
    'SPHEROID["WGS_1984",6378137,298.257223563]],'
    'PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]]'
)


def read_ring(path: Path) -> tuple[list[tuple[float, float]], dict]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    features = doc.get("features", [])
    if len(features) != 1:
        raise ValueError("Input must contain exactly one feature.")
    feature = features[0]
    geom = feature.get("geometry") or {}
    if geom.get("type") != "Polygon":
        raise ValueError("The feature geometry must be a Polygon.")
    rings = geom.get("coordinates") or []
    if len(rings) != 1:
        raise ValueError("Polygon must have one exterior ring and no holes.")
    ring = [(float(p[0]), float(p[1])) for p in rings[0]]
    if any(len(p) != 2 for p in rings[0]):
        raise ValueError("Z or additional coordinate dimensions are not allowed.")
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ValueError("Polygon ring must be closed and have at least four points.")
    if any(not (-180 <= x <= 180 and -90 <= y <= 90) for x, y in ring):
        raise ValueError("Coordinates are outside valid longitude/latitude ranges.")
    return ring, feature.get("properties") or {}


def shp_record(ring: list[tuple[float, float]]) -> bytes:
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    # Polygon: shape type 5, one part, N points.
    body = struct.pack("<i4d2i", 5, min(xs), min(ys), max(xs), max(ys), 1, len(ring))
    body += struct.pack("<i", 0)
    body += b"".join(struct.pack("<2d", x, y) for x, y in ring)
    return body


def shp_header(file_length_words: int, bounds: tuple[float, float, float, float]) -> bytes:
    xmin, ymin, xmax, ymax = bounds
    return (
        struct.pack(">i5i", 9994, 0, 0, 0, 0, 0)
        + struct.pack(">i", file_length_words)
        + struct.pack("<2i8d", 1000, 5, xmin, ymin, xmax, ymax, 0, 0, 0, 0)
    )


def write_dbf(path: Path, name: str, status: str) -> None:
    fields = [("NAME", "C", 80), ("STATUS", "C", 50)]
    today = __import__("datetime").date.today()
    header_len = 32 + 32 * len(fields) + 1
    record_len = 1 + sum(f[2] for f in fields)
    header = bytearray(32)
    header[0] = 0x03
    header[1:4] = bytes((today.year - 1900, today.month, today.day))
    struct.pack_into("<I", header, 4, 1)
    struct.pack_into("<HH", header, 8, header_len, record_len)
    descriptors = bytearray()
    for field_name, field_type, width in fields:
        desc = bytearray(32)
        desc[:len(field_name)] = field_name.encode("ascii")
        desc[11] = ord(field_type)
        desc[16] = width
        descriptors.extend(desc)
    record = b" " + name.encode("utf-8")[:80].ljust(80, b" ") + status.encode("ascii", "replace")[:50].ljust(50, b" ")
    path.write_bytes(bytes(header) + bytes(descriptors) + b"\r" + record + b"\x1a")


def main() -> int:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_INPUT
    output = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUTPUT
    ring, props = read_ring(source)
    record = shp_record(ring)
    # File lengths are measured in 16-bit words.
    shp_length = (100 + 8 + len(record)) // 2
    shx_length = (100 + 8) // 2
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    bounds = (min(xs), min(ys), max(xs), max(ys))

    output.parent.mkdir(parents=True, exist_ok=True)
    import tempfile
    with tempfile.TemporaryDirectory() as temp_dir:
        base = Path(temp_dir) / "shahrud_rasa_search_envelope"
        (base.with_suffix(".shp")).write_bytes(shp_header(shp_length, bounds) + struct.pack(">2i", 1, len(record) // 2) + record)
        (base.with_suffix(".shx")).write_bytes(shp_header(shx_length, bounds) + struct.pack(">2i", 50, len(record) // 2))
        write_dbf(base.with_suffix(".dbf"), str(props.get("name", "Shahrud AOI")), "SEARCH_ONLY")
        base.with_suffix(".prj").write_text(WGS84_WKT, encoding="ascii")
        base.with_suffix(".cpg").write_text("UTF-8", encoding="ascii")
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for suffix in (".shp", ".shx", ".dbf", ".prj", ".cpg"):
                file = base.with_suffix(suffix)
                archive.write(file, file.name)
    print(f"Wrote {output}")
    print(f"One Polygon feature; {len(ring)} ring vertices; CRS: WGS 84 / EPSG:4326")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
