'use strict';

const list = document.getElementById('list');
const message = document.getElementById('message');
const search = document.getElementById('search');

function element(tag, classes, text) {
  const node = document.createElement(tag);
  node.className = classes;
  node.textContent = text;
  return node;
}

function normalize(value) {
  return value.normalize('NFKC').toLowerCase();
}

Catalog.load('release').then((releases) => {
  if (!releases.length) {
    message.textContent = 'まだお知らせはありません。';
    return;
  }
  document.getElementById('search-controls').hidden = false;
  function render() {
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const matches = releases.filter((entry) => {
      const haystack = normalize([entry.date, entry.app, entry.title, entry.body].join(' '));
      return words.every((word) => haystack.includes(word));
    });
    list.replaceChildren();
    for (const entry of matches) {
      const card = document.createElement('li');
      const link = element('a', 'card card-link', '');
      link.href = Catalog.detailUrl('release', entry.id);
      const meta = element('div', 'meta', '');
      const date = element('time', '', entry.date);
      date.dateTime = entry.date;
      meta.append(date, element('span', '', entry.app));
      link.append(meta, element('strong', 'card-title', entry.title || Catalog.excerpt(entry.body)));
      if (entry.title) link.append(element('span', 'summary', Catalog.excerpt(entry.body)));
      link.append(element('span', 'card-action', '変更点の詳細 ›'));
      card.append(link);
      list.append(card);
    }
    message.textContent = matches.length ? matches.length + '件の更新' : '条件に合う更新が見つかりません。';
  }
  search.addEventListener('input', render);
  render();
}).catch(() => { message.textContent = '更新履歴を読み込めませんでした。'; });
