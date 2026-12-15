// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

it('vetoes altered text, mismatched intent, duplicate and damaged speech before choosing', (t) => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const output = execFileSync(python, [
    '-I',
    '-c',
    probe,
    resolve(import.meta.dirname, '../skills/hildegard-sound/scripts'),
  ]);
  if (output.includes('NO_MEDIA')) t.skip('FFmpeg or NumPy unavailable for listening copies');
});
const probe = String.raw`
import sys, tempfile, hashlib, json, shutil, wave, struct, math, importlib.util
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,sys.argv[1])
import casting as c
def reject(fn,*args):
    try:fn(*args)
    except (ValueError,OSError):return
    raise AssertionError('invalid input accepted')
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    a,b,brief,out=[root/n for n in ['a.wav','b.wav','brief','blind']]
    text="Did you hear that?\nQuietly.\n"
    brief.write_text(text)
    for f in (a,b):Path(str(f)+'.txt').write_text(text)
    line=root/'line'
    for bad in ('hello','One.\nTwo.', 'Hi 🙂.', 'x'*161+'.', 'Hi  there.','At 10.'):
        line.write_text(bad,encoding='utf8')
        reject(c.line,line)
    line.write_text("Wait. Maya, did you hear that?\n")
    assert c.line(line)=="Wait. Maya, did you hear that?"
    (root/'onnx').mkdir()
    (root/'onnx/tts.json').write_text('{}')
    reject(c.checked,root,'onnx/tts.json')
    def tone(f,rate=24000,amp=5000):
        with wave.open(str(f),'wb') as w:
            w.setparams((1,2,rate,0,'NONE',''))
            w.writeframes(b''.join(struct.pack('<h',round(amp*math.sin(2*math.pi*i*440/rate))) for i in range(rate)))
    tone(a)
    tone(b,44100,2000)
    record=Path(str(b)+'.txt')
    for drift in ('Another line.\nQuietly.', 'Did you hear that?\nShout.'):
        record.write_text(drift)
        reject(c.compare,out,brief,[a,b])
        assert not out.exists()
    record.write_text(text)
    if not shutil.which('ffmpeg') or not importlib.util.find_spec('numpy'):
        print("NO_MEDIA")
        sys.exit()
    original=[x.read_bytes() for x in (a,b)]
    c.compare(out,brief,[a,b])
    assert original==[x.read_bytes() for x in (a,b)]
    info=json.loads((out/'private/key.json').read_text())
    x,y=info['key'].values()
    assert abs(x['lufs']-y['lufs'])<=.2 and max(x['dbtp'],y['dbtp'])<=-1.5
    for label,result in info['key'].items():
        assert result['voice']==hashlib.sha256(original[result['input_number']-1]).hexdigest()
        with wave.open(str(out/(label+'.wav'))) as f:
            assert f.getframerate()==24000
            heard=f.readframes(f.getnframes())
        import numpy as np
        before,_=c.read_take([a,b][result['input_number']-1])
        assert heard==np.rint(before*10**(result['gain_db']/20)*32767).astype('<i2').tobytes()
    reject(c.compare,out,brief,[a,b])
    other=root/'second'
    with patch.object(c.audio,'meter',side_effect=[(-22,-6),(-22,-6),(-19.25,-4),(-19.01,-4)]):
        reject(c.compare,other,brief,[a,b])
    tone(a,24000,26000)
    almost=bytearray(a.read_bytes())
    almost[44]=1
    b.write_bytes(almost)
    try:c.compare(other,brief,[a,b])
    except ValueError as err:assert 'duplicate listening' in str(err),err
    else:raise AssertionError('identical playback passed')
    assert not other.exists()
    a.write_bytes(original[0])
    wrong_bits=bytearray(original[1])
    wrong_bits[34:36]=b'\x0c\x00'
    for bad in [wrong_bits, original[0],original[1][:-1],original[1][:44]+bytes(len(original[1])-44),original[1][:44]+b'\xff\x7f'+original[1][46:]]:
        b.write_bytes(bad)
        reject(c.compare,other,brief,[a,b])
        assert not other.exists()
`;
