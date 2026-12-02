const test = require('node:test');
const assert = require('node:assert');
const { oczyscUstawienia, oczyscAdres, oczyscSkrot, wCiszy, ustawieniaDomyslne } = require('../src/ustawienia.js');

test('adres: tylko https albo lokalny, bez ścieżki', () => {
  assert.equal(oczyscAdres('https://kontroler.example.pl/costam/'), 'https://kontroler.example.pl');
  assert.equal(oczyscAdres('http://kontroler.example.pl'), '');
  assert.equal(oczyscAdres('http://localhost:8099/'), 'http://localhost:8099');
  assert.equal(oczyscAdres('javascript:alert(1)'), '');
});

test('złe wartości wracają do domyślnych, dobre zostają', () => {
  const u = oczyscUstawienia({ krawedz: 'prawa', godzOd: 9, godzDo: 9, ruch: 'turbo', agenci: ['abc', 5, '../x'], wyglad: { abc: { kolor: '#112233', twarz: 'zla' } } });
  assert.equal(u.krawedz, 'prawa');
  assert.equal(u.godzOd, 8);
  assert.equal(u.godzDo, 18);
  assert.equal(u.ruch, 'zasilacz');
  assert.deepEqual(u.agenci, ['abc']);
  assert.deepEqual(u.wyglad, { abc: { kolor: '#112233' } });
  assert.equal(oczyscUstawienia(null).autostart, ustawieniaDomyslne().autostart);
});

test('cisza przez północ i w ciągu dnia', () => {
  const o = (g) => { const [a, b] = g.split(':').map(Number); const d = new Date(2026, 11, 2, a, b); return d; };
  assert.equal(wCiszy({ ciszaOd: '18:00', ciszaDo: '08:00' }, o('23:10')), true);
  assert.equal(wCiszy({ ciszaOd: '18:00', ciszaDo: '08:00' }, o('07:59')), true);
  assert.equal(wCiszy({ ciszaOd: '18:00', ciszaDo: '08:00' }, o('12:00')), false);
  assert.equal(wCiszy({ ciszaOd: '12:00', ciszaDo: '13:00' }, o('12:30')), true);
  assert.equal(wCiszy({ ciszaOd: '', ciszaDo: '' }, o('12:30')), false);
});

test('skrót: modyfikator + litera, cyfra albo F-klawisz', () => {
  assert.equal(oczyscSkrot('Ctrl+Alt+K'), 'Ctrl+Alt+K');
  assert.equal(oczyscSkrot('Shift+F9'), 'Shift+F9');
  assert.equal(oczyscSkrot('F8'), 'F8');
  assert.equal(oczyscSkrot('K'), '');
  assert.equal(oczyscSkrot('Ctrl+Ctrl+K'), '');
  assert.equal(oczyscSkrot('Win+K'), '');
  assert.equal(oczyscUstawienia({ skrot: 'zle' }).skrot, 'Ctrl+Alt+K');
});
