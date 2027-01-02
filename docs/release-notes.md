
### Which file do I need?

| For | Download | Then |
|---|---|---|
| **Windows** 10 or newer | `Medsis-…-win-x64.exe` | Open it |
| **Linux** | `….AppImage` or `….deb` | Make the AppImage executable and open it, or install the `.deb` |
| **macOS** | `….dmg` (`arm64` for Apple chips, `x64` for Intel) | Open it and drag Medsis to Applications |
| **Android** 9 or newer | `Medsis-…-android.apk` | Open it, and allow installing from this source |

Or with one command. Linux: `curl -fsSL https://rohans358.github.io/medsis/install.sh | bash`. Windows, in PowerShell: `irm https://rohans358.github.io/medsis/install.ps1 | iex`.

One file is all you need. The first time it opens, the laptop app downloads its AI by itself: 2.7 GB, once. After that it works with the internet off, and only asks for newer versions of itself, which it fetches and puts in. The laptop apps are not signed by a company, so Windows and macOS warn at the first start. `SHA256SUMS-….txt` has the checksums.
