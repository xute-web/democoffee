const toggle = document.querySelector('.toggle');
const primary = document.querySelector('.primary');
const mobileNav = matchMedia('(max-width: 1000px)');
const header = toggle.closest('.site-header');

function setNavigation(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Закрыть навигацию' : 'Открыть навигацию');
}

const drawer = document.querySelector('.home-drawer');
if (drawer && typeof drawer.showModal === 'function') {
  const close = drawer.querySelector('.drawer-close');
  const row = primary.parentElement;
  let closing = false;

  function closeDrawer(restore = true) {
    if (!drawer.open || closing) return;
    closing = true;
    const finish = () => {
      drawer.close();
      drawer.removeAttribute('data-closing');
      row.append(primary);
      setNavigation(false);
      closing = false;
      if (restore) (mobileNav.matches ? toggle : header.querySelector('.brand')).focus({ preventScroll: true });
    };
    if (!mobileNav.matches || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    drawer.setAttribute('data-closing', '');
    const motion = drawer.getAnimations().find(animation => animation.animationName === 'mokko-drawer-out');
    if (motion) motion.finished.then(finish, finish);
    else finish();
  }

  toggle.addEventListener('click', () => {
    if (drawer.open) return;
    drawer.querySelector('.drawer-hours').before(primary);
    drawer.showModal();
    setNavigation(true);
    close.focus();
  });
  close.addEventListener('click', () => closeDrawer());
  drawer.addEventListener('cancel', event => { event.preventDefault(); closeDrawer(); });
  drawer.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && link.hash && link.pathname === location.pathname && !event.defaultPrevented &&
        !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (closing) return;
      // Move focus only once the dialog stops making the page inert.
      const navigate = () => {
        if (location.hash === link.hash) focusAnchor();
        else location.hash = link.hash;
      };
      drawer.addEventListener('close', navigate, { once: true });
      closeDrawer(false);
    } else if (link || event.target === drawer) closeDrawer();
  });
  mobileNav.addEventListener('change', () => { if (!mobileNav.matches) closeDrawer(); });

  const navTargets = [...primary.querySelectorAll('.nav-links a[href^="#"]')].map(link => ({
    link, target: document.getElementById(link.hash.slice(1)),
  }));
  let frame = 0;
  function updateHeader() {
    frame = 0;
    header.classList.toggle('is-compact', window.scrollY > 60);
    const current = navTargets.filter(({ target }) => target.getBoundingClientRect().top < innerHeight * .38).at(-1);
    for (const entry of navTargets) {
      if (entry === current) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    }
  }
  function scheduleHeader() {
    if (!frame) frame = requestAnimationFrame(updateHeader);
  }
  window.addEventListener('scroll', scheduleHeader, { passive: true });
  window.addEventListener('resize', scheduleHeader);
  updateHeader();
} else {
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
}

header.setAttribute('data-nav-ready', '');

const aboutLayout = document.querySelector('.about-layout');
if (aboutLayout && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.dataset.reveal = '';
      observer.unobserve(target);
    }
  }, { threshold: .16 });
  if (matchMedia('(max-width: 820px)').matches) {
    for (const panel of aboutLayout.children) observer.observe(panel);
  } else {
    observer.observe(aboutLayout);
  }

  const photo = aboutLayout.querySelector('.about-photo');
  photo.addEventListener('animationend', event => {
    if (event.animationName === 'about-photo-zoom') photo.dataset.parallax = '';
  });
}

const contacts = document.querySelector('section.contacts');
if (contacts && 'IntersectionObserver' in window) {
  const map = contacts.querySelector('.contact-map');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target === map) {
        contacts.toggleAttribute('data-map-visible', entry.isIntersecting);
        if (entry.isIntersecting) map.dataset.reveal = '';
      } else if (entry.isIntersecting) {
        entry.target.dataset.reveal = '';
        observer.unobserve(entry.target);
      }
    }
  }, { rootMargin: '-68px 0px 0px' });
  observer.observe(contacts.querySelector('.contacts-heading'));
  observer.observe(contacts.querySelector('.contacts-details'));
  observer.observe(map);
}

function focusAnchor() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  if (target?.closest('.menu-section')) return;
  if (target?.matches('h2[tabindex], main[tabindex]')) {
    target.scrollIntoView();
    target.focus({ preventScroll: true });
  }
}

const categories = document.querySelector('.categories');

function updateAnchorOffset() {
  const headerSize = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
  document.documentElement.style.setProperty('--menu-header-offset', `${headerSize}px`);
  const categorySize = categories && getComputedStyle(categories).position === 'sticky' ? categories.offsetHeight : 0;
  document.documentElement.style.setProperty('--anchor-offset', `${headerSize + categorySize}px`);
}

const sizeObserver = new ResizeObserver(updateAnchorOffset);
sizeObserver.observe(header);
if (categories) sizeObserver.observe(categories);
window.addEventListener('resize', updateAnchorOffset);
window.addEventListener('hashchange', focusAnchor);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    updateAnchorOffset();
    focusAnchor();
  }
});

updateAnchorOffset();
if (location.hash) focusAnchor();

function openDialog(dialog, trigger, focusTarget) {
  dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }), { once: true });
  dialog.showModal();
  focusTarget.focus();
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

