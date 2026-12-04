@echo off
:: ============================================================
::  Allow Port 80 in Windows Firewall for InventoryFlow Server
::  RIGHT-CLICK this file → "Run as administrator"
:: ============================================================
echo.
echo  Adding Windows Firewall rule for Port 80 (Node.js / InventoryFlow)...
echo.

netsh advfirewall firewall add rule ^
  name="InventoryFlow Node.js Port 80" ^
  dir=in ^
  action=allow ^
  protocol=TCP ^
  localport=80 ^
  profile=any ^
  description="Allow inbound connections to InventoryFlow Node.js server on port 80"

IF %ERRORLEVEL%==0 (
    echo.
    echo  SUCCESS! Port 80 is now open.
    echo  Other devices on your office Wi-Fi can now access:
    echo    http://172.16.9.102
    echo    http://172.16.9.102.nip.io
    echo.
) ELSE (
    echo.
    echo  ERROR: Could not add firewall rule.
    echo  Please make sure you RIGHT-CLICKED and chose "Run as administrator".
    echo.
)

pause
