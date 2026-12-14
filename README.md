# Marshall Music

YouTube music player for Windows 11: silk glass UI, YouTube sign-in for your own videos, a spinning-CD widget on the taskbar's left corner, tray icon so it keeps playing in the background, and automatic updates.

## First install
Install `MarshallMusic-Setup.exe` from this repo's **Releases** page (one time only). After that the app updates itself.

## Every fix after that
Upload the changed files to this repo (Add file > Upload files). GitHub rebuilds automatically (Actions tab) and the installed app picks up the new version within a few hours, or right away from Customize > Updates > Check for updates.

## One-time Google setup (needed for sign-in)
1. Go to console.cloud.google.com, create a project.
2. APIs & Services > Library > enable **YouTube Data API v3**.
3. APIs & Services > OAuth consent screen: External, add yourself under **Test users**.
4. Credentials > Create credentials > OAuth client ID > type **TVs and Limited Input devices**.
5. Paste the Client ID and Client secret into `google-config.js`, upload it to GitHub.

## Using it
- The start page is "Your mix" (europop, eurodance, nightcore...). Chips below switch genres. Heart a song to save it to Favorites (stored on your PC).
- When the queue ends, the app keeps playing similar songs (turn off in Customize > Player).
- Search any song/artist in the top bar, or paste a YouTube link.
- Click a song to play it; results become your queue. `+` on a card adds it to the queue.
- Customize > YouTube account > Sign in. The app shows a code, opens google.com/device in your normal browser, you type the code and approve, and the app signs itself in. Then Discover shows For you (a mix), Liked videos and Subscriptions.
- Closing the window hides it to the tray (bottom-right, maybe under the ^ arrow). The music and the taskbar widget keep going. Right-click the tray icon to open, pause, skip, or Quit.
- Customize: themes, colors, blur, spinning CD, video, taskbar widget, start with Windows, background mode.
- Widget: spinning CD with the thumbnail, animated sound bars, title, prev/play/next. Click the CD to open the app.

## Notes
- Audio plays through YouTube's embedded player. Videos with embedding disabled get skipped.
- The sound bars are an animation tied to play/pause, not real audio analysis.
- The widget is a small always-on-top window over the left end of the taskbar (Windows doesn't allow real taskbar widgets).
- Feeds use the official YouTube API. It can't read watch History or YouTube's own recommendations, so "For you" is a mix of your liked videos and new uploads from your subscriptions. Signing in no longer changes the player itself (no Premium ad-free).
- Windows may show a SmartScreen warning on first install because the app isn't code-signed: More info > Run anyway.
