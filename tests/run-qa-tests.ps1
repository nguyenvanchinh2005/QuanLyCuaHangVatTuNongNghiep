$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$databaseName = 'vuonphotest_qa'
$qaServerPort = if ([string]::IsNullOrWhiteSpace($env:QA_TEST_PORT)) { '8001' } else { $env:QA_TEST_PORT }
$requiredVariables = @(
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'QA_CUSTOMER_USER',
  'QA_CUSTOMER_PASSWORD',
  'QA_ADMIN_USER',
  'QA_ADMIN_PASSWORD'
)

if ($env:DB_NAME -ne $databaseName) {
  throw "DB_NAME must be exactly $databaseName. No tests were started."
}
if ($env:DB_HOST -notin @('localhost', '127.0.0.1')) {
  throw 'DB_HOST must be localhost or 127.0.0.1. No tests were started.'
}
if ($env:DB_PORT -notmatch '^\d{1,5}$' -or [int]$env:DB_PORT -lt 1 -or [int]$env:DB_PORT -gt 65535) {
  throw 'Set DB_PORT explicitly to the local MySQL QA port. No tests were started.'
}
if ($qaServerPort -notmatch '^\d{1,5}$' -or [int]$qaServerPort -lt 1 -or [int]$qaServerPort -gt 65535) {
  throw 'QA_TEST_PORT must be a valid TCP port. No tests were started.'
}
foreach ($name in $requiredVariables) {
  if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name, 'Process'))) {
    throw "Set $name in this PowerShell session. No tests were started."
  }
}

$occupiedPort = Get-NetTCPConnection -LocalPort ([int]$qaServerPort) -State Listen -ErrorAction SilentlyContinue
if ($occupiedPort) {
  throw "QA test port $qaServerPort is already in use. Choose another unused port with QA_TEST_PORT; the runner will not reuse an existing server."
}

