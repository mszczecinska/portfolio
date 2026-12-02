import { shouldAnimate } from "./motion";
import { trackVideoPause } from "./video-pause";

export function setupHomeServices() {
  const root = document.querySelector<HTMLElement>("[data-home-services]");
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = "true";
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-service-trigger]")];
  const panels = [...root.querySelectorAll<HTMLElement>("[data-service-preview]")];
  const rows = buttons.map(button => button.closest<HTMLElement>(".service")!);
  const stage = root.querySelector<HTMLElement>("[data-service-stage]")!;
  const content = root.querySelector<HTMLElement>(".services-content")!;
  const desktop = matchMedia("(min-width: 64rem)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;
  const players = [...root.querySelectorAll<HTMLVideoElement>("video")].map(video => ({
    video,
    pauseState: trackVideoPause(video, signal),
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
      const { video, panel, pauseState } = player;
      const active = !document.hidden && !panel.inert && visibleVideos.has(video);
      if (active === player.active && !motionChanged) return;
      player.active = active;
      if (!active) { pauseState.pauseAutomatically(); return; }
      loadVideo(video);
      if (reducedMotion.matches) { pauseState.pauseAutomatically(); return; }
      if (pauseState.userPaused) return;
      void video.play().then(() => {
        if (signal.aborted || !player.active || reducedMotion.matches) pauseState.pauseAutomatically();
      }).catch(() => { /* Native controls remain available when autoplay is blocked. */ });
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
  const setExpanded = (index: number, expanded: boolean) => {
    buttons[index].setAttribute("aria-expanded", String(expanded));
    panels[index].hidden = !expanded;
    panels[index].inert = !expanded;
    panels[index].setAttribute("aria-hidden", String(!expanded));
  };
  const toggleMobile = (index: number) => {
    const opening = buttons[index].getAttribute("aria-expanded") !== "true";
    setExpanded(index, opening);
    updatePlayback();
  };
  const select = (index: number, animate: boolean) => {
    const previous = selected;
    contentAnimations.forEach(animation => animation.cancel());
    contentAnimations = [];
    buttons.forEach((_, i) => setExpanded(i, i === index));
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
    select(-1, false);
    panels.forEach((panel, i) => {
      if (desktop.matches) stage.append(panel);
      else rows[i].querySelector(".service-details__inner")!.append(panel);
    });
  };
  buttons.forEach((button, index) => {
    button.disabled = false;
    rows[index].addEventListener("pointerenter", event => {
      if (!desktop.matches || !finePointer.matches || event.pointerType === "touch" || selected === index) return;
      select(index, shouldAnimate());
    }, { signal });
    button.addEventListener("focus", () => {
      if (desktop.matches && selected !== index) select(index, false);
    }, { signal });
    button.addEventListener("click", () => {
      if (!desktop.matches) toggleMobile(index);
      else if (selected !== index) select(index, shouldAnimate());
    }, { signal });
    rows[index].addEventListener("click", event => {
      if (desktop.matches || (event.target as Element).closest("a, button, video, [data-service-preview]")) return;
      toggleMobile(index);
    }, { signal });
    button.addEventListener("keydown", event => {
      const targets: Record<string, number> = { ArrowDown: (index + 1) % buttons.length, ArrowUp: (index - 1 + buttons.length) % buttons.length, Home: 0, End: buttons.length - 1 };
      if (!(event.key in targets)) return;
      event.preventDefault();
      buttons[targets[event.key]].focus();
    }, { signal });
  });
  root.addEventListener("pointerleave", () => {
    if (!desktop.matches || !finePointer.matches) return;
    const focused = buttons.findIndex(button => button.closest(".service")!.contains(document.activeElement) && !!document.activeElement?.matches(":focus-visible"));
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
