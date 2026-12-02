$ErrorActionPreference = 'Stop'

Write-Host 'ColorMyHome quality gate' -ForegroundColor Cyan
Write-Host "Node: $(node --version)"
Write-Host "npm:  $(npm --version)"

$minimumNode = [version]'22.23.5'
$nodeRaw = (node -p "process.versions.node").Trim()
$nodeVersion = [version]$nodeRaw
if ($nodeVersion -lt $minimumNode) {
  throw "Node.js $minimumNode or newer is required by package.json. Found $nodeVersion. Recommended: Node.js 26 LTS."
}

npm run check
if ($LASTEXITCODE -ne 0) { throw 'JavaScript syntax check failed.' }

npm run verify
if ($LASTEXITCODE -ne 0) { throw 'Static HTML/assets verification failed.' }

npm test
if ($LASTEXITCODE -ne 0) { throw 'Automated API/regression tests failed.' }

Write-Host 'All configured quality gates passed.' -ForegroundColor Green
