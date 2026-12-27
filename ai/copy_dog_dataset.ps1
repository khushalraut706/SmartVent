
$ErrorActionPreference = "Stop"

$base = "C:\smartvent-project\ai\dataset"

foreach ($part in @("train", "valid", "test")) {

    $source = Join-Path $base "Dataset\$part"
    $target = Join-Path $base "Unified\$part"

    if (!(Test-Path $source)) {
        Write-Host "Missing source: $source" -ForegroundColor Red
        continue
    }

    New-Item -ItemType Directory -Path $target -Force | Out-Null

    $folders = Get-ChildItem -LiteralPath $source -Directory

    foreach ($folder in $folders) {

        $newName = "dog__" + $folder.Name.ToLower()
        $destination = Join-Path $target $newName

        New-Item -ItemType Directory -Path $destination -Force | Out-Null

        Write-Host "Copying $part : $newName" -ForegroundColor Cyan

        & robocopy $folder.FullName $destination /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP

        if ($LASTEXITCODE -ge 8) {
            Write-Host "Copy failed: $newName" -ForegroundColor Red
        }
        else {
            Write-Host "Copied successfully: $newName" -ForegroundColor Green
        }
    }
}

Write-Host "Dataset copy process finished." -ForegroundColor Yellow
