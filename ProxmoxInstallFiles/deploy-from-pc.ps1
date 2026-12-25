# Deploy this repo from a Windows PC to an installed Mission Control venue.
#
#   powershell -ExecutionPolicy Bypass -File ProxmoxInstallFiles\deploy-from-pc.ps1 -Check
#   powershell -ExecutionPolicy Bypass -File ProxmoxInstallFiles\deploy-from-pc.ps1
#
# Run it in a normal terminal window. It asks for the Proxmox root password twice
# (upload, then deploy) unless you have an SSH key set up. Home Assistant is
# reached through Proxmox, so it needs no password.
#
#   -Check       Show what would change, then stop
#   -Only        Limit it, for example: -Only ha   or   -Only mcs,gbn
#                (mcs, alleycattv, gbn, net_time, ha, scripts)
#   -Yes         Do not ask before deploying
#   -NoRestart   Copy the files but do not restart Home Assistant
#   -SkipBuild   Use the panel files as they are instead of rebuilding them
#   -AllowRevert Deploy even though the venue runs commits this branch does not have
#
# Uncommitted changes ARE deployed.
#
# Before uploading it compares the commit the venue last recorded with this branch.
# If the venue runs work this branch lacks (another app's branch, or a newer main),
# it lists what would be reverted and stops. Merge or rebase onto that work first,
# narrow the deploy with -Only, or pass -AllowRevert.
param(
  [string]$ProxmoxHost = "192.168.1.10",
  [string]$HomeAssistantHost = "192.168.1.182",
  [string]$User = "root",
  [string[]]$Only = @(),
  [switch]$Check,
  [switch]$Yes,
  [switch]$NoRestart,
  [switch]$SkipBuild,
  [switch]$AllowRevert
)

$ErrorActionPreference = "Stop"
$Repo = Split-Path -Parent $PSScriptRoot
$Remote = "${User}@${ProxmoxHost}"

