# One-time or manual push to GitHub
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

git add -A
$status = git status --porcelain
if (-not $status) {
    Write-Host "No changes to push."
    exit 0
}

$msg = if ($args.Count -gt 0) { $args[0] } else { "update: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" }
git commit -m $msg
git push origin HEAD
Write-Host "Done."
