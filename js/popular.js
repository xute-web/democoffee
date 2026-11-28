import { createIndicatorProgress } from './indicator-progress.js';

const track = document.querySelector('[data-popular]');
const section = track.closest('.popular');
const controls = section.querySelector('.popular-controls');
const indicators = section.querySelector('.popular-indicators');
const autoplay = section.querySelector('.popular-autoplay');
const mobile = matchMedia('(max-width: 700px)');
const tablet = matchMedia('(max-width: 950px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const easing = 'cubic-bezier(.22, 1, .36, 1)';
const cards = [...track.querySelectorAll('[data-product]')].map(element => ({
  element,
  photo: element.querySelector('.popular-photo'),
  summary: element.querySelector('.popular-summary'),
  info: element.querySelector('.popular-info'),
  select: element.querySelector('.popular-select'),
}));

let active = 0;
let animations = [];
let gesture;
let blockClick = false;
let available = 0;
let gap = 0;
let inView = false;
let paused = false;
let hovered = false;
const wrap = index => (index + cards.length) % cards.length;
const visibleCount = () => mobile.matches ? 1 : tablet.matches ? 3 : 4;
const timing = ms => mobile.matches ? Math.round(ms * .78) : ms;

for (const [index, card] of cards.entries()) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', card.select.getAttribute('aria-label'));
  button.setAttribute('aria-controls', track.id);
  button.addEventListener('click', () => jump(index));
  card.select.addEventListener('click', () => { if (!blockClick) jump(index); });
  indicators.append(button);
}

function slotFor(index, current) {
  const offset = wrap(index - current);
  return offset === cards.length - 1 ? -1 : offset;
}

function box(slot) {
  const visible = visibleCount();
  const space = available - gap * (visible - 1);
  const featured = visible === 1 ? available : space * (visible === 3 ? .55 : .4);
  const compact = visible === 1 ? available : (space - featured) / (visible - 1);
  return {
    x: slot <= 0 ? slot * (compact + gap) : featured + gap + (slot - 1) * (compact + gap),
    width: slot === 0 ? featured : compact,
  };
}

function layout() {
  for (const [index, card] of cards.entries()) {
    const slot = slotFor(index, active);
    const visible = slot >= 0 && slot < visibleCount();
    const featured = slot === 0;
    const { x, width } = box(slot);
    card.element.style.left = `${x}px`;
    card.element.style.width = `${width}px`;
    card.element.style.setProperty('--slot', Math.max(0, slot));
    card.element.classList.toggle('popular-featured', featured);
    card.element.inert = !visible;
    card.info.setAttribute('aria-hidden', String(!featured));
    card.summary.setAttribute('aria-hidden', String(featured));
    card.select.hidden = !visible || featured;
    indicators.children[index].setAttribute('aria-current', String(featured));
  }
}

function animate(element, frames, duration, delay = 0, fill = 'none') {
  animations.push(element.animate(frames, { duration: timing(duration), delay: timing(delay), easing, fill }));
}

function settle() {
  for (const animation of animations) animation.cancel();
  animations = [];
}

function change(step, drag = 0) {
  if (animations.some(animation => animation.playState === 'running' || animation.playState === 'paused')) return;
  settle();
  const previous = active;
  if (step && track.contains(document.activeElement) && document.activeElement !== track) track.focus({ preventScroll: true });
  active = wrap(active + step);
  layout();
  scheduleRotation();
  if (reducedMotion.matches || (!step && !drag)) return;
  const visible = visibleCount();
  const height = track.clientHeight - 2;

  for (const [index, card] of cards.entries()) {
    let first = slotFor(index, previous);
    let last = slotFor(index, active);
    if (first < 0 || first >= visible) first = last + step;
    if (last < 0 || last >= visible) last = first - step;
    if ((first < 0 || first >= visible) && (last < 0 || last >= visible)) continue;

    const start = box(first);
    const end = box(last);
    const final = box(slotFor(index, active));
    const frame = ({ x, width }, offset, shift = 0) => ({
      transform: `translateX(${x - final.x + shift}px)`, width: `${width}px`, offset,
    });
    const frames = [frame(start, 0, drag), frame(end, 1)];
    if (step && last - first !== -step) {
      const exit = box(step > 0 ? -1 : visible);
      const entry = box(step > 0 ? visible : -1);
      frames.splice(1, 0, frame(exit, .48), frame(entry, .48));
    }
    animate(card.element, frames, step ? 900 : 350);

    if (!step || (index !== active && index !== previous)) continue;
    const fromFeatured = index === previous;
    if (mobile.matches) {
      if (fromFeatured) {
        animate(card.info, [{ display: 'flex', opacity: 1 }, { display: 'flex', opacity: 0 }], 150);
        animate(card.summary, [{ opacity: 0 }, { opacity: 0 }], 900);
      }
      continue;
    }
    animate(card.photo, [
      { width: `${(start.width - 2) * (fromFeatured ? .57 : 1)}px`, height: `${height * (fromFeatured ? 1 : .58)}px` },
      { width: `${(end.width - 2) * (fromFeatured ? 1 : .57)}px`, height: `${height * (fromFeatured ? .58 : 1)}px` },
    ], 900);
    if (fromFeatured) {
      for (const field of card.info.children) animate(field, [{ opacity: 1 }, { opacity: 0 }], 150, 0, 'forwards');
      animate(card.info, [
        { display: 'flex', width: `${(start.width - 2) * .43}px`, clipPath: 'inset(0)', opacity: 1 },
        { display: 'flex', width: `${(start.width - 2) * .43}px`, clipPath: 'inset(0 0 0 100%)', opacity: 0 },
      ], 260);
      animate(card.summary, [{ opacity: 0 }, { opacity: 1 }], 350, 350, 'backwards');
    }
  }

  if (step) {
    const info = cards[active].info;
    animate(info, [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0)' }], 500, 150, 'backwards');
    const fields = [info.children[0], info.children[1], ...info.children[2].children];
    for (const [index, field] of fields.entries()) {
      animate(field, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)' }], 350, 350 + index * 60, 'backwards');
    }
  }
  const transition = animations;
  Promise.allSettled(transition.map(animation => animation.finished)).then(() => {
    if (animations === transition) settle();
  });
}

function jump(index) {
  if (index === active) return;
  const forward = wrap(index - active);
  const step = forward < visibleCount() || forward <= cards.length / 2 ? forward : forward - cards.length;
  change(step);
}

controls.addEventListener('click', event => {
  const button = event.target.closest('[data-popular-step]');
  if (button) change(Number(button.dataset.popularStep));
});
section.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  change(event.key === 'ArrowLeft' ? -1 : 1);
});

