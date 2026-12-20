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
 "$ErrorActionPreference='Stop'; function Get-RiichiDigest([string]$file){$stream=[IO.File]::OpenRead($file);$sha=[Security.Cryptography.SHA256]::Create();try{[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$sha.Dispose();$stream.Dispose()}}; $dir=$env:RIICHI_APP; $zip='riichi-local-win-x64.zip'; $dest=Join-Path $PWD $zip; $hash=(Get-Content -LiteralPath 'windows\release.sha256' -Raw).Trim(); if($hash -notmatch '^[a-f0-9]{64}$'){throw 'Missing release checksum'};" ^
 "if(Test-Path -LiteralPath $dir){throw 'Incomplete installation. Use a fresh checkout to avoid overwriting your files.'}; if(-not (Test-Path -LiteralPath $dest -PathType Leaf)){ $dest=Join-Path ([IO.Path]::GetTempPath()) ('riichi-'+[guid]::NewGuid().ToString('N')+'.zip'); $temp=$true };" ^
 "try {if($temp){& ($env:SystemRoot+'\System32\curl.exe') -q -fLsS --connect-timeout 25 --retry 2 --max-time 900 --proto '=https' --proto-redir '=https' -o $dest ('https://github.com/lapcbjhol-ship-it/riichi-local/releases/download/v1.0.0/'+$zip); if($LASTEXITCODE){throw 'Release download failed. Place riichi-local-win-x64.zip next to riichi.cmd and retry.'}}; if((Get-RiichiDigest $dest) -ne $hash){throw 'Release checksum mismatch'}; [void][Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem'); [IO.Compression.ZipFile]::ExtractToDirectory($dest,$dir)} finally {if($temp -and (Test-Path -LiteralPath $dest -PathType Leaf)){Remove-Item -LiteralPath $dest}}"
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
