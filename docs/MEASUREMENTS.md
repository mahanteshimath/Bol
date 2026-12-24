# Snap a scene: measurements

Made by `scripts/measure-cards.ts` on 2026-12-23 against https://preview-hyw5--bol.amplify.app/api. Each photo went through `/api/make-cards` in scene mode, self-check included. "Seconds" is the full round trip from this machine.

**Totals:** 20 cards suggested (1.0 a photo), 1 flagged "check this word", 2.7 s a photo on average.

The two right-hand columns of the card table are for a native speaker of the child's language to fill in: is the English word right for the picture, and is the home-language word what a family would say?

## Photos

| #   | File             | Language | Cards suggested | Seconds | Flagged | Error | Source (licence)                                                                                              |
| --- | ---------------- | -------- | --------------- | ------- | ------- | ----- | ------------------------------------------------------------------------------------------------------------- |
| 1   | appam.jpg        | kn       | 1               | 2.5     | 0       |       | https://commons.wikimedia.org/wiki/File:Appam_with_egg.jpg (CC0)                                              |
| 2   | kettles.jpg      | hi       | 1               | 2.6     | 0       |       | https://commons.wikimedia.org/wiki/File:Boiling_Tea_Kettles_(165873).jpg (CC0)                                |
| 3   | cooking-pot.jpg  | mr       | 1               | 3.2     | 0       |       | https://commons.wikimedia.org/wiki/File:Chamdu_(_Cooking_Pot).jpg (CC0)                                       |
| 4   | onions.jpg       | hi       | 0               | 1.6     | 0       |       | https://commons.wikimedia.org/wiki/File:Cooking_Onions_(Unsplash).jpg (CC0)                                   |
| 5   | puttu.jpg        | ta       | 1               | 3.5     | 0       |       | https://commons.wikimedia.org/wiki/File:Food_Puttu.jpg (CC0)                                                  |
| 6   | ghila-pitha.jpg  | hi       | 1               | 3.5     | 0       |       | https://commons.wikimedia.org/wiki/File:Ghila_Pitha-_A_traditional_Assamese_bihu_snack.jpg (CC0)              |
| 7   | idli.jpg         | kn       | 1               | 2.1     | 1       |       | https://commons.wikimedia.org/wiki/File:Idli28.jpg (CC0)                                                      |
| 8   | lota-incense.jpg | hi       | 1               | 2.6     | 0       |       | https://commons.wikimedia.org/wiki/File:Incense_in_India.jpg (CC0)                                            |
| 9   | interior.jpg     | en       | 1               | 2.6     | 0       |       | https://commons.wikimedia.org/wiki/File:Indian_interior.jpg (CC0)                                             |
| 10  | kambu-dosa.jpg   | ta       | 1               | 2.1     | 0       |       | https://commons.wikimedia.org/wiki/File:Kambu_Dosa.jpg (CC0)                                                  |
| 11  | kerala-food.jpg  | ta       | 1               | 3.6     | 0       |       | https://commons.wikimedia.org/wiki/File:Kerala_Traditional_Food.jpg (CC0)                                     |
| 12  | lac-toys.jpg     | hi       | 1               | 2.2     | 0       |       | https://commons.wikimedia.org/wiki/File:Lac_Toys.jpg (CC0)                                                    |
| 13  | lpg.jpg          | te       | 2               | 3.3     | 0       |       | https://commons.wikimedia.org/wiki/File:LPG_Cylinders.jpg (CC0)                                               |
| 14  | delhi-kettle.jpg | hi       | 1               | 2.9     | 0       |       | https://commons.wikimedia.org/wiki/File:New_Delhi,_India_(Unsplash_9LPCy51oFnQ).jpg (CC0)                     |
| 15  | pitha-laru.jpg   | en       | 1               | 3.0     | 0       |       | https://commons.wikimedia.org/wiki/File:Pitha,_laru_and_jolpan-_traditional_Assamese_bihu_snacks.jpg (CC0)    |
| 16  | tawa.jpg         | mr       | 1               | 2.3     | 0       |       | https://commons.wikimedia.org/wiki/File:Tawa(Griddle).jpg (CC0)                                               |
| 17  | thuppe.jpg       | kn       | 1               | 2.4     | 0       |       | https://commons.wikimedia.org/wiki/File:Thuppe.jpg (CC0)                                                      |
| 18  | laru.jpg         | en       | 1               | 2.3     | 0       |       | https://commons.wikimedia.org/wiki/File:Traditional_Assamese_bihu_snacks-_coconut_laru_and_mur_laru.jpg (CC0) |
| 19  | clay-pots.jpg    | ta       | 1               | 2.8     | 0       |       | https://commons.wikimedia.org/wiki/File:Utencil-tamil-clay_pots-kalayam.jpg (CC0)                             |
| 20  | kuvalai.jpg      | te       | 1               | 2.4     | 0       |       | https://commons.wikimedia.org/wiki/File:Utencil-tamil-kuvalai.jpg (CC0)                                       |

## Cards

| Photo | English       | Home language | Self-check      | English correct? (y/n) | Native speaker correct? (y/n) |
| ----- | ------------- | ------------- | --------------- | ---------------------- | ----------------------------- |
| 1     | egg           | ಅಂಡ           |                 | y                      |                               |
| 2     | steel pot     | स्टील पॉट      |                 | n                      |                               |
| 3     | pot           | घड            |                 | y                      |                               |
| 5     | dough         | மாவு          |                 | n                      |                               |
| 6     | biscuit       | बिस्कुट         |                 | n                      |                               |
| 7     | sandwich      | ಸ್ಯಾಂಡ್‌ವಿಚ್‌     | check this word | n                      |                               |
| 8     | incense stick | aggarbati     |                 | y                      |                               |
| 9     | pillow        | pillow        |                 | y                      |                               |
| 10    | dosa          | தோசை          |                 | y                      |                               |
| 11    | laddu         | லட்டு          |                 | n                      |                               |
| 12    | statue        | मूर्ति          |                 | y                      |                               |
| 13    | cylinder      | సిలిండర్         |                 | y                      |                               |
| 13    | pipe          | పైప్            |                 | y                      |                               |
| 14    | steel pot     | स्टील पॉट      |                 | n                      |                               |
| 15    | laddu         | ਲੱਡੂ            |                 | y                      |                               |
| 16    | steel plate   | स्टील प्लेट      |                 | n                      |                               |
| 17    | basket        | ಬಸ್ಕೆಟ್          |                 | y                      |                               |
| 18    | biscuit       | बिस्कुट         |                 | n                      |                               |
| 19    | pot           | பாண்டம்         |                 | y                      |                               |
| 20    | bucket        | బకెట్           |                 | n                      |                               |

## Production run, 24 Dec 2026

Measured on https://bol.amplify.app (production) with `scripts/verify-makecards.ts bench/photos/cc0/breakfast-table.jpg` at 18:57 IST: the breakfast photo gave **4 cards in 6,042 ms** (pancake, pitcher, hot chocolate, fork; one flagged "check this word"), and a single-object card (cup) took 4,372 ms. Both are under the 15 s check. This is one run, not a new benchmark; the 12-photo numbers above are unchanged. Lighthouse and the other suites are in [EVIDENCE.md](EVIDENCE.md#production-verification-24-dec-2026).