$environmentNames = @(
  'PLAYWRIGHT_RUN_QA_E2E',
  'PLAYWRIGHT_RUN_QA_API',
  'PLAYWRIGHT_BASE_URL',
  'PLAYWRIGHT_SERVER_PORT',
  'PLAYWRIGHT_BLOB_OUTPUT_DIR',
  'PLAYWRIGHT_MERGE_REPORTS',
  'QA_ALLOW_DB_MUTATION',
  'QA_BASELINE_CONFIRM',
  'PLAYWRIGHT_OUTPUT_DIR',
  'PLAYWRIGHT_HTML_OUTPUT_DIR'
)
$previousEnvironment = @{}
foreach ($name in $environmentNames) {
  $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$previousLocation = Get-Location
$phaseResults = @()
$overallExitCode = 0
$writePhaseStarted = $false
$reportRunId = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$blobReportRoot = Join-Path 'test-results' "qa-blob-reports\$reportRunId"
$mergeInputDirectory = Join-Path $blobReportRoot 'merge-input'

try {
  Set-Location $projectRoot
  $env:PLAYWRIGHT_RUN_QA_E2E = '1'
  $env:PLAYWRIGHT_RUN_QA_API = '1'
  $env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:$qaServerPort"
  $env:PLAYWRIGHT_SERVER_PORT = $qaServerPort
  $env:QA_ALLOW_DB_MUTATION = '1'
  $env:QA_BASELINE_CONFIRM = $databaseName

  Write-Host "Verifying target and baseline for $databaseName (read-only)..."
  & php server/scripts/reset-test-db.php --verify
  if ($LASTEXITCODE -ne 0) {
    throw 'QA baseline verification failed. No test phase was started.'
  }
  New-Item -ItemType Directory -Path $mergeInputDirectory -Force | Out-Null

  $phases = @(
    @{
      Name = 'Group 1 - Read-only API, UI and mocks'
      Id = 'group-1-readonly-ui'
      Paths = @('tests/ui', 'tests/external/ai.spec.js')
      Projects = @('--project', 'Desktop Chrome', '--project', 'Mobile Safari')
    },
    @{
      Name = 'Group 2 - Security and negative validation'
      Id = 'group-2-security'
      Paths = @('tests/api/security.spec.js', 'tests/api/role-write-denial.spec.js', 'tests/api-authorization.spec.js')
      Projects = @('--project', 'Desktop Chrome')
    },
    @{
      Name = 'Group 3 - QA DB writes, CRUD and transactions'
      Id = 'group-3-db-writes'
      Paths = @('tests/integration')
      Projects = @('--project', 'Desktop Chrome')
    }
  )

  foreach ($phase in $phases) {
    Write-Host "`n========== $($phase.Name) =========="
    if ($phase.Id -eq 'group-3-db-writes') {
      $writePhaseStarted = $true
    }
    $env:PLAYWRIGHT_OUTPUT_DIR = "test-results\$($phase.Id)"
    $env:PLAYWRIGHT_HTML_OUTPUT_DIR = "playwright-report\$($phase.Id)"
    $phaseBlobDirectory = Join-Path $blobReportRoot $phase.Id
    $env:PLAYWRIGHT_BLOB_OUTPUT_DIR = $phaseBlobDirectory
    $arguments = @('playwright', 'test') + $phase.Paths + $phase.Projects + @('--workers=1')
    & npx.cmd @arguments
    $phaseExitCode = $LASTEXITCODE
    $phaseBlobReports = Get-ChildItem -LiteralPath $phaseBlobDirectory -Filter '*.zip' -File -ErrorAction SilentlyContinue
    foreach ($blobReport in $phaseBlobReports) {
      Copy-Item -LiteralPath $blobReport.FullName -Destination (
        Join-Path $mergeInputDirectory "$($phase.Id)-$($blobReport.Name)"
      )
    }
    $phaseResults += [pscustomobject]@{
      Name = $phase.Name
      ExitCode = $phaseExitCode
    }
    if ($phaseExitCode -eq 0) {
      Write-Host "$($phase.Name): completed successfully."
    } else {
      Write-Warning "$($phase.Name): Playwright exited with code $phaseExitCode. Continuing to the next group."
    }
  }

  $blobReportsToMerge = Get-ChildItem -LiteralPath $mergeInputDirectory -Filter '*.zip' -File
  if ($blobReportsToMerge.Count -gt 0) {
    Write-Host "`n========== Merging reports from all completed groups =========="
    $env:PLAYWRIGHT_MERGE_REPORTS = '1'
    $env:PLAYWRIGHT_HTML_OUTPUT_DIR = 'playwright-report\combined'
    $mergeArguments = @(
      'playwright',
      'merge-reports',
      '--config',
      'playwright.config.js',
      $mergeInputDirectory
    )
    & npx.cmd @mergeArguments
    if ($LASTEXITCODE -ne 0) {
      $overallExitCode = 1
      Write-Warning 'Could not generate the combined HTML report.'
    } else {
      Write-Host 'Combined HTML report: playwright-report\combined'
      Write-Host 'View it with: npx playwright show-report .\playwright-report\combined --host 127.0.0.1 --port 9323'
    }
  } else {
    $overallExitCode = 1
    Write-Warning 'No Playwright blob reports were created; the combined HTML report is unavailable.'
  }

  Write-Host "`n========== Run summary =========="
  $phaseResults | Format-Table -AutoSize
  if ($phaseResults.ExitCode | Where-Object { $_ -ne 0 }) {
    $overallExitCode = 1
  }
} finally {
  if ($writePhaseStarted) {
    Write-Host "`nRestoring QA database to its verified baseline..."
    & php server/scripts/reset-test-db.php --reset
    if ($LASTEXITCODE -ne 0) {
      $overallExitCode = 1
      Write-Warning 'Final QA baseline restore failed. Inspect the QA database before running more tests.'
    }
  }
  Set-Location $previousLocation
  foreach ($name in $environmentNames) {
    [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
  }
}

if ($overallExitCode -ne 0) {
  exit $overallExitCode
}
