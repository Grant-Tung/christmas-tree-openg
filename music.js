'use strict';
/* Music: Sia — Snowman, streamed from YouTube via the IFrame API
   (official video gset79KMmt0, starts at 38s to skip the intro).
   No audio file is downloaded or hosted here: a hidden player streams
   it from YouTube. Same interface as the old Web Audio synth class
   (play / pause / playing / muted / setMuted) so app.js is untouched. */

const YT_VIDEO_ID = 'gset79KMmt0';
const YT_START_SECONDS = 38;

class ChristmasMusic {
  constructor() {
    this.playing = false;
    this.muted = false;
    this._player = null;
    this._ready = false;
    this._createPlayer();
  }

  _createPlayer() {
    const make = () => {
      this._player = new YT.Player('yt-player', {
        videoId: YT_VIDEO_ID,
        playerVars: {
          autoplay: 0, controls: 0, disablekb: 1, fs: 0,
          iv_load_policy: 3, modestbranding: 1,
          playsinline: 1, rel: 0, start: YT_START_SECONDS,
        },
        events: {
          onReady: () => {
            this._ready = true;
            if (this.muted) this._player.mute();
            if (this.playing) this._player.playVideo();
          },
          onStateChange: (e) => {
            // Replay from the start offset (skip the video intro).
            if (e.data === YT.PlayerState.ENDED && this.playing) {
              this._player.seekTo(YT_START_SECONDS, true);
              this._player.playVideo();
            }
          },
        },
      });
      window.__ytPlayer = this._player; // debug hook
    };
    if (window.YT && window.YT.Player) make();
    else window.onYouTubeIframeAPIReady = make;
  }

  play() {
    this.playing = true;
    if (this._ready && this._player) this._player.playVideo();
  }
  pause() {
    this.playing = false;
    if (this._ready && this._player) this._player.pauseVideo();
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  setMuted(m) {
    this.muted = !!m;
    if (this._ready && this._player) {
      if (this.muted) this._player.mute();
      else this._player.unMute();
    }
  }
}

window.ChristmasMusic = ChristmasMusic;