track.addEventListener('pointerdown', event => {
  if (animations.length || gesture || !event.isPrimary || event.button !== 0) return;
  blockClick = false;
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), drag: 0, captured: false };
  scheduleRotation();
});
track.addEventListener('pointermove', event => {
  if (event.pointerId !== gesture?.id) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (!gesture.captured) {
    if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { gesture = undefined; scheduleRotation(); return; }
    if (Math.abs(dx) < 8) return;
    track.setPointerCapture(event.pointerId);
    track.setAttribute('data-dragging', '');
    gesture.captured = true;
  }
  const limit = box(1).x;
  gesture.drag = Math.max(-limit, Math.min(box(-1).width, dx));
  track.style.setProperty('--drag', `${gesture.drag}px`);
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
  track.addEventListener(type, event => {
    if (event.pointerId !== gesture?.id || (type === 'pointerleave' && gesture.captured)) return;
    if (type === 'lostpointercapture' && event.target !== track) return;
    const { drag, time, captured } = gesture;
    gesture = undefined;
    scheduleRotation();
    if (!captured) return;
    blockClick = true;
    track.removeAttribute('data-dragging');
    track.style.removeProperty('--drag');
    const distance = Math.abs(drag);
    const moved = distance > 65 || (distance > 24 && distance / (performance.now() - time) > .4);
    const step = type === 'pointerup' && moved ? (drag < 0 ? 1 : -1) : 0;
    change(step, drag);
    setTimeout(() => { blockClick = false; }, 0);
  });
}

function resize() {
  settle();
  available = track.clientWidth;
  gap = parseFloat(getComputedStyle(track).getPropertyValue('--card-gap'));
  layout();
}
function scheduleRotation() {
  const running = inView && !paused && !hovered && !gesture && !document.hidden &&
    !reducedMotion.matches && !track.contains(document.activeElement);
  updateProgress(indicators.children[active], running, reducedMotion.matches);
}

autoplay.addEventListener('click', () => {
  paused = !paused;
  autoplay.toggleAttribute('data-paused', paused);
  autoplay.setAttribute('aria-label', paused ? 'Возобновить автопрокрутку' : 'Приостановить автопрокрутку');
  scheduleRotation();
});
track.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'mouse') return;
  hovered = true;
  scheduleRotation();
});
track.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'mouse') return;
  hovered = false;
  scheduleRotation();
});
track.addEventListener('focusin', scheduleRotation);
track.addEventListener('focusout', () => queueMicrotask(scheduleRotation));
document.addEventListener('visibilitychange', scheduleRotation);
reducedMotion.addEventListener('change', () => {
  settle();
  autoplay.hidden = reducedMotion.matches;
  scheduleRotation();
});

const updateProgress = createIndicatorProgress(indicators, 4000, () => change(1));
track.dataset.ready = '';
controls.hidden = indicators.hidden = false;
autoplay.hidden = reducedMotion.matches;
resize();
new ResizeObserver(resize).observe(track);

new IntersectionObserver(([entry]) => {
  inView = entry.intersectionRatio >= .2;
  if (inView) section.dataset.reveal = '';
  scheduleRotation();
}, { threshold: .2 }).observe(track);
