// SPDX-License-Identifier: AGPL-3.0-only
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const script = resolve(import.meta.dirname, '../skills/hildegard-loop/scripts/council.py');
const program = `
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, PngImagePlugin
import json, sys, subprocess, hashlib, os
sys.path.insert(0, str(Path(sys.argv[1]).parent))
from council import command, decide, pin
root = Path.cwd()
def write(name, obj):
    path = root/name
    path.write_text(json.dumps(obj))
    return str(path)
def call(*args, fail=False):
    p = subprocess.run([sys.executable, sys.argv[1], str(root/'job'), *map(str,args)], cwd=root/'other', capture_output=True)
    assert p.returncode == (2 if fail else 0), (args,p.stdout,p.stderr)
    return json.loads(p.stdout)
def rejected(fn, *args):
    try: fn(*args)
    except ValueError: return
    raise AssertionError('should reject')
def pic(name, color):
    path = root/name
    info = PngImagePlugin.PngInfo()
    info.add_text('Author','secret-team')
    Image.new('RGBA',(32,24),color).save(path,pnginfo=info)
    return str(path)
(root/'other').mkdir()
seats = ['one','two','three']
axes = {'layout':'Hierarchy','clarity':'Text legibility'}
spec = dict(goal='Read export result at 7.8 s',author='maker',reviewers=seats,axes=axes,checks={'result':'File exists'})
ref,base,alt,third = [pic(s+'.png', (x,10,30,255)) for s,x in zip(['ref','first','second','third'], [32,40,190,120])]
state = {}
bad = write('bad.json',dict(spec,checks={}))
rejected(command,root,state,'init',[bad,ref,base])
specfile = write('spec.json',spec)
start = call('init',specfile,ref,base)
for alpha in [0,127]:
    call('stage',pic('alpha.png',(11,23,44,alpha)),fail=True)
call('stage',base,fail=True)
def race(_):
    return subprocess.run([sys.executable,sys.argv[1],str(root/'job'),'stage',alt],capture_output=True).returncode
with ThreadPoolExecutor(2) as pool: assert sorted(pool.map(race,range(2))) == [0,2]
s = call('status')
ev = write('evidence.txt',{'result':'file present'})
ev2 = write('evidence2.txt',{'result':'different evidence'})
proof = dict(target=s['target'],results={'result':True},evidence=hashlib.sha256(Path(ev).read_bytes()).hexdigest())
report = write('report.json',proof)
call('close',1,report,ev,fail=True)
def entry(a,b,blocked=False):
    return dict(scores=dict(layout=a,clarity=b),blocked=blocked,box=[.1,.1,.3,.4],impact='Result visibility',fix='Keep the text',retest='Read at phone size')
for box in [[.8,0,.4,.5],[0,0,0,.2],[0,0,float('nan'),.1]]:
    rejected(pin,dict(entry(6,6),box=box),axes)
rejected(pin,dict(entry(6,6),image='A.png'),axes)
for order in ['AB','BA']:
    def panel(points,x=False,y=False):
        votes = {i:{order[0]:entry(6,6,x),order[1]:entry(a,b,y)} for i,(a,b) in enumerate(points)}
        return dict(order=order,votes=votes)
    yes = [(8,7)]*3
    assert not decide(panel([(8,5),(8,5),(5,7)]),axes,{'x':True})['advance']
    assert not decide(panel([(8,7),(6,6),(6,6)]),axes,{'x':True})['advance']
    assert not decide(panel(yes,y=True),axes,{'x':True})['advance']
    assert not decide(panel(yes),axes,{'x':False})['advance']
    assert decide(panel(yes,x=True),axes,{'x':True})['advance']
other = root/'other'
other_state = {}
command(other,other_state,'init',[specfile,ref,base])
other_s = command(other,other_state,'stage',[alt])
for seat,token in s['packets'].items():
    folder=root/'job'/token
    assert set(p.name for p in folder.iterdir()) == {'A.png','B.png','R.png','brief.json'}
    mtimes = { (folder/n).stat().st_mtime_ns for n in ('A.png','B.png','R.png','brief.json') }
    assert len(mtimes) == 1, mtimes
    reply = dict(packet=token)
    for key in 'AB':
        with Image.open(folder/(key+'.png')) as im:
            assert im.info == {}
            value = im.getpixel((0,0))[0]
            assert value in (40,190)
            reply[key] = entry(8 if value==190 else 5,7)
    if seat == 'one':
        extra_vote = write('extra.json', dict(reply, A=dict(reply['A'], image='leak.png')))
        call('vote',1,seat,extra_vote,fail=True)
    vote = write(seat+'.json',reply)
    if seat == 'one':
        rejected(command,other,other_state,'vote',['1',seat,vote])
    call('vote',1,seat,vote)
call('vote',1,seat,vote,fail=True)
for invalid in [dict(proof,target=other_s['target']),dict(proof,results={}),dict(proof,target=dict(s['target'],round=2))]:
    call('close',1,write('bad.json',invalid),ev,fail=True)
with ThreadPoolExecutor(2) as pool:
    a,b=pool.map(lambda _:call('close',1,report,ev),range(2))
assert a==b and a['decision']['advance'] and a['best']==hashlib.sha256(Path(alt).read_bytes()).hexdigest()+'.png'
call('cancel',1,'too late',fail=True)
call('close',1,report,ev2,fail=True)
call('close',1,fail=True)
mark=call('pin',1,seat,'A')
assert Image.open(mark['image']).getpixel((3,2))==(255,219,53)
call('stage',alt,fail=True)
s2 = call('stage',third)
assert s2['rounds'] == 2
call('cancel',2,'',fail=True)
c2 = call('cancel',2,'wrong lighting')
assert c2['decision']['cancelled'] == 'wrong lighting' and not c2['decision']['advance']
call('cancel',2,'different reason',fail=True)
call('close',2,report,ev,fail=True)
(root/'job'/(proof['evidence']+'.bin')).write_text('modified')
call('status',fail=True)
`;

test('blind packets, replay, decisive checks, pins and concurrent promotion', () => {
  const dir = mkdtempSync(join(tmpdir(), 'panel-'));
  try {
    const result = spawnSync(python, ['-B', '-c', program, script], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