function Assert-Ok([string]$What) {
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

foreach ($value in $ProxmoxHost, $HomeAssistantHost, $User) {
  if ($value -notmatch '^[A-Za-z0-9._-]+$') { throw "Not a valid host or user name: $value" }
}
# "-File" passes a,b as one string, so split it here.
$Only = @($Only -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$known = "mcs", "alleycattv", "gbn", "net_time", "ha", "scripts"
foreach ($name in $Only) {
  if ($known -notcontains $name) { throw "Unknown component '$name'. Use: $($known -join ', ')" }
}
foreach ($tool in "git", "ssh", "scp") {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed or not on PATH." }
}

# Component a repo path deploys as, or "" when a deploy from this branch leaves it alone.
function Get-DeployComponent([string]$Path) {
  $top = ($Path -split "/")[0..1] -join "/"
  if ($Path -like "Apps/*" -and -not (Test-Path (Join-Path $Repo $top))) { return "" }  # app not on this branch: untouched
  switch -Wildcard ($Path) {
    "Apps/Master_Control_Server/Server_Component/*" { return "mcs" }
    "Apps/AlleycatTV/Server_Component/*" { return "alleycattv" }
    "Apps/Galactic_Bounty_Network/Server_Component/*" { return "gbn" }
    "Apps/Net_Time/Server_Component/*" { return "net_time" }
    "Apps/*/HA_Component/custom_components/*" { return "ha" }
    "Apps/*/HA_Component/www/*" { return "ha" }
    "Libraries/*/HA_Component/*" { return "ha" }
    "HomeAssist/*" { return "ha" }
    "ProxmoxInstallFiles/*" { return "scripts" }
  }
  return ""
}

# Stop before deploying an older copy of work the venue already runs.
function Assert-NoRevert {
  $ErrorActionPreference = "Continue"  # git and ssh write to stderr; 5.1 turns that into errors under Stop
  Write-Host "==> Comparing the venue's code with this branch"
  # Parsed here: Windows PowerShell drops inner quotes from native command arguments.
  $raw = (ssh $Remote "cat /root/mission-control-install-state.json" 2>$null) -join "`n"
  $venue = ""
  if ($LASTEXITCODE -eq 0 -and $raw) { try { $venue = [string](ConvertFrom-Json $raw).commit } catch { $venue = "" } }
  if (-not $venue) { Write-Host "    The venue has no recorded commit; skipping this check."; return }
  $venue = ($venue.Trim() -replace "-uncommitted$", "")
  if ($venue -notmatch '^[0-9a-f]{7,40}$') { Write-Host "    The venue records '$venue', not a commit; skipping this check."; return }

  git -C $Repo cat-file -e "$venue^{commit}" 2>$null
  if ($LASTEXITCODE -ne 0) { git -C $Repo fetch -q origin; git -C $Repo cat-file -e "$venue^{commit}" 2>$null }
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "The venue runs commit $venue, which is not in this repo or on GitHub. Deploying may revert work that was never pushed."
    if (-not $AllowRevert) { throw "Stopped. Push that work first, or pass -AllowRevert." }
    return
  }
  git -C $Repo merge-base --is-ancestor $venue HEAD
  if ($LASTEXITCODE -eq 0) { return }

  $base = git -C $Repo merge-base HEAD $venue
  $missing = @(git -C $Repo log --format="%h %s" "HEAD..$venue")
  $parts = @(git -C $Repo diff --name-only $base $venue | ForEach-Object { Get-DeployComponent $_ } |
    Where-Object { $_ -and (-not $Only.Count -or $Only -contains $_) } | Sort-Object -Unique)
  if (-not $parts.Count) {
    Write-Host "    The venue runs $($missing.Count) commit(s) this branch lacks, but none in the parts being deployed."
    return
  }
  Write-Host ""
  Write-Warning "The venue runs $($missing.Count) commit(s) this branch does not have:"
  $missing | Select-Object -First 10 | ForEach-Object { Write-Host "      $_" }
  if ($missing.Count -gt 10) { Write-Host "      ... and $($missing.Count - 10) more" }
  Write-Host "    Deploying would put these parts back to this branch's older copy: $($parts -join ', ')"
  Write-Host "    Merge or rebase onto that work (git pull --rebase origin main), or limit the deploy with -Only."
  if (-not $AllowRevert) { throw "Stopped before changing anything. Pass -AllowRevert to deploy anyway." }
}

Assert-NoRevert

if (-not $SkipBuild) {
  Write-Host "==> Building panels"
  Push-Location "$Repo\Libraries\Shared_HA_Helpers\panel_kit"
  try {
    if (-not (Test-Path node_modules)) { npm.cmd ci; Assert-Ok "npm ci" }
    npm.cmd run build
    Assert-Ok "Panel build"
  } finally { Pop-Location }
}

# Snapshot the working tree through a throwaway git index. That includes uncommitted
# work, leaves out ignored files, and gives every file Linux line endings. Your own
# staged changes are not touched.
Write-Host "==> Packing files"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$archive = Join-Path ([IO.Path]::GetTempPath()) "mission-control-deploy-$stamp.tar.gz"
$index = Join-Path ([IO.Path]::GetTempPath()) "mission-control-deploy-$stamp.index"
$dirs = "Apps", "Libraries", "HomeAssist", "ProxmoxInstallFiles"
$oldIndex = $env:GIT_INDEX_FILE
Push-Location $Repo
try {
  $commit = git rev-parse --short HEAD
  Assert-Ok "git rev-parse"
  if (git status --porcelain -- $dirs) { $commit = "$commit-uncommitted" }

  $env:GIT_INDEX_FILE = $index
  git read-tree HEAD
  Assert-Ok "git read-tree"
  git -c core.safecrlf=false add -A -- $dirs ":(exclude,glob)**/secrets.yaml" ":(exclude,glob)**/*.pem" ":(exclude,glob)**/*.key"
  Assert-Ok "git add"
  $new = git diff --cached --name-only --diff-filter=A HEAD
  if ($new) { Write-Host "    Includes files not in the last commit:"; $new | ForEach-Object { Write-Host "      $_" } }
  $tree = git write-tree
  Assert-Ok "git write-tree"
  git -c core.autocrlf=false -c core.eol=lf -c tar.umask=0022 archive --format=tar.gz -o $archive $tree $dirs
  Assert-Ok "git archive"
} finally {
  $env:GIT_INDEX_FILE = $oldIndex
  Remove-Item $index -Force -ErrorAction SilentlyContinue
  Pop-Location
}

try {
  $id = "mission-control-deploy-$stamp"
  Write-Host ("==> Uploading {0:N1} MB to {1}" -f ((Get-Item $archive).Length / 1MB), $ProxmoxHost)
  scp $archive "${Remote}:/root/$id.tar.gz"
  Assert-Ok "Upload"

  $hostArgs = "--ha-ip $HomeAssistantHost --release local-$stamp --commit $commit"
  if ($Only.Count) { $hostArgs += " --only " + ($Only -join ",") }
  if ($Check) { $hostArgs += " --check" }
  if ($Yes) { $hostArgs += " --yes" }
  if ($NoRestart) { $hostArgs += " --no-restart" }

  # The uploaded copy is removed again however the deploy ends.
  $command = "trap 'rm -rf /root/$id /root/$id.tar.gz' EXIT; mkdir -p /root/$id" +
    " && tar -C /root/$id --no-same-owner -xzf /root/$id.tar.gz" +
    " && bash /root/$id/ProxmoxInstallFiles/lib/deploy-bundle-on-host.sh $hostArgs"
  Write-Host "==> Checking the servers"
  if ($Check -or $Yes) { ssh $Remote $command } else { ssh -t $Remote $command }
  $result = $LASTEXITCODE
} finally {
  Remove-Item $archive -Force -ErrorAction SilentlyContinue
}
exit $result
