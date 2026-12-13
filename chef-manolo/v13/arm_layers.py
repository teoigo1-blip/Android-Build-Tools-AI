# V13: apply to the existing frontal renderer before compositing.
# Local test: 58 sprites, 30 static and 60 animated frames.
def reorder_arms(order):
    order = list(order)
    for side in ('left','right'):
        chain = [n for n in order if n in (f'shoulder_{side}', f'arm_{side}', f'forearm_{side}', f'hand_{side}', f'hand_{side}_grip', f'hand_{side}_point')]
        order = [n for n in order if n not in chain]
        pos = order.index('torso') + 1
        order[pos:pos] = chain
    return order
