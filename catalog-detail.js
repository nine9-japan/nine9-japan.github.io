'use strict';

(async () => {
  const kind = document.body.dataset.kind;
  const id = new URLSearchParams(location.search).get('id');
  const message = document.getElementById('message');
  const missing = kind === 'site' ? 'サイトが見つかりません。' : '更新が見つかりません。';
  try {
    const entry = id && (await Catalog.load(kind)).find((item) => item.id === id);
    if (!entry) {
      message.textContent = missing;
      return;
    }
    const title = entry.title || entry.app + 'の更新';
    document.getElementById('title').textContent = title;
    document.title = title + ' | My Links';
    const body = document.getElementById('body');
    if (kind === 'site') {
      body.textContent = entry.description || 'このサイトの紹介文はまだありません。';
      const url = Catalog.webUrl(entry.url);
      const destination = document.getElementById('destination');
      const host = document.getElementById('destination-host');
      destination.href = url.href;
      if (url.hostname === 'discord.com' && url.pathname === '/oauth2/authorize') {
        destination.textContent = 'Discordの招待画面を開く ↗';
      }
      host.textContent = '移動先: ' + url.host;
      destination.hidden = false;
      host.hidden = false;
    } else {
      body.textContent = entry.body;
      const meta = document.getElementById('meta');
      const date = document.createElement('time');
      date.dateTime = entry.date;
      date.textContent = entry.date;
      meta.append(date, entry.app);
      meta.hidden = false;
    }
    document.getElementById('content').hidden = false;
    message.hidden = true;
  } catch {
    message.textContent = '詳細を読み込めませんでした。';
  }
})();
