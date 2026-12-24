# Apaga LiveShopping: panel (5180), API (3001) y la base de datos de Docker.
# Los datos NO se borran: quedan guardados y vuelven al iniciar de nuevo.
# Mensajes sin acentos a proposito (PowerShell 5.1 lee mal los acentos en archivos sin BOM).

$root = Split-Path -Parent $PSScriptRoot

function Say([string]$text) { Write-Host "[LiveShopping] $text" }

foreach ($port in 5180, 3001) {
  $owners = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($procId in $owners) {
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    Say "Detenido proceso $procId (puerto $port)."
  }
  if (-not $owners) { Say "Puerto $port ya estaba libre." }
}

cmd /c "docker info >nul 2>&1"
if ($LASTEXITCODE -eq 0) {
  cmd /c "docker compose -f ""$root\docker-compose.yml"" stop db"
  Say 'Base de datos detenida (los datos se conservan).'
} else {
  Say 'Docker no estaba encendido; nada que detener ahi.'
}

Say 'Listo.'
Start-Sleep -Seconds 2
