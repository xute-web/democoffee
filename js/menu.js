const showcase = document.querySelector('[data-menu]');
const nav = document.querySelector('.categories');
const rail = nav.querySelector('.category-scroll');
const track = nav.querySelector('.category-track');
const indicator = nav.querySelector('.category-indicator');
const links = [...track.querySelectorAll('a')];
const sections = [...showcase.querySelectorAll('.menu-section')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = document.querySelector('#gallery');
const detailImage = dialog.querySelector('img');
const ease = 'cubic-bezier(.22, 1, .36, 1)';
let current;
let transition;
let requested = 0;

function moveIndicator(reveal = false) {
  const link = links[sections.indexOf(current)];
  if (!link) return;
  const left = link.offsetLeft;
  const width = link.offsetWidth;
  indicator.style.width = `${width}px`;
  indicator.style.transform = `translateX(${left}px)`;
  if (reveal && (left < rail.scrollLeft || left + width > rail.scrollLeft + rail.clientWidth)) {
    rail.scrollTo({ left: left + (width - rail.clientWidth) / 2, behavior: reduced.matches ? 'instant' : 'smooth' });
  }
}

function enterCard(card, delay, duration) {
  if (reduced.matches) return;
  card.animate(
    [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'translateY(0)' }],
    { duration, delay, easing: ease, fill: 'backwards' },
  );
}

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    observer.unobserve(entry.target);
    const row = entry.target.parentElement;
    const columnCount = getComputedStyle(row).gridTemplateColumns.split(' ').length;
    const offset = [...row.children].indexOf(entry.target) % columnCount;
    enterCard(entry.target, offset * 75, 700);
  }
}, { threshold: .12 });

function render(next, switching) {
  sections.forEach((section, index) => {
    section.hidden = section !== next;
    if (section === next) links[index].setAttribute('aria-current', 'location');
    else links[index].removeAttribute('aria-current');
  });
  current = next;
  moveIndicator(true);
  observer.disconnect();

  const grid = next.querySelector('.menu-items');
  const columnCount = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  for (const [index, card] of [...grid.children].entries()) {
    const image = card.querySelector('img');
    if (image && index < columnCount) {
      image.loading = 'eager';
      image.fetchPriority = index === 0 ? 'high' : 'auto';
    }

    if (switching && index < columnCount) enterCard(card, index * 75, 580);
    else observer.observe(card);
  }
}

function targetForHash() {
  return sections[links.findIndex(link => link.hash === location.hash)] ?? sections[0];
}

function revealHeading(section, focus = false) {
  const title = section.querySelector('h2');
  const top = nav.getBoundingClientRect().bottom + 12;
  if (focus || title.getBoundingClientRect().top < top) {
    title.scrollIntoView({ block: 'start', behavior: reduced.matches || focus ? 'instant' : 'smooth' });
  }
  if (focus) title.focus({ preventScroll: true });
}

async function select(next, { focus = false } = {}) {
  const token = ++requested;
  const grid = current?.querySelector('.menu-items');
  let from = { opacity: 1, transform: 'translateY(0)' };
  if (transition && grid) {
    const style = getComputedStyle(grid);
    from = { opacity: style.opacity, transform: style.transform };
  }
  transition?.cancel();
  transition = undefined;
  if (next === current) {
    revealHeading(next, focus);
    return;
  }

  if (current && !reduced.matches && !focus) {
    transition = grid.animate(
      [from, { opacity: 0, transform: 'translateY(-10px)' }],
      { duration: 200, easing: ease, fill: 'forwards' },
    );
    await transition.finished.catch(() => {});
    if (token !== requested) return;
  }

  const old = current;
  transition?.cancel();
  transition = undefined;
  if (old) {
    for (const card of old.querySelectorAll('.menu-item')) {
      for (const animation of card.getAnimations()) animation.cancel();
    }
  }
  render(next, Boolean(old) && !focus);
  revealHeading(next, focus);
}

nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  select(targetForHash());
});
nav.addEventListener('keydown', event => {
  const index = links.indexOf(event.target);
  if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const next = { ArrowLeft: (index + links.length - 1) % links.length, ArrowRight: (index + 1) % links.length, Home: 0, End: links.length - 1 }[event.key];
  links[next].focus({ preventScroll: true });
  links[next].click();
});
window.addEventListener('hashchange', () => select(targetForHash(), { focus: links.some(link => link.hash === location.hash) }));
reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  showcase.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
});
new ResizeObserver(() => moveIndicator(true)).observe(track);
document.fonts.ready.then(() => moveIndicator(true));

const deepLink = links.some(link => link.hash === location.hash);
document.body.toggleAttribute('data-menu-deep', deepLink);
select(targetForHash(), { focus: deepLink });
requestAnimationFrame(() => { indicator.dataset.ready = ''; });

if (typeof dialog.showModal === 'function') {
  showcase.querySelectorAll('[data-menu-detail]').forEach(button => { button.disabled = false; });
  showcase.addEventListener('click', event => {
    const trigger = event.target.closest('[data-menu-detail]');
    if (!trigger) return;
    const item = trigger.closest('.menu-item');
    const photo = item.querySelector('img');
    detailImage.hidden = !photo;
    if (photo) {
      detailImage.src = photo.currentSrc || photo.src;
      detailImage.alt = photo.alt;
    }
    for (const selector of ['h2', '.measure', 'strong', '.item-description']) {
      dialog.querySelector(selector).textContent = item.querySelector(selector === 'h2' ? 'h3' : selector).textContent;
    }
    dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }), { once: true });
    dialog.showModal();
  });

  let fromBackdrop = false;
  dialog.addEventListener('pointerdown', event => { fromBackdrop = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (fromBackdrop && event.target === dialog) dialog.close();
  });
}
