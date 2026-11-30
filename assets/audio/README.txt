The Last Star - game audio

Music selected by the project owner from Gates of Heaven (ithappy studios):
  menu  -> track 1, angel_choir
  map 1 -> track 8, heavenly_refuge
  map 2 -> track 5, flight_of_the_soul
  map 3 -> track 3, echoes_of_edem (spelling from the original file)

These are full 3-5 minute tracks, not 30 second previews. The game copies are
stereo 32 kHz MP3, 128 kbit/s, with near-silent padding trimmed. The final three
seconds blend into the first three seconds with equal-power sine/cosine curves.
The resulting periodic audio begins at the original three-second point; its
tail connects to the adjacent sample of that point. Web Audio decodes the
MP3 and uses AudioBufferSourceNode.loop, avoiding media ended-event delays.
Menu/map changes start fading the outgoing track immediately over 0.2 seconds,
with a hard stop after 0.22 seconds, even if the new track is not loaded yet.
The next track fades in over 0.22 seconds. Compressed bytes are prefetched before
audio unlock; the selected map and subsequent map are prepared in advance.
At most two decoded tracks are cached, with downloaded bytes reused after eviction.
Replaying the same map preserves the
current music position. Settings/results lower music; hiding the tab suspends
audio. Separate Sound and Music sliders control independent gain buses and
save their levels independently. Sound affects sampled and synthesized SFX;
Music affects background tracks and optional video audio. A zero level mutes
only that channel. Scene ducking multiplies the selected Music level, so opening
settings/results cannot unmute music set to zero. Changing Music preserves the
current playback position. Legacy shared volume/mute preferences migrate to
both channels when no independent preferences have been saved yet.
Browser audio starts after the first keyboard/pointer interaction.

SFX from Kenney (CC0):
  drop.mp3 <- Interface Sounds/Audio/drop_001.ogg
  win.mp3  <- Music Jingles/jingles_PIZZI10.ogg (ascending pizzicato)
  lose.mp3 <- Music Jingles/jingles_PIZZI01.ogg (descending pizzicato)
  https://kenney.nl/assets/interface-sounds
  https://kenney.nl/assets/music-jingles
Other land/star/miss cues retain their short synthesized sounds.
Button activation uses a quiet 65 ms synthesized sine chime (660 to 880 Hz),
with a 6 ms attack to avoid a sharp click. Mouse, touch and keyboard activation
share one native click listener inside the game; disabled buttons, sliders and
the gameplay canvas do not trigger it. This cue uses the Sound bus, including
its zero-volume mute, independently of Music. No extra audio download is needed.
Hazard feedback uses two quiet synthesized cues on the same Sound bus:
  map 2 seagull: 100 ms triangle glide, 760 to 510 Hz, peak gain 0.07
  map 3 celestial attraction (internal cue key: whirlwind):
    180 ms sine glide, 300 to 520 Hz, peak gain 0.045
Both have a gentle 12 ms attack. Bird feedback occurs on its one-time collision;
attraction feedback occurs only once per affected falling block, avoiding repeated
audio while it remains inside the radius. Music settings do not affect them.
Large map 3 meteors add two quiet Sound cues with the same gentle attack:
  meteorWarning: 120 ms sine, 420 to 560 Hz, peak gain 0.035
  meteorImpact: 220 ms triangle, 140 to 60 Hz, peak gain 0.08
One warning and one impact cue per event; neither loops. Sound at zero silences
both while Music remains independent.

See sources.json for source filenames, trim points, durations and provenance.
See licenses/ for the original license documents. Gates of Heaven audio is
licensed for inclusion in this game; it is not a standalone audio asset pack.

Rebuild music with FFmpeg (development tool only):
  node tools/build-music.mjs <original-pack-directory> <ffmpeg-executable>
The rebuild applies conservative -3 dB headroom to the crossfaded output.
Recheck /tests/visual-audio.html after replacing/rebuilding audio.
