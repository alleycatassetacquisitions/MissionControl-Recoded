from data_pet.pb import pb
from data_pet.wire import PROTOBUF


def test_health_is_protobuf_and_open(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == PROTOBUF
    health = pb.Health.FromString(resp.content)
    assert health.ok is True


def test_no_openapi_or_json_surface(client):
    resp = client.get("/openapi.json")
    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith("text/plain")
