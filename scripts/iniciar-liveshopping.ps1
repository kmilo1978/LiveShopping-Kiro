# Inicia LiveShopping completo y abre el navegador: base de datos (Docker), API (3001) y panel (5180).
# Se puede ejecutar las veces que quieras: lo que ya esta encendido no se vuelve a iniciar.
# Mensajes sin acentos a proposito (PowerShell 5.1 lee mal los acentos en archivos sin BOM).

$ErrorActionPreference = 'Stop'
$root   = Split-Path -Parent $PSScriptRoot
$app    = Join-Path $root 'app'
$logDir = Join-Path $env:LOCALAPPDATA 'LiveShoppingKiro\logs'
$url    = 'http://localhost:5180'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Say([string]$text) { Write-Host "[LiveShopping] $text" }
function Test-Port([int]$port) { [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) }
function Test-Docker { cmd /c "docker info >nul 2>&1"; return ($LASTEXITCODE -eq 0) }

function Start-Background([string]$name, [string]$command) {
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $command -WorkingDirectory $app -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir "$name.out.log") -RedirectStandardError (Join-Path $logDir "$name.err.log")
}

function Wait-Until([scriptblock]$check, [int]$seconds, [string]$what) {
  for ($i = 0; $i -lt $seconds; $i++) {
    if (& $check) { return }
    Start-Sleep -Seconds 1
  }
  throw "No se logro: $what (esperamos $seconds segundos). Revisa los registros en $logDir"
}

try {
  if (-not (Test-Path (Join-Path $root '.env'))) {
    throw "Falta el archivo .env en $root. Copia .env.example a .env y completa los valores."
  }

  # 1) Docker Desktop
  if (-not (Test-Docker)) {
    Say 'Iniciando Docker Desktop (puede tardar un par de minutos)...'
    $dockerExe = @("$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe") |
      Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $dockerExe) { throw 'No encontre Docker Desktop. Instalalo o abrelo manualmente.' }
    Start-Process $dockerExe
    Wait-Until { Test-Docker } 240 'que Docker Desktop estuviera listo'
  }

  # 2) Base de datos
  Say 'Encendiendo la base de datos...'
  cmd /c "docker compose -f ""$root\docker-compose.yml"" up -d --wait db"
  if ($LASTEXITCODE -ne 0) { throw 'La base de datos no arranco. Revisa que el puerto 5433 este libre.' }

  Push-Location $app
  try {
    Say 'Verificando migraciones...'
    cmd /c "pnpm db:migrate"
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las migraciones.' }
  } finally { Pop-Location }

  # 3) API y panel
  if (Test-Port 3001) { Say 'API ya estaba encendida (3001).' } else { Say 'Iniciando API...'; Start-Background 'api' 'pnpm api' }
  if (Test-Port 5180) { Say 'Panel ya estaba encendido (5180).' } else { Say 'Iniciando panel...'; Start-Background 'web' 'pnpm dev' }

  Wait-Until {
    try { (Invoke-WebRequest "$url/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false }
  } 90 'que el panel y la API respondieran'

  Say "Listo. Abriendo $url"
  Start-Process $url
  Start-Sleep -Seconds 2
}
catch {
  Write-Host ''
  Write-Host "[LiveShopping] ERROR: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Presiona Enter para cerrar esta ventana.'
  [void](Read-Host)
  exit 1
}
