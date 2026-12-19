// Writes the files the model answered, byte for byte: no drawing here. Input: prism-code eval --json on stdin.
import { readFileSync, writeFileSync } from 'node:fs';
const names = { 'svg hologram black': 'Hologram_Wordmark_Black.svg', 'svg hologram white': 'Hologram_Wordmark_White.svg',
  'svg holohub black': 'HoloHub_Wordmark_Black.svg', 'svg holohub white': 'HoloHub_Wordmark_White.svg', 'svg banner': 'Hologram_Banner.svg', 'svg lockup black': 'Hologram_Lockup_Black.svg', 'svg lockup white': 'Hologram_Lockup_White.svg', 'svg x avatar': 'Hologram_X_Avatar.svg', 'svg x header': 'Hologram_X_Header.svg', 'svg x header earth': 'Hologram_X_Header_Earth.svg', 'svg linkedin cover': 'Hologram_LinkedIn_Cover.svg', 'svg logomark black': 'Hologram_Logomark_Black.svg', 'svg logomark white': 'Hologram_Logomark_White.svg', 'svg readme demo': 'Hologram_Readme_Demo.svg', 'css hologram warm': 'hologram-warm.css', 'html brand book': 'Hologram_Brand_Book.html' };
const report = JSON.parse(readFileSync(0, 'utf8'));
for (const a of report.summary.answers) {
  const name = names[a.request];
  if (!name) continue;
  writeFileSync(new URL(name, import.meta.url), a.response);
  console.log(name, Buffer.byteLength(a.response), 'bytes');
}
