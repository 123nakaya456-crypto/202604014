$path = $PSScriptRoot
Set-Location -Path $path

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host " GitHub 同期プロセス開始..." -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. 変更内容を確認
git status

Write-Host ""
Write-Host "上記の内容をコミットし、GitHubにプッシュします。" -ForegroundColor Yellow

# 2. git add
git add .

# 3. git commit (時刻をメッセージに入れて自動化)
$timestamp = Get-Date -Format "yyyy/MM/dd HH:mm:ss"
git commit -m "Update from Antigravity ($timestamp)"

# 4. git push
git push

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "  ✅ GitHub への同期が完了しました！" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host "スマホ側のブラウザを更新して、変更が反映されたか確認してください。"
