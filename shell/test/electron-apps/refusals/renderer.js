const results = document.getElementById('results')
const show = ({ name, refusal }) => {
  const li = document.createElement('li')
  li.dataset.feature = name
  li.textContent = `${name}: ${refusal ?? 'not refused'}`
  results.append(li)
}
;(async () => {
  show(window.features.sendSync())
  for (const name of ['tray', 'globalShortcut', 'menu', 'protocol', 'autoUpdater', 'nativeAddon', 'singleInstance']) show(await window.features.try(name))
  document.body.dataset.done = 'yes'
})()
