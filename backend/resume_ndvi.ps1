$ErrorActionPreference = 'Stop'
$PSDefaultParameterValues['Out-File:Encoding'] = 'utf8'
$PSDefaultParameterValues['Add-Content:Encoding'] = 'utf8'
Set-Location -LiteralPath $PSScriptRoot
$logPath = Join-Path $PSScriptRoot 'data/ndvi-progress.log'
$statusPath = Join-Path $PSScriptRoot 'data/ndvi-download-status.json'
$pythonPath = Join-Path $PSScriptRoot '.test-venv/Scripts/python.exe'
$env:PYTHONIOENCODING = 'utf-8'
function Write-DownloadStatus($state, $attempt, $code) {
    @{ state = $state; attempt = $attempt; exit_code = $code; updated_at = (Get-Date).ToString('o'); runner_pid = $PID; period = '2019-2025' } |
        ConvertTo-Json | Set-Content -LiteralPath $statusPath -Encoding UTF8
}
try {
    for ($attempt = 1; $attempt -le 40; $attempt++) {
        Write-DownloadStatus 'running' $attempt $null
        Add-Content -LiteralPath $logPath -Value "$(Get-Date -Format o) tur=$attempt basladi"
        & $pythonPath -u -m app.data.fetch >> $logPath 2>&1
        $fetchCode = $LASTEXITCODE
        if ($fetchCode -eq 0) {
            Write-DownloadStatus 'completed' $attempt 0
            Add-Content -LiteralPath $logPath -Value "$(Get-Date -Format o) INDIRME TAMAMLANDI; kalite raporunu kontrol edin."
            exit 0
        }
        if ($attempt -lt 40) {
            Write-DownloadStatus 'waiting_retry' $attempt $fetchCode
            Add-Content -LiteralPath $logPath -Value "$(Get-Date -Format o) Eksikler var; 5 dakika sonra yeniden denenecek."
            Start-Sleep -Seconds 300
        }
    }
    Write-DownloadStatus 'stopped_retry_limit' 40 $fetchCode
} catch {
    Write-DownloadStatus 'failed' $attempt 1
    Add-Content -LiteralPath $logPath -Value "$(Get-Date -Format o) runner error: $($_.Exception.Message)"
    exit 1
}
