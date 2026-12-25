from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class ScheduleDay(_message.Message):
    __slots__ = ("date", "opens_at", "closes_at")
    DATE_FIELD_NUMBER: _ClassVar[int]
    OPENS_AT_FIELD_NUMBER: _ClassVar[int]
    CLOSES_AT_FIELD_NUMBER: _ClassVar[int]
    date: str
    opens_at: str
    closes_at: str
    def __init__(self, date: _Optional[str] = ..., opens_at: _Optional[str] = ..., closes_at: _Optional[str] = ...) -> None: ...

class EventDetails(_message.Message):
    __slots__ = ("starts_on", "day_count", "schedule", "timezone", "notes", "app_settings", "copied_from_event_id")
    class AppSettingsEntry(_message.Message):
        __slots__ = ("key", "value")
        KEY_FIELD_NUMBER: _ClassVar[int]
        VALUE_FIELD_NUMBER: _ClassVar[int]
        key: str
        value: str
        def __init__(self, key: _Optional[str] = ..., value: _Optional[str] = ...) -> None: ...
    STARTS_ON_FIELD_NUMBER: _ClassVar[int]
    DAY_COUNT_FIELD_NUMBER: _ClassVar[int]
    SCHEDULE_FIELD_NUMBER: _ClassVar[int]
    TIMEZONE_FIELD_NUMBER: _ClassVar[int]
    NOTES_FIELD_NUMBER: _ClassVar[int]
    APP_SETTINGS_FIELD_NUMBER: _ClassVar[int]
    COPIED_FROM_EVENT_ID_FIELD_NUMBER: _ClassVar[int]
    starts_on: str
    day_count: int
    schedule: _containers.RepeatedCompositeFieldContainer[ScheduleDay]
    timezone: str
    notes: str
    app_settings: _containers.ScalarMap[str, str]
    copied_from_event_id: str
    def __init__(self, starts_on: _Optional[str] = ..., day_count: _Optional[int] = ..., schedule: _Optional[_Iterable[_Union[ScheduleDay, _Mapping]]] = ..., timezone: _Optional[str] = ..., notes: _Optional[str] = ..., app_settings: _Optional[_Mapping[str, str]] = ..., copied_from_event_id: _Optional[str] = ...) -> None: ...

class ScheduleDays(_message.Message):
    __slots__ = ("days",)
    DAYS_FIELD_NUMBER: _ClassVar[int]
    days: _containers.RepeatedCompositeFieldContainer[ScheduleDay]
    def __init__(self, days: _Optional[_Iterable[_Union[ScheduleDay, _Mapping]]] = ...) -> None: ...

class EventDetailsPatch(_message.Message):
    __slots__ = ("starts_on", "day_count", "schedule", "timezone", "notes", "app_settings")
    class AppSettingsEntry(_message.Message):
        __slots__ = ("key", "value")
        KEY_FIELD_NUMBER: _ClassVar[int]
        VALUE_FIELD_NUMBER: _ClassVar[int]
        key: str
        value: str
        def __init__(self, key: _Optional[str] = ..., value: _Optional[str] = ...) -> None: ...
    STARTS_ON_FIELD_NUMBER: _ClassVar[int]
    DAY_COUNT_FIELD_NUMBER: _ClassVar[int]
    SCHEDULE_FIELD_NUMBER: _ClassVar[int]
    TIMEZONE_FIELD_NUMBER: _ClassVar[int]
    NOTES_FIELD_NUMBER: _ClassVar[int]
    APP_SETTINGS_FIELD_NUMBER: _ClassVar[int]
    starts_on: str
    day_count: int
    schedule: ScheduleDays
    timezone: str
    notes: str
    app_settings: _containers.ScalarMap[str, str]
    def __init__(self, starts_on: _Optional[str] = ..., day_count: _Optional[int] = ..., schedule: _Optional[_Union[ScheduleDays, _Mapping]] = ..., timezone: _Optional[str] = ..., notes: _Optional[str] = ..., app_settings: _Optional[_Mapping[str, str]] = ...) -> None: ...

class Event(_message.Message):
    __slots__ = ("id", "name", "venue_name", "created_at", "details")
    ID_FIELD_NUMBER: _ClassVar[int]
    NAME_FIELD_NUMBER: _ClassVar[int]
    VENUE_NAME_FIELD_NUMBER: _ClassVar[int]
    CREATED_AT_FIELD_NUMBER: _ClassVar[int]
    DETAILS_FIELD_NUMBER: _ClassVar[int]
    id: str
    name: str
    venue_name: str
    created_at: str
    details: EventDetails
    def __init__(self, id: _Optional[str] = ..., name: _Optional[str] = ..., venue_name: _Optional[str] = ..., created_at: _Optional[str] = ..., details: _Optional[_Union[EventDetails, _Mapping]] = ...) -> None: ...

class EventList(_message.Message):
    __slots__ = ("events", "ready")
    EVENTS_FIELD_NUMBER: _ClassVar[int]
    READY_FIELD_NUMBER: _ClassVar[int]
    events: _containers.RepeatedCompositeFieldContainer[Event]
    ready: bool
    def __init__(self, events: _Optional[_Iterable[_Union[Event, _Mapping]]] = ..., ready: bool = ...) -> None: ...

