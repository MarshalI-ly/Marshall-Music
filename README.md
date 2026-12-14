# Marshall Music

YouTube music player for Windows 11: silk glass UI, YouTube sign-in for your own videos, a spinning-CD widget on the taskbar's left corner, tray icon so it keeps playing in the background, and automatic updates.

## First install
Install `MarshallMusic-Setup.exe` from this repo's **Releases** page (one time only). After that the app updates itself.

## Every fix after that
Upload the changed files to this repo (Add file > Upload files). GitHub rebuilds automatically (Actions tab) and the installed app picks up the new version within a few hours, or right away from Customize > Updates > Check for updates.

## Using it
- Search any song/artist in the top bar, or paste a YouTube link.
- Click a song to play it; results become your queue. `+` on a card adds it to the queue.
- Customize > YouTube account > Sign in. Then Discover shows For you, Liked videos, History and Subscriptions from your own account. Signing in also makes the player use your account (for example Premium without ads).
- Closing the window hides it to the tray (bottom-right, maybe under the ^ arrow). The music and the taskbar widget keep going. Right-click the tray icon to open, pause, skip, or Quit.
- Customize: themes, colors, blur, spinning CD, video, taskbar widget, start with Windows, background mode.
- Widget: spinning CD with the thumbnail, animated sound bars, title, prev/play/next. Click the CD to open the app.

## Notes
- Audio plays through YouTube's embedded player. Videos with embedding disabled get skipped.
- The sound bars are an animation tied to play/pause, not real audio analysis.
- The widget is a small always-on-top window over the left end of the taskbar (Windows doesn't allow real taskbar widgets).
- Your feeds are read from the YouTube website while you're signed in, so if YouTube changes its page layout a feed can come up empty until the app is updated.
- Windows may show a SmartScreen warning on first install because the app isn't code-signed: More info > Run anyway.
