param([switch]$Check)

$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Use Windows for project-local DPAPI storage.' }
$folder = Join-Path $PSScriptRoot '.local'
$file = Join-Path $folder 'android-sms.xml'

if ($Check) {
    if (!(Test-Path -LiteralPath $file)) { throw 'Run Configure-AndroidSms.ps1 first.' }
    $config = Import-Clixml -LiteralPath $file
    $url = $config.Url
} else {
    $url = (Read-Host 'Local Server URL from SMSGate (example http://192.168.1.45:8080)').Trim().TrimEnd('/')
}
if ($url -cnotmatch '^https?://(192\.168\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}|(10|127)\.\d{1,3}\.\d{1,3})\.\d{1,3}:[1-9]\d{0,4}$' -or
    ![Uri]::IsWellFormedUriString($url, [UriKind]::Absolute) -or
    ([Uri]$url).HostNameType -ne 'IPv4' -or ([Uri]$url).Host -cne $url.Split('/')[2].Split(':')[0]) {
    throw 'Use a private IPv4 address with port. Omit credentials, paths and query strings.'
}
if (!$Check) {
    $login = (Read-Host 'SMSGate Local Server username').Trim()
    if (!$login -or $login.Contains(':')) { throw 'Enter a valid username.' }
    $sim = (Read-Host 'SIM number (1, 2 or 3)').Trim()
    if ($sim -notmatch '^[123]$') { throw 'Select SIM 1, 2 or 3.' }
    $password = Read-Host 'SMSGate Local Server password' -AsSecureString
    if (!$password.Length) { throw 'Password required.' }
    $config = @{
        Url = $url
        Sim = $sim
        Credential = [PSCredential]::new($login, $password)
    }
}

# Read-only preflight. Never forward credentials through a proxy or redirect.
Add-Type -AssemblyName System.Net.Http
$handler = [Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$handler.UseProxy = $false
$client = [Net.Http.HttpClient]::new($handler)
try {
    $client.Timeout = [TimeSpan]::FromSeconds(6)
    $login = $config.Credential.UserName
    $pair = $login + ':' + $config.Credential.GetNetworkCredential().Password
    $token = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))
    $client.DefaultRequestHeaders.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Basic', $token)
    # Health is public on SMSGate. Only the protected device route verifies Basic authentication.
    foreach ($path in @('health','device')) {
        try {
            $response = $client.GetAsync("$url/$path").GetAwaiter().GetResult()
        } catch {
            throw 'Cannot reach SMSGate. Check the Local Server address, phone power and Wi-Fi.'
        }
        if ([int]$response.StatusCode -in @(401,403)) {
            throw 'SMSGate rejected the login. Run .\Configure-AndroidSms.ps1 with the username and password from Home > Local Server. No settings changed.'
        }
        if (!$response.IsSuccessStatusCode) {
            throw "SMSGate /$path returned HTTP $([int]$response.StatusCode). Check the local service and phone permissions."
        }
    }
    try {
        $devices = @($response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json)
    } catch {
        throw 'Unexpected device response. Check the SMSGate Local Server address.'
    }
    if (!$devices.id) { throw 'SMSGate did not return a device. Check the app and permissions.' }
    $slots = @($devices.simCards | ForEach-Object { $_.simNumber } | Where-Object { $_ -in @(1,2,3) })
    if ($slots.Count -and [int]$config.Sim -notin $slots) {
        throw "SMSGate does not report SIM $($config.Sim) as active. Check SIM selection."
    }
    if (!$slots.Count) { Write-Warning 'SIM could not be verified. Check phone permissions and SIM selection.' }
    if (!$Check) {
        New-Item -Path $folder -ItemType Directory -Force | Out-Null
        $config | Export-Clixml -LiteralPath $file
        Write-Output 'Saved in .local/android-sms.xml with a Windows-encrypted password. Restart the API to load these settings.'
    }
    Write-Output "SMSGate login verified. Configured SIM $($config.Sim). No SMS sent."
} finally {
    $client.Dispose()
}
