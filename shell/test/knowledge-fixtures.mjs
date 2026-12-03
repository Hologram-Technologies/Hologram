// Fixture documents for the knowledge base's tests, made here byte by byte: a zip writer (deflate by the platform's
// own CompressionStream), the Office and OpenDocument and EPUB parts a reader needs, and a two-page PDF.
const enc = new TextEncoder();

async function deflate(bytes) {
  const out = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
  return new Uint8Array(out);
}
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A zip archive of { name: string | Uint8Array }, deflated (the first entry stored, as EPUB's mimetype must be). */
export async function zip(files, { storeFirst = false } = {}) {
  const parts = [], central = [];
  let offset = 0, first = true;
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === "string" ? enc.encode(content) : content;
    const stored = storeFirst && first; first = false;
    const body = stored ? data : await deflate(data);
    const n = enc.encode(name), crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(8, stored ? 0 : 8, true);
    local.setUint32(14, crc, true); local.setUint32(18, body.length, true); local.setUint32(22, data.length, true); local.setUint16(26, n.length, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(10, stored ? 0 : 8, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, body.length, true); cd.setUint32(24, data.length, true); cd.setUint16(28, n.length, true); cd.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), n, body);
    central.push(new Uint8Array(cd.buffer), n);
    offset += 30 + n.length + body.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length / 2, true); end.setUint16(10, central.length / 2, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0; for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

export const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 15, 4, 0, 9, 251, 3, 253, 227, 85, 242, 156, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const p = (text, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

export const docx = () => zip({
  "[Content_Types].xml": '<?xml version="1.0"?><Types/>',
  "word/document.xml": `<?xml version="1.0"?><w:document ${W}><w:body>${p("Orion", "Heading1")}${p("The Orion service keeps its sessions in Redwood &amp; nowhere else.")}<w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p>${p("Figure 1: the session path", "Caption")}<w:tbl><w:tr><w:tc>${p("Store")}</w:tc><w:tc>${p("Copies")}</w:tc></w:tr><w:tr><w:tc>${p("Redwood")}</w:tc><w:tc>${p("Glacier")}</w:tc></w:tr></w:tbl><w:p><m:oMath><m:r><m:t>E=mc²</m:t></m:r></m:oMath></w:p><w:p><w:r><w:t>hidden &lt;b&gt;markup&lt;/b&gt; stays text</w:t></w:r></w:p></w:body></w:document>`,
  "word/_rels/document.xml.rels": '<?xml version="1.0"?><Relationships><Relationship Id="rId7" Type="image" Target="media/image1.png"/></Relationships>',
  "word/media/image1.png": PNG,
});

export const pptx = () => zip({
  "ppt/slides/slide1.xml": '<p:sld><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Backups</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody><a:p><a:r><a:t>Redwood is copied nightly.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
  "ppt/slides/slide2.xml": '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Copies go to the Glacier vault in Oslo.</a:t></a:r></a:p></p:txBody></p:sp><p:pic><p:blipFill><a:blip r:embed="rId2"/></p:blipFill></p:pic></p:spTree></p:cSld></p:sld>',
  "ppt/slides/_rels/slide2.xml.rels": '<Relationships><Relationship Id="rId2" Target="../media/image1.png"/></Relationships>',
  "ppt/media/image1.png": PNG,
});

export const xlsx = () => zip({
  "xl/workbook.xml": '<workbook><sheets><sheet name="Stores" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml": "<sst><si><t>Store</t></si><si><t>Region</t></si><si><t>Redwood</t></si><si><t>Oslo</t></si></sst>",
  "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="str"><v>Days</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>90</v></c></row></sheetData></worksheet>',
});

export const odt = () => zip({
  mimetype: "application/vnd.oasis.opendocument.text",
  "content.xml": '<office:document-content><office:body><office:text><text:h text:outline-level="1">Redwood</text:h><text:p>Redwood keeps<text:s/>sessions.</text:p><table:table><table:table-row><table:table-cell><text:p>a</text:p></table:table-cell><table:table-cell><text:p>b</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>',
}, { storeFirst: true });

export const epub = () => zip({
  mimetype: "application/epub+zip",
  "META-INF/container.xml": '<container><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  "OEBPS/book.opf": '<package><manifest><item id="c1" href="ch1.xhtml"/><item id="c2" href="text/ch2.xhtml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>',
  "OEBPS/ch1.xhtml": "<html><body><h1>Chapter One</h1><p>Orion begins.</p><script>alert(1)</script></body></html>",
  "OEBPS/text/ch2.xhtml": '<html><body><h1>Chapter Two</h1><figure><img src="../img/a.png" alt="a map"/><figcaption>The map of Oslo</figcaption></figure></body></html>',
  "OEBPS/img/a.png": PNG,
}, { storeFirst: true });

/** A two-page PDF: a 24-point heading and 12-point paragraphs, Helvetica, uncompressed streams. */
export function pdf() {
  const page = (lines) => lines.map(([size, y, t]) => `BT /F1 ${size} Tf 72 ${y} Td (${t}) Tj ET`).join("\n");
  const s1 = page([[24, 720, "Orion Service"], [12, 690, "The Orion service keeps its sessions in Redwood."], [12, 676, "Sessions expire after thirty minutes."], [12, 620, "A second paragraph about Orion and its owners."]]);
  const s2 = page([[12, 720, "Every night Redwood is copied to the Glacier vault in Oslo."], [12, 380, "Figure 1: the Glacier vault"]]) + "\nq 100 0 0 100 72 400 cm /Im1 Do Q";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> /XObject << /Im1 8 0 R >> >> >>",
    `<< /Length ${s1.length} >>\nstream\n${s1}\nendstream`,
    `<< /Length ${s2.length} >>\nstream\n${s2}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    // A 64 by 64 picture (raw RGB, a diagonal gradient): what the PDF reader must keep as a figure.
    `<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${64 * 64 * 3} >>\nstream\n${Array.from({ length: 64 * 64 }, (_, i) => String.fromCharCode((i % 64) * 4, Math.floor(i / 64) * 4, 128)).join("")}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0)); // byte for byte: the image's samples are not UTF-8
}
