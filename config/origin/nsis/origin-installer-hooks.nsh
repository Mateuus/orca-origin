; ORCA-ORIGIN: hooks do instalador do fork. Reaproveita os do upstream e só liga ORCA_ORIGIN_BUILD,
; que troca os ProgIDs e pula a limpeza do que é compartilhado com o Orca oficial
; (taskkill por nome, ~/.orca/agent-hooks e %LOCALAPPDATA%\Orca).
!define ORCA_ORIGIN_BUILD
!include "${__FILEDIR__}\..\..\nsis\orca-installer-hooks.nsh"
