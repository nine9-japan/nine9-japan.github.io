(() => {
  'use strict';

  function toBase64(input) {
    const bytes = new Uint8Array(input);
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 0x8000) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
    }
    return btoa(chunks.join(''));
  }

  async function gitBlobId(text) {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    const framed = encoder.encode('blob ' + bytes.length + '\0' + text);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', framed)),
      (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function publish(github, root, branch, changes, uploads) {
    const ref = await github(root + '/git/ref/heads/' + branch);
    const parent = ref.object.sha;
    const commit = await github(root + '/git/commits/' + parent);
    const base = await github(root + '/git/trees/' + commit.tree.sha);
    for (const change of changes) {
      const found = base.tree.find((entry) => entry.path === change.path);
      if (!found || found.sha !== await gitBlobId(change.before)) {
        throw new Error('編集中に公開データが更新されました。入力内容を控えてから、再読み込みしてください。');
      }
    }

    const entries = [];
    for (const { path, before, after } of changes) {
      if (before !== after) entries.push({ path, mode: '100644', type: 'blob', content: after });
    }
    const post = (suffix, body) => github(root + '/git/' + suffix, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    for (const [path, bytes] of uploads) {
      const blob = await post('blobs', { encoding: 'base64', content: toBase64(bytes) });
      entries.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    if (!entries.length) return;
    const tree = await post('trees', { base_tree: commit.tree.sha, tree: entries });
    const next = await post('commits', { message: 'Update My Links catalog', tree: tree.sha, parents: [parent] });
    await github(root + '/git/refs/heads/' + branch, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: next.sha, force: false })
    });
  }

  globalThis.CatalogPublish = Object.freeze({ publish });
})();
