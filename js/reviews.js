const section = document.querySelector('.reviews');
const wall = section.querySelector('.reviews-wall');
const columns = [...wall.querySelectorAll('.reviews-column')];
const pause = section.querySelector('.reviews-pause');
const pauseText = pause.lastElementChild;
const progress = section.querySelector('.reviews-progress');
const mobile = matchMedia('(max-width: 700px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canObserve = 'IntersectionObserver' in window;
let inView = false;
let entered = false;
let entranceDone = false;
let paused = false;

if (canObserve) {
  for (const column of columns) {
    const copy = column.querySelector('.reviews-group').cloneNode(true);
    copy.classList.add('reviews-copy');
    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    column.querySelector('.reviews-track').append(copy);
  }
}

function updatePlayback() {
  const loop = canObserve && !mobile.matches && !reducedMotion.matches;
  section.toggleAttribute('data-loop', loop);
  section.toggleAttribute('data-running', loop && inView && entranceDone && !paused && !document.hidden);
  pause.hidden = !loop;
  progress.hidden = !mobile.matches;
  wall.tabIndex = mobile.matches ? 0 : -1;
  for (const column of columns) column.tabIndex = !loop && !mobile.matches ? 0 : -1;
  updateProgress();
}

function updateProgress() {
  if (!mobile.matches) return;
  const distance = wall.scrollWidth - wall.clientWidth;
  progress.value = distance ? Math.min(1, Math.max(0, wall.scrollLeft / distance)) : 0;
}

pause.addEventListener('click', () => {
  paused = !paused;
  section.toggleAttribute('data-paused', paused);
  pauseText.textContent = paused ? 'Продолжить' : 'Пауза';
  updatePlayback();
});
wall.addEventListener('scroll', updateProgress, { passive: true });
mobile.addEventListener('change', updatePlayback);
reducedMotion.addEventListener('change', updatePlayback);
document.addEventListener('visibilitychange', updatePlayback);
new ResizeObserver(updateProgress).observe(wall);
updatePlayback();

if (canObserve) {
  new IntersectionObserver(async entries => {
    inView = entries.at(-1).isIntersecting;
    updatePlayback();
    if (!inView || entered) return;
    entered = true;
    if (!reducedMotion.matches) {
      section.dataset.reveal = '';
      const entrance = section.getAnimations({ subtree: true })
        .filter(animation => animation.animationName && animation.animationName !== 'reviews-loop');
      await Promise.allSettled(entrance.map(animation => animation.finished));
    }
    entranceDone = true;
    updatePlayback();
  }, { rootMargin: '-60px 0px -30px' }).observe(wall);
}
