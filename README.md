# Screenloop — Android TV signage proof of concept

A static React/Vite test for fullscreen video, in-memory Blob playback and the Screen Wake Lock API. This is not production authentication: the credentials are public (`admin` / `123456`).

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the displayed local URL. For a TV on the same network, use the network URL shown by Vite. Run `npm run build` for TypeScript checks and a production build; `npm run preview` serves the build locally.

## Use

Sign in and let all three download attempts finish. Each video is retried up to three times after its first attempt; any successfully cached videos will play. Click/tap the video or press Enter/OK while the player has focus to toggle fullscreen. The web cursor is hidden while fullscreen is active and returns when fullscreen exits. Some TV browsers draw their own pointer outside the webpage, which CSS cannot hide. Press **D** for diagnostics, or use Tab/remote navigation to focus and activate the normally hidden Diagnostics button. The panel provides cache, playback, fullscreen, wake-lock and error information, plus actions to restart or log out. If autoplay is blocked, use Resume playback. If fullscreen fails, use Enter fullscreen to retry.

Videos stay in page memory across logout and subsequent login, and are downloaded again after refresh. The player uses Blob URLs only. Download errors may indicate network, host, or CORS restrictions; update `src/data/playlist.ts` with suitable CORS-enabled MP4 URLs if necessary. The original Google sample URLs returned HTTP 403 during implementation, so the playlist uses Samplelib test clips instead. These URLs responded with CORS access when checked; availability and licensing may change and should be verified before any use beyond this test.

## Deploy to Netlify

Deploy this directory as a static site with build command `npm run build` and publish directory `dist`. HTTPS is required for the Screen Wake Lock API. No SPA redirect is needed because the app does not use client-side routes.

## Browser and TV testing

Fullscreen requires a user gesture and can be rejected or controlled by the browser. Wake lock requires a supported browser and secure context, can be released by the system, and cannot guarantee that Android TV power-saving or screensaver policies are disabled. Some TV remotes do not offer a D key; use focus navigation to the Diagnostics button instead. OS-controlled Back/Home keys cannot reliably be intercepted. Video formats and memory capacity vary by device. A refresh loses the in-memory cache.

On a physical TV, verify remote navigation, fullscreen, video transitions, cached replays and wake-lock status. Leave playback running at least eight hours (preferably 24), monitor the screen and diagnostic counters, and inspect browser network traffic to confirm videos are not downloaded again. Physical TV and endurance results must be recorded on the target device.
