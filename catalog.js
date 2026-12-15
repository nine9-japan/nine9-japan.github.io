(() => {
  'use strict';

  const MAX_IMAGES = 4;
  const config = {
    site: {
      path: 'links.txt',
      keys: ['title', 'url', 'description'],
      legacy: (line) => {
        const i = line.indexOf('|');
        return i < 0 ? null : { title: line.slice(0, i), url: line.slice(i + 1) };
      }
    },
    release: {
      path: 'releases.txt',
      keys: ['date', 'app', 'title', 'body'],
      legacy: (line) => {
        const [date, app, ...body] = line.split('|');
        return body.length ? { date, app, body: body.map((part) => part.trim()).join(' | ') } : null;
      }
    }
  };

  function webUrl(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  }

  function cleanImages(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((image) => image && typeof image.src === 'string' &&
      /^assets\/catalog-images\/[0-9a-f]{64}\.(webp|png)$/.test(image.src))
      .slice(0, MAX_IMAGES)
      .map(({ src, alt }) => ({ src, alt: typeof alt === 'string' ? alt.trim().slice(0, 180) : '' }));
  }

  function clean(kind, input) {
    const record = Object.fromEntries(config[kind].keys.map((key) =>
      [key, typeof input[key] === 'string' ? input[key].trim() : '']));
    const images = cleanImages(input.images);
    if (images.length) record.images = images;
    if (kind === 'site') return record.title && webUrl(record.url) ? record : null;
    return /^\d{4}-\d{2}-\d{2}$/.test(record.date) && record.app && record.body ? record : null;
  }

  function hash(value) {
    let result = 2166136261;
    for (let i = 0; i < value.length; i++) result = Math.imul(result ^ value.charCodeAt(i), 16777619);
    return (result >>> 0).toString(36);
  }

  function parse(kind, source) {
    const seen = new Set();
    return source.split(/\r?\n/).flatMap((raw) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return [];
      let input;
      try {
        input = line.startsWith('{') ? JSON.parse(line) : config[kind].legacy(line);
      } catch {
        return [];
      }
      const record = input && clean(kind, input);
      if (!record) return [];
      const fallback = kind === 'site' ? record.url : [record.date, record.app, record.body].join('\n');
      const base = typeof input.id === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(input.id)
        ? input.id : kind + '-' + hash(fallback);
      let id = base;
      for (let i = 2; seen.has(id); i++) id = base + '-' + i;
      seen.add(id);
      return [{ id, ...record }];
    });
  }

  function freshId() {
    return 'entry-' + (globalThis.crypto?.randomUUID?.() ??
      (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)));
  }

  function serialize(kind, records) {
    const headers = kind === 'site'
      ? ['# リンク集。編集画面からタイトル・URL・紹介文を変更できます。']
      : ['# アプリの更新履歴。上に書いたものほど上に表示されます。'];
    return [...headers, '# 1行に1件のJSON。idは詳細ページのURLに使われます。', '',
      ...records.map((item) => JSON.stringify({ id: item.id, ...clean(kind, item) })), ''].join('\n');
  }

  async function fetchText(kind) {
    const response = await fetch(config[kind].path, { cache: 'no-store' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }

  async function load(kind) {
    return parse(kind, await fetchText(kind));
  }

  function detailUrl(kind, id) {
    return (kind === 'site' ? 'site.html' : 'release.html') + '?id=' + encodeURIComponent(id);
  }

  function excerpt(value) {
    const chars = Array.from(value.replace(/\s+/g, ' ').trim());
    return chars.length > 110 ? chars.slice(0, 110).join('') + '…' : chars.join('');
  }

  globalThis.Catalog = Object.freeze({ MAX_IMAGES, webUrl, clean, parse, freshId, serialize, fetchText, load, detailUrl, excerpt });
})();
