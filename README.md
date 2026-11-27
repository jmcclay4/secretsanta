# Family Secret Santa 2026

A blind Secret Santa for four couples. Each person types their secret code into the page, gets through the naughty-list check, opens a gift, and sees who they're buying for.

## Rules of the draw

- Nobody draws themselves or their spouse.
- Amanda and Chase already bought gifts, so they only draw from Christian, Shelby, Garrett and Olivia.

1,888 draws fit those rules. `draw.js` picked one at random and never printed it.

## How it stays secret

- `index.html` holds eight sealed boxes in shuffled order. Each box is AES-GCM encrypted with a key derived from one person's code (PBKDF2-SHA256, 150,000 rounds).
- A code opens only its owner's box, and the page has no readable assignments in it.
- The codes are **not** in this repo. They were texted to each person.

## Files

- `index.html`: the live page with this year's sealed draw.
- `template.html`: the same page before the draw is sealed into it.
- `draw.js`: runs the draw, seals it, checks that every code opens exactly one box and that the draw follows the rules, then prints the names and codes.

## Don't re-run the draw by accident

Running `draw.js` again makes a **new** draw with new codes and overwrites the output file. Only do that for a fresh year.

```
node draw.js template.html index.html
```

Add `--test` to use fake names when trying out the page.
