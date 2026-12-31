
### Which files do I need?

| For | Download | Then |
|---|---|---|
| **Windows** 10 or newer | `Medsis-…-win-x64.exe`, `Medsis-ai-1.bin` and `Medsis-ai-2.bin` | Keep the three together and open the `.exe`. It puts the AI in by itself |
| **Android** 9 or newer | `Medsis-…-android.apk` | Open it, and allow installing from this source |
| **Linux** | both `….AppImage.part…` files, or both `….deb.part…` files | Join them: `cat Medsis-*.AppImage.part* > Medsis.AppImage && chmod +x Medsis.AppImage` |
| **macOS** | both `….dmg.part…` files for your Mac (`arm64` for Apple chips, `x64` for Intel) | Join them: `cat Medsis-*.dmg.part* > Medsis.dmg` |

They come in parts because GitHub takes at most 2 GB in one file, and the AI is 2.7 GB. Nothing else has to be installed, and Medsis then works with the internet off. The laptop apps are not signed by a company, so Windows and macOS warn at the first start. `SHA256SUMS-….txt` has the checksums of the joined files.
