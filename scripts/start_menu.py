"""Select the event and a real loaner before accessing the game runtime."""
# Preserve the old numeric slots used by the renderer studies for retained modes.
modes = {1:'sport',3:'free',4:'karak'}
active = ('karak','roam','free','sport')
def choose(page, mode, vehicle='wagon', series=False):
    event=modes.get(mode,mode) if isinstance(mode,int) else mode
    if event not in active:
        raise ValueError(f'Choose an active mode from {active}, got {event}')
    def press(selector):
        button=page.locator(selector)
        if page.evaluate("matchMedia('(pointer:coarse)').matches"):button.tap(timeout=12000)
        else:button.click(timeout=12000)
    if series:
        press('.series-open')
        press(f'.series-event[data-event="{event}"]')
    else:
        press(f'.race-choice[data-race="{event}"]')
    press(f'.ride-choice[data-vehicle="{vehicle}"]')
    page.locator('.start-drive').wait_for(timeout=25000)
    assert page.evaluate('ShamalStart.race')==event
    assert page.evaluate('ShamalStart.body')==vehicle
