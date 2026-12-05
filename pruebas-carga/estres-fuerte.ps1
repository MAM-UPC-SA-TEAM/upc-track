# Estrés fuerte (NO se corre en la sustentación): busca el punto de quiebre de Render + Neon.
#   cd pruebas-carga ; .\estres-fuerte.ps1                       (25 → 250 VUs, +25 cada 60 s, ~10 min)
#   .\estres-fuerte.ps1 -Maximo 400 -Paso 50                      (más agresivo)
# Se detiene solo si el error acumulado supera -AbortarError (5 % por defecto).
# Cuidado con la cuota gratis de Render/Neon y con que el cuello de botella sea tu propio internet.
param(
    [int]$Inicio = 25,
    [int]$Paso = 25,
    [int]$Maximo = 250,
    [double]$AbortarError = 0.05,
    [string]$Destino = "https://upc-track.onrender.com"
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
. .\_env.ps1

$locust = ".\.venv\Scripts\locust.exe"
if (-not (Test-Path $locust)) { throw "Falta el entorno: python -m venv .venv ; .venv\Scripts\pip install -r requirements.txt" }
New-Item -ItemType Directory -Force resultados | Out-Null

$escalones = [math]::Floor(($Maximo - $Inicio) / $Paso) + 1
Write-Host "Estrés fuerte contra $Destino"
Write-Host "  $Inicio → $Maximo VUs, +$Paso cada 60 s = ~$escalones min. Aborta si el error supera $([math]::Round($AbortarError*100)) %."
Write-Host "  Escribe ubicaciones reales en la base de datos (Neon)."
if ((Read-Host "¿Continuar? (s/n)") -ne "s") { return }

$env:UPC_VUS_INICIO = $Inicio
$env:UPC_VUS_PASO = $Paso
$env:UPC_VUS_MAX = $Maximo
$env:UPC_ABORTAR_ERROR = $AbortarError

Invoke-RestMethod "$Destino/api/health" -TimeoutSec 120 | Out-Null
& $locust -f estres.py --headless --host $Destino --csv resultados/estres-fuerte --html resultados/estres-fuerte.html --csv-full-history
Start-Process (Join-Path $PSScriptRoot "resultados\estres-fuerte.html")
