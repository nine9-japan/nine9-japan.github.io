(() => {
  'use strict';
  const pending = new Map();
  let processing = 0;

  async function encode(file) {
    if (file.size > 12 * 1024 * 1024) throw new Error('1枚12 MB以下の画像を選んでください。');
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const starts = (signature, offset = 0) => signature.every((byte, i) => header[offset + i] === byte);
    if (!starts([0xff, 0xd8, 0xff]) && !starts([137, 80, 78, 71, 13, 10, 26, 10]) &&
      !(starts([82, 73, 70, 70]) && starts([87, 69, 66, 80], 8))) {
      throw new Error('JPEG・PNG・WebPの画像を選んでください。');
    }
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('画像を読み込めませんでした。');
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', .86));
      if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('画像を縮小してから追加してください。');
      const extension = blob.type === 'image/webp' ? 'webp' : 'png';
      const bytes = await blob.arrayBuffer();
      const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      const src = 'assets/catalog-images/' + sha + '.' + extension;
      if (!pending.has(src)) pending.set(src, { bytes, preview: URL.createObjectURL(blob) });
      return { src, alt: '' };
    } finally {
      URL.revokeObjectURL(source);
    }
  }

  function render(entry) {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'image-editor';
    const legend = document.createElement('legend');
    legend.textContent = '説明ページの画像（任意）';
    const selectLabel = document.createElement('label');
    selectLabel.textContent = '画像を追加';
    const file = document.createElement('input');
    file.type = 'file';
    file.multiple = true;
    file.accept = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
    selectLabel.append(file);
    const status = document.createElement('p');
    status.className = 'sub';
    status.setAttribute('role', 'status');
    const rows = document.createElement('div');
    const images = entry.images ??= [];

    function refresh() {
      rows.replaceChildren();
      file.disabled = images.length >= Catalog.MAX_IMAGES;
      selectLabel.hidden = file.disabled;
      for (const [index, image] of images.entries()) {
        const row = document.createElement('div');
        row.className = 'image-editor-row';
        const preview = document.createElement('img');
        preview.src = pending.get(image.src)?.preview || image.src;
        preview.alt = image.alt || '画像 ' + (index + 1) + ' のプレビュー';
        const label = document.createElement('label');
        label.textContent = '画像 ' + (index + 1) + ' の説明（代替テキスト）';
        const alt = document.createElement('input');
        alt.type = 'text';
        alt.maxLength = 180;
        alt.value = image.alt;
        alt.placeholder = '例：録音を保存するボタンの位置';
        alt.addEventListener('input', () => {
          image.alt = alt.value;
          preview.alt = image.alt || '画像 ' + (index + 1) + ' のプレビュー';
        });
        label.append(alt);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'danger';
        remove.textContent = '画像 ' + (index + 1) + ' を外す';
        remove.addEventListener('click', () => {
          images.splice(index, 1);
          refresh();
          status.textContent = 'ページから画像を外しました。反映には保存が必要です。';
        });
        row.append(preview, label, remove);
        rows.append(row);
      }
    }

    file.addEventListener('change', async () => {
      const files = Array.from(file.files);
      file.value = '';
      if (!files.length) return;
      if (images.length + files.length > Catalog.MAX_IMAGES) {
        status.textContent = '1ページに追加できる画像は4枚までです。';
        return;
      }
      processing++;
      fieldset.disabled = true;
      status.textContent = '画像を準備中…';
      const problems = [];
      try {
        for (const input of files) {
          try {
            const image = await encode(input);
            if (!images.some((existing) => existing.src === image.src)) images.push(image);
          } catch (error) {
            problems.push(input.name + '：' + error.message);
          }
        }
      } finally {
        processing--;
        fieldset.disabled = false;
        refresh();
        status.textContent = problems.length ? problems.join(' / ') : '画像を準備しました。「全部保存」で公開します。';
      }
    });
    fieldset.append(legend, rows, selectLabel, status);
    refresh();
    return fieldset;
  }

  function clear() {
    for (const item of pending.values()) URL.revokeObjectURL(item.preview);
    pending.clear();
  }

  globalThis.EditorImages = Object.freeze({
    render,
    busy: () => processing > 0,
    bytes: (src) => pending.get(src)?.bytes,
    clear
  });
})();
