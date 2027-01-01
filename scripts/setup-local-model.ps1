# Windows x64, PowerShell 7. Only pinned public binaries and weights, no admin rights.
$ErrorActionPreference = 'Stop'
$root = Join-Path $HOME 'AppData/Local/SocialBridge/local-model'
New-Item -ItemType Directory -Force -Path $root | Out-Null
function Get-SocialBridgeAsset([string]$Name,[string]$Url,[string]$Digest) {
    $file = Join-Path $root $Name
    if (Test-Path -LiteralPath $file) {
        if ((Get-FileHash -LiteralPath $file).Hash -ne $Digest) { throw "Unexpected existing file $Name" }
        return $file
    }
    $temp = "$file.download"
    if (Test-Path -LiteralPath $temp) { throw "Review incomplete download $temp before retrying." }
    curl.exe --fail --location --proto '=https' --proto-redir '=https' --retry 2 --output $temp $Url
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $temp).Hash -ne $Digest) { throw "Download or checksum failure for $Name" }
    Move-Item -LiteralPath $temp -Destination $file
    return $file
}
$archive = Get-SocialBridgeAsset 'llama-b13733-bin-win-cpu-x64.zip' 'https://github.com/ggml-org/llama.cpp/releases/download/b13733/llama-b13733-bin-win-cpu-x64.zip' '0fe30e1333eaf1ffa085372efd5b1830edf431259450a5ce5db07f465c0b0c68'
$weights = Get-SocialBridgeAsset 'Qwen3-1.7B-Q8_0.gguf' 'https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf?download=true' '061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a'
$bin = Join-Path $root 'b13733'
if (!(Test-Path -LiteralPath $bin)) { Expand-Archive -LiteralPath $archive -DestinationPath $bin }
if (!(Test-Path -LiteralPath (Join-Path $bin 'llama-server.exe'))) { throw 'Missing server executable' }
Write-Output "Local model ready at $weights"
