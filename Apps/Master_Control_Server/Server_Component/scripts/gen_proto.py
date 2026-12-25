"""Regenerate mcs_pb2.py(i) from docs/mcs.proto into mcs_pb/ and shared_libraries/.

Dev-only: pip install grpcio-tools==1.75.1 (emits 6.31.1 gencode, which loads
on both the LXC and Home Assistant's pinned protobuf 6.32.0).

    python scripts/gen_proto.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from grpc_tools import protoc

SERVER = Path(__file__).resolve().parent.parent
DOCS = SERVER.parent / "docs"
OUT = SERVER / "mcs_pb"
# HA integrations import the same generated module from shared_libraries.
HA_OUT = SERVER.parents[2] / "Libraries" / "Shared_HA_Helpers" / "HA_Component" / "custom_components" / "shared_libraries"


def main() -> int:
    for out in (OUT, HA_OUT):
        rc = protoc.main([
            "protoc", f"-I{DOCS}", f"--python_out={out}", f"--pyi_out={out}", str(DOCS / "mcs.proto"),
        ])
        if rc != 0:
            return rc
        print(f"wrote {out / 'mcs_pb2.py'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
