$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path ".\node_modules")) {
        npm install
    }
    Start-Process "http://localhost:5178"
    npm run dev
} finally {
    Pop-Location
}
