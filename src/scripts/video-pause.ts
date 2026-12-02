// Native controls and the visibility observers both dispatch the same pause event.
export function trackVideoPause(video: HTMLVideoElement, signal: AbortSignal) {
  let userPaused = false;
  let pendingAutomaticPauses = 0;

  video.addEventListener("pause", () => {
    if (pendingAutomaticPauses > 0) pendingAutomaticPauses--;
    else if (!video.ended) userPaused = true;
  }, { signal });
  video.addEventListener("play", () => { userPaused = false; }, { signal });

  return {
    get userPaused() { return userPaused; },
    pauseAutomatically() {
      if (video.paused) return;
      pendingAutomaticPauses++;
      video.pause();
    },
  };
}
