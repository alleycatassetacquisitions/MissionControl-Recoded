"""Registration stations (LDNs): desk sessions, scans, and band and PDN writes.

A desk session ties one operator's desk to one station. The station knows nothing
about sessions: its topics carry its node id, and this module decides which desk
sees which station. So a station is swapped, and a desk only sees its own bands,
without the station taking part.

  mc/ldn/registration/{id}/scan         BandScan, the band and PDN there now
  mc/ldn/registration/{id}/result       RegistrationResult, how a write went
  mc/ldn/cmd/device/{id}/registration   RegistrationApply, write this player or clear the band

Payloads are plain protobuf (no fabric prefix), as defined by
docs/rdn_registration.proto. Presence (mc/ldn/status/{id}) is Data Node Nexus's:
its fabric tracker says which stations exist and which are online.
"""
from __future__ import annotations

import logging
import re
import secrets
from collections.abc import Callable
from typing import Any

from aiohttp import ClientError

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store

from custom_components.shared_libraries.active_event import (
    GAME_MASTER_ACTIVE_CHANGED,
    active_band_tag,
)
from custom_components.shared_libraries.fabric import (
    PRESENCE_ONLINE,
    PRESENCE_UNKNOWN,
    async_listen_presence,
    get_presence_tracker,
)
from custom_components.shared_libraries.http import async_request, get_mcs_token
from custom_components.shared_libraries.mc_codec import (
    WIRE_MAGIC,
    decode_message,
    encode_message,
)
from custom_components.shared_libraries.mqtt import (
    async_ensure_mqtt,
    async_publish,
    async_subscribe,
)

from .const import (
    DOMAIN,
    KEY_MCS,
    MQTT_KIND_LDN,
    PDN_PLAYER_MAX_BYTES,
    SESSION_STORE,
    SESSION_STORE_VERSION,
    SIGNAL_STATIONS_CHANGED,
    STATIONS_KEY,
    WRITE_TIMEOUT_S,
)
from .coordinator import MCS_TIMEOUT

_LOGGER = logging.getLogger(__name__)

# Node ids are 2 to 99, written as two digits.
_NODE_ID = re.compile(r"0[2-9]|[1-9][0-9]")
_PLAYER_CODE = re.compile(r"[0-9]{4}")

# Write states beside the station's own outcomes.
WRITE_PENDING = "pending"
WRITE_NO_ANSWER = "no_answer"
WRITE_DONE = "done"
# Registration started this write itself and it never reached the station.
WRITE_NOT_SENT = "not_sent"
# The band is written before the PDN, so it holds the code in all of these.
_BAND_WRITTEN = frozenset({WRITE_DONE, "pdn_removed", "pdn_write_failed"})

# PdnState in BandScan
PDN_ABSENT = "absent"
PDN_NO_PLAYER = "no_player"
PDN_HAS_PLAYER = "has_player"


class StationError(ValueError):
    """The operator asked for something that cannot be done now."""


def get_station_manager(hass: HomeAssistant) -> StationManager | None:
    """Return the running manager, if Registration is loaded."""
    return hass.data.get(DOMAIN, {}).get(STATIONS_KEY)


def _decode(payload: Any, message: str) -> dict[str, Any] | None:
    """Decode plain protobuf; None when it is not that message."""
    if not isinstance(payload, bytes):
        return None
    try:
        body = decode_message(WIRE_MAGIC + payload, message, fill_defaults=True)
    except ValueError:
        return None
    # Plain protobuf has no signature. Every real message names its scan.
    return body if body["scan_id"] else None


