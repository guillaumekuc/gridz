# Runs one ExtendScript file in Photoshop 2023 over COM and prints what it
# returns. Starts Photoshop if it is not running. Dialogs are turned off so a
# script never waits on a modal window.
param([Parameter(Mandatory = $true)][string]$Script)

$ErrorActionPreference = 'Stop'
$photoshop = New-Object -ComObject Photoshop.Application.170
$photoshop.DisplayDialogs = 3 # psDisplayNoDialogs
$result = $photoshop.DoJavaScriptFile((Resolve-Path $Script).Path)
[Console]::Out.Write($result)
