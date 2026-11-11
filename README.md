# FiveM Texture Studio – Windows EXE

Your editor (`index.html`) inside a Windows desktop app. The finished .exe files need nothing else installed.

## How to get the EXE
1. Copy your `index.html` into this folder (next to `package.json`).
2. Create a free GitHub account and a new repository (Private is fine).
3. Click **uploading an existing file**, drag ALL the files and folders from this folder into the page, wait for the upload, click **Commit changes**.
4. Open the **Actions** tab, click **Build Windows installer + portable EXE** on the left, then **Run workflow** (green button).
5. After about 5 minutes, open the finished run and download **FiveM-Texture-Studio-Windows** at the bottom. Unzip it:
   - `...Setup-1.0.0.exe` – installer
   - `...Portable.exe` – single file, no installation

Windows SmartScreen may say "unknown publisher" because the app is not code-signed: click More info → Run anyway.
