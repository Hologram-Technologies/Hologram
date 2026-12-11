; Hologram's Windows installer, after the app is installed (Tauri's NSIS hook; tauri.conf.json bundle.windows.nsis).
;
; Hologram runs its Linux machine on Windows' own hypervisor, through the Windows Hypervisor Platform (src/machine.rs,
; backend "whp"). Where that Windows feature is off, the installer turns it on, as the owner decided on 2026-12-07
; ("Yes, turn it on"): Windows asks the person for an administrator's consent once, the feature is enabled with
; Enable-WindowsOptionalFeature, and the installer offers the restart Windows needs. Refused or failed, nothing else
; changes: the app then names the refusal and how to turn the feature on.
;
; It is skipped where it is already on (WinHvPlatform.dll is in System32 only when the feature is enabled; the installer
; is 32-bit, where $SYSDIR names SysWOW64, so it looks through Sysnative to see System32), and in a silent
; install, an update among them, so an update never asks for an administrator or a restart. It is skipped on Windows on
; ARM too: the app's engine there is not built yet (hologram-hv's WHP engine is x86-64), so nothing would use it.
;
; The commands, as PowerShell (each passed as -EncodedCommand, UTF-16LE base64, so nothing in them is quoted twice):
;   run as the person: start the next one elevated (Start-Process -Verb RunAs -Wait); its exit code, or 1223 if the
;     person declined the consent prompt.
;   elevated: if Get-WindowsOptionalFeature HypervisorPlatform is Enabled, exit 0; else Enable-WindowsOptionalFeature
;     -All -NoRestart, and exit 3010 when Windows says a restart is needed.

!include "x64.nsh"
!include "LogicLib.nsh"

