
$ErrorActionPreference = "Stop"

$base = "C:\smartvent-project\ai\dataset"

$selectedClasses = @(
    "dermatophilosis",
    "fmd",
    "healthy",
    "lumpy",
    "ringworm"
)

foreach ($part in @("train", "valid", "test")) {

    $sourceBase = Join-Path $base "Cow_Raw\$part"
    $targetBase = Join-Path $base "Unified\$part"

    New-Item -ItemType Directory -Path $targetBase -Force |
        Out-Null

    foreach ($class in $selectedClasses) {

        $source = Join-Path $sourceBase $class
        $newName = "cow__" + $class
        $destination = Join-Path $targetBase $newName

        if (!(Test-Path $source)) {
            Write-Host "Missing source: $source" -ForegroundColor Red
            continue
        }

        New-Item -ItemType Directory -Path $destination -Force |
            Out-Null

        Write-Host "Copying $part : $newName" -ForegroundColor Cyan

        & robocopy $source $destination /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP

        if ($LASTEXITCODE -ge 8) {
            Write-Host "COPY FAILED: $newName" -ForegroundColor Red
        }
        else {
            Write-Host "Copied successfully: $newName" -ForegroundColor Green
        }
    }
}

Write-Host "`nCow dataset copy process finished!" -ForegroundColor Yellow
