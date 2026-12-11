// The boot animation page: the picker (boot-themes.mjs) over the index this site publishes.
import { startThemePicker } from "./boot-themes.mjs";

const json = async (path) => { const answer = await fetch(new URL(path, import.meta.url)); if (!answer.ok) throw new Error(`${path} answered ${answer.status}`); return answer.json(); };
const root = document.getElementById("boot-picker");
try {
  const index = await json("./plymouth/themes.json");
  const picker = startThemePicker({ root, index, manifestOf: (id) => json(`./plymouth/themes/${encodeURIComponent(id)}.json`) });
  const first = new URLSearchParams(location.search).get("theme");
  if (first) picker.show(first);
} catch (error) {
  root.textContent = `The list of boot animations could not be read: ${error?.message ?? error}`;
}
