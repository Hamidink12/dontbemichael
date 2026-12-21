# Digiens AI Ofis v0.6.8

**An AI office for your small business.** Pick your kind of business, pick your team, and Michael, your office manager, runs the floor while you run the business.

## What's new in 0.6.8

- **Pulse prices a Claude Team seat,** Standard or Premium, and shows no dollar figure when the plan's price isn't known.
- **Pete can check your own website,** keeping the quote, heading or figures to look for on a page you link.
- **Any full path on an Ask me card opens,** and patches, logs and code read as text in a tab.

Every feature, release by release: [docs/FEATURES.md](https://github.com/MECoban/dontbemichael/blob/main/docs/FEATURES.md)

## Download

| Platform | Download |
|---|---|
| Mac (Apple Silicon and Intel) | [`Digiens-AI-Ofis-0.6.8-mac-universal.dmg`](https://github.com/MECoban/dontbemichael/releases/latest/download/Digiens-AI-Ofis-0.6.8-mac-universal.dmg) |

<!-- windows -->
**Windows 11 (x64):** [`Digiens-AI-Ofis-0.6.8-win-x64-setup.exe`](https://github.com/MECoban/dontbemichael/releases/download/v0.6.8/Digiens-AI-Ofis-0.6.8-win-x64-setup.exe). ARM PCs aren't supported. It is signed by Vivek Kumar. While Windows is still getting to know a new signature, it may say **Windows protected your PC**: click **More info**, check the publisher reads Vivek Kumar, then click **Run anyway**.
<!-- /windows -->

<!-- linux -->
**Linux (x64):** for Ubuntu and Debian, [`Digiens-AI-Ofis-0.6.8-linux-x86_64.deb`](https://github.com/MECoban/dontbemichael/releases/download/v0.6.8/Digiens-AI-Ofis-0.6.8-linux-x86_64.deb). For other distributions, [`Digiens-AI-Ofis-0.6.8-linux-x86_64.AppImage`](https://github.com/MECoban/dontbemichael/releases/download/v0.6.8/Digiens-AI-Ofis-0.6.8-linux-x86_64.AppImage). It needs Ubuntu 24.04, Debian 13 or a system as new.
<!-- /linux -->

[Source code (zip)](https://github.com/MECoban/dontbemichael/archive/refs/tags/v0.6.8.zip) · [Source code (tar.gz)](https://github.com/MECoban/dontbemichael/archive/refs/tags/v0.6.8.tar.gz)

## Installing on your Mac

1. Open the downloaded `.dmg` and drag **Digiens AI Ofis** into your Applications folder.
2. Open it from Applications. The first time, macOS asks if you're sure you want to open an app downloaded from the internet. Click **Open**.

You only do this once. The app is signed with an Apple Developer ID and notarized by Apple.

You also need [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and signed in.

When a new version comes out, the app tells you and links to the download. Install it the same way.

**On 0.2.5 or older?** Those versions can't install signed updates on their own: Restart to update keeps coming back. Download the `.dmg` above and install it the same way, once. Updates work as usual after that.

<!-- linux -->
## Installing on Linux

- **Ubuntu or Debian:** open the `.deb` with your software installer, or run `sudo apt install ./Digiens-AI-Ofis-0.6.8-linux-x86_64.deb` in the folder you downloaded it to.
- **Other distributions:** make the AppImage executable with `chmod +x Digiens-AI-Ofis-0.6.8-linux-x86_64.AppImage`, then run it. Some systems need FUSE (`libfuse2`) first. On Ubuntu 23.10 and later the AppImage does not start; use the `.deb` there.

When a new version comes out, the app offers it. Installing a `.deb` update asks for your password.
<!-- /linux -->
