"""Case-side restoration. Only a worker may load or invoke frozen author functions."""
from contextlib import ExitStack
from copy import deepcopy
from types import SimpleNamespace

from case_events import Interrupted, Journal, canonical, mask, secrets
from case_steps import Context, valid_id


def register(ctx, key, *, probe, restore, target, original, changed, device_id, manual_check=None):
    ctx.require(ctx.tools.env.get('_managed'), 'Cleanup requires a managed Task')
    step = ctx.step(ctx.next)
    step.running()
    valid = lambda value: valid_id(value, ctx.journal.private)
    ctx.require(valid(key) and key not in ctx.cleanups and valid(device_id) and valid(target),
                'Expected unique Cleanup key, target and stable device identity')
    from execution_batch import resources
    addresses = {address for _, address, _ in resources(ctx.tools.env)}
    ctx.require(device_id.casefold().rstrip('.') not in addresses and '://' not in device_id,
                'An address is not a stable device identity')
    for name in (probe, restore):
        ctx.require(valid(name) and name != 'run' and callable(getattr(ctx.tools.module, name, None)),
                    'Expected a named Case function')
    ctx.require(manual_check is None or valid(manual_check), 'Supply manual verification criteria')
    item = dict(key=key, step=step.number, probe=probe, restore=restore, target=target,
                original=original, changed=changed, device_id=device_id, manual_check=manual_check)
    ctx.require(mask(item, ctx.journal.private) == item and '[redacted]' not in str(item)
                and canonical(original) != canonical(changed), 'Unsafe or indistinguishable restore values')
    event = ctx.event('cleanup_register', **item)
    ctx.cleanups[key] = dict(deepcopy(event['data']), state='Pending')


def check_and_restore(ctx, item, check_only=False):
    # Bind both paths to the original route and declarations, without opening a synthetic Step.
    step = ctx.step(item['step'])
    io = SimpleNamespace(number=step.number, declaration=step.declaration, state={},
                         running=lambda: None, restoring=True, cleanup_key=item['key'])
    tools = ctx.tools
    io.redfish, io.ipmi, io.shell = tools.for_step(io)
    io.parameters = deepcopy(ctx.parameters)

    def read():
        tools.verifying = True
        try:
            proof = getattr(tools.module, item['probe'])(io, item['target'])
            ctx.require(isinstance(proof, dict) and 'value' in proof and 'device_id' in proof,
                        'Missing restore evidence')
            ctx.require(mask(proof, ctx.journal.private) == proof, 'Sensitive restore evidence')
        finally:
            tools.verifying = False
        ctx.event('cleanup_probe', key=item['key'], proof=proof)
        if proof['device_id'] != item['device_id']:
            return 'foreign'
        for name in ('original', 'changed'):
            if canonical(proof['value']) == canonical(item[name]):
                return name
        return 'foreign'

    before = read()
    if before == 'original':
        return 'Completed', 'Original state verified'
    if before == 'foreign':
        return 'Blocked', 'Device identity or current value changed'
    if check_only:
        return 'Blocked', 'Restoration still required'
    getattr(tools.module, item['restore'])(io, item['target'], deepcopy(item['original']))
    if ctx.journal.failure:
        raise ctx.journal.failure
    after = read()
    if after == 'original':
        return 'Completed', 'Restoration verified'
    return ('Failed' if after == 'changed' else 'Blocked'), 'Restoration could not be verified'


def normal_restore(ctx, key):
    ctx.step(ctx.next).running()
    pending = [c for c in ctx.cleanups.values() if c['state'] == 'Pending']
    ctx.require(pending and pending[-1]['key'] == key, 'Restore the last pending Cleanup first')
    item = pending[-1]
    ctx.event('cleanup_state', key=key, state='Running')
    state, reason = check_and_restore(ctx, item)
    ctx.event('cleanup_state', key=key, state=state, reason=reason)
    item['state'] = state
    if state != 'Completed':
        ctx.journal.abort(Interrupted(reason))


def run(module, environment, persist, item, check_only):
    journal = Journal([], persist, secrets(environment))
    with ExitStack() as stack:
        ctx = Context(module, environment, journal, stack, None)
        state, reason = check_and_restore(ctx, item, check_only)
        if journal.failure:
            raise journal.failure
    return state, reason