!macro NSIS_HOOK_POSTINSTALL
  ${If} ${IsNativeARM64}
    Goto hologram_whp_done
  ${EndIf}
  IfSilent hologram_whp_done
  IfFileExists "$WINDIR\Sysnative\WinHvPlatform.dll" hologram_whp_done
  DetailPrint "Turning on Windows Hypervisor Platform, which Hologram's Linux runs on (Windows asks for an administrator's consent)"
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand dAByAHkAIAB7ACAAJABwACAAPQAgAFMAdABhAHIAdAAtAFAAcgBvAGMAZQBzAHMAIABwAG8AdwBlAHIAcwBoAGUAbABsAC4AZQB4AGUAIAAtAFYAZQByAGIAIABSAHUAbgBBAHMAIAAtAFcAYQBpAHQAIAAtAFAAYQBzAHMAVABoAHIAdQAgAC0AVwBpAG4AZABvAHcAUwB0AHkAbABlACAASABpAGQAZABlAG4AIAAtAEEAcgBnAHUAbQBlAG4AdABMAGkAcwB0ACAAJwAtAE4AbwBQAHIAbwBmAGkAbABlACcALAAnAC0ATgBvAG4ASQBuAHQAZQByAGEAYwB0AGkAdgBlACcALAAnAC0ARQBuAGMAbwBkAGUAZABDAG8AbQBtAGEAbgBkACcALAAnAEoAQQBCAG0AQQBDAEEAQQBQAFEAQQBnAEEARQBjAEEAWgBRAEIAMABBAEMAMABBAFYAdwBCAHAAQQBHADQAQQBaAEEAQgB2AEEASABjAEEAYwB3AEIAUABBAEgAQQBBAGQAQQBCAHAAQQBHADgAQQBiAGcAQgBoAEEARwB3AEEAUgBnAEIAbABBAEcARQBBAGQAQQBCADEAQQBIAEkAQQBaAFEAQQBnAEEAQwAwAEEAVAB3AEIAdQBBAEcAdwBBAGEAUQBCAHUAQQBHAFUAQQBJAEEAQQB0AEEARQBZAEEAWgBRAEIAaABBAEgAUQBBAGQAUQBCAHkAQQBHAFUAQQBUAGcAQgBoAEEARwAwAEEAWgBRAEEAZwBBAEUAZwBBAGUAUQBCAHcAQQBHAFUAQQBjAGcAQgAyAEEARwBrAEEAYwB3AEIAdgBBAEgASQBBAFUAQQBCAHMAQQBHAEUAQQBkAEEAQgBtAEEARwA4AEEAYwBnAEIAdABBAEEAbwBBAGEAUQBCAG0AQQBDAEEAQQBLAEEAQQBrAEEARwBZAEEATABnAEIAVABBAEgAUQBBAFkAUQBCADAAQQBHAFUAQQBJAEEAQQB0AEEARwBVAEEAYwBRAEEAZwBBAEMAYwBBAFIAUQBCAHUAQQBHAEUAQQBZAGcAQgBzAEEARwBVAEEAWgBBAEEAbgBBAEMAawBBAEkAQQBCADcAQQBDAEEAQQBaAFEAQgA0AEEARwBrAEEAZABBAEEAZwBBAEQAQQBBAEkAQQBCADkAQQBBAG8AQQBKAEEAQgB5AEEAQwBBAEEAUABRAEEAZwBBAEUAVQBBAGIAZwBCAGgAQQBHAEkAQQBiAEEAQgBsAEEAQwAwAEEAVgB3AEIAcABBAEcANABBAFoAQQBCAHYAQQBIAGMAQQBjAHcAQgBQAEEASABBAEEAZABBAEIAcABBAEcAOABBAGIAZwBCAGgAQQBHAHcAQQBSAGcAQgBsAEEARwBFAEEAZABBAEIAMQBBAEgASQBBAFoAUQBBAGcAQQBDADAAQQBUAHcAQgB1AEEARwB3AEEAYQBRAEIAdQBBAEcAVQBBAEkAQQBBAHQAQQBFAFkAQQBaAFEAQgBoAEEASABRAEEAZABRAEIAeQBBAEcAVQBBAFQAZwBCAGgAQQBHADAAQQBaAFEAQQBnAEEARQBnAEEAZQBRAEIAdwBBAEcAVQBBAGMAZwBCADIAQQBHAGsAQQBjAHcAQgB2AEEASABJAEEAVQBBAEIAcwBBAEcARQBBAGQAQQBCAG0AQQBHADgAQQBjAGcAQgB0AEEAQwBBAEEATABRAEIAQgBBAEcAdwBBAGIAQQBBAGcAQQBDADAAQQBUAGcAQgB2AEEARgBJAEEAWgBRAEIAegBBAEgAUQBBAFkAUQBCAHkAQQBIAFEAQQBDAGcAQgBwAEEARwBZAEEASQBBAEEAbwBBAEMAUQBBAGMAZwBBAHUAQQBGAEkAQQBaAFEAQgB6AEEASABRAEEAWQBRAEIAeQBBAEgAUQBBAFQAZwBCAGwAQQBHAFUAQQBaAEEAQgBsAEEARwBRAEEASwBRAEEAZwBBAEgAcwBBAEkAQQBCAGwAQQBIAGcAQQBhAFEAQgAwAEEAQwBBAEEATQB3AEEAdwBBAEQARQBBAE0AQQBBAGcAQQBIADAAQQBJAEEAQgBsAEEARwB3AEEAYwB3AEIAbABBAEMAQQBBAGUAdwBBAGcAQQBHAFUAQQBlAEEAQgBwAEEASABRAEEASQBBAEEAdwBBAEMAQQBBAGYAUQBBAD0AJwA7ACAAZQB4AGkAdAAgACQAcAAuAEUAeABpAHQAQwBvAGQAZQAgAH0AIABjAGEAdABjAGgAIAB7ACAAZQB4AGkAdAAgADEAMgAyADMAIAB9AA=='
  Pop $0
  StrCmp $0 "3010" hologram_whp_restart
  StrCmp $0 "0" hologram_whp_done
  StrCmp $0 "1223" 0 hologram_whp_failed
    DetailPrint "Windows Hypervisor Platform was not turned on: the consent was declined. Hologram will say how to turn it on."
    Goto hologram_whp_done
  hologram_whp_failed:
    DetailPrint "Windows Hypervisor Platform could not be turned on (code $0). Hologram will say how to turn it on."
    Goto hologram_whp_done
  hologram_whp_restart:
    MessageBox MB_YESNO|MB_ICONQUESTION "Windows Hypervisor Platform is now on. Windows needs a restart before Hologram's Linux can start.$\r$\n$\r$\nRestart now?" IDNO hologram_whp_done
    Reboot
  hologram_whp_done:
!macroend
