"""Retained `config` must never point a Pi at a broker name it cannot resolve."""
from __future__ import annotations

import sys
from pathlib import Path

_PLAYER = Path(__file__).resolve().parents[1] / "alleycattv_player"
if str(_PLAYER) not in sys.path:
    sys.path.insert(0, str(_PLAYER))

import config  # noqa: E402


def test_unresolvable_mqtt_host_is_ignored(monkeypatch):
    monkeypatch.setattr(config, "MQTT_BROKER", "10.10.50.126")
    monkeypatch.setattr(config, "_persist_env", lambda: None)
    monkeypatch.setattr(config, "_resolvable", lambda host: False)
    result = config.apply_runtime_config(mqtt_host="core-mosquitto")
    assert result["mqtt_changed"] is False
    assert config.MQTT_BROKER == "10.10.50.126"


def test_resolvable_mqtt_host_is_applied(monkeypatch):
    monkeypatch.setattr(config, "MQTT_BROKER", "10.10.50.126")
    monkeypatch.setattr(config, "_persist_env", lambda: None)
    monkeypatch.setattr(config, "_resolvable", lambda host: True)
    result = config.apply_runtime_config(mqtt_host="10.10.50.127")
    assert result["mqtt_changed"] is True
    assert config.MQTT_BROKER == "10.10.50.127"
