"""Constants for Broadcast Group Controller."""

DOMAIN = "broadcast_group_controller"

STORAGE_VERSION = 1
STORAGE_KEY = f"{DOMAIN}.membership"

# Fabric kinds this controller can place / assign.
KIND_TV = "tv"
KIND_DNN = "dnn"
KIND_RDN = "rdn"
KIND_LDN = "ldn"
SUPPORTED_KINDS = (KIND_TV, KIND_DNN, KIND_RDN, KIND_LDN)

# Kinds that also keep a retained status report and settings on the broker.
TREE_KINDS = (KIND_RDN, KIND_LDN)

# Domain that owns the HA device registry entry for each kind.
KIND_DOMAIN = {
    KIND_TV: "alleycattv",
    KIND_DNN: "data_node_nexus",
    KIND_RDN: "data_node_nexus",
    KIND_LDN: "data_node_nexus",
}

SERVICE_SET_AREA = "set_area"
SERVICE_SET_BROADCAST_GROUP = "set_broadcast_group"
SERVICE_CLEAR_BROADCAST_GROUP = "clear_broadcast_group"
SERVICE_FORCE_REPUBLISH_MEMBERSHIP = "force_republish_membership"
SERVICE_REMOVE_DEVICE = "remove_device"

DEFAULT_FORCE_ACK_TIMEOUT = 10.0

WS_LIST_DEVICES = f"{DOMAIN}/list_devices"
WS_LIST_AREAS = f"{DOMAIN}/list_areas"
WS_LIST_BROADCAST_GROUPS = f"{DOMAIN}/list_broadcast_groups"
WS_GET_MEMBERSHIP = f"{DOMAIN}/get_membership"
WS_FORCE_REPUBLISH_MEMBERSHIP = f"{DOMAIN}/force_republish_membership"
