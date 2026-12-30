# On-device AI models: research and benchmark

The later [import report](IMPORT-REPORT.md) adds GLiNER, two server-size vision models, costs and the limits of Instagram links.

29 December 2026. A test bench, separate from the app: only the Collect prototypes in `studies/journey` use its reader. No paid services, and no picture leaves the device.

Run `sh setup.sh` once, start `python3 studies/serve.py`, then open `/studies/models-lab/`. The page also takes your own screenshots.

## Screenshots

57 places in 41 pictures: 28 mocked-up reels and 13 real photos of signs. A find counts only if the name is clean enough to look up on a map. "Wrong names" are other text offered as a place, before the app's map check.

| Reader | Places found | India | Wrong names | Time a picture | Download |
|---|---|---|---|---|---|
| Tesseract, in the app now | 15 of 57 | 9 of 29 | 80 | 1.2 s | 4.5 MB |
| PP-OCRv6 tiny, capped at 960 px | 37 of 57 | 23 of 29 | 129 | 0.4 s | about 16 MB |
| **The same, plus a name model** | **45 of 57** | **27 of 29** | 169 | 0.5 s | about 130 MB |
| Florence-2 base | 31 of 57 | 17 of 29 | 132 | 2.7 s | 363 MB |

These ran on the first 31 pictures (41 places) only:

| Reader | Places found | Time a picture | Download |
|---|---|---|---|
| Tesseract with Hindi | 7 | 3.1 s | 5.9 MB |
| PP-OCRv6 small (full size / WebGPU) | 28 | 2.9 s / 0.6 s | about 37 MB |
| SmolVLM 256M | 2 | 6.1 s | 214 MB |
| SmolVLM 500M | 16 | 7.6 s | 398 MB |

The current reader found 6 of those 41 and PP-OCRv6 tiny 27. On the ten pictures made later, PP-OCRv6 tiny alone found 10 of 16 and the current reader 9, so most of the gain there came from the name model (13).

- Florence-2 sometimes writes text that is not in the picture, such as a run of invented numbers. SmolVLM answered with captions, or with the account name, as places.
- PP-OCRv6 tiny does not read Hindi. Its Hindi recogniser reads it well but took about 6 s a picture here, and a Hindi name still needs a Hindi-aware lookup.
- Tried and dropped: a clean-up step for wrapped lines and background menus. It looked good under a loose score and lost places under the strict one.

**Memory** (all Chrome processes, peak above an empty page): Tesseract about 0.45 GB, PP-OCRv6 tiny 0.8 to 1.9 GB between runs, the pairing 1.4 GB, Florence-2 1.8 GB, SmolVLM 2.2 to 2.6 GB. This is a rough upper figure.

**Phones: not measured.** With the processor slowed four times, PP-OCRv6 tiny took 1.1 to 1.8 s a picture and Tesseract 0.5 to 2.5 s. That says nothing about memory on a phone or about Safari. Open the page on the phone and press "Run the 41 test pictures".

## Captions

14 captions written for this test, 22 places. The app's rules: 7 found, 0 wrong. `bert-base-NER` (108 MB): 18 found, 9 wrong, mostly city names. The rules suit pinned and numbered captions; the model suits sentences, and still misses all-lower-case ones.

## Video

A 9-second clip: 8 frames read in 3.6 s, 4 of 5 on-screen places found. Whisper was given six computer-voiced clips (Indian English, US English, Hindi), 16 places, clean and with music.

| Model | Exact, clean / music | Close enough to match a known place | Speed | Download |
|---|---|---|---|---|
| Whisper tiny | 5 / 1 | 10 / 9 | 3.4x real time, processor | 41 MB |
| Whisper base | 6 / 5 | 12 / 10 | 1.6x real time, processor | 77 MB |
| Whisper small | 11 / 7 | 16 / 16 | 3.8x real time, WebGPU | about 410 MB |

Base wrote Hindi in Urdu script. A [published comparison](https://www.collabora.com/news-and-blog/news-and-events/breaking-language-barriers-fine-tuning-whisper-for-hindi.html) also finds the untuned models weak in Hindi. The app cannot download a Reel; the person has to upload the video.

## Categories and recommendations

101 researched places. Twelve plain requests ("live jazz tonight"), top five answers each, checked against the tags written for those places.

| Model | Right type, of 101 | Right answers, of 60 (chance: 7) | Download |
|---|---|---|---|
| all-MiniLM-L6-v2 | 57 | 25 | 23 MB |
| multilingual-e5-small | 60 | 20 | 118 MB |
| paraphrase-multilingual-MiniLM | 59 | 30 | 118 MB |
| bge-small-en | 58 | 20 | 34 MB |

Better than chance, not good enough alone. The type from map data and the hand-written tags should stay first; a model could rank within what the planner has already allowed.

## Licences

Checked on each model page: PP-OCR, Whisper, SmolVLM, MiniLM, Transformers.js and Tesseract are Apache-2.0; Florence-2, bert-base-NER, e5 and bge are MIT. All allow commercial use. EmbeddingGemma was left out: it has its own Gemma terms.

## Limits

- **No real Instagram or TikTok screenshots.** The reels are mock-ups, which are cleaner than the real thing. The photos of signs are real.
- Small sets, written by the same author as the tests. Differences of two or three places mean little.
- One Mac (M4, Chrome 159). Wrong names were not put through the map lookup.
- PP-OCRv6 is published on Hugging Face but runs on PaddleOCR's own browser kit, not Transformers.js.
- In the app it must run in a worker, or the page freezes while it reads.

Per-picture output is in `results.json`, photo credits in `CREDITS.md`.
