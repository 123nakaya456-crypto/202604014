$port = 8080
$path = $PSScriptRoot

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host " [スマホ確認用] 高速デバッグサーバー起動中..." -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# 1. ローカルIPの取得
$ipList = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notmatch "(Loopback|Pseudo)" } | Select-Object -ExpandProperty IPAddress
$localIP = $ipList[0]

# 2. ローカルサーバーを別ウィンドウで起動 (簡易的なHTTPサーバー)
# ブラウザのセキュリティに関わらず動作を安定させるため、npx serve を推奨
# $pathに移動してから起動
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$path'; npx -y serve -l $port ."

Write-Host "1. ローカルサーバーがポート $port で起動しました。"
Write-Host "   (同じWi-Fi内であれば http://$localIP`:$port/ でもアクセス可能です)"
Write-Host ""

# 3. トンネル（localtunnel）の開通
Write-Host "2. 外部公開 URL (HTTPS) を発行中..." -ForegroundColor Yellow
Write-Host "   少し時間がかかる場合があります。URLが表示されたらスマホで開いてください。"
Write-Host ""

# localtunnel の実行
npx -y localtunnel --port $port
