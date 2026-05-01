# WordCoach

Educational word unscrambler with definitions, syllable breakdowns, and CEFR
difficulty levels — built for ESL learners, teachers, and students.

🌐 **Live at:** [wordcoach.io](https://wordcoach.io) (deploying soon)

## What it does

- **Unscramble letters** into every valid English word, grouped by length
- **Word pages** with definitions, parts of speech, examples, and synonyms
  (powered by WordNet 3.1)
- **Syllable breakdown** for every word
- **CEFR difficulty levels** (A1–C2) based on word frequency

## Tech

- [Astro](https://astro.build) static site generator
- [WordNet 3.1](https://wordnet.princeton.edu/) via `wordpos` for definitions
- [ENABLE](https://en.wikipedia.org/wiki/ENABLE) word list (172k words) for the unscrambler
- Norvig's word frequency corpus for CEFR ranking
- 4,300+ word pages pre-rendered at build time

## Local development

```sh
npm install
npm run build:data    # regenerates client wordlist (already committed)
npm run dev           # http://127.0.0.1:4321
```

## Production build

```sh
npm run build         # outputs to ./dist
```

## License

Code: MIT. Word data: public domain.
