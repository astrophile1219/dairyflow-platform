param(
    [switch]$FirstAdmin,
    [switch]$SimulateSms,
    [switch]$EnableAndroidSms,
    [Alias('ConfigureSmsGate')][switch]$ConfigureCloudSms,
    [Alias('EnableSmsGate')][switch]$EnableCloudSms,
    [string]$JavaDirectory = $env:JAVA_HOME,
    [switch]$SaveConnection,
    [switch]$PromptForConnection,
    [switch]$WithFrontend
)

# Use an existing MySQL service. Never set database variables in the parent shell.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $root '.local'
$profilePath = Join-Path $folder 'mysql-connection.dpapi'

function Read-MySqlConnection {
    $defaultUrl = 'jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC'
    $url = (Read-Host "DB_URL [Enter for $defaultUrl]").Trim()
    if (!$url) { $url = $defaultUrl }
    if ($url -notmatch '^jdbc:mysql://' -or $url -match '(?i)[?&;](user|password)=' -or $url -match '^jdbc:mysql://[^/]*@') {
        throw 'Enter a MySQL JDBC URL without credentials. Use the separate username and password prompts.'
    }
    $username = (Read-Host 'DB_USERNAME [Enter for dairyflow_user]').Trim()
    if (!$username) { $username = 'dairyflow_user' }
    $password = Read-Host 'DB_PASSWORD' -AsSecureString
    if (!$password.Length) { throw 'Enter a non-empty MySQL password.' }
    return @{ Url = $url; Username = $username; Password = [Net.NetworkCredential]::new('', $password).Password }
}

if ($SaveConnection) {
    if ($FirstAdmin -or $SimulateSms -or $EnableAndroidSms -or $ConfigureCloudSms -or $EnableCloudSms -or $WithFrontend -or $PromptForConnection) {
        throw 'Run -SaveConnection by itself. It only verifies and saves your MySQL profile.'
    }
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Saving a connection requires Windows data protection.' }
    $connection = Read-MySqlConnection
    if ($connection.Url -notmatch '^jdbc:mysql://(127\.0\.0\.1|localhost)(?::([0-9]{1,5}))?/([a-zA-Z0-9_-]+)(?:\?.*)?$') {
        throw 'Use a local URL such as jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC. For a remote database use -PromptForConnection.'
    }
    $port = if ($Matches[2]) { [int]$Matches[2] } else { 3306 }
    $schema = $Matches[3]
    if ($port -lt 1 -or $port -gt 65535 -or $connection.Username -notmatch '^[a-zA-Z0-9_.@-]+$') {
        throw 'Check the MySQL port and username.'
    }
    $mysql = Join-Path $env:ProgramFiles 'MySQL\MySQL Server 8.0\bin\mysql.exe'
    if (!(Test-Path -LiteralPath $mysql)) { $mysql = (Get-Command mysql.exe).Source }
    $check = [Diagnostics.ProcessStartInfo]::new()
    $check.FileName = $mysql
    $check.UseShellExecute = $false
    $check.Arguments = "--no-defaults --protocol=TCP --host=127.0.0.1 --port=$port --connect-timeout=5 --user=$($connection.Username) --database=$schema --execute=""SELECT 1"""
    $check.EnvironmentVariables['MYSQL_PWD'] = $connection.Password
    $probe = [Diagnostics.Process]::Start($check)
    $check.EnvironmentVariables.Clear()
    $probe.WaitForExit()
    if ($probe.ExitCode -ne 0) { throw 'MySQL check failed. No settings changed. Check the service, database name, username and password.' }
    # Encrypt the entire profile for the current Windows user and machine.
    $encrypted = $connection | ConvertTo-Json -Compress | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $temp = Join-Path $folder ([IO.Path]::GetRandomFileName())
    try {
        [IO.File]::WriteAllText($temp, $encrypted)
        if (Test-Path -LiteralPath $profilePath) { [IO.File]::Replace($temp, $profilePath, [NullString]::Value) }
        else { [IO.File]::Move($temp, $profilePath) }
    } finally {
        if (Test-Path -LiteralPath $temp) { [IO.File]::Delete($temp) }
    }
    Write-Host "Verified MySQL on port $port. Saved the encrypted connection in .local\mysql-connection.dpapi."
    return
}

