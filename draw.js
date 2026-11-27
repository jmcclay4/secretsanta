// Blind Secret Santa draw. Prints only names and codes, never who has whom.
// Usage: node draw.js <template.html> <out.html> [--test]
const fs = require("fs");
const { webcrypto, randomInt } = require("crypto");
const subtle = webcrypto.subtle;

const [, , templatePath, outPath, flag] = process.argv;
const TEST = flag === "--test";

const couples = TEST
  ? [["Elf A1", "Elf A2"], ["Elf B1", "Elf B2"], ["Elf C1", "Elf C2"], ["Elf D1", "Elf D2"]]
  : [["James", "Kathleen"], ["Amanda", "Chase"], ["Christian", "Shelby"], ["Garrett", "Olivia"]];
const people = couples.flat();
const spouse = {};
for (const [a, b] of couples) { spouse[a] = b; spouse[b] = a; }
// Amanda already bought for Garrett, so that pair is fixed. Chase can draw anyone but Amanda.
const fixed = { [couples[1][0]]: couples[3][0] };
const prebought = Object.keys(fixed);

const ok = (g, r) =>
  g !== r && spouse[g] !== r && (!(g in fixed) || fixed[g] === r);

function permutations(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
}
const valid = permutations(people).filter(p => p.every((r, i) => ok(people[i], r)));
if (!valid.length) throw new Error("No valid draw exists");
// Uniform pick among every valid assignment.
const chosen = valid[randomInt(valid.length)];
const assign = Object.fromEntries(people.map((g, i) => [g, chosen[i]]));

const L = "ABCDEFGHJKMNPQRSTUVWXYZ", D = "23456789";
const used = new Set();
function makeCode() {
  for (;;) {
    let c = "";
    for (let k = 0; k < 3; k++) c += L[randomInt(L.length)];
    for (let k = 0; k < 3; k++) c += D[randomInt(D.length)];
    if (!used.has(c)) { used.add(c); return c; }
  }
}

const b64 = u => Buffer.from(u).toString("base64");
const ITER = 150000;
async function seal(code, obj) {
  const enc = new TextEncoder();
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const base = await subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"]);
  const key = await subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const c = await subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
  return { s: b64(salt), i: b64(iv), n: ITER, c: b64(new Uint8Array(c)) };
}
async function open(code, box) {
  const enc = new TextEncoder();
  const base = await subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"]);
  const key = await subtle.deriveKey({ name: "PBKDF2", salt: Buffer.from(box.s, "base64"), iterations: box.n, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  try { return JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(box.i, "base64") }, key, Buffer.from(box.c, "base64")))); }
  catch { return null; }
}

(async () => {
  const codes = Object.fromEntries(people.map(p => [p, makeCode()]));
  const sealed = [];
  for (const g of people) sealed.push(await seal(codes[g], { g, r: assign[g] }));
  // Shuffle so box order says nothing about who is who.
  for (let i = sealed.length - 1; i > 0; i--) { const j = randomInt(i + 1); [sealed[i], sealed[j]] = [sealed[j], sealed[i]]; }

  // Self-check: each code opens exactly one box, its own, and the whole draw is legal.
  const got = {};
  for (const g of people) {
    const hits = (await Promise.all(sealed.map(b => open(codes[g], b)))).filter(Boolean);
    if (hits.length !== 1 || hits[0].g !== g) throw new Error("Self-check failed for a code");
    got[g] = hits[0].r;
  }
  const receivers = new Set(Object.values(got));
  if (receivers.size !== people.length || !people.every(g => ok(g, got[g]))) throw new Error("Self-check failed: draw breaks a rule");

  const html = fs.readFileSync(templatePath, "utf8")
    .replace("/*__SEALED__*/[]", JSON.stringify(sealed))
    .replace("/*__SPOUSE__*/{}", "{}")
    .replace("/*__PREBOUGHT__*/[]", JSON.stringify(prebought));
  fs.writeFileSync(outPath, html);

  console.log(`Valid draws possible: ${valid.length}. One picked at random. Self-check passed.`);
  for (const p of people) console.log(`${p.padEnd(10)} ${codes[p].slice(0, 3)}-${codes[p].slice(3)}`);
})();
