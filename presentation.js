(() => {
  const slides = [...document.querySelectorAll(".slide")];
  const navButtons = [...document.querySelectorAll(".deck-nav [data-goto]")];
  const currentLabel = document.querySelector(".deck-status__current");
  const totalLabel = document.querySelector(".deck-status__total");
  const progress = document.querySelector(".progress span");
  const autoplayButton = document.querySelector(".autoplay");
  const autoplayLabel = document.querySelector(".autoplay__label");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const counterRuns = new WeakMap();

  let activeIndex = 0;
  let frameRequested = false;
  let autoplayTimer = null;

  const pad = (value) => String(value).padStart(2, "0");

  function formatValue(value, element) {
    const decimals = Number(element.dataset.decimals || 0);
    const useGrouping = element.dataset.grouping === "true";
    const prefix = element.dataset.prefix || "";
    const suffix = element.dataset.suffix || "";
    const formatted = useGrouping
      ? value.toLocaleString("en-US", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : value.toFixed(decimals);
    return `${prefix}${formatted}${suffix}`;
  }

  function animateCounter(element, order) {
    const target = Number(element.dataset.counter);
    if (!Number.isFinite(target)) return;

    const previousRun = counterRuns.get(element) || 0;
    const run = previousRun + 1;
    counterRuns.set(element, run);
    element.classList.remove("counter-finished");
    element.textContent = formatValue(0, element);

    const delay = reducedMotion.matches ? 0 : Math.min(order * 62, 360);
    const duration = reducedMotion.matches ? 1 : 1250 + Math.min(order * 35, 260);

    window.setTimeout(() => {
      if (counterRuns.get(element) !== run) return;
      const start = performance.now();

      function tick(now) {
        if (counterRuns.get(element) !== run) return;
        const progressValue = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progressValue, 4);
        element.textContent = formatValue(target * eased, element);

        if (progressValue < 1) {
          requestAnimationFrame(tick);
          return;
        }

        element.textContent = formatValue(target, element);
        element.classList.add("counter-finished");
      }

      requestAnimationFrame(tick);
    }, delay);
  }

  function runCounters(slide) {
    slide.querySelectorAll("[data-counter]").forEach((counter, index) => {
      animateCounter(counter, index);
    });
  }

  function setActive(index, shouldUpdateHash = true) {
    if (index < 0 || index >= slides.length) return;
    const changed = activeIndex !== index;
    activeIndex = index;

    slides.forEach((slide, slideIndex) => {
      slide.classList.toggle("is-active", slideIndex === index);
    });

    navButtons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.classList.toggle("is-active", selected);
      if (selected) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });

    currentLabel.textContent = pad(index + 1);
    totalLabel.textContent = pad(slides.length);
    progress.style.width = `${((index + 1) / slides.length) * 100}%`;
    document.body.dataset.slide = String(index + 1);

    if (changed || !slides[index].dataset.counted) {
      runCounters(slides[index]);
      slides[index].dataset.counted = "true";
    }

    if (shouldUpdateHash) {
      history.replaceState(null, "", `#${slides[index].id}`);
    }
  }

  function closestSlideToViewportCenter() {
    const center = window.innerHeight / 2;
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;

    slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const slideCenter = rect.top + Math.min(rect.height, window.innerHeight) / 2;
      const distance = Math.abs(slideCenter - center);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    return closestIndex;
  }

  function updateFromScroll() {
    frameRequested = false;
    setActive(closestSlideToViewportCenter());
  }

  function requestScrollUpdate() {
    if (frameRequested) return;
    frameRequested = true;
    requestAnimationFrame(updateFromScroll);
  }

  function goTo(index) {
    const normalized = (index + slides.length) % slides.length;
    slides[normalized].scrollIntoView({
      behavior: reducedMotion.matches ? "auto" : "smooth",
      block: "start",
    });
    setActive(normalized);
  }

  navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const index = slides.findIndex((slide) => slide.id === button.dataset.goto);
      if (index >= 0) goTo(index);
    });
  });

  window.addEventListener(
    "keydown",
    (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;

      if (["ArrowDown", "PageDown", " ", "Enter"].includes(event.key)) {
        event.preventDefault();
        goTo(activeIndex + 1);
      } else if (["ArrowUp", "PageUp"].includes(event.key)) {
        event.preventDefault();
        goTo(activeIndex - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goTo(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goTo(slides.length - 1);
      }
    },
    { passive: false },
  );

  function stopAutoplay() {
    if (autoplayTimer) window.clearInterval(autoplayTimer);
    autoplayTimer = null;
    autoplayButton.setAttribute("aria-pressed", "false");
    autoplayLabel.textContent = "AUTOPLAY";
  }

  function startAutoplay() {
    stopAutoplay();
    autoplayButton.setAttribute("aria-pressed", "true");
    autoplayLabel.textContent = "PAUSE";
    autoplayTimer = window.setInterval(() => goTo(activeIndex + 1), 8500);
  }

  autoplayButton.addEventListener("click", () => {
    if (autoplayTimer) stopAutoplay();
    else startAutoplay();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && autoplayTimer) stopAutoplay();
  });

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate, { passive: true });

  window.addEventListener(
    "pointermove",
    (event) => {
      const x = (event.clientX / window.innerWidth - 0.5) * 2;
      const y = (event.clientY / window.innerHeight - 0.5) * 2;
      document.documentElement.style.setProperty("--mx", x.toFixed(3));
      document.documentElement.style.setProperty("--my", y.toFixed(3));
    },
    { passive: true },
  );

  const initialIndex = slides.findIndex((slide) => `#${slide.id}` === window.location.hash);
  if (initialIndex >= 0) {
    requestAnimationFrame(() => {
      slides[initialIndex].scrollIntoView({ behavior: "auto", block: "start" });
      setActive(initialIndex, false);
    });
  } else {
    setActive(0, false);
  }
})();
