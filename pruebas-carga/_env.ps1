# Carga las variables de .env.demo (usuarios y claves de prueba) en el entorno de la sesión.
# .env.demo no se versiona: copiar .env.demo.ejemplo y completar las claves.
$archivo = Join-Path $PSScriptRoot ".env.demo"
if (-not (Test-Path $archivo)) {
    throw "Falta $archivo. Copia .env.demo.ejemplo a .env.demo y completa las claves."
}
Get-Content $archivo | ForEach-Object {
    if ($_ -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') {
        Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2].Trim('"')
    }
}
