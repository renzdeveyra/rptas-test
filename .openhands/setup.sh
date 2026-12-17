New-Item -ItemType Directory -Force -Path ".openhands" | Out-Null

$script = @(
  '#!/usr/bin/env bash'
  'set -e'
  'mkdir -p "$HOME/.local/bin"'
  'curl -fsSL https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.sh | bash -s -- --skip-config --dir="$HOME/.local/bin"'
) -join "`n"

[System.IO.File]::WriteAllText(
  (Join-Path (Get-Location) ".openhands\setup.sh"),
  "$script`n",
  [System.Text.UTF8Encoding]::new($false)
)