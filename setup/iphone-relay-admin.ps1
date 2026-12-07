# Run as administrator (one time). Lets WSL reach the iPhone through Apple's Windows
# device service (port 27015) instead of the USB/IP bridge, which stalls on app upload.
$ErrorActionPreference = 'Continue'
$log = "$env:TEMP\mav-relay.log"
"--- $(Get-Date)" | Out-File $log

# 1. Give the iPhone back to Windows (Apple's driver)
& "C:\Program Files\usbipd-win\usbipd.exe" unbind --busid 2-3 *>> $log

# 2. Allow inbound traffic from WSL on its virtual adapter
#    Always recreate: Windows rebuilds the WSL adapter after a restart, and a rule
#    bound to the old adapter silently stops matching.
Remove-NetFirewallRule -DisplayName "WSL to Apple Mobile Device" -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName "WSL to Apple Mobile Device" -Direction Inbound `
  -InterfaceAlias "vEthernet (WSL (Hyper-V firewall))" -Protocol TCP -LocalPort 27015 -Action Allow *>> $log

# 3. Forward WSL-facing 192.168.176.1:27015 to Apple's service on 127.0.0.1:27015
netsh interface portproxy set v4tov4 listenport=27015 listenaddress=192.168.176.1 connectport=27015 connectaddress=127.0.0.1 *>> $log
netsh interface portproxy show v4tov4 *>> $log
"done" | Out-File $log -Append
