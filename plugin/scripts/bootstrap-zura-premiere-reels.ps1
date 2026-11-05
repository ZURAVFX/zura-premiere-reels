$ErrorActionPreference = "Stop"
# Use this host's built-in modules even when the caller is PowerShell 7.
$env:PSModulePath = "$PSHOME\Modules;$env:PSModulePath"

function Refresh-SessionPath {
  $folders = @(
    (Join-Path $env:ProgramFiles "Git\cmd"),
    (Join-Path $env:ProgramFiles "nodejs"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\Scripts"),
    (Join-Path $env:LOCALAPPDATA "Programs\Git\cmd"),
    (Join-Path $env:APPDATA "npm"),
    (Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps")
  )
  $env:PATH = ($folders -join ";") + ";" + [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") + ";" + $env:PATH
}

function Require-Success([string]$Step) {
  if ($LASTEXITCODE -ne 0) { throw "$Step failed with exit code $LASTEXITCODE. No automatic retry was performed." }
}

function Ensure-Command([string]$Command, [string]$Package) {
  if (Get-Command $Command -ErrorAction SilentlyContinue) { return }
  & $winget.Source install --id $Package --exact --accept-package-agreements --accept-source-agreements
  Require-Success "Installing $Package"
  Refresh-SessionPath
  if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { throw "$Package installed but $Command is still unavailable after refreshing PATH." }
}

function Find-Codex {
  $command = Get-Command codex.cmd -ErrorAction SilentlyContinue
  if (-not $command) { $command = Get-Command codex -ErrorAction SilentlyContinue }
  return $command
}

Refresh-SessionPath
Write-Host "[1/4] Checking WinGet, Git, Codex and Node..."
$winget = Get-Command winget.exe -ErrorAction SilentlyContinue
if (-not $winget) { throw "Microsoft App Installer (WinGet) is missing. Install App Installer from Microsoft Store, then continue this setup in the same chat. Do not provide a token." }
Ensure-Command "git.exe" "Git.Git"
Ensure-Command "node.exe" "OpenJS.NodeJS.LTS"
Ensure-Command "npm.cmd" "OpenJS.NodeJS.LTS"
$pythonReady = $false
if (Get-Command python.exe -ErrorAction SilentlyContinue) {
  & python.exe -c "import sys;sys.exit(sys.version_info < (3,10))" 2>$null
  $pythonReady = $LASTEXITCODE -eq 0
}
if (-not $pythonReady) {
  & $winget.Source install --id Python.Python.3.12 --exact --accept-package-agreements --accept-source-agreements
  Require-Success "Installing Python for local Parakeet"
  Refresh-SessionPath
  & python.exe -c "import sys;sys.exit(sys.version_info < (3,10))"
  Require-Success "Checking Python for local Parakeet"
}
if ([version](node.exe -p "process.versions.node") -lt [version]"20.19.0") {
  & $winget.Source upgrade --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements
  Require-Success "Updating an unsupported Node.js version"
  Refresh-SessionPath
  if ([version](node.exe -p "process.versions.node") -lt [version]"20.19.0") { throw "Node.js is still below 20.19 after one LTS update." }
}
$codex = Find-Codex
if (-not $codex) {
  npm.cmd install -g @openai/codex@latest --no-audit --no-fund
  Require-Success "Installing the official Codex CLI"
  Refresh-SessionPath
  $codex = Find-Codex
  if (-not $codex) { throw "Codex CLI was not found after installing it and refreshing PATH." }
}
$marketplaceJson = & $codex.Source plugin marketplace list --json 2>$null
if ($LASTEXITCODE -ne 0) {
  npm.cmd install -g @openai/codex@latest --no-audit --no-fund
  Require-Success "Updating the official Codex CLI for marketplace support"
  Refresh-SessionPath
  $codex = Find-Codex
  $marketplaceJson = & $codex.Source plugin marketplace list --json
  Require-Success "Checking Codex marketplace support after one update"
}

Write-Host "[2/4] Checking Codex sign-in and public repository access..."
& $codex.Source login status
if ($LASTEXITCODE -ne 0) {
  Write-Host "Approve Codex device sign-in yourself. Setup will continue after approval; do not paste credentials."
  & $codex.Source login --device-auth
  Require-Success "Codex device sign-in"
}
$publicHead = git ls-remote https://github.com/ZURAVFX/zura-premiere-reels.git refs/heads/main
Require-Success "Reading the public Zura Premiere Reels repository"
if ($publicHead -notmatch '^[a-f0-9]{40}\s+refs/heads/main\s*$') { throw "Public repository did not return a valid main commit. GitHub sign-in is not required." }

Write-Host "[3/4] Refreshing only the public Zura Reels marketplace and Zura plugin..."
$marketplaces = (& $codex.Source plugin marketplace list --json | ConvertFrom-Json)
Require-Success "Reading marketplaces"
$previousLfs = $env:GIT_LFS_SKIP_SMUDGE
try {
  $env:GIT_LFS_SKIP_SMUDGE = "1"
  if (@($marketplaces.marketplaces | Where-Object { $_.name -eq "zura-vfx-reels" }).Count -gt 0) {
    & $codex.Source plugin marketplace upgrade zura-vfx-reels
  } else {
    & $codex.Source plugin marketplace add ZURAVFX/zura-premiere-reels --ref main --sparse .agents/plugins --sparse plugin
  }
  Require-Success "Refreshing the public Zura Reels marketplace with unrelated LFS downloads disabled"
} finally { $env:GIT_LFS_SKIP_SMUDGE = $previousLfs }
$plugins = (& $codex.Source plugin list --json | ConvertFrom-Json)
Require-Success "Reading installed plugins"
if (@($plugins.installed | Where-Object { $_.pluginId -eq "zura-premiere-reels@zura-vfx-reels" }).Count -gt 0) {
  & $codex.Source plugin remove zura-premiere-reels@zura-vfx-reels
  Require-Success "Removing only the existing Zura plugin"
}
& $codex.Source plugin add zura-premiere-reels --marketplace zura-vfx-reels
Require-Success "Installing the Zura plugin"

Write-Host "[4/4] Running the current installed plugin's bundled-source setup..."
$plugins = (& $codex.Source plugin list --json | ConvertFrom-Json)
Require-Success "Reading the current installed plugin source"
$zura = @($plugins.installed | Where-Object { $_.pluginId -eq "zura-premiere-reels@zura-vfx-reels" -and $_.enabled })
if ($zura.Count -ne 1) { throw "Expected exactly one enabled Zura plugin." }
$setup = Join-Path $zura[0].source.path "scripts\setup-zura-premiere-reels.ps1"
if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw "Current installed plugin setup script is missing: $setup" }
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $setup
Require-Success "Installing the bundled Zura MCP and Premiere panel"
Refresh-SessionPath
if (-not (Get-Command zura-premiere-mcp.cmd -ErrorAction SilentlyContinue)) { throw "Setup returned success but the MCP command is not available on PATH." }
if (@($plugins.installed | Where-Object { $_.pluginId -eq "zura-premiere-reels@oa-motion-software" }).Count -gt 0) {
  & $codex.Source plugin remove zura-premiere-reels@oa-motion-software
  Require-Success "Removing the retired OA Reels plugin after public setup succeeded"
}
Write-Host "Zura setup is complete. No application was restarted automatically. Follow the installer's specific restart instructions."
