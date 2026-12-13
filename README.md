# Silk Music

YouTube music player for Windows 11 with a silk glass UI, customization, and a spinning-CD widget on the taskbar's left corner.

## One-time setup for auto-updates (free, ~5 minutes)
1. Make a free account at github.com and create a **public** repository named `silk-music`.
2. On the repo page click **Add file > Upload files**, drag in everything from this folder (including the `.github` folder; turn on "show hidden files" if you can't see it), then Commit.
   - Tip: the `.github/workflows/release.yml` file must end up in the repo. If the web upload skips hidden folders, use **Add file > Create new file**, type `.github/workflows/release.yml`, and paste the file's contents.
3. In the repo go to **Settings > Actions > General > Workflow permissions**, choose **Read and write permissions**, Save.
4. Open the **Actions** tab and wait for "Release" to turn green (~3-5 min). The installer is now under **Releases** on the repo page.
5. Download and install `SilkMusic-Setup.exe` from Releases. Do this once.

## Every fix after that
Upload the changed files to the repo (same drag-and-drop). GitHub rebuilds automatically. Your installed Silk Music checks on launch and every 3 hours, downloads the new version in the background, and installs it the next time you close it (or press "Restart & update" in Customize > Updates). No reinstalling.

## Local build (optional)
Double-click `build.bat` for a local installer in `dist`, or `run.bat` to run without building. Local builds don't publish updates.

## Using it
- Search any song/artist in the top bar, or paste a YouTube link.
- Click a song to play it; the results list becomes your queue. `+` on a card adds it to the queue.
- Space = play/pause. Keyboard media keys work too.
- "Customize" tab: themes, accent colors, glass blur, spinning CD, show video, taskbar widget, updates.
- Widget: spinning CD with the video thumbnail, animated sound bars, title, prev/play/next. Click the CD to open the app.

## Notes
- Audio plays through YouTube's official embedded player. Videos with embedding disabled get skipped automatically.
- The sound bars are an animation tied to play/pause, not a real audio analysis.
- Windows 11 does not allow real widgets inside the taskbar, so the widget is a small always-on-top window drawn over the left end of the taskbar.
- Windows may show a "SmartScreen" warning the first time you run the installer because the app isn't code-signed. Click More info > Run anyway.
