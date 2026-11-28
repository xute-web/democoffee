import { createIndicatorProgress } from './indicator-progress.js';

const section = document.querySelector('.atmosphere');
const grid = section.querySelector('.gallery-grid');
const photos = [...grid.querySelectorAll('[data-photo]')];
const arrows = section.querySelector('.atmosphere-arrows');
const footer = section.querySelector('.atmosphere-footer');
const pause = section.querySelector('.atmosphere-pause');
const segments = section.querySelector('.atmosphere-segments');
const mobile = matchMedia('(max-width: 700px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const easing = 'cubic-bezier(.22, 1, .36, 1)';

let active = 0;
let inView = false;
let hovered = false;
let paused = false;
let imagePreparation;
let entranceStarted = false;
let entranceDone = false;
let slide;
let pending;
let touch;

const wrap = index => (index + photos.length) % photos.length;

function schedule() {
  const running = entranceDone && inView && !hovered && !paused && !touch &&
    !document.hidden && !reducedMotion.matches && !grid.querySelector(':focus-visible');
  updateProgress(segments.children[active], running, reducedMotion.matches);
}

function render() {
  photos.forEach((photo, index) => {
    const selected = index === active;
    photo.setAttribute('aria-pressed', String(selected));
    photo.inert = mobile.matches && !selected;
    segments.children[index].setAttribute('aria-current', String(selected));
  });
}

function select(index, direction) {
  if (slide) {
    pending = { index, direction };
    schedule();
    return;
  }
  if (index === active) {
    schedule();
    return;
  }

  const previous = photos[active];
  const focused = document.activeElement === previous;
  const distance = wrap(index - active);
  const sign = direction ?? (distance <= photos.length / 2 ? 1 : -1);
  active = index;
  render();
  if (focused && mobile.matches) photos[active].focus({ preventScroll: true });

  if (mobile.matches && !reducedMotion.matches) {
    const current = [
      previous.animate([
        { visibility: 'visible', transform: 'translateX(0)' },
        { visibility: 'visible', transform: `translateX(${sign * -100}%)` },
      ], { duration: 580, easing }),
      photos[active].animate([
        { transform: `translateX(${sign * 100}%)` },
        { transform: 'translateX(0)' },
      ], { duration: 580, easing }),
    ];
    slide = current;
    Promise.allSettled(current.map(animation => animation.finished)).then(() => {
      if (slide !== current) return;
      slide = undefined;
      if (!pending) return;
      const next = pending;
      pending = undefined;
      select(next.index, next.direction);
    });
  }
  schedule();
}

photos.forEach((photo, index) => {
  photo.style.setProperty('--gallery-index', index);
  photo.addEventListener('click', () => select(index));
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', photo.getAttribute('aria-label'));
  button.setAttribute('aria-controls', grid.id);
  button.addEventListener('click', () => select(index));
  segments.append(button);
});

function step(direction) {
  select(wrap((pending?.index ?? active) + direction), direction);
}

arrows.addEventListener('click', event => {
  const button = event.target.closest('[data-gallery-step]');
  if (button) step(Number(button.dataset.galleryStep));
});
section.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  step(event.key === 'ArrowLeft' ? -1 : 1);
});

pause.addEventListener('click', () => {
  paused = !paused;
  pause.toggleAttribute('data-paused', paused);
  pause.setAttribute('aria-label', paused ? 'Возобновить автопрокрутку фотографий' : 'Приостановить автопрокрутку фотографий');
  schedule();
});

grid.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'mouse') return;
  hovered = true;
  schedule();
});
grid.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'mouse') return;
  hovered = false;
  schedule();
});
grid.addEventListener('focusin', schedule);
grid.addEventListener('focusout', () => queueMicrotask(schedule));

grid.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary || !mobile.matches) return;
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
  schedule();
});
for (const type of ['pointerup', 'pointercancel']) {
  grid.addEventListener(type, event => {
    if (touch?.id !== event.pointerId) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = undefined;
    if (type === 'pointerup' && Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      event.preventDefault();
      step(dx > 0 ? -1 : 1);
    } else {
      schedule();
    }
  });
}

function updateMotion() {
  const current = slide;
  slide = pending = undefined;
  current?.forEach(animation => animation.cancel());
  pause.hidden = reducedMotion.matches;
  render();
  schedule();
}

mobile.addEventListener('change', updateMotion);
reducedMotion.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', schedule);
const updateProgress = createIndicatorProgress(segments, 4200, () => select(wrap(active + 1), 1));
grid.dataset.ready = '';
arrows.hidden = footer.hidden = false;
updateMotion();

if ('IntersectionObserver' in window) {
  new IntersectionObserver(async entries => {
    inView = entries.at(-1).isIntersecting;
    schedule();
    if (!inView || entranceStarted) return;
    imagePreparation ??= Promise.allSettled(photos.map(photo => {
      const image = photo.querySelector('img');
      image.loading = 'eager';
      return image.decode();
    }));
    await imagePreparation;
    if (!inView || entranceStarted) return;
    entranceStarted = true;
    if (!reducedMotion.matches) {
      section.dataset.reveal = '';
      await Promise.allSettled(section.getAnimations({ subtree: true })
        .filter(animation => animation.animationName).map(animation => animation.finished));
    }
    entranceDone = true;
    schedule();
  }, { rootMargin: '-72px 0px -24px' }).observe(grid);
}
