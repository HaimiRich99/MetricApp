# MetricApp

Scansion tool for Italian poetry: paste a poem and get syllable counts, stressed syllables, synalepha and the rhyme scheme, line by line.

**Live demo:** https://haimirich99.github.io/MetricApp/

![Screenshot](docs/screenshot.png)

The interface is in Italian.

## Features

- Syllabification of every line, with syllable boundaries shown as `·`
- Synalepha (*sinalefe*) on or off: vowels across word boundaries merge into one metrical syllable, shown with `‿`
- Stressed syllables in bold
- Rhyme scheme (ABAB...) with the rhyming tail of each line highlighted in the rhyme's color
- Summary: number of stanzas, number of lines, and the dominant meter (most frequent syllable count)
- Toggles re-run the analysis instantly; everything runs in the browser

## How it works

The analysis is a small pipeline in `script.js`:

1. **Dictionary lookup.** On load the app fetches `mydict.json`, a 79,000-entry Italian lexicon (word, part of speech, hyphenation such as `'ndrì‧na`). Each word is normalized (lowercase, NFC, punctuation stripped) and looked up. The dictionary's hyphenation gives the syllable boundaries, and its accent marks give the stressed syllable. Syllable lengths are mapped back onto the original spelling so the output keeps the user's text. When no accent is marked, the penultimate syllable is taken as stressed (the default for Italian *parole piane*). If the dictionary fails to load, the status badge switches to "Modalità Algoritmica" and everything falls back to the rule-based splitter.
2. **Rule-based fallback.** Words not in the dictionary go through a syllabifier that encodes the standard Italian rules:
   - a single consonant between vowels starts the next syllable
   - double consonants split (`fer-ro`), as does `c` before `q` (`ac-qua`)
   - clusters that cannot be split stay together: `s` + consonant, `gn`, `gl`, `sc`, `ch`, `gh`, and a plosive or `f`/`v` followed by `l`/`r` (`ca-pra`)
   - other consonant pairs split (`par-te`)
   - two "strong" vowels (`a`, `e`, `o`) form a hiatus and split, while diphthongs with `i`/`u` stay together
3. **Synalepha.** Syllables are flattened across the whole line, tagged as word-initial or word-final. When a word ends in a vowel and the next one starts with a vowel, the two syllables merge into one metrical position.
4. **Rhyme scheme.** Each line gets a rhyme key from its last word: from the written accent onward if there is one, otherwise the last three letters. Lines with the same key get the same letter, and the highlight is painted backwards from the end of the line until it covers the key.
5. **Meter.** The syllable counts per line are tallied, and the most frequent count is shown as the poem's meter.

`index alt.html` is a debug build of the same engine. It colors each syllable by its source (dictionary or algorithm) and shows why a syllable was marked as stressed.

## Run locally

The dictionary is loaded with `fetch`, so serve the folder over HTTP rather than opening the file directly:

```bash
git clone https://github.com/HaimiRich99/MetricApp.git
cd MetricApp
python -m http.server 8000
# open http://localhost:8000
```

## Stack

Vanilla HTML, CSS and JavaScript. No build step and no dependencies; hosted on GitHub Pages.

## Next steps

- Count meter the way Italian prosody does: up to the last stressed syllable plus one, so lines ending in a stressed syllable (*tronco*) or with antepenultimate stress (*sdrucciolo*) are classified correctly
- Use the dictionary's stress to build rhyme keys from the stressed vowel instead of the last three letters
- Handle dieresis/syneresis and synalepha across more than two vowels
- Ship a smaller, compressed dictionary (it is currently a 6.6 MB JSON file loaded at startup)

## License

The source code is released under the MIT license (see `LICENSE`). `mydict.json` is derived from third-party lexical data, keeps its original terms and is not covered by the MIT license.
