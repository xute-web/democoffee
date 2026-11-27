import { readFile, writeFile, rm } from 'node:fs/promises';

const file = path => new URL(path, import.meta.url);
const read = path => readFile(file(path), 'utf8');
const write = (path, content) => writeFile(file(path), content);
const catalog = JSON.parse(await read('js/menu-data.json'));
const { baseUrl, indexable, cafe } = JSON.parse(await read('site.config.json'));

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

function itemImage(item, zoom) {
  if (!item.photo) return '';
  const image = `<img src="assets/images/${encodeURIComponent(item.photo)}.webp" alt="" width="94" height="94" loading="lazy">`;
  if (!zoom) return image;
  return `<button class="menu-thumbnail" type="button" aria-label="Увеличить фото: ${escape(item.name)}" disabled>
  ${image}
  <span aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="4.5"/><path d="m11.3 11.3 5 5"/></svg></span>
</button>`;
}

function itemHtml(item, zoom = false) {
  return `<article class="${zoom ? 'menu' : 'popular'}-item">
${itemImage(item, zoom)}
<div><div class="item-line"><h3>${escape(item.name)}</h3><strong>${escape(item.price)} ₽</strong></div>
${zoom ? `<span class="measure">${escape(item.measure)}</span>\n` : ''}<p class="item-description">${escape(item.description)}</p></div>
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

const popular = catalog.flatMap(section => section.items).filter(item => item.popular);
const categories = catalog.map(section =>
  `<a href="#${escape(section.id)}">${escape(section.category)}</a>`).join('\n');
const sections = catalog.map(section => {
  const id = escape(section.id);
  return `<section class="menu-section" aria-labelledby="${id}">
<h2 id="${id}" tabindex="-1">${escape(section.category)}</h2>
<div class="menu-items">
${section.items.map(item => itemHtml(item, true)).join('\n')}
</div>
</section>`;
}).join('\n');

let homeHtml = replaceBlock(await read(home.file), 'seo', metadata(home));
homeHtml = replaceBlock(homeHtml, 'popular', popular.map(item => itemHtml(item)).join('\n'));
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

