"""Canonical front layer order and parent hierarchy, shared by all renderers."""
def configure(rig):
    layers=rig['layers']
    order=list(layers)
    parents={'torso':'hip','head':'torso'}
    for side in ('left','right'):
        chain=[n for n in order if n in [f'{part}_{side}' for part in ('shoulder','arm','forearm','hand')] or n.startswith(f'hand_{side}_')]
        order=[n for n in order if n not in chain]
        pos=order.index('torso')+1
        order[pos:pos]=chain
        for child,parent in [('thigh','hip'),('leg','thigh'),('foot','leg'),('shoulder','torso'),('arm','shoulder'),('forearm','arm'),('hand','forearm')]:
            parents[f'{child}_{side}']=parent if parent in ('hip','torso') else f'{parent}_{side}'
    for n in layers:
        if n not in parents and n!='hip': parents[n]=n.rsplit('_',1)[0] if n.startswith('hand_') else 'head'
    assert len(order)==len(set(order))==len(layers)
    rig.update(order=order,parents=parents)
    return rig
