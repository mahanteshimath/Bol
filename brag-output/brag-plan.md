# Bol — brag plan

**Tone:** polished / app-store, with the creative direction "warm, real family story". **Format:** landscape 1920×1080 at 30 fps. **Voice:** on (Kokoro `af_heart`). **Length:** 2:52.5. The user asked for under 3 minutes covering all features, which overrides brag's 15–25 s default.

## Rubric
1. **What it is:** a talking board (AAC) for nonverbal children, and for elderly or paralysed adults (big tiles, quick needs, switch scanning, dwell, HELP to Alexa), built from a photo of the person's own world.
2. **Who it's for:** parents like Priya in Bengaluru, whose son Arjun is 6, autistic and nonverbal.
3. **The wow:** one photo becomes 4–8 picture cards in the home language, and those cards speak in Amma's own voice.
4. **Real UI:** the live `/demo`, recorded with Playwright. Signed-in screens are recreated from the app's real copy and colours.
5. **Claims:** about $0.0015 per scene, about $2/month for 10 families, Lighthouse accessibility 100, tap targets 48px+, works offline, 6 languages.
6. **Hook:** "Arjun is six. He knows exactly what he wants. He just can't say it."
7. **Proof:** a real tap → real Polly audio, and a real snap → 4 cards that land without anything else moving.
8. **Stack:** Amplify Gen2, Cognito, AppSync, DynamoDB, S3, Lambda, Rekognition, Bedrock Nova Lite, Polly, EventBridge.
9. **Outro:** the Bol mark, "A voice built from your own world. For a child, a grandparent, anyone.", and the live URL.

## Storyboard (duration flexes to VO)
| # | Scene | Visual | SFX |
|---|---|---|---|
| 1 | hook | Big type over the breakfast scene photo | soft riser |
| 2 | problem | Old way: cards added one at a time, generic clip-art | — |
| 3 | landing | Clip 01: landing → Try the demo | tap |
| 4 | sentence | Clip 02: I want + water + banana → Speak, with real Polly audio | Polly words |
| 5 | snap | Clip 03: Snap → Rekognition + Nova Lite → 4 cards, nothing moved, then tapping pancake and hot chocolate | pop ×4, Polly |
| 6 | voice | Recreated Voice recorder: "Hold to record" ring, "Save voice" | — |
| 7 | grid | Recreated board: cards never move, time-of-day amber glow, category colours | — |
| 7a | access | Clip 05: carer ticks big tiles, quick needs, HELP, sets scan; jump-cut to rows scanning, two switch presses pick पानी, Speak; on-screen PRESS switch | click per press, Polly water |
| 7b | dwell | Clip 06: pointer rests on दर्द, दवा, Speak, then HELP; alarm | click per pick, Hindi sentence, siren |
| 7c | alexa | Graphic: Connect Alexa → Connected, HELP rings Echo in Kitchen/Bedroom/Living room, Voice Monkey token, sentence bubbles | click, doorbell chime |
| 8 | report | Clip 04: weekly report (214, +22%, words) plus a share card (therapist, 90 days, read-only) | — |
| 9 | everywhere | Offline badge, PWA install, 6 language chips | pop |
| 10 | safe | Child lock "hold for 3 seconds", Delete everything, privacy | — |
| 11 | aws | Architecture strip, $0.0015/scene, ~$2/month, a11y 100 | pops |
| 12 | outro | Bol mark + tagline + URL | riser hit |

## Voiceover script
The lines live in `vo-synth.py` (run `python brag-output/vo-synth.py [id ...]` to regenerate WAVs). Order: vo01–vo07, vo13a/b (access), vo14a/b (dwell), vo15 (alexa), vo08–vo12. "Bol" is spoken as Hindi बोल /bˈoːl/ by splicing phonemes; espeak's English default is /bˈɑːl/.

## Music cue guidance
Happy-beats bed (see `assets/music/cues/`), ducked to about 0.13 under the voice. It enters at a strong bar and fades out under the outro card. Cues are timing guidance only; the voice is the clock.
