"""Regenerate data_pet/pb/ from docs/data_pet.proto and MCS docs/mcs.proto.

Dev-only (needs grpcio-tools==1.75.1, which emits 6.31.1 gencode). The generated files are committed so the LXC
only needs the `protobuf` runtime.

    python scripts/gen_proto.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from grpc_tools import protoc

SERVER = Path(__file__).resolve().parent.parent
DOCS = SERVER.parent / "docs"
OUT = SERVER / "data_pet" / "pb"
MCS_DOCS = SERVER.parents[1] / "Master_Control_Server" / "docs"  # DataPet reads MCS in protobuf
HA_OUT = SERVER.parent / "HA_Component" / "custom_components" / "data_pet"  # HA gets mcs_pb2 from shared_libraries


def main() -> int:
    for docs, name in ((DOCS, "data_pet.proto"), (MCS_DOCS, "mcs.proto")):
        rc = protoc.main([
            "protoc", f"-I{docs}", f"--python_out={OUT}", f"--pyi_out={OUT}", str(docs / name),
        ])
        if rc != 0:
            return rc
        print(f"wrote {OUT / name.replace('.proto', '_pb2.py')}")
    rc = protoc.main([
        "protoc", f"-I{DOCS}", f"--python_out={HA_OUT}", f"--pyi_out={HA_OUT}", str(DOCS / "data_pet.proto"),
    ])
    if rc == 0:
        print(f"wrote {HA_OUT / 'data_pet_pb2.py'}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
