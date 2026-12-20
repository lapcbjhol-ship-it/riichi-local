@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
set "RIICHI_APP=%CD%"
set "CMD_NAME=%~1"
if not defined CMD_NAME set "CMD_NAME=setup"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "runtime\node.exe" goto ready
if not exist "windows\release.sha256" goto incomplete
set "RIICHI_APP=%CD%\dist\win-v1.0.0"
if exist "%RIICHI_APP%\runtime\node.exe" goto ready
if /I not "%CMD_NAME%"=="setup" goto incomplete
echo Preparing riichi-local v1.0.0 for Windows x64...
"%PS%" -NoLogo -NoProfile -NonInteractive -Command ^
 "$ErrorActionPreference='Stop'; $dir=$env:RIICHI_APP; $zip='riichi-local-win-x64.zip'; $dest=Join-Path $PWD $zip; $size=167300259; $hash=(Get-Content -LiteralPath 'windows\release.sha256' -Raw).Trim();" ^
 "if($hash -notmatch '^[a-f0-9]{64}$'){throw 'Missing release checksum'}; $url=[uri]('https://github.com/lapcbjhol-ship-it/riichi-local/releases/download/v1.0.0/'+$zip);" ^
 "$cache=[IO.Path]::GetDirectoryName($dir); [void][IO.Directory]::CreateDirectory($cache); $lock=[IO.File]::Open((Join-Path $cache 'setup.lock'),'OpenOrCreate','Write','None');" ^
 "try { if(Test-Path -LiteralPath $dir){throw 'Incomplete installation. Use a fresh checkout to avoid overwriting your files.'}; $download=-not (Test-Path -LiteralPath $dest -PathType Leaf);" ^
 "if($download){ $dest=Join-Path $cache ('riichi-'+$hash+'.zip.part'); $curl=$env:SystemRoot+'\System32\curl.exe';" ^
 "if(-not ($env:HTTPS_PROXY -or $env:ALL_PROXY)){try{$p=[Net.WebRequest]::GetSystemWebProxy().GetProxy($url); if($p -ne $url -and $p.IsLoopback -and $p.Scheme -eq 'http' -and -not $p.UserInfo){$env:HTTPS_PROXY=$p.GetLeftPart([UriPartial]::Authority)}}catch{}};" ^
 "for($attempt=1; $attempt -le 3; $attempt++){ $bytes=if([IO.File]::Exists($dest)){[IO.FileInfo]::new($dest).Length}else{0}; if($bytes -ge $size){break};" ^
 "Write-Output ('Downloading Windows bundle (160 MiB). Resume at byte '+$bytes+', attempt '+$attempt+'/3.');" ^
 "& $curl -q -fLsS --connect-timeout 25 --speed-limit 512 --speed-time 90 --proto '=https' --proto-redir '=https' --continue-at '-' --output $dest $url.AbsoluteUri;" ^
 "if($LASTEXITCODE -eq 0){break}; if($attempt -eq 3){throw 'Download paused. Run riichi.cmd setup again to resume, or place riichi-local-win-x64.zip next to riichi.cmd.'}}};" ^
 "$stream=[IO.File]::OpenRead($dest); $sha=[Security.Cryptography.SHA256]::Create(); try{$actual=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$sha.Dispose();$stream.Dispose()};" ^
 "if($actual -ne $hash){if($download){Remove-Item -LiteralPath $dest}; throw 'Release checksum mismatch'}; [void][Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem');" ^
 "[IO.Compression.ZipFile]::ExtractToDirectory($dest,$dir); if($download){Remove-Item -LiteralPath $dest} } finally {$lock.Dispose()}"
if errorlevel 1 goto failed
:ready
"%PS%" -NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; function Get-RiichiDigest([string]$file){$stream=[IO.File]::OpenRead($file);$sha=[Security.Cryptography.SHA256]::Create();try{[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$sha.Dispose();$stream.Dispose()}}; if((Get-RiichiDigest ([IO.Path]::Combine($env:RIICHI_APP,'runtime\node.exe'))) -ne 'e3be0545990c90995d7bf3a7af5d64af1f2e0fc1bbd9b79c27f7abc1e9676e50'){throw 'Node.js checksum mismatch'}"
if errorlevel 1 goto failed
if not exist "%RIICHI_APP%\windows\launcher.cjs" goto incomplete
if "%~1"=="" (
  "%RIICHI_APP%\runtime\node.exe" "%RIICHI_APP%\windows\launcher.cjs" setup
) else (
  "%RIICHI_APP%\runtime\node.exe" "%RIICHI_APP%\windows\launcher.cjs" %*
)
set "RESULT=%ERRORLEVEL%"
goto finish
:incomplete
echo Run riichi.cmd setup in a source checkout, or extract the complete Windows release.
:failed
set "RESULT=1"
:finish
popd
if "%~1"=="" pause
exit /b %RESULT%
