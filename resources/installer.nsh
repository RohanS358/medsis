; A Windows installer cannot hold more than 2 GB, so the model lies beside it in the folder "ai-model" and is copied in here.
!macro customInstall
  ${if} ${FileExists} "$EXEDIR\ai-model\blobs\*.*"
    DetailPrint "Copying the AI. This takes a few minutes."
    ClearErrors
    CreateDirectory "$INSTDIR\resources\resources\ai\models"
    CopyFiles /SILENT "$EXEDIR\ai-model\*.*" "$INSTDIR\resources\resources\ai\models" 2677000
    ${if} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "The AI could not be copied. Is there 4 GB of free space? Medsis works without it, but cannot chat." /SD IDOK
    ${endif}
  ${else}
    MessageBox MB_OK|MB_ICONEXCLAMATION "The folder $\"ai-model$\" is not beside this installer. Medsis works without it, but cannot chat. To add the AI, keep both together and install again." /SD IDOK
  ${endif}
!macroend
