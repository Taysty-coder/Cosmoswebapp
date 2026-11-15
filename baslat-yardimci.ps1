# baslat.bat tarafindan cagrilir. Dosya ASCII tutulur (Windows PowerShell 5.1
# BOM'suz dosyayi ANSI okur).
#   -Kapat   : 8000 ve 5173 portlarini dinleyen eski surecleri kapatir.
#   -Denetle : backend ve frontend'in acilmasini bekler, eski backend'i ayirt eder.
param(
  [switch]$Kapat,
  [switch]$Denetle,
  [int]$BackendPort = 8000,
  [int]$FrontendPort = 5173
)

$ErrorActionPreference = 'SilentlyContinue'

function Get-PortOwners([int]$Port) {
  # netstat ciktisindaki durum sozcugu dile gore degisebilir; bu sorgu degismez.
  @(Get-NetTCPConnection -State Listen -LocalPort $Port |
      Select-Object -ExpandProperty OwningProcess -Unique |
      Where-Object { $_ -gt 4 })
}

function Stop-Tree([int]$ProcessId) {
  # uvicorn --reload: soketi acan ust surec olmus olabilir, port alt surecte
  # acik kalir. Bu yuzden once cocuklar, sonra surecin kendisi kapatilir.
  Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" |
    ForEach-Object { Stop-Tree $_.ProcessId }
  & taskkill.exe /F /T /PID $ProcessId 2>&1 | Out-Null
}

if ($Kapat) {
  # Onceki calistirmadan kalan iki terminal penceresi (ve altlarindaki surecler).
  foreach ($title in 'ASTRA Backend*', 'COSMIC Frontend*') {
    & taskkill.exe /F /T /FI "WINDOWTITLE eq $title" 2>&1 | Out-Null
  }

  $closed = @()
  foreach ($port in $BackendPort, $FrontendPort) {
    foreach ($owner in (Get-PortOwners $port)) {
      Stop-Tree $owner
      $closed += "$port (PID $owner)"
    }
  }

  # Portlarin gercekten bosalmasini bekle (en cok 5 sn).
  $busy = @()
  for ($i = 0; $i -lt 10; $i++) {
    $busy = @($BackendPort, $FrontendPort | Where-Object { (Get-PortOwners $_).Count -gt 0 })
    if ($busy.Count -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }

  if ($closed.Count -gt 0) {
    Write-Host ("Eski surec kapatildi: " + ($closed -join ', '))
  }
  if ($busy.Count -gt 0) {
    Write-Host ("HATA: Port hala dolu: " + ($busy -join ', ') + ". Ilgili pencereyi elle kapat.")
    exit 1
  }
  exit 0
}

function Get-Status([string]$Url) {
  try {
    return [int](Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3).StatusCode
  } catch {
    if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
    return 0
  }
}

function Wait-Status([string]$Url, [int]$Seconds) {
  $status = 0
  for ($i = 0; $i -lt $Seconds; $i++) {
    $status = Get-Status $Url
    if ($status -ne 0) { break }
    Start-Sleep -Seconds 1
  }
  return $status
}

if ($Denetle) {
  $api = "http://127.0.0.1:$BackendPort"

  $health = Wait-Status "$api/api/health" 40
  if ($health -eq 200) {
    Write-Host "Backend hazir."
    $future = Get-Status "$api/api/future/countries"
    if ($future -eq 404) {
      Write-Host "UYARI: Eski backend calisiyor (/api/future/countries 404)."
      Write-Host "       Gelecek Lab ve Bulgular acilmaz. Backend penceresini kapatip baslat.bat'i yeniden calistir."
    } elseif ($future -ne 200) {
      Write-Host "UYARI: /api/future/countries HTTP $future dondu."
    }
  } else {
    Write-Host "UYARI: Backend 40 sn icinde yanit vermedi (HTTP $health). 'ASTRA Backend' penceresindeki hataya bak."
  }

  $front = Wait-Status "http://localhost:$FrontendPort/" 30
  if ($front -eq 200) {
    Write-Host "Frontend hazir."
  } else {
    Write-Host "UYARI: Frontend 30 sn icinde yanit vermedi. 'COSMIC Frontend' penceresindeki hataya bak."
  }
  exit 0
}
