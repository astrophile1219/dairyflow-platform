param(
    [string]$MysqlDirectory = "$env:ProgramFiles\MySQL\MySQL Server 8.0",
    [string]$JavaDirectory = $env:JAVA_HOME,
    [switch]$ShowLogin,
    [switch]$BackendOnly,
    [switch]$SimulateSms,
    [switch]$EnableAndroidSms,
    [switch]$RestartApi,
    [switch]$OpenDashboard
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$runtime = Join-Path $PSScriptRoot '.local\centre'
New-Item -Path $runtime -ItemType Directory -Force | Out-Null
$databasePort = 33317
$databaseName = 'dairyflow_centre'
$destination = "jdbc:mysql://127.0.0.1:$databasePort/$databaseName"
$mysql = Join-Path $MysqlDirectory 'bin\mysqld.exe'
$data = Join-Path $runtime 'mysql'
$marker = Join-Path $runtime 'provisioned'
$credentialPath = Join-Path $runtime 'credentials.xml'

function New-LocalSecret {
    $bytes = New-Object byte[] 24
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes)
}

function Test-Port([int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $Port); return $true }
    catch { return $false }
    finally { $client.Dispose() }
}

if ($EnableAndroidSms -and $SimulateSms) { throw 'Choose simulated or live SMS, never both.' }
if (!(Test-Path $credentialPath)) {
    if ($ShowLogin) { throw 'Start the centre once to create its first administrator.' }
    if ((Test-Path $data) -or (Test-Path $marker)) { throw "Missing $credentialPath. Restore this centre's credentials before starting." }
    $accounts = @{
        Database = [PSCredential]::new('dairy_local', (ConvertTo-SecureString (New-LocalSecret) -AsPlainText -Force))
        Admin = [PSCredential]::new('admin@dairyflow.local', (ConvertTo-SecureString (New-LocalSecret) -AsPlainText -Force))
        Root = [PSCredential]::new('root', (ConvertTo-SecureString (New-LocalSecret) -AsPlainText -Force))
    }
    $accounts | Export-Clixml -Path $credentialPath
}
$accounts = Import-Clixml $credentialPath
if ($ShowLogin) {
    Write-Output $accounts.Admin.UserName
    Write-Output $accounts.Admin.GetNetworkCredential().Password
    return
}
if (!(Test-Path 'backend/target/authapp-0.0.1-SNAPSHOT.jar') -or (!$BackendOnly -and !(Test-Path 'frontend/dist/index.html'))) {
    throw 'Build the API and frontend first using the commands in README.md.'
}

