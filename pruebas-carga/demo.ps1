# Demo en vivo de la sustentación: ~2,5 min. Lanzar al empezar el bloque de pruebas.
#   cd pruebas-carga ; .\demo.ps1
# Despierta el backend, corre la carga corta y, al terminar, abre el reporte HTML en el navegador.
param([string]$Destino = "https://upc-track.onrender.com")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
. .\_env.ps1

$locust = ".\.venv\Scripts\locust.exe"
if (-not (Test-Path $locust)) { throw "Falta el entorno: python -m venv .venv ; .venv\Scripts\pip install -r requirements.txt" }
New-Item -ItemType Directory -Force resultados | Out-Null

Write-Host "Despertando el backend (puede tardar ~1 min si estaba dormido)..."
try { Invoke-RestMethod "$Destino/api/health" -TimeoutSec 120 | Out-Null; Write-Host "Backend despierto." }
catch { Write-Warning "El backend no respondió a /api/health: $($_.Exception.Message)" }

Write-Host "Iniciando demo: 15 VUs, ~2,5 min. El reporte se abre solo al terminar."
& $locust -f demo.py --headless --host $Destino --csv resultados/demo --html resultados/demo.html
$codigo = $LASTEXITCODE

$reporte = Join-Path $PSScriptRoot "resultados\demo.html"
if (Test-Path $reporte) { Start-Process $reporte } else { Write-Warning "No se generó el reporte." }
exit $codigo
