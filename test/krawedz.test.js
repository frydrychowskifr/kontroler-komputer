const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { utworzKrawedz } = require('../src/krawedz.js');

test('EdgeWidgets: zapis, odczyt przez inny widżet, usunięcie i pomijanie starych wpisów', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-'));
  const a = utworzKrawedz('kontroler', { dir: () => dir });
  const b = utworzKrawedz('t3-dock', { dir: () => dir });
  a.ustaw({ edge: 'right', display: { x: 0, y: 0, width: 1920, height: 1080 }, top: 800, bottom: 1000, width: 78, anchor: 'bottom' });
  const widzi = b.inne();
  assert.strictEqual(widzi.length, 1);
  assert.strictEqual(widzi[0].id, 'kontroler');
  assert.strictEqual(widzi[0].anchor, 'bottom');
  assert.deepStrictEqual(a.inne(), []);
  fs.writeFileSync(path.join(dir, 'stary.json'), JSON.stringify({ id: 'stary', top: 1, bottom: 2, updated: Date.now() - 5 * 60_000 }));
  fs.writeFileSync(path.join(dir, 'zepsuty.json'), '{');
  assert.strictEqual(b.inne().length, 1);
  a.zwolnij();
  assert.strictEqual(b.inne().length, 0);
  b.zwolnij();
  fs.rmSync(dir, { recursive: true, force: true });
});