if (@($SimulateSms, $EnableAndroidSms, $ConfigureCloudSms, $EnableCloudSms).Where({ $_.IsPresent }).Count -gt 1) {
    throw 'Choose just one SMS mode.'
}
if ($EnableAndroidSms) {
    $smsPath = Join-Path $PSScriptRoot '..\.local\android-sms.xml'
    if (!(Test-Path -LiteralPath $smsPath)) { throw 'Run Configure-AndroidSms.ps1 first.' }
    $sms = Import-Clixml -LiteralPath $smsPath
    if (!$sms.Url -or !$sms.Credential -or $sms.Sim -notmatch '^[123]$') {
        throw 'Invalid SMSGate settings. Run Configure-AndroidSms.ps1 again.'
    }
}
$jar = Join-Path $PSScriptRoot 'target\dairyflow-0.0.1-SNAPSHOT.jar'
if (!(Test-Path -LiteralPath $jar)) { throw 'Build first with mvn.cmd -f backend/pom.xml package from the project root.' }
if (!$JavaDirectory -and (Test-Path "$env:USERPROFILE\.jdks\openjdk-25.0.1\bin\java.exe")) {
    $JavaDirectory = "$env:USERPROFILE\.jdks\openjdk-25.0.1"
}
$java = if ($JavaDirectory) { Join-Path $JavaDirectory 'bin\java.exe' } else { (Get-Command java.exe).Source }
if ($WithFrontend) {
    $frontend = Join-Path $root 'frontend'
    $node = (Get-Command node.exe).Source
    if (!(Test-Path "$frontend\node_modules\vite\bin\vite.js") -or !(Test-Path "$frontend\dist\index.html")) {
        throw 'From the project root, run npm.cmd --prefix frontend ci and npm.cmd --prefix frontend run build first.'
    }
    foreach ($listener in [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()) {
        if ($listener.Port -in 5173,8888) { throw "Port $($listener.Port) is already in use. Stop the previous server before starting both services." }
    }
}
if (!$PromptForConnection -and (Test-Path -LiteralPath $profilePath)) {
    try {
        $protected = ConvertTo-SecureString -String ([IO.File]::ReadAllText($profilePath))
        $connection = [Net.NetworkCredential]::new('', $protected).Password | ConvertFrom-Json
        if (!$connection.Url -or !$connection.Username -or !$connection.Password) { throw 'Incomplete connection.' }
    } catch {
        throw 'Cannot read the saved MySQL profile. Use the original Windows account or run .\backend\Start-WithMySql.ps1 -SaveConnection again.'
    }
} else {
    if (!$PromptForConnection) { Write-Host 'No saved MySQL profile. Use -SaveConnection separately to save it for future starts.' }
    $connection = Read-MySqlConnection
}
$start = [Diagnostics.ProcessStartInfo]::new()
$start.FileName = $java
$start.WorkingDirectory = $PSScriptRoot
$start.Arguments = '-jar target/dairyflow-0.0.1-SNAPSHOT.jar'
$start.UseShellExecute = $false
$vars = $start.EnvironmentVariables
$vars['DB_URL'] = $connection.Url
$vars['DB_USERNAME'] = $connection.Username
$vars['DB_PASSWORD'] = $connection.Password
$connection = $null
foreach ($key in @('ADMIN_EMAIL','ADMIN_PASSWORD','ADMIN_MOBILE','DAIRYFLOW_BOOTSTRAP_ADMIN_EMAIL','DAIRYFLOW_BOOTSTRAP_ADMIN_PASSWORD')) {
    $vars.Remove($key)
}
if ($FirstAdmin) {
    $vars['ADMIN_EMAIL'] = (Read-Host 'First administrator email').Trim()
    $vars['ADMIN_PASSWORD'] = [Net.NetworkCredential]::new('', (Read-Host 'First administrator password (at least 12 characters, max 72 UTF-8 bytes)' -AsSecureString)).Password
}
$vars['SPRING_PROFILES_ACTIVE'] = if ($SimulateSms) { 'dev,demo' } else { 'dev' }
$vars['DAIRY_SEED_DEMO'] = 'false'
$vars['DAIRY_ANDROID_SMS_ENABLED'] = 'false'
$vars['DAIRY_SMSGATE_CLOUD_ENABLED'] = 'false'
$vars['DAIRY_SMSGATE_SETUP_ONLY'] = 'false'
if ($ConfigureCloudSms -or $EnableCloudSms) {
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $keyPath = Join-Path $folder 'smsgate-cloud.key'
    if (!(Test-Path -LiteralPath $keyPath)) {
        if ($EnableCloudSms) { throw 'Missing SMSGate key. Restore the original key or run -ConfigureCloudSms for initial setup.' }
        $keyFile = [IO.File]::Open($keyPath, 'CreateNew', 'Write', 'None')
        $keyFile.Dispose()
        $acl = Get-Acl -LiteralPath $keyPath
        $acl.SetAccessRuleProtection($true, $false)
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
            [Security.Principal.WindowsIdentity]::GetCurrent().User, 'FullControl', 'Allow'))
        Set-Acl -LiteralPath $keyPath -AclObject $acl
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $rng.GetBytes($bytes)
            [IO.File]::WriteAllText($keyPath, [Convert]::ToBase64String($bytes), [Text.Encoding]::ASCII)
        } finally { $rng.Dispose() }
    }
    $vars['DAIRY_SMSGATE_KEY_FILE'] = $keyPath
    $vars['DAIRY_SMSGATE_CLOUD_ENABLED'] = 'true'
    if ($ConfigureCloudSms) {
        $vars['DAIRY_SMSGATE_SETUP_ONLY'] = 'true'
        Write-Host 'SMSGate setup only. Test and save credentials in Settings. SMS sending is disabled.'
    }
}
if ($EnableAndroidSms) {
    $vars['DAIRY_ANDROID_SMS_ENABLED'] = 'true'
    $vars['DAIRY_ANDROID_SMS_URL'] = $sms.Url
    $vars['DAIRY_ANDROID_SMS_USER'] = $sms.Credential.UserName
    $vars['DAIRY_ANDROID_SMS_PASSWORD'] = $sms.Credential.GetNetworkCredential().Password
    $vars['DAIRY_ANDROID_SMS_SIM'] = $sms.Sim
}
$process = $null
$ui = $null
try {
    $process = [Diagnostics.Process]::Start($start)
    $vars.Clear()
    if ($WithFrontend) {
        # Start Vite directly so Ctrl+C can clean up both children without an npm shell.
        $preview = [Diagnostics.ProcessStartInfo]::new()
        $preview.FileName = $node
        $preview.WorkingDirectory = $frontend
        $preview.Arguments = 'node_modules/vite/bin/vite.js preview'
        $preview.UseShellExecute = $false
        foreach ($key in @('DB_URL','DB_USERNAME','DB_PASSWORD','DAIRYFLOW_DB_URL','DAIRYFLOW_DB_USER','DAIRYFLOW_DB_PASSWORD','MYSQL_PWD')) {
            $preview.EnvironmentVariables.Remove($key)
        }
        $ui = [Diagnostics.Process]::Start($preview)
        Write-Host 'After Spring Boot starts, open http://127.0.0.1:5173/ . Press Ctrl+C here to stop both services.'
    }
    while (!$process.WaitForExit(500)) {
        if ($ui -and $ui.HasExited) { throw 'React preview stopped. Check the Vite output above.' }
    }
    if ($process.ExitCode -ne 0) { throw 'Backend stopped. Check MySQL and the startup error above. Use -SaveConnection to update saved details.' }
} finally {
    foreach ($child in @($ui, $process)) {
        if ($child -and !$child.HasExited -and !$child.WaitForExit(1500)) { $child.Kill() }
    }
}
