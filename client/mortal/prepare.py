"""Read known release data as numeric arrays only. No imports or execution via the checkpoints."""
from pathlib import Path
import pickletools, zipfile, hashlib, math, struct
import numpy as np
import json, urllib.request, shutil, argparse
root=Path(__file__).resolve().parents[2]
base=root/'artifacts'/'mortal-sources'
output=root/'artifacts'/'mortal-v4'
catalog=json.loads(Path(__file__).with_name('catalog.json').read_text('utf8'))
sources=[
  [
    "review.wasm",
    "https://raw.githubusercontent.com/lietxia/my_mortal/f2dc4603d3fed49727be0ba053d7ffa93de67891/step4/public/wasm/mortal_wasm_bg.wasm",
    879599,
    "c6cfac5a374ed7f2441aa97e04075e2390b487810cee89ff15c8c6bb127b1a61"
  ],
  [
    "s42.onnx",
    "https://huggingface.co/xzhe121/Mortal-S42-onnx/resolve/2f7ad48bc29dadd9805b1897f3c5b97b76c0d41a/model.onnx",
    43673425,
    "30381bf21389e2d25d3edf48fed11bf772336ef3daeee67d1bdae7fb9dd30cb4"
  ],
  [
    "mortal_582500.pth",
    "https://huggingface.co/Yuchen1457/mortal-582500/resolve/7386c9f5c751a3ea75efea99737cef5a5ef950f1/mortal_582500.pth",
    130786031,
    "738e0d6e3c0ce9671629554ad39abd147d2ffbac676e80b194c83f2acc0fea20"
  ],
  [
    "mortal_298k.pth",
    "https://huggingface.co/VoidShine/mortal-298k/resolve/dbbea7e3d34f99ec43fc4834ab7f2aaaed70b6ee/mortal_298k.pth",
    130774416,
    "bfb3a6c072aa0bfd4171a9cdc77cb6c02ae42cde920843f9e5784394f23447d8"
  ]
]
notices={
  "Mortal-LICENSE.txt": "https://huggingface.co/Yuchen1457/mortal-582500/resolve/7386c9f5c751a3ea75efea99737cef5a5ef950f1/Mortal-LICENSE",
  "S42-LICENSE.txt": "https://huggingface.co/xzhe121/Mortal-S42-onnx/resolve/2f7ad48bc29dadd9805b1897f3c5b97b76c0d41a/LICENSE",
  "S42-NOTICE.txt": "https://huggingface.co/xzhe121/Mortal-S42-onnx/resolve/2f7ad48bc29dadd9805b1897f3c5b97b76c0d41a/NOTICE",
  "ORT-LICENSE.txt": "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.24.3/LICENSE",
  "ORT-ThirdPartyNotices.txt": "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.24.3/ThirdPartyNotices.txt"
}
allowed={"s42.onnx":"30381bf21389e2d25d3edf48fed11bf772336ef3daeee67d1bdae7fb9dd30cb4","mortal_582500.pth":"738e0d6e3c0ce9671629554ad39abd147d2ffbac676e80b194c83f2acc0fea20","mortal_298k.pth":"bfb3a6c072aa0bfd4171a9cdc77cb6c02ae42cde920843f9e5784394f23447d8"}
def verify(p):
    assert p.name in allowed and p.stat().st_size<132000000
    with p.open('rb') as f:
        h=hashlib.sha256()
        for buf in iter(lambda:f.read(1<<20),b''): h.update(buf)
    assert h.hexdigest()==allowed[p.name]
def tree(buf):
    # A data grammar for this specific protocol. Never call pickle.load or import a GLOBAL.
    stack=[]; tags=[]; memo={}
    def popn(n):
        xs=stack[-n:]; del stack[-n:]
        return xs
    def group():
        i=tags.pop(); xs=stack[i:];del stack[i:]
        return xs
    for op,v,pos in pickletools.genops(buf):
        t=op.name
        if t=="PROTO": assert v==2
        elif t=="MARK": tags.append(len(stack))
        elif t in ('BINPUT','LONG_BINPUT'): memo[v]=stack[-1]
        elif t in ('BINGET','LONG_BINGET'): stack.append(memo[v])
        elif t in ('BININT','BININT1','BININT2','BINUNICODE','BINFLOAT'): stack.append(v)
        elif t=='GLOBAL':
            assert v in ('torch FloatStorage','torch LongStorage','collections OrderedDict','torch._utils _rebuild_tensor_v2')
            stack.append(v)
        elif t=='EMPTY_DICT': stack.append({})
        elif t=='EMPTY_LIST': stack.append([])
        elif t=='EMPTY_TUPLE': stack.append(())
        elif t=='NONE':stack.append(None)
        elif t in ('NEWTRUE','NEWFALSE'):stack.append(t=='NEWTRUE')
        elif t.startswith('TUPLE'):
            stack.append(tuple(group() if t=='TUPLE' else popn(int(t[-1]))))
        elif t=='SETITEMS':
            xs=group(); stack[-1].update(zip(xs[::2],xs[1::2]))
        elif t=='SETITEM':
            k,x=popn(2);stack[-1][k]=x
        elif t=='APPEND':
            x=stack.pop();stack[-1].append(x)
        elif t=='APPENDS':
            xs=group();stack[-1].extend(xs)
        elif t=='BINPERSID':
            assert stack[-1][0]=='storage'
        elif t=='REDUCE':
            kind,args=popn(2)
            if kind=='collections OrderedDict':assert not args;stack.append({})
            elif kind=='torch._utils _rebuild_tensor_v2':stack.append(('array',args[:4]))
            else:raise ValueError(kind)
        elif t=='BUILD':
            state=stack.pop();assert set(state)=={'_metadata'}
        elif t=='STOP':
            assert len(stack)==1 and not tags
            return stack[0]
        else: raise ValueError(t)
    raise ValueError('incomplete')
