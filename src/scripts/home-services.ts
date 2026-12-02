import { shouldAnimate } from "./motion";

export function setupHomeServices() {
  const root = document.querySelector<HTMLElement>("[data-home-services]");
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = "true";
  const rows = [...root.querySelectorAll<HTMLAnchorElement>("a.service")];
  const panels = [...root.querySelectorAll<HTMLElement>("[data-service-preview]")];
  const stage = root.querySelector<HTMLElement>("[data-service-stage]")!;
  const content = root.querySelector<HTMLElement>(".services-content")!;
  const desktop = matchMedia("(min-width: 64rem)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;
  const players = [...root.querySelectorAll<HTMLVideoElement>("video")].map(video => ({
    video,
    panel: video.closest<HTMLElement>("[data-service-preview]")!,
    active: false,
  }));
  let selected = -1;
  const visibleVideos = new Set<Element>();
  let contentAnimations: Animation[] = [];

  const loadVideo = (video: HTMLVideoElement) => {
    if (video.dataset.loaded) return;
    video.querySelectorAll<HTMLSourceElement>("source[data-src]").forEach(source => {
      source.src = source.dataset.src!;
    });
    video.dataset.loaded = "true";
    video.load();
  };
  const updatePlayback = (motionChanged = false) => {
    players.forEach(player => {
      const { video, panel } = player;
      const active = !document.hidden && !panel.inert && visibleVideos.has(video);
      if (active === player.active && !motionChanged) return;
      player.active = active;
      if (!active) { video.pause(); return; }
      loadVideo(video);
      if (reducedMotion.matches) { video.pause(); return; }
      void video.play().then(() => {
        if (signal.aborted || !player.active || reducedMotion.matches) video.pause();
      }).catch(() => { /* Keep the poster visible if autoplay is blocked. */ });
    });
  };
  const positionStage = (index: number, animate: boolean) => {
    stage.style.transition = animate ? "" : "none";
    stage.classList.toggle("is-visible", index >= 0);
    if (index < 0) return;
    const top = rows[index].offsetTop + (rows[index].offsetHeight - stage.offsetHeight) / 2;
    const bounded = Math.max(0, Math.min(top, content.offsetHeight - stage.offsetHeight));
    stage.style.transform = `translateY(${bounded}px)`;
  };
  const select = (index: number, animate: boolean) => {
    const previous = selected;
    contentAnimations.forEach(animation => animation.cancel());
    contentAnimations = [];
    panels.forEach((panel, i) => {
      rows[i].classList.toggle("is-active", i === index);
      panel.hidden = desktop.matches && i !== index;
      panel.inert = panel.hidden;
    });
    selected = index;
    if (desktop.matches) {
      positionStage(index, animate);
      // Keep the outgoing image just long enough to blend into the next one.
      if (previous >= 0 && previous !== index && animate) {
        const outgoing = panels[previous];
        outgoing.hidden = false;
        const exit = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 160, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards",
        });
        contentAnimations.push(exit);
        exit.onfinish = () => {
          if (selected !== previous) outgoing.hidden = true;
        };
      }
    }
    if (desktop.matches && index >= 0 && animate) {
      contentAnimations.push(panels[index].animate(
        [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      ));
    }
    updatePlayback();
  };
  const syncLayout = () => {
    panels.forEach((panel, i) => {
      if (desktop.matches) stage.append(panel);
      else rows[i].append(panel);
    });
    select(-1, false);
  };
  rows.forEach((row, index) => {
    row.addEventListener("pointerenter", event => {
      if (!desktop.matches || !finePointer.matches || event.pointerType === "touch" || selected === index) return;
      select(index, shouldAnimate());
    }, { signal });
    row.addEventListener("focus", () => {
      if (desktop.matches && selected !== index) select(index, false);
    }, { signal });
  });
  root.addEventListener("pointerleave", () => {
    if (!desktop.matches || !finePointer.matches) return;
    const focused = rows.findIndex(row => row.matches(":focus-visible"));
    select(focused, shouldAnimate());
  }, { signal });
  root.addEventListener("focusout", event => {
    if (desktop.matches && !root.contains(event.relatedTarget as Node | null) && !root.matches(":hover")) select(-1, false);
  }, { signal });
  window.addEventListener("resize", () => {
    if (desktop.matches && selected >= 0) positionStage(selected, false);
  }, { signal });
  desktop.addEventListener("change", syncLayout, { signal });
  document.addEventListener("visibilitychange", () => updatePlayback(), { signal });
  reducedMotion.addEventListener("change", () => {
    if (desktop.matches && reducedMotion.matches) select(selected, false);
    updatePlayback(true);
  }, { signal });
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.1) visibleVideos.add(entry.target);
      else visibleVideos.delete(entry.target);
    }
    updatePlayback();
  }, { threshold: 0.1 });
  players.forEach(({ video }) => observer.observe(video));
  syncLayout();
  document.addEventListener("astro:before-swap", () => {
    listeners.abort();
    observer.disconnect();
    contentAnimations.forEach(animation => animation.cancel());
    players.forEach(({ video }) => video.pause());
  }, { once: true });
}
