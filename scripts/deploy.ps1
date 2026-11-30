# Upload the built Atlas (dist/atlas) to a static web host over FTPS.
#
#   .\scripts\deploy.ps1 -FtpHost ftp.clusterXXX.hosting.ovh.net -User myuser -RemoteDir www/strata
#
# Asks for the password interactively (never stored, never printed).
# Uses curl.exe (built into Windows 10+) with explicit TLS, reusing one connection.
# Optional: put defaults in scripts/deploy.config.ps1 (gitignored), e.g.
#   $FtpHost = "ftp.clusterXXX.hosting.ovh.net"; $User = "myuser"; $RemoteDir = "www/strata"

param(
  [string]$FtpHost,
  [string]$User,
  [string]$RemoteDir = "www/strata",
  [string]$Source = (Join-Path $PSScriptRoot "..\dist\atlas"),
  [switch]$PlainFtp  # only if the host does not support FTPS
)

$config = Join-Path $PSScriptRoot "deploy.config.ps1"
if (Test-Path $config) {
  $given = @{ FtpHost = $FtpHost; User = $User }
  . $config
  if ($given.FtpHost) { $FtpHost = $given.FtpHost }
  if ($given.User) { $User = $given.User }
}
if (-not $FtpHost -or -not $User) { throw "Give -FtpHost and -User (or create scripts/deploy.config.ps1)." }
$Source = (Resolve-Path $Source).Path
if (-not (Test-Path (Join-Path $Source "index.html"))) { throw "No built Atlas in $Source. Run: npm run atlas" }

$secure = Read-Host -AsSecureString "FTP password for $User@$FtpHost"
$pass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

$files = Get-ChildItem -Path $Source -Recurse -File
$cfg = New-Object System.Text.StringBuilder
$esc = { param($s) $s.Replace('\', '\\').Replace('"', '\"') }
[void]$cfg.AppendLine("user = `"$(& $esc "$User`:$pass")`"")
if (-not $PlainFtp) { [void]$cfg.AppendLine("ssl-reqd") }
[void]$cfg.AppendLine("ftp-create-dirs")
foreach ($f in $files) {
  $rel = $f.FullName.Substring($Source.Length).TrimStart('\').Replace('\', '/')
  [void]$cfg.AppendLine("upload-file = `"$(& $esc $f.FullName)`"")
  [void]$cfg.AppendLine("url = `"ftp://$FtpHost/$RemoteDir/$rel`"")
}
$tmp = New-TemporaryFile
try {
  [IO.File]::WriteAllText($tmp.FullName, $cfg.ToString())
  Write-Host "Uploading $($files.Count) files to ftp://$FtpHost/$RemoteDir ..."
  & curl.exe --silent --show-error --config $tmp.FullName
  if ($LASTEXITCODE -ne 0) { throw "curl failed with exit code $LASTEXITCODE" }
  Write-Host "Done."
} finally {
  Remove-Item $tmp.FullName -Force
  $pass = $null
}
