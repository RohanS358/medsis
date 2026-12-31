; A Windows installer cannot hold more than 2 GB, so the model lies beside it in two files. They are put together here, and checked.
!define MODEL "b709d81508a078a686961de6ca07a953b895d9b286c46e17f00fb267f4f2d297"
!macro customInstall
  ${if} ${FileExists} "$EXEDIR\Medsis-ai-1.bin"
  ${andIf} ${FileExists} "$EXEDIR\Medsis-ai-2.bin"
    DetailPrint "Copying the AI. This takes a few minutes."
    StrCpy $R1 "$INSTDIR\resources\resources\ai\models\blobs"
    nsExec::Exec '"$SYSDIR\cmd.exe" /c copy /b /y "$EXEDIR\Medsis-ai-1.bin"+"$EXEDIR\Medsis-ai-2.bin" "$R1\sha256-${MODEL}"'
    Pop $R0
    ${if} $R0 == 0
      nsExec::Exec '"$SYSDIR\cmd.exe" /c certutil -hashfile "$R1\sha256-${MODEL}" SHA256 | findstr /i ${MODEL}'
      Pop $R0
    ${endif}
    ${if} $R0 != 0
      Delete "$R1\sha256-${MODEL}"
      MessageBox MB_OK|MB_ICONEXCLAMATION "The AI could not be copied. Is there 4 GB of free space, and did both files download completely? Medsis works without it, but cannot chat." /SD IDOK
    ${endif}
  ${else}
    MessageBox MB_OK|MB_ICONEXCLAMATION "Medsis-ai-1.bin and Medsis-ai-2.bin are not beside this installer. Medsis works without them, but cannot chat. To add the AI, keep all three together and install again." /SD IDOK
  ${endif}
!macroend