$smsConfig = $null
if ($EnableAndroidSms) {
    $smsPath = Join-Path $PSScriptRoot '.local\android-sms.xml'
    if (!(Test-Path -LiteralPath $smsPath)) { throw 'Run Configure-AndroidSms.ps1 first.' }
    $smsConfig = Import-Clixml -LiteralPath $smsPath
    if (!$smsConfig.Url -or !$smsConfig.Credential -or $smsConfig.Sim -notmatch '^[123]$') {
        throw 'Invalid SMSGate settings. Run Configure-AndroidSms.ps1 again.'
    }
    if ((Test-Port 8888) -and !$RestartApi) {
        throw 'API already running. Finish active work and include -RestartApi to reload SMS settings.'
    }
}
Write-Output "DairyFlow MySQL destination: $destination"
if (!(Test-Path $mysql)) { throw "MySQL unavailable at $destination. Check -MysqlDirectory ($MysqlDirectory)." }
if ((Test-Path $marker) -and !(Test-Path (Join-Path $data 'mysql'))) {
    throw "Missing MySQL files for $destination. Restore $data. No replacement database created."
}
if (Test-Port $databasePort) {
    $socket = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $databasePort -State Listen -ErrorAction SilentlyContinue
    $server = if ($socket) { Get-CimInstance Win32_Process -Filter "ProcessId=$($socket.OwningProcess)" }
    if (!$server -or $server.Name -ne 'mysqld.exe' -or
        !$server.CommandLine.Replace('"','').Contains("--datadir=$data --port=$databasePort")) {
        throw "Cannot verify the private MySQL instance for $destination. Port $databasePort is already occupied."
    }
}
if (Test-Port 8888) {
    $existing = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8888 -State Listen -ErrorAction SilentlyContinue
    if (!$existing -or !(Get-NetTCPConnection -OwningProcess $existing.OwningProcess -RemoteAddress 127.0.0.1 -RemotePort $databasePort -State Established -ErrorAction SilentlyContinue)) {
        throw "Port 8888 is in use by another API. Stop it before starting $destination."
    }
    if ($SimulateSms -and !$RestartApi) { throw 'Include -RestartApi to switch the running API to simulated SMS.' }
}
$init = Join-Path $runtime 'first-start.sql'
if (!(Test-Path (Join-Path $data 'mysql'))) {
    New-Item -Path $data -ItemType Directory -Force | Out-Null
    & $mysql --no-defaults "--basedir=$MysqlDirectory" "--datadir=$data" --secure-file-priv=NULL --initialize-insecure
    if ($LASTEXITCODE -ne 0) { throw 'Database initialization failed' }
}
if (!(Test-Path $marker) -and !(Test-Port $databasePort)) {
    $rootSecret = $accounts.Root.GetNetworkCredential().Password
    $dbSecret = $accounts.Database.GetNetworkCredential().Password
    @(
        "ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootSecret';"
        "CREATE DATABASE IF NOT EXISTS $databaseName CHARACTER SET utf8mb4;"
        "CREATE USER IF NOT EXISTS 'dairy_local'@'127.0.0.1' IDENTIFIED BY '$dbSecret';"
        "GRANT ALL PRIVILEGES ON $databaseName.* TO 'dairy_local'@'127.0.0.1';"
    ) | Set-Content -Encoding ascii -LiteralPath $init
}
if (!(Test-Port $databasePort)) {
    $dbArgs = @('--no-defaults', "--basedir=`"$MysqlDirectory`"", "--datadir=`"$data`"", "--port=$databasePort",
        '--bind-address=127.0.0.1', '--mysqlx=OFF', '--skip-log-bin', '--secure-file-priv=NULL', '--console')
    if (Test-Path $init) { $dbArgs += "--init-file=`"$init`"" }
    Start-Process $mysql -ArgumentList $dbArgs -WindowStyle Hidden -RedirectStandardError "$runtime\mysql.log"
    for ($i = 0; $i -lt 100 -and !(Test-Port $databasePort); $i++) { Start-Sleep -Milliseconds 300 }
    if (!(Test-Port $databasePort)) { throw "MySQL unavailable at $destination. See $runtime\mysql.log" }
}
if (Test-Path $init) { Remove-Item -LiteralPath $init }
if ($RestartApi -and (Test-Port 8888)) {
    $listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8888 -State Listen
    $api = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    if ($api.Name -ne 'java.exe' -or
        !$api.CommandLine.TrimEnd().EndsWith('-jar backend/target/authapp-0.0.1-SNAPSHOT.jar') -or
        !(Get-NetTCPConnection -OwningProcess $api.ProcessId -RemoteAddress 127.0.0.1 -RemotePort $databasePort -State Established -ErrorAction SilentlyContinue)) {
        throw 'Cannot verify the DairyFlow API on port 8888. No process stopped.'
    }
    $process = Get-Process -Id $api.ProcessId
    Stop-Process -InputObject $process
    if (!$process.WaitForExit(15000)) { throw 'API did not stop.' }
}
if (!(Test-Port 8888)) {
    if (!$JavaDirectory) {
        $jdk = Get-ChildItem -LiteralPath (Join-Path $env:USERPROFILE '.jdks') -Directory -ErrorAction SilentlyContinue |
            Where-Object {
                $release = Join-Path $_.FullName 'release'
                (Test-Path $release) -and (Select-String -LiteralPath $release -Pattern '^JAVA_VERSION="25([."]|$)' -Quiet)
            } | Select-Object -First 1
        if ($jdk) { $JavaDirectory = $jdk.FullName }
    }
    if (!$JavaDirectory) { throw 'Set JAVA_HOME to JDK 25 or pass -JavaDirectory.' }
    # Keep the launcher bound to its own persistent database. Restore the caller's
    # environment before starting the UI or returning to the terminal.
    $apiEnvironment = @{
        DB_URL = "$($destination)?sslMode=DISABLED&allowPublicKeyRetrieval=true&connectionTimeZone=UTC"
        DB_USERNAME = $accounts.Database.UserName
        DB_PASSWORD = $accounts.Database.GetNetworkCredential().Password
        ADMIN_EMAIL = ''
        ADMIN_PASSWORD = ''
        ADMIN_MOBILE = ''
        AUTHAPP_BOOTSTRAP_ADMIN_EMAIL = ''
        AUTHAPP_BOOTSTRAP_ADMIN_PASSWORD = ''
        SPRING_PROFILES_ACTIVE = 'dev'
        DAIRY_SEED_DEMO = 'false'
        DAIRY_TWILIO_ENABLED = 'false'
        DAIRY_ANDROID_SMS_ENABLED = 'false'
    }
    if (!(Test-Path $marker)) {
        $apiEnvironment['ADMIN_EMAIL'] = $accounts.Admin.UserName
        $apiEnvironment['ADMIN_PASSWORD'] = $accounts.Admin.GetNetworkCredential().Password
    }
    if ($SimulateSms) { $apiEnvironment['SPRING_PROFILES_ACTIVE'] = 'dev,demo' }
    if ($EnableAndroidSms) {
        $apiEnvironment['DAIRY_ANDROID_SMS_ENABLED'] = 'true'
        $apiEnvironment['DAIRY_ANDROID_SMS_URL'] = $smsConfig.Url
        $apiEnvironment['DAIRY_ANDROID_SMS_SIM'] = $smsConfig.Sim
        $apiEnvironment['DAIRY_ANDROID_SMS_USER'] = $smsConfig.Credential.UserName
        $apiEnvironment['DAIRY_ANDROID_SMS_PASSWORD'] = $smsConfig.Credential.GetNetworkCredential().Password
    }
    $previous = @{}
    try {
        foreach ($key in $apiEnvironment.Keys) {
            $previous[$key] = [Environment]::GetEnvironmentVariable($key)
            [Environment]::SetEnvironmentVariable($key, $apiEnvironment[$key])
        }
        $started = Start-Process "$JavaDirectory\bin\java.exe" -ArgumentList '-jar backend/target/authapp-0.0.1-SNAPSHOT.jar' -WindowStyle Hidden -PassThru -RedirectStandardOutput "$runtime\api.log" -RedirectStandardError "$runtime\api-error.log"
    } finally {
        foreach ($key in $previous.Keys) {
            [Environment]::SetEnvironmentVariable($key, $previous[$key])
        }
    }
}
for ($i = 0; $i -lt 100; $i++) {
    if ($started -and $started.HasExited) {
        throw "API stopped during startup. Check MySQL at $destination, the login and Flyway messages in $runtime\api.log."
    }
    try { $null = Invoke-RestMethod 'http://127.0.0.1:8888/api/v1/health'; break } catch { Start-Sleep -Milliseconds 500 }
}
if ($i -eq 100) { throw "API did not become ready. Check MySQL at $destination and $runtime\api.log" }
if (!(Test-Path $marker)) {
    New-Item $marker -ItemType File | Out-Null
    Write-Output 'First login created. Run .\Start-DairyFlow.ps1 -ShowLogin privately and change the password.'
}
if ($BackendOnly) { Write-Output 'DairyFlow API ready at http://127.0.0.1:8888/api/v1/health'; return }
if (!(Test-Port 5173)) {
    Start-Process (Get-Command node.exe).Source -WorkingDirectory "$PSScriptRoot\frontend" -ArgumentList 'node_modules/vite/bin/vite.js preview' -WindowStyle Hidden -RedirectStandardOutput "$runtime\ui.log" -RedirectStandardError "$runtime\ui-error.log"
}
for ($i = 0; $i -lt 30; $i++) {
    try {
        $page = Invoke-WebRequest 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 2
        if ($page.Content -match '<title>DairyFlow') { break }
    } catch { }
    Start-Sleep -Milliseconds 300
}
if ($i -eq 30) { throw "UI did not become ready. See $runtime\ui-error.log" }
if ($OpenDashboard) {
    Start-Process -FilePath 'http://127.0.0.1:5173/'
}
Write-Output 'DairyFlow is ready at http://127.0.0.1:5173/'