class ActiveEventState(_message.Message):
    __slots__ = ("ready", "active_event_id", "event", "source")
    READY_FIELD_NUMBER: _ClassVar[int]
    ACTIVE_EVENT_ID_FIELD_NUMBER: _ClassVar[int]
    EVENT_FIELD_NUMBER: _ClassVar[int]
    SOURCE_FIELD_NUMBER: _ClassVar[int]
    ready: bool
    active_event_id: str
    event: Event
    source: str
    def __init__(self, ready: bool = ..., active_event_id: _Optional[str] = ..., event: _Optional[_Union[Event, _Mapping]] = ..., source: _Optional[str] = ...) -> None: ...

class EventCreate(_message.Message):
    __slots__ = ("name", "venue_name", "details")
    NAME_FIELD_NUMBER: _ClassVar[int]
    VENUE_NAME_FIELD_NUMBER: _ClassVar[int]
    DETAILS_FIELD_NUMBER: _ClassVar[int]
    name: str
    venue_name: str
    details: EventDetails
    def __init__(self, name: _Optional[str] = ..., venue_name: _Optional[str] = ..., details: _Optional[_Union[EventDetails, _Mapping]] = ...) -> None: ...

class EventUpdate(_message.Message):
    __slots__ = ("name", "venue_name", "details")
    NAME_FIELD_NUMBER: _ClassVar[int]
    VENUE_NAME_FIELD_NUMBER: _ClassVar[int]
    DETAILS_FIELD_NUMBER: _ClassVar[int]
    name: str
    venue_name: str
    details: EventDetailsPatch
    def __init__(self, name: _Optional[str] = ..., venue_name: _Optional[str] = ..., details: _Optional[_Union[EventDetailsPatch, _Mapping]] = ...) -> None: ...

class PlayerAffiliation(_message.Message):
    __slots__ = ("category_id", "category_name", "affiliation_id", "affiliation_name")
    CATEGORY_ID_FIELD_NUMBER: _ClassVar[int]
    CATEGORY_NAME_FIELD_NUMBER: _ClassVar[int]
    AFFILIATION_ID_FIELD_NUMBER: _ClassVar[int]
    AFFILIATION_NAME_FIELD_NUMBER: _ClassVar[int]
    category_id: str
    category_name: str
    affiliation_id: str
    affiliation_name: str
    def __init__(self, category_id: _Optional[str] = ..., category_name: _Optional[str] = ..., affiliation_id: _Optional[str] = ..., affiliation_name: _Optional[str] = ...) -> None: ...

class Player(_message.Message):
    __slots__ = ("id", "name", "pdn_code", "mode", "role", "created_at", "email", "event_id", "team_id", "team_name", "active", "affiliations", "neocorp", "faction", "neo_id")
    ID_FIELD_NUMBER: _ClassVar[int]
    NAME_FIELD_NUMBER: _ClassVar[int]
    PDN_CODE_FIELD_NUMBER: _ClassVar[int]
    MODE_FIELD_NUMBER: _ClassVar[int]
    ROLE_FIELD_NUMBER: _ClassVar[int]
    CREATED_AT_FIELD_NUMBER: _ClassVar[int]
    EMAIL_FIELD_NUMBER: _ClassVar[int]
    EVENT_ID_FIELD_NUMBER: _ClassVar[int]
    TEAM_ID_FIELD_NUMBER: _ClassVar[int]
    TEAM_NAME_FIELD_NUMBER: _ClassVar[int]
    ACTIVE_FIELD_NUMBER: _ClassVar[int]
    AFFILIATIONS_FIELD_NUMBER: _ClassVar[int]
    NEOCORP_FIELD_NUMBER: _ClassVar[int]
    FACTION_FIELD_NUMBER: _ClassVar[int]
    NEO_ID_FIELD_NUMBER: _ClassVar[int]
    id: str
    name: str
    pdn_code: str
    mode: str
    role: str
    created_at: str
    email: str
    event_id: str
    team_id: str
    team_name: str
    active: bool
    affiliations: _containers.RepeatedCompositeFieldContainer[PlayerAffiliation]
    neocorp: str
    faction: str
    neo_id: str
    def __init__(self, id: _Optional[str] = ..., name: _Optional[str] = ..., pdn_code: _Optional[str] = ..., mode: _Optional[str] = ..., role: _Optional[str] = ..., created_at: _Optional[str] = ..., email: _Optional[str] = ..., event_id: _Optional[str] = ..., team_id: _Optional[str] = ..., team_name: _Optional[str] = ..., active: bool = ..., affiliations: _Optional[_Iterable[_Union[PlayerAffiliation, _Mapping]]] = ..., neocorp: _Optional[str] = ..., faction: _Optional[str] = ..., neo_id: _Optional[str] = ...) -> None: ...

class Pagination(_message.Message):
    __slots__ = ("page", "per_page")
    PAGE_FIELD_NUMBER: _ClassVar[int]
    PER_PAGE_FIELD_NUMBER: _ClassVar[int]
    page: int
    per_page: int
    def __init__(self, page: _Optional[int] = ..., per_page: _Optional[int] = ...) -> None: ...

class Roster(_message.Message):
    __slots__ = ("players", "count", "pagination")
    PLAYERS_FIELD_NUMBER: _ClassVar[int]
    COUNT_FIELD_NUMBER: _ClassVar[int]
    PAGINATION_FIELD_NUMBER: _ClassVar[int]
    players: _containers.RepeatedCompositeFieldContainer[Player]
    count: int
    pagination: Pagination
    def __init__(self, players: _Optional[_Iterable[_Union[Player, _Mapping]]] = ..., count: _Optional[int] = ..., pagination: _Optional[_Union[Pagination, _Mapping]] = ...) -> None: ...
