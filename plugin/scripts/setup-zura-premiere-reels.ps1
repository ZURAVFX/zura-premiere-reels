$ErrorActionPreference = "Stop"
# Use this host's built-in modules even when the caller is PowerShell 7.
$env:PSModulePath = "$PSHOME\Modules;$env:PSModulePath"

$pluginRoot = Split-Path -Parent $PSScriptRoot
$bundlePath = Join-Path $pluginRoot "assets\zura-premiere-mcp-source.zip"
if (-not (Test-Path -LiteralPath $bundlePath -PathType Leaf)) {
  throw "Bundled Zura Premiere MCP source was not found: $bundlePath"
}

$localAppData = $env:LOCALAPPDATA
if (-not $localAppData) { throw "LOCALAPPDATA is not set; cannot choose a per-user install location." }
$installRoot = Join-Path $localAppData "Adobe\ZuraPremiereReelsMCP"
New-Item -ItemType Directory -Force -Path $installRoot | Out-Null

$bundleHash = (Get-FileHash -LiteralPath $bundlePath -Algorithm SHA256).Hash.ToLowerInvariant()
$manifestPath = Join-Path $pluginRoot "assets\zura-premiere-mcp-source.manifest.json"
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw "The bundled MCP source manifest is missing: $manifestPath" }
$bundleManifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($bundleManifest.source_repository -ne "https://github.com/ZURAVFX/zura-premiere-mcp" -or
    $bundleManifest.source_commit -notmatch "^[a-f0-9]{40}$" -or
    $bundleManifest.bundled_source_sha256 -ne $bundleHash -or
    $bundleManifest.bundled_source_bytes -ne (Get-Item -LiteralPath $bundlePath).Length) {
  throw "The bundled MCP source does not match its pinned repository/commit and SHA-256 manifest. Do not install a replacement package."
}
$sourceRoot = Join-Path $installRoot ("plugin-source-" + $bundleHash.Substring(0, 16))
$packagePath = Join-Path $sourceRoot "package.json"
if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) {
  New-Item -ItemType Directory -Force -Path $sourceRoot | Out-Null
  Expand-Archive -LiteralPath $bundlePath -DestinationPath $sourceRoot -Force
}

if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) {
  throw "The bundled source did not contain package.json after extraction."
}
$package = Get-Content -LiteralPath $packagePath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($package.name -ne "zura-premiere-mcp") {
  throw "Unexpected MCP package '$($package.name)' in the bundled source."
}
if ($package.version -ne $bundleManifest.source_package_version) { throw "Bundled MCP package version differs from the source manifest." }

$installer = Join-Path $sourceRoot "scripts\install-zura-premiere-mcp.ps1"
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
  throw "The bundled installer was not found: $installer"
}
& $installer -PluginManaged
if (-not $?) { throw "The Zura Premiere MCP installer failed." }
& node.exe (Join-Path $PSScriptRoot "configure-plugin-mcp.mjs") $pluginRoot
if ($LASTEXITCODE -ne 0) { throw "Could not configure the plugin-managed MCP with absolute runtime paths." }