async def _async_fetch_player(hass: HomeAssistant, player_code: str) -> bytes:
    """The player for a PDN, exactly as the server encodes it."""
    response = await async_request(
        hass,
        KEY_MCS,
        "GET",
        f"/device/players/by-pin/{player_code}",
        token=get_mcs_token(hass),
        headers={"Accept": "application/protobuf"},
        timeout=MCS_TIMEOUT,
    )
    if response is None:
        raise StationError("Nothing written: Master Control Server did not answer")
    try:
        if response.status != 200:
            try:
                detail = (await response.json())["detail"]
            except Exception:  # noqa: BLE001 - any body can come with an error
                detail = None
            if not isinstance(detail, str):
                detail = f"the server answered HTTP {response.status}"
            raise StationError(f"Nothing written: {detail}")
        body = await response.read()
    except (ClientError, TimeoutError) as err:
        raise StationError("Nothing written: the player did not load") from err
    finally:
        response.release()
    if not body:
        raise StationError("Nothing written: the server sent an empty player")
    if len(body) > PDN_PLAYER_MAX_BYTES:
        raise StationError("Nothing written: this player is too big for a PDN")
    return body


class StationManager:
    """Desk sessions, and the last known state of every station."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(
            hass, SESSION_STORE_VERSION, SESSION_STORE
        )
        # session id -> {"label", "station"}; station is a node id or None
        self._sessions: dict[str, dict[str, Any]] = {}
        # Everything below is keyed by node id and rebuilt from MQTT.
        self._scans: dict[str, dict[str, Any]] = {}
        # The last write, see _async_send
        self._writes: dict[str, dict[str, Any]] = {}
        self._timers: dict[str, Callable[[], None]] = {}
        # The (scan_id, pdn_mac) last tried without an operator, so it is tried once.
        self._auto_tried: dict[str, tuple[int, str]] = {}
        self._ready = False
        self._unsubs: list[Callable[[], None]] = []

    # --- Lifecycle ----------------------------------------------------------

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self._sessions = data.get("sessions") or {}

    async def _async_save(self) -> None:
        await self._store.async_save({"sessions": self._sessions})

    async def async_start(self) -> None:
        """Follow every station. The rest of Registration works without MQTT."""
        try:
            await async_ensure_mqtt(self.hass)
            for segments, handler in (
                (("registration", "+", "scan"), self._handle_scan),
                (("registration", "+", "result"), self._handle_result),
            ):
                self._unsubs.append(
                    await async_subscribe(
                        self.hass,
                        MQTT_KIND_LDN,
                        *segments,
                        callback=handler,
                        qos=1,
                        encoding=None,
                    )
                )
        except HomeAssistantError as err:
            _LOGGER.warning("Registration stations are unavailable: %s", err)
            return

        @callback
        def _event_changed(_event: Event) -> None:
            # A band already on a station can belong to the new event.
            for node in list(self._scans):
                self._auto_write(node)
            self._notify()

        self._unsubs.append(
            self.hass.bus.async_listen(GAME_MASTER_ACTIVE_CHANGED, _event_changed)
        )
        self._unsubs.append(
            async_listen_presence(self.hass, MQTT_KIND_LDN, self._presence_changed)
        )
        self._ready = True
        self._notify()

    @callback
    def async_stop(self) -> None:
        self._ready = False
        while self._unsubs:
            self._unsubs.pop()()
        for cancel in self._timers.values():
            cancel()
        self._timers.clear()
        self._notify()

    @callback
    def _notify(self) -> None:
        """Tell every desk. Desks follow the signal, not this manager, so a
        reload moves them to the next one."""
        async_dispatcher_send(self.hass, SIGNAL_STATIONS_CHANGED)

    def _stations(self) -> dict[str, str]:
        """Node id -> presence, for every LDN Data Node Nexus knows."""
        tracker = get_presence_tracker(self.hass, MQTT_KIND_LDN)
        if tracker is None:
            return {}
        return {
            node: device.presence
            for node, device in tracker.devices.items()
            if _NODE_ID.fullmatch(node)
        }

    def _presence_of(self, node: str) -> str:
        tracker = get_presence_tracker(self.hass, MQTT_KIND_LDN)
        device = tracker.devices.get(node) if tracker is not None else None
        return device.presence if device is not None else PRESENCE_UNKNOWN

    # --- From the stations --------------------------------------------------

    @staticmethod
    def _node_of(msg: Any, index: int) -> str | None:
        parts = msg.topic.split("/")
        node = parts[index] if len(parts) > index else ""
        return node if _NODE_ID.fullmatch(node) else None

    @callback
    def _presence_changed(self, node: str, presence: str | None) -> None:
        if not _NODE_ID.fullmatch(node):
            return
        if presence is None:
            # Data Node Nexus removed it from the fabric.
            self.hass.async_create_task(
                self._async_forget(node), "registration forget station"
            )
            return
        self._auto_write(node)
        self._notify()

    async def _async_forget(self, node: str) -> None:
        """Drop a removed station, its session's hold on it and its last scan."""
        self._scans.pop(node, None)
        self._writes.pop(node, None)
        self._auto_tried.pop(node, None)
        self._cancel_timer(node)
        holder = self._holder(node)
        if holder is not None:
            self._sessions[holder]["station"] = None
            await self._async_save()
        self._notify()
        try:
            await async_publish(
                self.hass,
                MQTT_KIND_LDN,
                "registration",
                node,
                "scan",
                payload=b"",
                qos=1,
                retain=True,
            )
        except HomeAssistantError as err:
            _LOGGER.warning("LDN %s scan topic not cleared: %s", node, err)

    @callback
    def _handle_scan(self, msg: Any) -> None:
        node = self._node_of(msg, 3)
        if node is None:
            return
        if not msg.payload:
            self._scans.pop(node, None)
            self._notify()
            return
        scan = _decode(msg.payload, "BandScan")
        if scan is None:
            _LOGGER.warning("LDN %s sent an unreadable band scan", node)
            return
        self._scans[node] = scan
        write = self._writes.get(node)
        # A result stays up while things are taken away, until the next band or PDN.
        if (
            write is not None
            and write["state"] != WRITE_PENDING
            and (
                (scan["band_id"] and scan["scan_id"] != write["scan_id"])
                or (scan["pdn_mac"] and scan["pdn_mac"] != write["pdn_mac"])
            )
        ):
            del self._writes[node]
        self._auto_write(node)
        self._notify()

    @callback
    def _handle_result(self, msg: Any) -> None:
        node = self._node_of(msg, 3)
        if node is None:
            return
        result = _decode(msg.payload, "RegistrationResult")
        if result is None:
            _LOGGER.warning("LDN %s sent an unreadable write result", node)
            return
        write = self._writes.get(node)
        # Late answers still count, but only to the write they are for.
        if (
            write is None
            or write["state"] not in (WRITE_PENDING, WRITE_NO_ANSWER)
            # Not sent yet: the answer is to an earlier write of the same code.
            or not write["sent"]
            or result["scan_id"] != write["scan_id"]
            or result["player_code"] != write["player_code"]
        ):
            return
        self._cancel_timer(node)
        write["state"] = result["outcome"]
        scan = self._scans.get(node)
        if (
            result["outcome"] in _BAND_WRITTEN
            and scan is not None
            and scan["scan_id"] == result["scan_id"]
            and scan["band_id"]
        ):
            # The station does not announce a band again just for writing it.
            scan["band_code"] = write["player_code"]
            scan["band_event_tag"] = write["event_tag"]
        self._notify()

    def _cancel_timer(self, node: str) -> None:
        cancel = self._timers.pop(node, None)
        if cancel is not None:
            cancel()

    # --- Desk sessions ------------------------------------------------------

    def _holder(self, node: str) -> str | None:
        """The session that has this station."""
        for session_id, session in self._sessions.items():
            if session["station"] == node:
                return session_id
        return None

    def _session(self, session_id: str) -> dict[str, Any]:
        session = self._sessions.get(session_id)
        if session is None:
            raise StationError("This session has ended")
        return session

    async def async_start_session(self, label: str = "") -> str:
        session_id = secrets.token_hex(4)
        while session_id in self._sessions:
            session_id = secrets.token_hex(4)
        label = label.strip()
        if not label:
            used = {session["label"] for session in self._sessions.values()}
            number = 1
            while f"Desk {number}" in used:
                number += 1
            label = f"Desk {number}"
        self._sessions[session_id] = {"label": label, "station": None}
        await self._async_save()
        self._notify()
        return session_id

    async def async_end_session(self, session_id: str) -> None:
        self._session(session_id)
        del self._sessions[session_id]
        await self._async_save()
        self._notify()

    async def async_assign(
        self, session_id: str, station: str | None, *, take: bool = False
    ) -> None:
        """Give a session a station, or none. ``take`` moves one already in use."""
        session = self._session(session_id)
        if station is not None:
            if station not in self._stations():
                raise StationError(f"LDN {station} is not known")
            holder = self._holder(station)
            if holder not in (None, session_id):
                other = self._sessions[holder]
                if not take:
                    raise StationError(
                        f"LDN {station} is in use by {other['label']}"
                    )
                other["station"] = None
        session["station"] = station
        await self._async_save()
        self._notify()

    # --- Writing ------------------------------------------------------------

    def _station_of(self, session_id: str) -> str:
        node = self._session(session_id)["station"]
        if node is None:
            raise StationError("Pick a station first")
        return node

    def check_new_player(
        self, session_id: str, scan_id: int, *, write_band: bool
    ) -> None:
        """Raise unless a new player could go on this PDN, and band, right now.

        Asked before the player is created, so a missing PDN does not leave a
        player nobody holds.
        """
        node = self._station_of(session_id)
        scan = self._current_scan(node, scan_id)
        if write_band and not scan["band_id"]:
            raise StationError("There is no band on the reader")
        # The station writes any band that is there.
        if not write_band and scan["band_id"]:
            raise StationError("Lift the band off the reader first")
        if scan["pdn_state"] == PDN_HAS_PLAYER:
            raise StationError("PDN already registered")
        if scan["pdn_state"] != PDN_NO_PLAYER:
            raise StationError("There is no PDN ready")
        if not active_band_tag(self.hass):
            raise StationError("There is no active event")
        write = self._writes.get(node)
        if write is not None and write["state"] == WRITE_PENDING:
            raise StationError("Still writing the last code")

    def _writable(self, node: str, scan_id: int, player_code: str) -> dict[str, Any]:
        """The station's scan, if this write can go ahead now."""
        if not _PLAYER_CODE.fullmatch(player_code):
            raise StationError("A player code is four digits")
        scan = self._current_scan(node, scan_id)
        if scan["pdn_state"] == PDN_HAS_PLAYER and scan["pdn_code"] != player_code:
            raise StationError("PDN already registered")
        return scan

    def _clearable(self, node: str, scan_id: int) -> dict[str, Any]:
        """The station's scan, if its band can be cleared now."""
        scan = self._current_scan(node, scan_id)
        if not scan["band_id"]:
            raise StationError("There is no band on the reader")
        # A PDN next to a registered band is there to be given its player.
        if scan["pdn_state"] != PDN_ABSENT:
            raise StationError("Unplug the PDN first")
        if not scan["band_code"]:
            raise StationError("This band is already blank")
        return scan

    def _current_scan(self, node: str, scan_id: int) -> dict[str, Any]:
        """The station's scan, if it is the one meant and can be written to."""
        if not self._ready:
            raise StationError("Stations are unavailable")
        if self._presence_of(node) != PRESENCE_ONLINE:
            raise StationError(f"LDN {node} is not online")
        scan = self._scans.get(node)
        # Without a band, a PDN with no player can still be written.
        if scan is None or not (
            scan["band_id"] or scan["pdn_state"] == PDN_NO_PLAYER
        ):
            raise StationError("There is no band on the reader")
        # The operator must be writing to the band they were looking at.
        if scan["scan_id"] != scan_id:
            raise StationError("The band on the reader changed. Try again")
        if scan["band_unreadable"]:
            raise StationError("This band cannot be read. Lift it and place it again")
        return scan

    async def async_write(
        self, session_id: str, scan_id: int, player_code: str
    ) -> None:
        """Ask the session's station to write a player code.

        It goes on the band, if there is one. A PDN without a player gets the whole
        player too, from the server.
        """
        node = self._station_of(session_id)
        await self._async_send(node, scan_id, player_code, session_id)

    async def async_clear(self, session_id: str, scan_id: int) -> None:
        """Ask the session's station to take the player code off the band."""
        node = self._station_of(session_id)
        await self._async_send(node, scan_id, "", session_id, clear=True)

    @callback
    def _auto_write(self, node: str) -> None:
        """Give a PDN its player from a band registered in this event.

        Nobody has to ask, and the station needs no desk session. Each band and PDN
        placed together is tried once; plugging the PDN in again tries again.
        """
        scan = self._scans.get(node)
        if scan is None:
            return
        if scan["pdn_state"] != PDN_NO_PLAYER:
            self._auto_tried.pop(node, None)
            return
        key = (scan["scan_id"], scan["pdn_mac"])
        write = self._writes.get(node)
        if (
            not self._ready
            or self._presence_of(node) != PRESENCE_ONLINE
            or self._auto_tried.get(node) == key
            or (write is not None and write["state"] == WRITE_PENDING)
            or not scan["band_id"]
            or scan["band_unreadable"]
            or not _PLAYER_CODE.fullmatch(scan["band_code"])
            or not scan["band_event_tag"]
            or scan["band_event_tag"] != active_band_tag(self.hass)
        ):
            return
        self._auto_tried[node] = key
        self.hass.async_create_task(
            self._async_auto_write(node, key, scan["band_code"]),
            "registration give PDN its player",
        )

    async def _async_auto_write(
        self, node: str, key: tuple[int, str], player_code: str
    ) -> None:
        try:
            await self._async_send(node, key[0], player_code, None)
        except (StationError, HomeAssistantError) as err:
            # Something newer is on the station, or an operator is writing.
            scan = self._scans.get(node)
            if (
                scan is None
                or (scan["scan_id"], scan["pdn_mac"]) != key
                or node in self._writes
            ):
                return
            _LOGGER.warning(
                "LDN %s: player %s not given to the PDN: %s", node, player_code, err
            )
            self._writes[node] = {
                **self._new_write(None, scan, player_code),
                "state": WRITE_NOT_SENT,
                "error": str(err),
            }
            self._notify()

    def _new_write(
        self,
        session_id: str | None,
        scan: dict[str, Any],
        player_code: str,
        *,
        clear: bool = False,
    ) -> dict[str, Any]:
        """A write as it is kept. No session_id: Registration started it itself.

        Clearing is a write of no code and no event.
        """
        return {
            "session_id": session_id,
            "auto": session_id is None,
            "scan_id": scan["scan_id"],
            "pdn_mac": scan["pdn_mac"],
            "player_code": player_code,
            "write_band": bool(scan["band_id"]),
            "write_pdn": scan["pdn_state"] == PDN_NO_PLAYER,
            "clear": clear,
            "event_tag": "" if clear else active_band_tag(self.hass),
            "state": WRITE_PENDING,
            # Published to the station; only then can an answer be for this write.
            "sent": False,
            "error": "",
        }

    async def _async_send(
        self,
        node: str,
        scan_id: int,
        player_code: str,
        session_id: str | None,
        *,
        clear: bool = False,
    ) -> None:
        """Send one write to a station, with the player when a PDN is to get it."""
        if clear:
            scan = self._clearable(node, scan_id)
        else:
            scan = self._writable(node, scan_id, player_code)
        last = self._writes.get(node)
        if last is not None and last["state"] == WRITE_PENDING:
            raise StationError("Still writing the last code")
        write = self._new_write(session_id, scan, player_code, clear=clear)
        # Pending from here, so a second write waits while the player is fetched.
        self._writes[node] = write
        self._notify()
        try:
            apply = {
                "scan_id": scan_id,
                "player_code": player_code,
                "write_pdn": write["write_pdn"],
                "clear_band": clear,
            }
            if write["write_pdn"]:
                apply["player"] = (
                    await _async_fetch_player(self.hass, player_code)
                ).hex()
                # The band, the PDN or the desk can have changed meanwhile.
                now = self._writable(node, scan_id, player_code)
                if self._writes.get(node) is not write or (
                    session_id is not None
                    and self._session(session_id)["station"] != node
                ):
                    raise StationError("The station changed. Try again")
                if any(now[k] != scan[k] for k in ("pdn_state", "pdn_mac")):
                    raise StationError("The PDN changed. Try again")
            payload = encode_message("RegistrationApply", apply, wire="protobuf")
            # Before publishing: the answer can arrive while the publish is awaited.
            self._cancel_timer(node)
            self._timers[node] = async_call_later(
                self.hass, WRITE_TIMEOUT_S, self._timeout(node, write)
            )
            write["sent"] = True
            await async_publish(
                self.hass,
                MQTT_KIND_LDN,
                "cmd",
                "device",
                node,
                "registration",
                payload=payload[len(WIRE_MAGIC) :],
                qos=1,
                # Never retained: it is for the band on the reader right now.
                retain=False,
            )
        except BaseException:
            # Also when cancelled: a write left pending would block the station.
            if self._writes.get(node) is write:
                self._cancel_timer(node)
                del self._writes[node]
                # What came meanwhile was held back by this write.
                self._auto_write(node)
                self._notify()
            raise

    def _timeout(self, node: str, write: dict[str, Any]) -> Callable[[Any], None]:
        @callback
        def _expired(_now: Any) -> None:
            self._timers.pop(node, None)
            if write["state"] == WRITE_PENDING:
                write["state"] = WRITE_NO_ANSWER
                self._notify()

        return _expired

    # --- For the panel ------------------------------------------------------

    def _station_label(self, node: str) -> str:
        """The name staff gave the station in Data Node Nexus, if it is loaded."""
        try:
            from custom_components.data_node_nexus.rdn_config import (
                get_rdn_config_manager,
            )
        except ImportError:
            return ""
        manager = get_rdn_config_manager(self.hass, MQTT_KIND_LDN)
        return manager.describe_node(node)["label"] if manager is not None else ""

    def _describe_scan(self, node: str) -> dict[str, Any] | None:
        scan = self._scans.get(node)
        if scan is None:
            return None
        tag = scan["band_event_tag"]
        return {
            "scan_id": scan["scan_id"],
            "band_id": scan["band_id"].upper(),
            "player_code": scan["band_code"],
            "current_event": bool(tag) and tag == active_band_tag(self.hass),
            "unreadable": scan["band_unreadable"],
            "pdn_state": scan["pdn_state"],
            "pdn_mac": scan["pdn_mac"].upper(),
            "pdn_code": scan["pdn_code"],
        }

    def describe(self, session_id: str | None) -> dict[str, Any]:
        """State for one desk. Only its own session carries a band."""
        result: dict[str, Any] = {
            "ready": self._ready,
            "stations": [
                {
                    "id": node,
                    "label": self._station_label(node),
                    "presence": presence,
                    "session_id": self._holder(node),
                }
                for node, presence in sorted(self._stations().items())
            ],
            "sessions": [
                {"id": sid, **session} for sid, session in self._sessions.items()
            ],
            "session": None,
        }
        session = self._sessions.get(session_id or "")
        if session is not None:
            node = session["station"]
            write = self._writes.get(node)
            result["session"] = {
                "id": session_id,
                **session,
                "presence": self._presence_of(node) if node else None,
                "scan": self._describe_scan(node) if node else None,
                "write": (
                    {
                        k: write[k]
                        for k in (
                            "scan_id",
                            "player_code",
                            "write_band",
                            "write_pdn",
                            "auto",
                            "clear",
                            "state",
                            "error",
                        )
                    }
                    if write is not None
                    and (write["auto"] or write["session_id"] == session_id)
                    else None
                ),
            }
        return result
