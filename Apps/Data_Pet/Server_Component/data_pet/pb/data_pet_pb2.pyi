from google.protobuf.internal import containers as _containers
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class InteractionKind(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    INTERACTION_KIND_UNSPECIFIED: _ClassVar[InteractionKind]
    INSTANT: _ClassVar[InteractionKind]
    TIMING_GAME: _ClassVar[InteractionKind]

class Result(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    RESULT_NONE: _ClassVar[Result]
    HIT: _ClassVar[Result]
    MISS: _ClassVar[Result]

class SessionStatus(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    SESSION_STATUS_UNSPECIFIED: _ClassVar[SessionStatus]
    OK: _ClassVar[SessionStatus]
    NOT_REGISTERED: _ClassVar[SessionStatus]
    NO_ACTIVE_EVENT: _ClassVar[SessionStatus]
    EVENT_CLOSED: _ClassVar[SessionStatus]
INTERACTION_KIND_UNSPECIFIED: InteractionKind
INSTANT: InteractionKind
TIMING_GAME: InteractionKind
RESULT_NONE: Result
HIT: Result
MISS: Result
SESSION_STATUS_UNSPECIFIED: SessionStatus
OK: SessionStatus
NOT_REGISTERED: SessionStatus
NO_ACTIVE_EVENT: SessionStatus
EVENT_CLOSED: SessionStatus

class StatView(_message.Message):
    __slots__ = ("id", "label", "value", "max")
    ID_FIELD_NUMBER: _ClassVar[int]
    LABEL_FIELD_NUMBER: _ClassVar[int]
    VALUE_FIELD_NUMBER: _ClassVar[int]
    MAX_FIELD_NUMBER: _ClassVar[int]
    id: str
    label: str
    value: int
    max: int
    def __init__(self, id: _Optional[str] = ..., label: _Optional[str] = ..., value: _Optional[int] = ..., max: _Optional[int] = ...) -> None: ...

class TimingGame(_message.Message):
    __slots__ = ("zone_start", "zone_width", "speed", "rounds")
    ZONE_START_FIELD_NUMBER: _ClassVar[int]
    ZONE_WIDTH_FIELD_NUMBER: _ClassVar[int]
    SPEED_FIELD_NUMBER: _ClassVar[int]
    ROUNDS_FIELD_NUMBER: _ClassVar[int]
    zone_start: int
    zone_width: int
    speed: int
    rounds: int
    def __init__(self, zone_start: _Optional[int] = ..., zone_width: _Optional[int] = ..., speed: _Optional[int] = ..., rounds: _Optional[int] = ...) -> None: ...

class ActionView(_message.Message):
    __slots__ = ("id", "label", "kind", "timing")
    ID_FIELD_NUMBER: _ClassVar[int]
    LABEL_FIELD_NUMBER: _ClassVar[int]
    KIND_FIELD_NUMBER: _ClassVar[int]
    TIMING_FIELD_NUMBER: _ClassVar[int]
    id: str
    label: str
    kind: InteractionKind
    timing: TimingGame
    def __init__(self, id: _Optional[str] = ..., label: _Optional[str] = ..., kind: _Optional[_Union[InteractionKind, str]] = ..., timing: _Optional[_Union[TimingGame, _Mapping]] = ...) -> None: ...

class CreatureView(_message.Message):
    __slots__ = ("player_id", "species_id", "stage_id", "stage_label", "sprite_key", "mood_key", "stats", "actions", "age_open_minutes", "ruleset_version")
    PLAYER_ID_FIELD_NUMBER: _ClassVar[int]
    SPECIES_ID_FIELD_NUMBER: _ClassVar[int]
    STAGE_ID_FIELD_NUMBER: _ClassVar[int]
    STAGE_LABEL_FIELD_NUMBER: _ClassVar[int]
    SPRITE_KEY_FIELD_NUMBER: _ClassVar[int]
    MOOD_KEY_FIELD_NUMBER: _ClassVar[int]
    STATS_FIELD_NUMBER: _ClassVar[int]
    ACTIONS_FIELD_NUMBER: _ClassVar[int]
    AGE_OPEN_MINUTES_FIELD_NUMBER: _ClassVar[int]
    RULESET_VERSION_FIELD_NUMBER: _ClassVar[int]
    player_id: bytes
    species_id: str
    stage_id: str
    stage_label: str
    sprite_key: str
    mood_key: str
    stats: _containers.RepeatedCompositeFieldContainer[StatView]
    actions: _containers.RepeatedCompositeFieldContainer[ActionView]
    age_open_minutes: int
    ruleset_version: int
    def __init__(self, player_id: _Optional[bytes] = ..., species_id: _Optional[str] = ..., stage_id: _Optional[str] = ..., stage_label: _Optional[str] = ..., sprite_key: _Optional[str] = ..., mood_key: _Optional[str] = ..., stats: _Optional[_Iterable[_Union[StatView, _Mapping]]] = ..., actions: _Optional[_Iterable[_Union[ActionView, _Mapping]]] = ..., age_open_minutes: _Optional[int] = ..., ruleset_version: _Optional[int] = ...) -> None: ...

class SessionRequest(_message.Message):
    __slots__ = ("player_id", "device_id")
    PLAYER_ID_FIELD_NUMBER: _ClassVar[int]
    DEVICE_ID_FIELD_NUMBER: _ClassVar[int]
    player_id: bytes
    device_id: str
    def __init__(self, player_id: _Optional[bytes] = ..., device_id: _Optional[str] = ...) -> None: ...

class SessionResponse(_message.Message):
    __slots__ = ("status", "needs_hatch", "creature", "reaction_key", "reaction_text")
    STATUS_FIELD_NUMBER: _ClassVar[int]
    NEEDS_HATCH_FIELD_NUMBER: _ClassVar[int]
    CREATURE_FIELD_NUMBER: _ClassVar[int]
    REACTION_KEY_FIELD_NUMBER: _ClassVar[int]
    REACTION_TEXT_FIELD_NUMBER: _ClassVar[int]
    status: SessionStatus
    needs_hatch: bool
    creature: CreatureView
    reaction_key: str
    reaction_text: str
    def __init__(self, status: _Optional[_Union[SessionStatus, str]] = ..., needs_hatch: bool = ..., creature: _Optional[_Union[CreatureView, _Mapping]] = ..., reaction_key: _Optional[str] = ..., reaction_text: _Optional[str] = ...) -> None: ...

class HatchRequest(_message.Message):
    __slots__ = ("player_id", "device_id", "request_id")
    PLAYER_ID_FIELD_NUMBER: _ClassVar[int]
    DEVICE_ID_FIELD_NUMBER: _ClassVar[int]
    REQUEST_ID_FIELD_NUMBER: _ClassVar[int]
    player_id: bytes
    device_id: str
    request_id: bytes
    def __init__(self, player_id: _Optional[bytes] = ..., device_id: _Optional[str] = ..., request_id: _Optional[bytes] = ...) -> None: ...

class ActionRequest(_message.Message):
    __slots__ = ("player_id", "device_id", "action_id", "result", "request_id")
    PLAYER_ID_FIELD_NUMBER: _ClassVar[int]
    DEVICE_ID_FIELD_NUMBER: _ClassVar[int]
    ACTION_ID_FIELD_NUMBER: _ClassVar[int]
    RESULT_FIELD_NUMBER: _ClassVar[int]
    REQUEST_ID_FIELD_NUMBER: _ClassVar[int]
    player_id: bytes
    device_id: str
    action_id: str
    result: Result
    request_id: bytes
    def __init__(self, player_id: _Optional[bytes] = ..., device_id: _Optional[str] = ..., action_id: _Optional[str] = ..., result: _Optional[_Union[Result, str]] = ..., request_id: _Optional[bytes] = ...) -> None: ...

class ActionResponse(_message.Message):
    __slots__ = ("creature", "reaction_key", "reaction_text", "evolved_to")
    CREATURE_FIELD_NUMBER: _ClassVar[int]
    REACTION_KEY_FIELD_NUMBER: _ClassVar[int]
    REACTION_TEXT_FIELD_NUMBER: _ClassVar[int]
    EVOLVED_TO_FIELD_NUMBER: _ClassVar[int]
    creature: CreatureView
    reaction_key: str
    reaction_text: str
    evolved_to: str
    def __init__(self, creature: _Optional[_Union[CreatureView, _Mapping]] = ..., reaction_key: _Optional[str] = ..., reaction_text: _Optional[str] = ..., evolved_to: _Optional[str] = ...) -> None: ...

class RulesetInfo(_message.Message):
    __slots__ = ("name", "version", "active", "errors")
    NAME_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    ACTIVE_FIELD_NUMBER: _ClassVar[int]
    ERRORS_FIELD_NUMBER: _ClassVar[int]
    name: str
    version: int
    active: bool
    errors: _containers.RepeatedScalarFieldContainer[str]
    def __init__(self, name: _Optional[str] = ..., version: _Optional[int] = ..., active: bool = ..., errors: _Optional[_Iterable[str]] = ...) -> None: ...

class Health(_message.Message):
    __slots__ = ("ok", "ruleset", "ruleset_reason", "mcs_reachable", "active_event_id", "event_open")
    OK_FIELD_NUMBER: _ClassVar[int]
    RULESET_FIELD_NUMBER: _ClassVar[int]
    RULESET_REASON_FIELD_NUMBER: _ClassVar[int]
    MCS_REACHABLE_FIELD_NUMBER: _ClassVar[int]
    ACTIVE_EVENT_ID_FIELD_NUMBER: _ClassVar[int]
    EVENT_OPEN_FIELD_NUMBER: _ClassVar[int]
    ok: bool
    ruleset: RulesetInfo
    ruleset_reason: str
    mcs_reachable: bool
    active_event_id: bytes
    event_open: bool
    def __init__(self, ok: bool = ..., ruleset: _Optional[_Union[RulesetInfo, _Mapping]] = ..., ruleset_reason: _Optional[str] = ..., mcs_reachable: bool = ..., active_event_id: _Optional[bytes] = ..., event_open: bool = ...) -> None: ...

class RulesetList(_message.Message):
    __slots__ = ("rulesets",)
    RULESETS_FIELD_NUMBER: _ClassVar[int]
    rulesets: _containers.RepeatedCompositeFieldContainer[RulesetInfo]
    def __init__(self, rulesets: _Optional[_Iterable[_Union[RulesetInfo, _Mapping]]] = ...) -> None: ...

class RulesetCopyRequest(_message.Message):
    __slots__ = ("from_name", "to_name")
    FROM_NAME_FIELD_NUMBER: _ClassVar[int]
    TO_NAME_FIELD_NUMBER: _ClassVar[int]
    from_name: str
    to_name: str
    def __init__(self, from_name: _Optional[str] = ..., to_name: _Optional[str] = ...) -> None: ...

class AdminCreature(_message.Message):
    __slots__ = ("creature", "visits", "hatched_at_unix_ms", "last_visit_unix_ms")
    CREATURE_FIELD_NUMBER: _ClassVar[int]
    VISITS_FIELD_NUMBER: _ClassVar[int]
    HATCHED_AT_UNIX_MS_FIELD_NUMBER: _ClassVar[int]
    LAST_VISIT_UNIX_MS_FIELD_NUMBER: _ClassVar[int]
    creature: CreatureView
    visits: int
    hatched_at_unix_ms: int
    last_visit_unix_ms: int
    def __init__(self, creature: _Optional[_Union[CreatureView, _Mapping]] = ..., visits: _Optional[int] = ..., hatched_at_unix_ms: _Optional[int] = ..., last_visit_unix_ms: _Optional[int] = ...) -> None: ...

class AdminSummary(_message.Message):
    __slots__ = ("creatures", "hatched_today", "by_stage")
    class ByStageEntry(_message.Message):
        __slots__ = ("key", "value")
        KEY_FIELD_NUMBER: _ClassVar[int]
        VALUE_FIELD_NUMBER: _ClassVar[int]
        key: str
        value: int
        def __init__(self, key: _Optional[str] = ..., value: _Optional[int] = ...) -> None: ...
    CREATURES_FIELD_NUMBER: _ClassVar[int]
    HATCHED_TODAY_FIELD_NUMBER: _ClassVar[int]
    BY_STAGE_FIELD_NUMBER: _ClassVar[int]
    creatures: int
    hatched_today: int
    by_stage: _containers.ScalarMap[str, int]
    def __init__(self, creatures: _Optional[int] = ..., hatched_today: _Optional[int] = ..., by_stage: _Optional[_Mapping[str, int]] = ...) -> None: ...

class ServerConfig(_message.Message):
    __slots__ = ("mcs_url", "mcs_token")
    MCS_URL_FIELD_NUMBER: _ClassVar[int]
    MCS_TOKEN_FIELD_NUMBER: _ClassVar[int]
    mcs_url: str
    mcs_token: str
    def __init__(self, mcs_url: _Optional[str] = ..., mcs_token: _Optional[str] = ...) -> None: ...

class ActionStat(_message.Message):
    __slots__ = ("action_id", "uses", "hits", "misses", "refused")
    ACTION_ID_FIELD_NUMBER: _ClassVar[int]
    USES_FIELD_NUMBER: _ClassVar[int]
    HITS_FIELD_NUMBER: _ClassVar[int]
    MISSES_FIELD_NUMBER: _ClassVar[int]
    REFUSED_FIELD_NUMBER: _ClassVar[int]
    action_id: str
    uses: int
    hits: int
    misses: int
    refused: int
    def __init__(self, action_id: _Optional[str] = ..., uses: _Optional[int] = ..., hits: _Optional[int] = ..., misses: _Optional[int] = ..., refused: _Optional[int] = ...) -> None: ...

class ActionReport(_message.Message):
    __slots__ = ("since_unix_ms", "total_actions", "players", "actions", "evolutions", "avg_visits")
    class EvolutionsEntry(_message.Message):
        __slots__ = ("key", "value")
        KEY_FIELD_NUMBER: _ClassVar[int]
        VALUE_FIELD_NUMBER: _ClassVar[int]
        key: str
        value: int
        def __init__(self, key: _Optional[str] = ..., value: _Optional[int] = ...) -> None: ...
    SINCE_UNIX_MS_FIELD_NUMBER: _ClassVar[int]
    TOTAL_ACTIONS_FIELD_NUMBER: _ClassVar[int]
    PLAYERS_FIELD_NUMBER: _ClassVar[int]
    ACTIONS_FIELD_NUMBER: _ClassVar[int]
    EVOLUTIONS_FIELD_NUMBER: _ClassVar[int]
    AVG_VISITS_FIELD_NUMBER: _ClassVar[int]
    since_unix_ms: int
    total_actions: int
    players: int
    actions: _containers.RepeatedCompositeFieldContainer[ActionStat]
    evolutions: _containers.ScalarMap[str, int]
    avg_visits: float
    def __init__(self, since_unix_ms: _Optional[int] = ..., total_actions: _Optional[int] = ..., players: _Optional[int] = ..., actions: _Optional[_Iterable[_Union[ActionStat, _Mapping]]] = ..., evolutions: _Optional[_Mapping[str, int]] = ..., avg_visits: _Optional[float] = ...) -> None: ...
