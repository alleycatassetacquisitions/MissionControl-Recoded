/** Player helpers shared by the GBN and Registration panels. */

export type PlayerRole = "hunter" | "bounty" | "neither";

type RoleFields = {
  mode?: string;
  role?: string;
  team_name?: string;
  hunter?: number;
};

/** Same team_name / hunter-int rules as MCS player_normalize (1=hunter, 2=bounty). */
export function playerRole(player: RoleFields | null | undefined): PlayerRole {
  if (!player) return "neither";
  const r = String(player.mode || player.role || "").toLowerCase();
  if (r === "hunter") return "hunter";
  if (r === "bounty") return "bounty";
  if (["unassigned", "gbn", "neither", "other", "custom"].includes(r)) return "neither";
  const team = String(player.team_name || "").toLowerCase();
  if (team.includes("hunter")) return "hunter";
  if (team.includes("bounty")) return "bounty";
  if (player.hunter === 1) return "hunter";
  if (player.hunter === 2) return "bounty";
  return "neither";
}
