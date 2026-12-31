const appearanceOptions = [['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['system', 'monitor', 'System']] as const
function appearanceChoices(name: string, full = false): string {
  const picked = document.documentElement.dataset.appearance
  return '<div class="modeGroup' + (full ? ' fullModes' : '') + '" role="radiogroup" aria-label="Appearance">' +
    appearanceOptions.map(([v, k, label]) =>
      '<label class="mode" title="' + label + (v === 'system' ? ' · Follow device appearance' : ' mode') + '">' +
      '<input type="radio" data-theme-choice name="' + name + '" aria-label="' + label + '" value="' + v + '" ' +
      (picked === v ? 'checked' : '') + '><span>' + icon(k, 18) + (full ? label : '') + '</span></label>'
    ).join('') + '</div>'
}
function appearanceButton(): string {
  return appearanceChoices('header-mode') +
    '<button type="button" data-act="appearance" class="smallMode" aria-label="Change appearance">' +
    appearanceOptions.map(([value, name]) => '<span data-icon="' + value + '">' + icon(name, 20) + '</span>').join('') +
    '</button>'
}
function appearanceDialog(): void {
  const {theme, appearance} = document.documentElement.dataset
  const preview = dialog.open && dialog.querySelector('.accountSummary')
    ? '<div class="themePreview" aria-hidden="true"><span>' + icon('sun', 42) + icon('moon', 42) + '</span></div>' : ''
  modal('Appearance', preview + appearanceChoices('dialog-mode', true) +
    '<p aria-live="polite" data-theme-hint>' +
    (appearance === 'system'
      ? 'Following this device’s ' + theme + ' appearance.'
      : 'Using ' + theme + ' mode on this device.') +
    '</p><div class="tools end">' + btn('close', 'Done', null, 'primary') + '</div>')
  pageView.bindModes(dialog,true)
}
const appearanceSlot = $('#appearance')
if (appearanceSlot) {
  appearanceSlot.innerHTML = appearanceButton()
  pageView.bindModes(appearanceSlot)
}
