const toggle = document.querySelector('.toggle');
const primary = document.querySelector('.primary');
const mobileNav = matchMedia('(max-width: 1000px)');
const header = toggle.closest('.site-header');

function setNavigation(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Закрыть навигацию' : 'Открыть навигацию');
}

toggle.addEventListener('click', () => setNavigation(toggle.getAttribute('aria-expanded') !== 'true'));
primary.addEventListener('click', event => {
  if (event.target.closest('a')) setNavigation(false);
});
mobileNav.addEventListener('change', () => setNavigation(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    setNavigation(false);
    toggle.focus();
  }
});

header.setAttribute('data-nav-ready', '');

function focusAnchor() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  if (target?.matches('h2[tabindex], main[tabindex]')) {
    target.scrollIntoView();
    target.focus({ preventScroll: true });
  }
}

const categories = document.querySelector('.categories');
const menu = document.querySelector('[data-menu]');

function updateAnchorOffset() {
  const headerSize = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
  const categorySize = categories && getComputedStyle(categories).position === 'sticky' ? categories.offsetHeight : 0;
  document.documentElement.style.setProperty('--anchor-offset', `${headerSize + categorySize}px`);
}

function updateCategory() {
  categories?.querySelectorAll('a').forEach(link => {
    if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

const sizeObserver = new ResizeObserver(updateAnchorOffset);
sizeObserver.observe(header);
if (categories) sizeObserver.observe(categories);
window.addEventListener('resize', updateAnchorOffset);
window.addEventListener('hashchange', event => {
  updateAnchorOffset();
  updateCategory();

  // Returning to the unfiltered URL should resume tabbing in the category list.
  if (categories && !location.hash) {
    const previousHash = new URL(event.oldURL).hash;
    const previousLink = [...categories.querySelectorAll('a')]
      .find(link => link.hash === previousHash);
    previousLink?.focus();
    return;
  }

  focusAnchor();
});
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    updateAnchorOffset();
    focusAnchor();
  }
});

updateAnchorOffset();
updateCategory();
if (location.hash) focusAnchor();

const gallery = document.querySelector('#gallery');
const galleryButtons = [...document.querySelectorAll('[data-photo]')];
let photoIndex = 0;

function showPhoto(src, caption, alt = caption) {
  const image = gallery.querySelector('figure img');
  image.src = src;
  image.alt = alt;
  gallery.querySelector('[data-caption]').textContent = caption;
}

function updatePhoto() {
  const thumbnail = galleryButtons[photoIndex].querySelector('img');
  showPhoto(thumbnail.dataset.fullSrc, thumbnail.alt);
  gallery.querySelector('[data-count]').textContent = `${photoIndex + 1} / ${galleryButtons.length}`;
  gallery.querySelector('.previous').setAttribute('aria-disabled', String(photoIndex === 0));
  gallery.querySelector('.next').setAttribute('aria-disabled', String(photoIndex === galleryButtons.length - 1));
}

function movePhoto(step) {
  const next = photoIndex + step;
  if (!galleryButtons[next]) return;
  photoIndex = next;
  updatePhoto();
}

function openDialog(dialog, trigger, focusTarget) {
  dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }), { once: true });
  dialog.showModal();
  focusTarget.focus();
}

if (gallery) {
  galleryButtons.forEach((button, index) => button.addEventListener('click', () => {
    photoIndex = index;
    updatePhoto();
    openDialog(gallery, button, gallery.querySelector('.close'));
  }));
  if (menu) {
    menu.querySelectorAll('.menu-thumbnail').forEach(button => { button.disabled = false; });
    menu.addEventListener('click', event => {
      const button = event.target.closest('.menu-thumbnail');
      if (!button) return;
      const item = button.closest('.menu-item');
      showPhoto(button.querySelector('img').src, item.querySelector('h3').textContent, '');
      openDialog(gallery, button, gallery.querySelector('.close'));
    });
  } else {
    gallery.querySelector('.previous').addEventListener('click', () => movePhoto(-1));
    gallery.querySelector('.next').addEventListener('click', () => movePhoto(1));
    gallery.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
    });
  }
  let clickedBackground = false;
  const isBackground = target => !target.closest('img, button, figcaption');
  gallery.addEventListener('pointerdown', event => { clickedBackground = isBackground(event.target); });
  gallery.addEventListener('click', event => {
    if (clickedBackground && isBackground(event.target)) gallery.close();
  });
}

document.querySelectorAll('[data-dialog]').forEach(trigger => trigger.addEventListener('click', event => {
  event.preventDefault();
  const dialog = document.getElementById(trigger.dataset.dialog);
  openDialog(dialog, trigger, dialog.querySelector('h2'));
}));

document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button')];
    const index = controls.indexOf(document.activeElement);
    if (index === -1 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
      event.preventDefault();
      controls[event.shiftKey ? controls.length - 1 : 0].focus();
    }
  });
});

