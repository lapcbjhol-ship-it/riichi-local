"""Stateless, offline Mortal 3p inference. Only sanitized MJAI prefixes enter this process."""
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
os.environ['MKL_NUM_THREADS'] = '1'
import numpy as np

ENCODER = '0a0b295e6954c7fe85765b69519c8bcfd31af19c224281b203f9c20672962523'
MODEL = '1b5c49fec1c0eae31e8936f53c050cf17ab1ab3e7a90209dd8983f7ca355e751'


def verified(path, digest):
    if not path.is_file() or path.stat().st_size > 6000000:
        raise ValueError('Missing local 3p asset')
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('Unexpected 3p asset')
    return data


def load(folder):
    if sys.version_info[:2] != (3, 12):
        raise ValueError('CPython 3.12 required')
    native = folder / 'libriichi3p.pyd'
    verified(native, ENCODER)
    spec = importlib.util.spec_from_file_location('libriichi3p', native)
    lib = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(lib)
    if lib.consts.obs_shape(4) != (775, 34) or lib.consts.ACTION_SPACE != 44:
        raise ValueError('3p ABI mismatch')
    data = verified(folder / 'mortal3p.npz', MODEL)
    with np.load(io.BytesIO(data), allow_pickle=False) as archive:
        params = {k.removeprefix('brain.encoder.net.'): archive[k] for k in archive.files}
    return lib.mjai.Bot, Policy(params)


def mish(x):
    return x * np.tanh(np.logaddexp(np.float32(0), x))


class Policy:
    engine_type = 'mortal'
    name = 'local3p'
    version = 4
    is_oracle = False
    enable_quick_eval = False
    enable_rule_based_agari_guard = False
    enable_kan_select = True

    def __init__(self, params):
        self.p = params
        self.allowed = None

    def conv(self, x, name):
        w = self.p[name + '.weight']
        padded = np.pad(x, ((0, 0), (1, 1)))
        windows = np.lib.stride_tricks.sliding_window_view(padded, 3, axis=1)
        cols = windows.transpose(0, 2, 1).reshape(-1, 34)
        y = w.reshape(32, -1) @ cols
        b = self.p.get(name + '.bias')
        return y if b is None else y + b[:, None]

    def norm(self, x, name):
        p = self.p
        scale = p[name + '.weight'] / np.sqrt(p[name + '.running_var'] + np.float32(.001))
        return (x - p[name + '.running_mean'][:, None]) * scale[:, None] + p[name + '.bias'][:, None]

    def linear(self, x, name):
        return self.p[name + '.weight'] @ x + self.p[name + '.bias']

    def block(self, x, number):
        prefix = number + '.res_unit.'
        y = self.conv(mish(self.norm(x, prefix + '0')), prefix + '2')
        y = self.conv(mish(self.norm(y, prefix + '3')), prefix + '5')
        layer = number + '.ca.shared_mlp.'

        def attention(pool):
            return self.linear(mish(self.linear(pool, layer + '0')), layer + '2')

        z = attention(y.mean(axis=1)) + attention(y.max(axis=1))
        return x + y / (1 + np.exp(np.clip(-z, -80, 80)))[:, None]

    def predict(self, obs, mask):
        if obs.shape != (775, 34) or mask.shape != (44,) or not mask.any():
            raise ValueError('Missing observation')
        x = self.conv(obs, '0')
        x = self.block(self.block(x, '1'), '2')
        x = mish(self.conv(mish(self.norm(x, '3')), '5'))
        out = self.linear(mish(self.linear(x.ravel(), '8')), 'dqn.net')
        adv = out[1:]
        q = out[0] + adv - adv[mask].mean()
        if not np.isfinite(q).all():
            raise ValueError('Invalid model outputs')
        return np.where(mask, q, -np.inf)

    def react_batch(self, obs, masks, invisible_obs):
        # The client can forbid an otherwise valid standard move, e.g. a
        # North extraction on the compulsory discard immediately after pon.
        selected = []
        for i, mask in enumerate(masks):
            if i == 0 and self.allowed is not None:
                mask = mask & np.isin(np.arange(44), self.allowed)
            selected.append(mask)
        qs = [self.predict(o, m) for o, m in zip(obs, selected, strict=True)]
        return ([int(q.argmax()) for q in qs], [q.tolist() for q in qs],
                [m.tolist() for m in selected], [True] * len(qs))


def decide(runtime, request):
    cls, policy = runtime
    me, events = request['me'], request['events']
    if me not in (0, 1, 2) or not 3 <= len(events) <= 400:
        raise ValueError('Invalid event prefix')
    bot = cls(policy, me)
    for event in events[:-1]:
        bot.react(json.dumps(event), can_act=False)
    policy.allowed = request['allowed']
    response = bot.react(json.dumps(events[-1]))
    state = bot.state
    view = {'counts': state.tehai, 'red': state.akas_in_hand}
    action = json.loads(response) if response else {'type': 'none'}
    reach = action['type'] == 'reach'
    if reach:
        policy.allowed = request['declare']
        action = json.loads(bot.react(json.dumps({'type': 'reach', 'actor': me})))
    # No free-form strings, metadata or coordinates cross the bridge.
    return dict(view, reach=reach, move={k: action[k] for k in
                ('type', 'actor', 'pai', 'tsumogiri', 'consumed', 'target') if k in action})


def main():
    runtime = load(Path(__file__).resolve().parent)
    for line in sys.stdin.buffer:
        try:
            if len(line) > 64000:
                raise ValueError('Request size')
            result = decide(runtime, json.loads(line))
            print(json.dumps(result, allow_nan=False), flush=True)
        except (ValueError, RuntimeError, KeyError, TypeError):
            print('{"error":true}', flush=True)


if __name__ == '__main__':
    main()