def weights(p):
    verify(p)
    with zipfile.ZipFile(p) as z:
        root=z.namelist()[0].split('/')[0]+'/'
        assert z.read(root+'byteorder')==b'little'
        assert z.getinfo(root+'data.pkl').file_size<260000
        params=tree(z.read(root+'data.pkl'))
        print(p.name,'step',params.get('steps'),'config',params.get('config',{}).get('resnet',{}),flush=True)
        def read(ref):
            label,(store,offset,shape,stride)=ref
            _,kind,k,device,n=store
            assert label=='array' and kind=='torch FloatStorage' and offset==0 and k.isdecimal()
            assert 1<=n==math.prod(shape)<2_000_000
            assert tuple(math.prod(shape[i+1:]) for i in range(len(shape)))==stride
            item=z.getinfo(root+'data/'+k)
            assert item.file_size==n*4
            a=np.frombuffer(z.read(item),'<f4').reshape(shape)
            assert np.isfinite(a).all()
            return a
        return {prefix+'.'+k:read(t) for prefix,src in [('brain','mortal'),('dqn','current_dqn' if 'current_dqn' in params else 'dqn')] for k,t in params[src].items() if not k.endswith('num_batches_tracked')}
def varint(b,i,end):
    x=0
    for offset in range(0,70,7):
        assert i<end
        c=b[i]; i+=1; x|=(c&127)<<offset
        if c<128:return x,i
    raise ValueError('varint')
def fields(b,start,end):
    i=start
    while i<end:
        k,i=varint(b,i,end); wire=k&7
        if wire==0:v,i=varint(b,i,end)
        elif wire==2:
            n,i=varint(b,i,end);v=(i,i+n);i+=n
        elif wire in (1,5):i+=8 if wire==1 else 4;v=None
        else:raise ValueError(wire)
        assert i<=end
        yield k>>3,v
def tensors(b):
    g=dict(fields(b,0,len(b)))[7]
    parts={}
    for k,v in fields(b,*g):
        if k!=5:continue
        fs=list(fields(b,*v)); d=dict(fs)
        name=bytes(b[slice(*d[8])]).decode()
        shape=tuple(x for j,x in fs if j==1)
        assert d[2]==1 and d[9][1]-d[9][0]==4*math.prod(shape)
        assert name not in parts
        parts[name]=(shape,slice(*d[9]))
    return parts
def assemble(model):
    src=base/'s42.onnx';verify(src); graph=bytearray(src.read_bytes());parts=tensors(graph)
    if model!='s42':
        w=weights(base/('mortal_'+model+'.pth'))
        # The exporter folded the second BatchNorm into the preceding Conv in 40 blocks.
        for i in range(40):
            prefix='brain.encoder.net.'+str(i+1)+'.res_unit.'
            cv=w.pop(prefix+'2.weight')
            scale=w.pop(prefix+'3.weight')/np.sqrt(w.pop(prefix+'3.running_var')+np.float32(0.001))
            offset=w.pop(prefix+'3.bias')-w.pop(prefix+'3.running_mean')*scale
            w['onnx::Conv_'+str(1888+i*3)]=cv*scale[:,None,None]
            w['onnx::Conv_'+str(1889+i*3)]=offset
        assert set(w)==set(parts),(list(set(w)-set(parts))[:5],list(set(parts)-set(w))[:5])
        for name,(shape,s) in parts.items():
            assert w[name].shape==shape
            graph[s]=w[name].tobytes()
    return bytes(graph)

def verified(file, digest):
    return file.is_file() and hashlib.sha256(file.read_bytes()).hexdigest()==digest

def acquire(p,url,n,digest,local=None):
    if verified(p,digest):return
    if local and verified(local,digest):
        src=local.read_bytes()
    else:
        print('Downloading',p.name,flush=True)
        with urllib.request.urlopen(url,timeout=90) as r:
            if not r.geturl().startswith('https://'):raise ValueError('HTTPS required')
            src=r.read((n or 500000)+1)
    if (n and len(src)!=n) or hashlib.sha256(src).hexdigest()!=digest:
        raise ValueError('Unexpected source file '+p.name)
    p.write_bytes(src)

def main():
    if not __debug__:raise RuntimeError('Run without -O')
    global base
    arg=argparse.ArgumentParser(description='Prepare pinned CPU-only models. No client or table access.')
    arg.add_argument('--sources',type=Path,help='path to the four cached originals')
    opts=arg.parse_args()
    if opts.sources:base=opts.sources.resolve()
    base.mkdir(parents=True,exist_ok=True)
    output.mkdir(parents=True,exist_ok=True)
    for f,url,n,digest in sources:
        acquire(base/f,url,n,digest)
    for model,spec in catalog['models'].items():
        if 'sha' not in spec:continue
        graph=assemble(model)
        if hashlib.sha256(graph).hexdigest()!=spec['sha']:raise ValueError(model+' export failed verification')
        target=output/(model+'.onnx')
        if not verified(target,spec['sha']):target.write_bytes(graph)
        print(model,'OK')
    for f,sha in catalog['runtime'].items():
        p=base/'review.wasm' if f=='encoder.wasm' else root/'node_modules/onnxruntime-node/bin/napi-v6/win32/x64'/f
        if not verified(p,sha):raise ValueError('Unexpected runtime file '+f)
        if not verified(output/f,sha):shutil.copyfile(p,output/f)
    for f,url in notices.items():
        acquire(output/f,url,None,catalog['notices'][f])
if __name__=='__main__':main()
