# Installs the newest Medsis on Windows, for you only:  irm https://rohans358.github.io/medsis/install.ps1 | iex
& {
  $ErrorActionPreference = 'Stop'
  $releases = 'https://github.com/RohanS358/medsis/releases'
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Medsis needs 64-bit Windows 10 or newer.' }
  # curl.exe is a part of Windows 10 and 11. It shows how far it is.
  $tag = (curl.exe -fsSLo NUL -w '%{url_effective}' "$releases/latest") -replace '.*/', ''
  if ($tag -notmatch '^v\d+\.\d+\.\d+$') { throw "The newest version could not be found at $releases" }
  $version = $tag.Substring(1); $file = "Medsis-$version-win-x64.exe"
  $dir = Join-Path ([IO.Path]::GetTempPath()) "medsis-install-$([Guid]::NewGuid())"; New-Item -ItemType Directory $dir | Out-Null
  try {
    Write-Host "Downloading Medsis $version, about 700 MB"
    $setup = Join-Path $dir $file
    curl.exe -fL --retry 3 --progress-bar -o $setup "$releases/download/$tag/$file"
    if ($LASTEXITCODE) { throw 'The download did not work. Nothing was installed. Please try again.' }
    $sum = (curl.exe -fsSL "$releases/download/$tag/SHA256SUMS-windows.txt" | Where-Object { $_.EndsWith("  $file") }) -split ' ' | Select-Object -First 1
    if (-not $sum -or (Get-FileHash $setup -Algorithm SHA256).Hash -ne $sum) { throw 'The download is damaged. Nothing was installed. Please try again.' }
    Write-Host 'Installing'
    $done = Start-Process $setup -ArgumentList '/S' -Wait -PassThru
    if ($done.ExitCode) { throw "The installer stopped with code $($done.ExitCode)." }
    Write-Host "Medsis $version is installed. Open it from the Start menu."
    Write-Host 'The first time it opens, it downloads its AI by itself: 2.7 GB, once.'
  } finally { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue }
}
