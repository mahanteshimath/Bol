# Regenerates every voice-over line with Kokoro af_heart.
# "Bol" is spliced in as Hindi बोल /bˈoːl/; espeak's English guess is /bˈɑːl/ ("Baal").
# Usage: python brag-output/vo-synth.py [id ...]
import os, sys, json
import kokoro_onnx, soundfile as sf

HOME = os.path.expanduser("~/.cache/hyperframes/tts")
OUT = os.path.join(os.path.dirname(__file__), "composition", "assets", "vo")
BOL = "bˈoːl"

LINES = {
    "vo01": "Arjun is six. He knows exactly what he wants for breakfast. He just can't say it.",
    "vo02": "Most talking boards come with thousands of generic cards. Families spend weeks building them, and none of it looks like home.",
    "vo03": "Bol starts from your world instead. Open the demo. No sign up.",
    "vo04": "Arjun taps: I want... water... banana. Then Speak, and Bol says it for him.",
    "vo05": "Here's the magic. Snap one photo of the breakfast table. Rekognition spots the objects, Nova Lite names them in Hindi and English, and four new cards drop into the empty spaces. Nothing else moves.",
    "vo06": "Then Amma records each word the way she says it at home. No recording yet? Polly's Kajal voice fills in.",
    "vo07": "Cards never move, so muscle memory builds. At breakfast, the likely ones glow amber.",
    "vo13a": "Bol works for grandparents too. After her stroke, Dadi can't tap small cards. So her carer turns on big tiles, quick needs, and a help button.",
    "vo13b": "Now the rows light up, one by one. One press on a big switch picks the row. One more picks the word.",
    "vo14a": "Can't press at all? Rest a head mouse, or your eyes, on a card, and it picks itself.",
    "vo14b": "And if something's wrong, help sounds an alarm.",
    "vo15": "One click on Connect Alexa, and help rings every Echo in the house, like a doorbell. Add a Voice Monkey token, and Alexa speaks each sentence out loud, room to room.",
    "vo08": "Every Sunday, a weekly report: two hundred fourteen messages, up twenty two percent, eleven new words. Share it with a therapist, read only, for ninety days.",
    "vo09": "It works offline, installs like an app, and speaks six languages, from Kannada to Marathi.",
    "vo10": "Lock the board so nothing changes by accident. A carer holds three seconds to unlock. One tap deletes everything.",
    "vo11": "Under the hood: Amplify Gen 3 with Better Auth and Postgres, Lambda, Rekognition, Bedrock, Polly, and an Alexa skill. About two dollars a month for ten families. Accessibility score: one hundred.",
    "vo12": "Bol. A voice built from your own world. For a child, a grandparent, anyone. Try the demo today.",
}


def phonemes(tok, text):
    parts = text.split("Bol")
    ph = " ".join(f" {BOL} ".join(tok.phonemize(p, "en-us") for p in parts).split())
    return ph.replace(" .", ".").replace(" ,", ",")


def main(ids):
    k = kokoro_onnx.Kokoro(f"{HOME}/models/kokoro-v1.0.onnx", f"{HOME}/voices/voices-v1.0.bin")
    out = {}
    for vid in ids or LINES:
        ph = phonemes(k.tokenizer, LINES[vid])
        assert "bˈɑːl" not in ph, ph
        samples, sr = k.create(ph, voice="af_heart", is_phonemes=True)
        sf.write(os.path.join(OUT, f"{vid}.wav"), samples, sr)
        out[vid] = round(len(samples) / sr, 2)
    print(json.dumps(out))


if __name__ == "__main__":
    main(sys.argv[1:])
