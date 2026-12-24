# Install this local build per user alongside the two other practice editions.
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$app=Get-Content -LiteralPath (Join-Path $root '.secretary\latest.txt') -Raw
$app=(Resolve-Path -LiteralPath $app.Trim()).Path
$bin='Bellkeeper-Secretary.exe'
if ((Split-Path -Leaf $app) -ne $bin -or !$app.StartsWith((Join-Path $root '.secretary\build-'),[StringComparison]::OrdinalIgnoreCase)) { throw 'Build the Secretary edition first.' }
$sha=(Get-FileHash -LiteralPath $app -Algorithm SHA256).Hash
$dest=Join-Path $env:LOCALAPPDATA ('Bellkeeper\Secretary\'+$sha.Substring(0,12))
$target=Join-Path $dest $bin
if (!(Test-Path -LiteralPath $target)) {
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $app) 'Notices') -Recurse -Destination $dest
  Copy-Item -LiteralPath $app -Destination $target
}
if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $sha) { throw 'The installed executable does not match the build.' }
$shell=New-Object -ComObject WScript.Shell
$shortcut=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Bellkeeper Secretary.lnk'
$link=$shell.CreateShortcut($shortcut)
if ((Test-Path -LiteralPath $shortcut) -and !$link.TargetPath.StartsWith((Join-Path $env:LOCALAPPDATA 'Bellkeeper\Secretary\'),[StringComparison]::OrdinalIgnoreCase)) { throw 'An unrelated shortcut already uses that name.' }
$link.TargetPath=$target
$link.WorkingDirectory=$dest
$link.Description='Keumkang Desk with approval-based booking, cash receipts and daily office reports'
$link.IconLocation=$target+',0'
$link.Save()
if ($shell.CreateShortcut($shortcut).TargetPath -ne $target) { throw 'Shortcut check failed.' }
Write-Output $shortcut
Write-Output $target
Write-Output $sha
