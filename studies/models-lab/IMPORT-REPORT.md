# Can AI turn saved posts into places?

30 December 2026. Builds on the [first benchmark](README.md). Nothing here uses a paid service.

## Short answer

Yes, for screenshots and captions. No, for a bare Instagram or TikTok link.

- **Now, free:** read pictures on the person's own device with PP-OCRv6 tiny, then check the words against our own list of places for that city. This runs in the three Collect prototypes.
- **Later, if real screenshots prove it is needed:** a small vision model on a server, Qwen3-VL-2B. It was the most accurate by far, but someone has to pay for the server, and pictures would leave the phone.
- **Always:** the map lookup and the planner decide what is real and what fits. A model only suggests names.

## Accuracy

41 pictures with 57 places: 28 mocked-up posts and 13 real photographs of signs. 14 captions with 22 places. "Wrong names" are other words offered as a place, before any map lookup.

| Setup | Runs on | Pictures: found | Wrong names | Time a picture | Size |
|---|---|---|---|---|---|
| Tesseract (rest of the app) | Phone or laptop | 15 of 57 | 80 | 1.2 s | 4.5 MB |
| PP-OCRv6 tiny with rules | Phone or laptop | 41 of 57 | 126 | 0.4 s | about 16 MB |
| The same, plus bert-base-NER | Phone or laptop | 46 of 57 | 162 | 0.5 s | about 130 MB |
| PP-OCRv6 tiny, names by GLiNER small only | Phone or laptop | 26 of 57 | 14 | 0.4 s | about 200 MB |
| Florence-2 base | Laptop | 31 of 57 | 132 | 2.7 s | 363 MB |
| **Qwen3-VL-2B** (4-bit) | Server | **56 of 57** | **35** | 4.7 s here | 1.6 GB |
| Qwen3-VL-4B (4-bit) | Server | 53 of 57 | 32 | 10.7 s here | about 3 GB |

The PP-OCRv6 rows were rescored today from the same saved text with the app's current rules, so they are a few places better than in the first write-up (37 and 45). "Here" is this Mac (M4, 16 GB) standing in for a server. The sizes are what is sent compressed; our prototype server does not compress, so it sends about 47 MB.

| Captions | Found of 22 | Wrong names |
|---|---|---|
| The app's rules (first write-up) | 7 | 0 |
| bert-base-NER (first write-up) | 18 | 9 |
| GLiNER small | 15 | 1 |
| Qwen3-VL-2B | 21 | 30 |
| Qwen3-VL-4B | 21 | 3 |

What this shows:

- **Reading is no longer the hard part; choosing the names is.** GLiNER is cautious and misses many. The rules find more and offer far more nonsense.
- **The bigger Qwen model was not better on pictures.** Its gain was cleaner answers from captions.
- **Our own city list is a strong check.** On the New York, Los Angeles and Jaipur pictures, matching the text against it named 18 places and none wrongly. It cannot help with places we do not list.
- Qwen3-VL also reads Hindi script, which PP-OCRv6 tiny does not.

## In the browser or on a server

| | On the device | On a server |
|---|---|---|
| Privacy | Pictures never leave the phone | Pictures are uploaded, so we need consent, a deletion rule and a privacy notice |
| Running cost | None for each picture | See below |
| Accuracy here | 41 to 46 of 57 | 53 to 56 of 57 |
| First use | A download of 16 to 200 MB | None |
| Main risk | Memory on phones: 0.8 to 1.9 GB peak in Chrome on a Mac. **Not measured on a phone** | Waiting for a sleeping server to start; a bill that grows with use |

### What a server would cost

Prices read on 30 December 2026 from [Modal](https://modal.com/pricing) and [Hugging Face](https://huggingface.co/pricing). **The speed on a rented GPU was not measured.** The range assumes 2 to 5 seconds of GPU time a picture, near what this Mac took.

| Option | Price | 1,000 pictures |
|---|---|---|
| Modal T4, pay by the second | $0.000150 a second | about $0.30 to $0.75 |
| Modal L4, pay by the second | $0.000206 a second | about $0.41 to $1.03 |
| Hugging Face T4 small, left on | $0.40 an hour | about $292 a month whatever the use |

Start-up time and idle seconds are extra. A person importing 30 pictures would cost roughly 1 to 3 cents. None of this has been set up, and it needs the owner's decision first.

## Instagram and TikTok links

- **Instagram:** Meta's embed service has worked [without a token since 15 June 2026](https://developers.facebook.com/blog/post/2026/06/15/tokenless-access-to-meta-oembed-apis/). Our live call returned markup for showing the post and no caption. [Meta's terms](https://developers.facebook.com/docs/instagram-platform/oembed) forbid extracting or storing content from it, and private or age-restricted posts are not supported. So a link could at most *show* the post again.
- **TikTok:** it offers an embed service too, but its sites did not answer from this network, so nothing about it is confirmed here.
- **Scraping** would break the platforms' terms and stop working without warning. It is not used.

What the prototypes do instead: keep the link, say plainly that it does not tell us the place, and offer three ways on: add a screenshot, paste the caption or type the name. The link stays with the place.

## Licences

Checked on each model's page. All of these allow commercial use.

| Model | Licence |
|---|---|
| PP-OCRv6, Qwen3-VL-2B and 4B, GLiNER small and multi v2.1, SmolVLM2-2.2B, InternVL3.5-2B, PaddleOCR-VL | Apache-2.0 |
| bert-base-NER, Florence-2, DeepSeek-OCR, dots.ocr | MIT |

Avoid Qwen2.5-VL-3B, whose licence is for research only. Gemma 3 comes with its own terms. SmolVLM2, InternVL, PaddleOCR-VL, DeepSeek-OCR and dots.ocr were checked for size and licence but **not tested**.

## The limit nobody sees: looking names up

Every name not on our own list goes to OpenStreetMap's free search, which allows one request a second across all users. During this work it refused us when a test and the app ran together. A model that offers 100 wrong names makes this worse. **Before launch we need our own copy of that search, or a paid one**, whichever reader is chosen.

## Recommendation

1. Use PP-OCRv6 tiny with the city-list check, loaded only when someone adds a picture, with the old reader as the fallback.
2. Do not ship bert-base-NER by default: five more places for about 115 MB more and more wrong names.
3. Collect 30 or more real screenshots and rerun this benchmark. If the device reader finds under about 70 percent of the places, trial Qwen3-VL-2B on pay-by-the-second hosting with a spending cap.
4. Test on a real iPhone and a mid-range Android before promising anything about phones.

## What is not proven

- No real Instagram or TikTok screenshots were available. The mock-ups are cleaner than real posts.
- The sets are small and were written by the same author as the rules, so differences of two or three places mean little.
- How many wrong names the map lookup removes is **not measured**: the free service refused that volume, and its policy discourages bulk use.
- Phones, and speed on rented GPUs, are not measured.
