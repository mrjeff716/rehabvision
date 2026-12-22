"""Makes the exercise coach's voice clips (public/voice/<lang>/<key>.mp3) from the
phrases in src/i18n/messages.js, on this computer, with the open Kokoro model.
Run it again after changing a phrase (src/pose/voice.test.js notices a stale clip).

    pip install kokoro-onnx soundfile     (and ffmpeg, node)
    cd frontend && python scripts/make-voice.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin>
"""
import json, os, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro

VOICES = {'en': ('af_bella', 'en-us'), 'fr': ('ff_siwis', 'fr-fr'), 'es': ('ef_dora', 'es'), 'it': ('if_sara', 'it')}
OUT = 'public/voice'

read = "import('./src/i18n/messages.js').then((m) => console.log(JSON.stringify(Object.fromEntries(process.argv.slice(1).map((l) => [l, m.getStrings(l).speech])))))"
lines = json.loads(subprocess.run(['node', '-e', read, *VOICES], capture_output=True, check=True).stdout.decode('utf-8'))
kokoro = Kokoro(os.path.join(sys.argv[1], 'kokoro-v1.0.onnx'), os.path.join(sys.argv[1], 'voices-v1.0.bin'))

for lang, phrases in lines.items():
    voice, code = VOICES[lang]
    os.makedirs(f'{OUT}/{lang}', exist_ok=True)
    for key, text in phrases.items():
        # praise sounds flat without the exclamation mark
        audio, rate = kokoro.create(text + ('!' if key in ('good', 'done') else '.'), voice=voice, speed=0.95, lang=code)
        audio = audio * min(0.11 / np.sqrt(np.mean(audio ** 2)), 0.95 / np.abs(audio).max())  # same loudness for all
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-b:a', '64k', f'{OUT}/{lang}/{key}.mp3'],
                       input=audio.astype('<f4').tobytes(), check=True)
        print(f'{lang}/{key} {len(audio) / rate:.1f}s')

with open(f'{OUT}/lines.json', 'w', encoding='utf-8', newline='\n') as f:
    json.dump(lines, f, ensure_ascii=False, indent=2)
    f.write('\n')
