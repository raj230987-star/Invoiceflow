<#
.SYNOPSIS
    Creates the InvoiceFlow PostgreSQL databases (invoiceflow, invoiceflow_test) if they do not exist.

.DESCRIPTION
    Uses psql from a local PostgreSQL install. You will be prompted for the
    password unless PGPASSWORD is set or a pgpass.conf entry exists.
    Compatible with Windows PowerShell 5.1 and PowerShell 7+.

.EXAMPLE
    .\scripts\setup-db.ps1
.EXAMPLE
    .\scripts\setup-db.ps1 -User postgres -Host localhost -Port 5432
#>
[CmdletBinding()]
param(
    [string]$User = "postgres",

    # $Host is a reserved automatic variable in PowerShell, so the variable is
    # $DbHost while the parameter can still be passed as -Host.
    [Alias("Host")]
    [string]$DbHost = "localhost",

    [int]$Port = 5432
)

$ErrorActionPreference = "Stop"
$databases = @("invoiceflow", "invoiceflow_test")

$psql = Get-Command psql -ErrorAction SilentlyContinue
if ($null -eq $psql) {
    Write-Host "ERROR: 'psql' was not found on PATH." -ForegroundColor Red
    Write-Host "Install PostgreSQL for Windows, then add its bin folder to PATH, typically:"
    Write-Host "    C:\Program Files\PostgreSQL\<version>\bin   (for example C:\Program Files\PostgreSQL\16\bin)"
    Write-Host "For the current session only you can run:"
    Write-Host '    $env:Path += ";C:\Program Files\PostgreSQL\16\bin"'
    Write-Host "Alternatively start Postgres in Docker: docker compose -f docker-compose.dev.yml up -d"
    exit 1
}

Write-Host "Using psql at $($psql.Source)"
Write-Host "Connecting to ${DbHost}:${Port} as '$User'..."

foreach ($db in $databases) {
    $exists = & psql -U $User -h $DbHost -p $Port -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: could not connect to PostgreSQL (check that the service is running and the password is correct)." -ForegroundColor Red
        exit 1
    }

    if ("$exists".Trim() -eq "1") {
        Write-Host "Database '$db' already exists - skipping." -ForegroundColor Yellow
    }
    else {
        & psql -U $User -h $DbHost -p $Port -d postgres -c "CREATE DATABASE $db;"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "ERROR: failed to create database '$db'." -ForegroundColor Red
            exit 1
        }
        Write-Host "Created database '$db'." -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "Done. Set DATABASE_URL and TEST_DATABASE_URL in backend\.env, for example:"
Write-Host "    DATABASE_URL=postgresql://${User}:<password>@${DbHost}:${Port}/invoiceflow"
Write-Host "    TEST_DATABASE_URL=postgresql://${User}:<password>@${DbHost}:${Port}/invoiceflow_test"
