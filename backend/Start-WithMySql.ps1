param(
    [switch]$FirstAdmin,
    [switch]$SimulateSms,
    [switch]$EnableAndroidSms,
    [Alias('ConfigureSmsGate')][switch]$ConfigureCloudSms,
    [Alias('EnableSmsGate')][switch]$EnableCloudSms,
    [string]$JavaDirectory = $env:JAVA_HOME
)

# Use an existing MySQL service. Only the Java child receives the connection values.
$ErrorActionPreference = 'Stop'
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
$jar = Join-Path $PSScriptRoot 'target\authapp-0.0.1-SNAPSHOT.jar'
if (!(Test-Path -LiteralPath $jar)) { throw 'Build first with mvn.cmd -f backend/pom.xml package from the project root.' }
$java = if ($JavaDirectory) { Join-Path $JavaDirectory 'bin\java.exe' } else { (Get-Command java.exe).Source }
$start = [Diagnostics.ProcessStartInfo]::new()
$start.FileName = $java
$start.WorkingDirectory = $PSScriptRoot
$start.Arguments = '-jar target/authapp-0.0.1-SNAPSHOT.jar'
$start.UseShellExecute = $false
$vars = $start.EnvironmentVariables
$defaultUrl = 'jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC'
$url = (Read-Host "DB_URL [Enter for $defaultUrl]").Trim()
$vars['DB_URL'] = if ($url) { $url } else { $defaultUrl }
$username = (Read-Host 'DB_USERNAME [Enter for dairyflow_user]').Trim()
$vars['DB_USERNAME'] = if ($username) { $username } else { 'dairyflow_user' }
$vars['DB_PASSWORD'] = [Net.NetworkCredential]::new('', (Read-Host 'DB_PASSWORD' -AsSecureString)).Password
foreach ($key in @('ADMIN_EMAIL','ADMIN_PASSWORD','ADMIN_MOBILE','AUTHAPP_BOOTSTRAP_ADMIN_EMAIL','AUTHAPP_BOOTSTRAP_ADMIN_PASSWORD')) {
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
    $folder = Join-Path (Split-Path -Parent $PSScriptRoot) '.local'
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
$vars['DAIRY_TWILIO_ENABLED'] = 'false'
if ($EnableAndroidSms) {
    $vars['DAIRY_ANDROID_SMS_ENABLED'] = 'true'
    $vars['DAIRY_ANDROID_SMS_URL'] = $sms.Url
    $vars['DAIRY_ANDROID_SMS_USER'] = $sms.Credential.UserName
    $vars['DAIRY_ANDROID_SMS_PASSWORD'] = $sms.Credential.GetNetworkCredential().Password
    $vars['DAIRY_ANDROID_SMS_SIM'] = $sms.Sim
}
$process = [Diagnostics.Process]::Start($start)
$vars.Clear()
$process.WaitForExit()
if ($process.ExitCode -ne 0) { throw 'Backend stopped. Check the MySQL destination and startup error above.' }
