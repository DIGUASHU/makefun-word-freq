// Top-10 word frequency: count lowercase a-z words in /input/<id>.in and
// write the ten most frequent to /output/<id>.out, "<word> <count>" per
// line, count descending, ties by word in ascending byte order.
//
// Counting runs directly on the raw bytes with a custom open-addressing
// hash table. One interleaved Int32Array holds, per slot, the offset and
// length of the word's first occurrence in the input buffer, its count
// and its hash, so a probe touches one cache line and no string is
// allocated per occurrence. A probe hit is only counted after the full
// word bytes compare equal, so hash collisions never merge distinct
// words. The top ten are then selected straight from the table, decoding
// only the winning words; most slots are rejected by one integer
// comparison against the current tenth count.
const fs = require('fs');
const name = fs.readdirSync('/input')[0];
const buf = fs.readFileSync('/input/' + name);
const n = buf.length;

// Size the table from the input length; it doubles if distinct words
// ever pass half the slots, so probing stays short even when nearly
// every word is distinct. Slots start at -1 (empty); the other fields
// are written when a word first lands in the slot.
let cap = 1024;
while (cap * 16 < n) cap <<= 1;
let tab = new Int32Array(cap * 4).fill(-1);
let mask = cap - 1;
let distinct = 0;

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const st = i;
  let h = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = ((h << 5) - h + c) | 0;
    i++;
  }
  const len = i - st;
  let idx = (h ^ (h >>> 16)) & mask;
  for (;;) {
    const o = idx * 4;
    const s0 = tab[o];
    if (s0 < 0) {
      tab[o] = st; tab[o + 1] = len; tab[o + 2] = 1; tab[o + 3] = h;
      distinct++;
      break;
    }
    if (tab[o + 3] === h && tab[o + 1] === len) {
      let eq = true;
      for (let k = 0; k < len; k++) {
        if (buf[s0 + k] !== buf[st + k]) { eq = false; break; }
      }
      if (eq) { tab[o + 2]++; break; }
    }
    idx = (idx + 1) & mask;
  }
  if (distinct * 2 > cap) {
    const old = tab, ocap = cap;
    cap <<= 1; mask = cap - 1;
    tab = new Int32Array(cap * 4).fill(-1);
    for (let j = 0; j < ocap; j++) {
      const oo = j * 4;
      if (old[oo] < 0) continue;
      let id2 = (old[oo + 3] ^ (old[oo + 3] >>> 16)) & mask;
      while (tab[id2 * 4] >= 0) id2 = (id2 + 1) & mask;
      const no = id2 * 4;
      tab[no] = old[oo]; tab[no + 1] = old[oo + 1];
      tab[no + 2] = old[oo + 2]; tab[no + 3] = old[oo + 3];
    }
  }
}

// Byte-order comparison of two words inside the buffer; a word that is a
// prefix of the other comes first.
function cmpWord(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d) return d;
  }
  return l1 - l2;
}

// Keep the best ten slots, best first. Once ten are held, a candidate
// must beat the tenth on count, or tie it and come earlier in byte
// order.
const best = [];
for (let j = 0; j < cap; j++) {
  const o = j * 4;
  if (tab[o] < 0) continue;
  const c = tab[o + 2];
  if (best.length === 10) {
    const lo = best[9] * 4;
    if (c < tab[lo + 2]) continue;
    if (c === tab[lo + 2] && cmpWord(tab[o], tab[o + 1], tab[lo], tab[lo + 1]) >= 0) continue;
  }
  let pos = best.length;
  for (let t = 0; t < best.length; t++) {
    const bo = best[t] * 4;
    if (c > tab[bo + 2] || (c === tab[bo + 2] && cmpWord(tab[o], tab[o + 1], tab[bo], tab[bo + 1]) < 0)) { pos = t; break; }
  }
  if (pos < 10) {
    best.splice(pos, 0, j);
    if (best.length > 10) best.length = 10;
  }
}

let out = '';
for (const j of best) {
  const o = j * 4;
  out += buf.toString('latin1', tab[o], tab[o] + tab[o + 1]) + ' ' + tab[o + 2] + '\n';
}
fs.writeFileSync('/output/' + name.slice(0, -2) + 'out', out);
