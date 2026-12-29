Shamal 0.33   /   Windows x64 development preview

Extract the folder and run Shamal.exe on Windows 10 or 11 with Microsoft Edge WebView2 Evergreen Runtime installed. The executable is unsigned. It embeds the same single-player HTML as the phone download. It uses Three.js with WebGPU where available and WebGL 2 as a fallback. Local saves and the extracted game live under %LOCALAPPDATA%\Shamal\Desktop. Removing that folder also removes your progress. This build does not require Steam. There is no multiplayer.

Use the arrow keys or WASD, Space to slide, V to cycle views and Esc for the menu. Choose Explore to find expeditions, upgrades, saved times and Ultra. Ultra is optional and needs a faster GPU.

Building from source

Run npm ci and npm run release from the project root. With Python 3 and Go 1.26.12 or newer on PATH run python pc/package.py. The ZIP is written beside the project folder. Use the accompanying credits and licensing files when planning a commercial release.

Optional Steamworks developer experiment

For authorized developers only. No Steamworks binaries, app IDs or publishing credentials are included. Configure five achievements in your own unpublished partner application using the names EXPEDITION_MOREEB, EXPEDITION_QUARTER, EXPEDITION_FESTIVAL, EXPEDITION_CANYON and EXPEDITION_STORM. With the official matching 64-bit Steamworks runtime installed beside Shamal.exe, set SHAMAL_STEAM=1 and SHAMAL_APP_ID to your own numeric App ID on the dev machine. Start the build from that app's developer branch. SteamAppId must match. On completion the native bridge calls SetAchievement and StoreStats. Saves remain local regardless of success. This integration has not been tested with the Steam client. It does not verify asynchronous achievement callbacks, sync saves or support online rankings. Validate against the current SDK, implement callback monitoring and test on hardware before distribution. No Steam upload is part of this package.
