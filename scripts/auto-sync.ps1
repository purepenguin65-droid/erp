# Polls for file changes and auto-commits + pushes to GitHub.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/auto-sync.ps1

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

if (-not (Test-Path ".git")) {
    Write-Host "Git repository not found." -ForegroundColor Red
    exit 1
}

try {
    $remote = git remote get-url origin 2>$null
} catch {
    Write-Host "Git remote 'origin' not set." -ForegroundColor Red
    exit 1
}

Write-Host "Auto-sync started: $Root" -ForegroundColor Cyan
Write-Host "Remote: $remote" -ForegroundColor Cyan
Write-Host "Checking every 15 seconds. Press Ctrl+C to stop." -ForegroundColor Yellow

$intervalSeconds = 15

while ($true) {
    $status = git status --porcelain 2>$null
    if ($status) {
        Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Changes detected." -ForegroundColor Green
        git add -A
        $msg = "auto-sync: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
        git commit -m $msg 2>&1 | ForEach-Object { Write-Host $_ }
        if ($LASTEXITCODE -eq 0) {
            git push origin HEAD 2>&1 | ForEach-Object { Write-Host $_ }
            if ($LASTEXITCODE -eq 0) {
                Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Pushed to GitHub." -ForegroundColor Green
            } else {
                Write-Host "Push failed. Run 'gh auth login' or check credentials." -ForegroundColor Red
            }
        }
    }
    Start-Sleep -Seconds $intervalSeconds
}
