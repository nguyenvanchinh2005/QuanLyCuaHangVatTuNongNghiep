$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$phpCommand = Get-Command php -ErrorAction SilentlyContinue

if ($phpCommand) {
  $phpExe = $phpCommand.Source
} else {
  $packagesRoot = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
  $phpPackage = Get-ChildItem -LiteralPath $packagesRoot -Directory -Filter 'PHP.PHP.8.4_*' -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
  if (-not $phpPackage) {
    throw 'PHP CLI not found. Install PHP or add php.exe to PATH.'
  }
  $phpExe = Join-Path $phpPackage.FullName 'php.exe'
}

$phpNoConsole = Join-Path (Split-Path -Parent $phpExe) 'php-win.exe'
if (Test-Path -LiteralPath $phpNoConsole) {
  $phpExe = $phpNoConsole
}

$jobScript = Join-Path $projectRoot 'server\scripts\process-order-automation.php'
if (-not (Test-Path -LiteralPath $jobScript)) {
  throw "Order processing script not found: $jobScript"
}

$taskName = 'VuonPho-Order-Automation'
$action = New-ScheduledTaskAction -Execute $phpExe -Argument "`"$jobScript`"" -WorkingDirectory $projectRoot
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Auto-confirm COD and cancel unpaid VNPay orders after their time limits.' -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Host "Registered task $taskName to run every minute for the current Windows account."

