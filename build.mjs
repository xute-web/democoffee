import { readFile, writeFile, rm } from 'node:fs/promises';

const file = path => new URL(path, import.meta.url);
const read = path => readFile(file(path), 'utf8');
const write = (path, content) => writeFile(file(path), content);
const catalog = JSON.parse(await read('js/menu-data.json'));
const { baseUrl, indexable, cafe, demoHours } = JSON.parse(await read('site.config.json'));

const base = baseUrl ? new URL(baseUrl) : null;
if (base && (!['http:', 'https:'].includes(base.protocol) || base.search || base.hash || base.username || base.password)) {
  throw new Error('baseUrl должен быть адресом HTTP(S) без параметров, фрагмента и учётных данных.');
}
if (base && !base.pathname.endsWith('/')) base.pathname += '/';
if (indexable && !base) throw new Error('Для индексации укажите baseUrl.');

const home = {
  file: 'index.html',
  path: '',
  title: 'MOKKO Coffee — спешелти-кофейня',
  description: 'MOKKO Coffee — спешелти-кофейня со свежей выпечкой и завтраками.',
  image: 'assets/images/hero.webp',
  imageAlt: 'Чашка кофе и круассан на столе',
};
const menu = {
  file: 'menu.html',
  path: 'menu.html',
  title: 'Меню и цены — MOKKO Coffee',
  description: 'Меню MOKKO Coffee с ценами: кофе, авторские напитки, чай, завтраки и свежая выпечка.',
  image: 'assets/images/breakfast.webp',
  imageAlt: 'Тост с яйцом пашот из меню MOKKO Coffee',
};

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value).replace(/[&<>"']/g, char => entities[char]);
const absolute = path => new URL(path, base).href;
const og = (key, value) => `<meta property="og:${key}" content="${escape(value)}">`;

function metadata(page) {
  const lines = [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}">`,
  ];
  if (!indexable) lines.push('<meta name="robots" content="noindex">');
  if (base) {
    const url = absolute(page.path);
    lines.push(
      `<link rel="canonical" href="${escape(url)}">`,
      og('type', 'website'),
      og('site_name', 'MOKKO Coffee'),
      og('locale', 'ru_RU'),
      og('title', page.title),
      og('description', page.description),
      og('url', url),
      og('image', absolute(page.image)),
      og('image:alt', page.imageAlt),
    );
  }
  if (page === home && indexable && cafe) {
    const details = {
      '@context': 'https://schema.org',
      '@type': 'CafeOrCoffeeShop',
      name: cafe.name || 'MOKKO Coffee',
      url: absolute(home.path),
      image: absolute(home.image),
      hasMenu: absolute(menu.path),
      telephone: cafe.telephone,
      address: { ...cafe.address, '@type': 'PostalAddress' },
      openingHours: cafe.openingHours,
    };
    if (!details.telephone || !details.address.streetAddress || !details.address.addressLocality ||
        !details.address.addressCountry || !Array.isArray(details.openingHours) || !details.openingHours.length) {
      throw new Error('Для данных кофейни заполните подтверждённые телефон, адрес и часы работы.');
    }
    const json = JSON.stringify(details, null, 2).replace(/</g, '\\u003c');
    lines.push(`<script type="application/ld+json">\n${json}\n</script>`);
  }
  return lines.join('\n');
}

function itemImage(item) {
  if (!item.photo) return '';
  return `<img src="assets/images/${encodeURIComponent(item.photo)}.webp" alt="" width="94" height="94" loading="lazy">`;
}

function itemHtml(item) {
  const name = escape(item.name);
  const photo = item.photo ? `<button class="menu-thumbnail" type="button" data-menu-detail aria-label="Подробнее: ${name}" aria-haspopup="dialog" disabled>
<img src="assets/images/${encodeURIComponent(item.photo)}.webp" alt="${name}" loading="lazy" decoding="async">
<span aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 15 15 5M7 5h8v8"/></svg></span>
</button>` : '';
  return `<article class="menu-item">
${photo}
<div class="menu-item-text"><div class="item-line"><h3><button type="button" data-menu-detail aria-haspopup="dialog" disabled>${name}</button></h3><strong>${escape(item.price)} ₽</strong></div>
<span class="measure">${escape(item.measure)}</span>
<p class="item-description">${escape(item.description)}</p></div>
</article>`;
}

function popularHtml(item) {
  const featured = item.photo === 'vanilla-raf';
  const name = escape(item.name);
  const details = `<div class="popular-details"><span>${escape(item.measure)}</span><strong>${escape(item.price)} ₽</strong></div>`;
  return `<article class="popular-item${featured ? ' popular-featured' : ''}" data-product="${escape(item.photo)}">
<div class="popular-photo">${itemImage(item).replace('loading="lazy"', 'draggable="false"')}
${featured ? '<span class="popular-badge">Хит</span>' : ''}</div>
<div class="popular-card-content popular-summary"><h3>${name}</h3>${details}</div>
<div class="popular-card-content popular-info"><h3>${name}</h3><p class="item-description">${escape(item.description)}</p>${details}</div>
<button class="popular-select" type="button" aria-label="Выбрать: ${name}" hidden></button>
</article>`;
}

function replaceBlock(html, block, content) {
  const start = `<!-- build:${block} -->`;
  const end = `<!-- /build:${block} -->`;
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Не найден блок ${block}.`);
  return `${html.slice(0, from + start.length)}\n${content}\n${html.slice(to)}`;
}

const popularOrder = ['vanilla-raf', 'matcha', 'almond-croissant', 'basque-cheesecake'];
const popular = catalog.flatMap(section => section.items).filter(item => item.popular);
const orderedPopular = [
  ...popularOrder.flatMap(photo => popular.filter(item => item.photo === photo)),
  ...popular.filter(item => !popularOrder.includes(item.photo)),
];
const categories = catalog.map(section =>
  `<a href="#${escape(section.id)}">${escape(section.category)}</a>`).join('\n');
const positionWord = new Intl.PluralRules('ru');
const positionLabels = { one: 'позиция', few: 'позиции', many: 'позиций', other: 'позиции' };
const sections = catalog.map(section => {
  const id = escape(section.id);
  return `<section class="menu-section" aria-labelledby="${id}">
<div class="menu-category-heading">
<h2 id="${id}" tabindex="-1">${escape(section.category)}</h2>
<span>${String(section.items.length).padStart(2, '0')} ${positionLabels[positionWord.select(section.items.length)]}</span>
</div>
<div class="menu-items">
${section.items.map(itemHtml).join('\n')}
</div>
</section>`;
}).join('\n');

function contactUrl(value) {
  if (!value) return;
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Для ссылок кофейни укажите адрес HTTP(S) без учётных данных.');
  }
  return escape(url.href);
}

function contactBlocks() {
  const address = cafe?.address?.streetAddress;
  const phone = cafe?.telephone;
  const telephone = phone?.trim().replace(/[ ().-]/g, '');
  const socials = [['Telegram', cafe?.socials?.telegram], ['ВКонтакте', cafe?.socials?.vk]]
    .map(([name, value]) => {
      const url = contactUrl(value);
      return url ? `<a href="${url}">${name}</a>` : `<span class="contact-unavailable">${name}</span>`;
    }).join(' · ');
  const route = address && contactUrl(cafe?.routeUrl);
  const maps = address && contactUrl(cafe?.yandexMapsUrl);
  const arrow = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8"/></svg>';
  return {
    'contact-address': address
      ? escape([address, cafe.address.addressLocality].filter(Boolean).join(', '))
      : 'ул. Тёплая, 12 <small>Демонстрационный адрес</small>',
    'contact-hours': escape(cafe?.hoursDisplay || demoHours),
    'contact-phone': /^\+?\d{7,15}$/.test(telephone ?? '')
      ? `<a href="tel:${telephone}">${escape(phone)}</a>`
      : '<span class="contact-unavailable">Номер пока не указан</span>',
    'contact-socials': socials,
    'contact-map-link': `<a class="contact-map-link" href="${maps || 'https://yandex.ru/maps/'}">Яндекс Карты <span aria-hidden="true">↗</span></a>`,
    'contact-route': route
      ? `<a class="contact-route-action" href="${route}">Построить маршрут${arrow}</a>`
      : `<details><summary class="contact-route-action">Построить маршрут${arrow}</summary><p>${address ? 'Маршрут пока не подключён.' : 'Адрес демонстрационный. Маршрут появится после подключения реального адреса кофейни.'}</p></details>`,
  };
}

let homeHtml = replaceBlock(await read(home.file), 'seo', metadata(home));
homeHtml = replaceBlock(homeHtml, 'popular', orderedPopular.map(popularHtml).join('\n'));
for (const [block, content] of Object.entries(contactBlocks())) {
  homeHtml = replaceBlock(homeHtml, block, content);
}
homeHtml = homeHtml.replace(/<!-- build:hours -->[\s\S]*?<!-- \/build:hours -->/g,
  block => replaceBlock(block, 'hours', escape(demoHours)));
let menuHtml = replaceBlock(await read(menu.file), 'seo', metadata(menu));
menuHtml = replaceBlock(menuHtml, 'categories', categories);
menuHtml = replaceBlock(menuHtml, 'menu', sections);

await Promise.all([write(home.file, homeHtml), write(menu.file, menuHtml)]);

if (indexable) {
  const urls = [home, menu].map(page => `  <url><loc>${escape(absolute(page.path))}</loc></url>`).join('\n');
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`);
} else {
  await rm(file('sitemap.xml'), { force: true });
}

console.log('Готово: index.html, menu.html' + (indexable ? ', sitemap.xml' : ' (демо, noindex)'));

