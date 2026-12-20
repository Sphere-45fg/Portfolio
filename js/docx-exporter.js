/**
 * ============================================================================
 * PURE-JS GENUINE OPENXML (.DOCX) EXPORTER
 * ============================================================================
 * Generates a standards-compliant Microsoft Word OpenXML (.docx) ZIP package
 * directly from sanitized resume HTML — eliminating Microsoft Word's legacy
 * "file format and extension don't match" security warning triggered by
 * HTML-masquerading-as-.doc downloads.
 */

(function () {
  "use strict";

  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  /**
   * Builds an uncompressed (STORE method 0) standards-compliant PKZIP archive.
   */
  function buildZipBytes(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.content === "string" ? encoder.encode(entry.content) : entry.content;
      const crc = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // Local file header signature
      lv.setUint16(4, 20, true); // Version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // Compression: STORE
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // Central directory signature
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    [...localParts, ...centralParts, eocd].forEach((part) => {
      out.set(part, pos);
      pos += part.length;
    });
    return out;
  }

  function buildRunXml(text, fmt) {
    if (!text) return "";
    const props = [];
    if (fmt.bold) props.push("<w:b/>");
    if (fmt.italic) props.push("<w:i/>");
    if (fmt.underline) props.push('<w:u w:val="single"/>');
    if (fmt.strike) props.push("<w:strike/>");
    if (fmt.sup) props.push('<w:vertAlign w:val="superscript"/>');
    if (fmt.sub) props.push('<w:vertAlign w:val="subscript"/>');
    if (fmt.sizeHalfPt) props.push(`<w:sz w:val="${fmt.sizeHalfPt}"/><w:szCs w:val="${fmt.sizeHalfPt}"/>`);
    if (fmt.color) props.push(`<w:color w:val="${fmt.color}"/>`);
    const rPr = props.length ? `<w:rPr>${props.join("")}</w:rPr>` : "";
    return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
  }

  function collectInlineRuns(node, baseFmt) {
    const runs = [];
    const fmt = { ...baseFmt };

    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) {
        const txt = child.nodeValue || "";
        if (txt) runs.push(buildRunXml(txt, fmt));
        return;
      }
      if (child.nodeType !== 1) return;
      const tag = child.tagName.toUpperCase();
      if (tag === "BR") {
        runs.push("<w:r><w:br/></w:r>");
        return;
      }
      const nextFmt = { ...fmt };
      if (tag === "STRONG" || tag === "B") nextFmt.bold = true;
      if (tag === "EM" || tag === "I") nextFmt.italic = true;
      if (tag === "U") nextFmt.underline = true;
      if (tag === "S") nextFmt.strike = true;
      if (tag === "SUP") nextFmt.sup = true;
      if (tag === "SUB") nextFmt.sub = true;
      if (tag === "A") {
        nextFmt.color = "0F766E";
        nextFmt.underline = true;
      }
      runs.push(...collectInlineRuns(child, nextFmt));
    });
    return runs;
  }

  function htmlToDocxParagraphs(cleanHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<body>${cleanHtml}</body>`, "text/html");
    const blocks = [];

    function processChildren(parent) {
      Array.from(parent.childNodes).forEach((node) => {
        if (node.nodeType === 3) {
          const t = (node.nodeValue || "").trim();
          if (t) {
            blocks.push(`<w:p>${buildRunXml(t, { sizeHalfPt: 22 })}</w:p>`);
          }
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toUpperCase();

        if (tag === "H1") {
          const runs = collectInlineRuns(node, { bold: true, sizeHalfPt: 44, color: "0F172A" }).join("");
          blocks.push(`<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${runs}</w:p>`);
        } else if (tag === "H2") {
          const runs = collectInlineRuns(node, { bold: true, sizeHalfPt: 26, color: "0F172A" }).join("");
          blocks.push(
            `<w:p><w:pPr><w:spacing w:before="240" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr></w:pPr>${runs}</w:p>`
          );
        } else if (tag === "H3") {
          const runs = collectInlineRuns(node, { bold: true, sizeHalfPt: 22, color: "0F172A" }).join("");
          blocks.push(`<w:p><w:pPr><w:spacing w:before="160" w:after="60"/></w:pPr>${runs}</w:p>`);
        } else if (tag === "HR") {
          blocks.push(
            `<w:p><w:pPr><w:spacing w:before="80" w:after="120"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>`
          );
        } else if (tag === "UL" || tag === "OL") {
          Array.from(node.children).forEach((li, idx) => {
            if (li.tagName.toUpperCase() !== "LI") return;
            const marker = tag === "OL" ? `${idx + 1}. ` : "• ";
            const prefixRun = buildRunXml(marker, { bold: false, sizeHalfPt: 22 });
            const runs = collectInlineRuns(li, { sizeHalfPt: 22 }).join("");
            blocks.push(
              `<w:p><w:pPr><w:ind w:left="360" w:hanging="180"/><w:spacing w:after="60"/></w:pPr>${prefixRun}${runs}</w:p>`
            );
          });
        } else if (tag === "TABLE") {
          const rowsXml = Array.from(node.querySelectorAll("tr"))
            .map((tr) => {
              const cellsXml = Array.from(tr.children)
                .map((cell) => {
                  const runs = collectInlineRuns(cell, {
                    bold: cell.tagName.toUpperCase() === "TH",
                    sizeHalfPt: 21
                  }).join("");
                  return `<w:tc><w:tcPr><w:tcBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/></w:tcBorders></w:tcPr><w:p>${runs}</w:p></w:tc>`;
                })
                .join("");
              return `<w:tr>${cellsXml}</w:tr>`;
            })
            .join("");
          blocks.push(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>${rowsXml}</w:tbl>`);
        } else if (tag === "DIV") {
          processChildren(node);
        } else {
          const runs = collectInlineRuns(node, { sizeHalfPt: 22 }).join("");
          if (runs) {
            blocks.push(`<w:p><w:pPr><w:spacing w:after="100"/></w:pPr>${runs}</w:p>`);
          }
        }
      });
    }

    processChildren(doc.body);
    return blocks.join("");
  }

  function marginTwips(preset) {
    if (preset === "narrow") return 720; // 0.5 in
    if (preset === "wide") return 1584; // 1.1 in
    return 1152; // 0.8 in
  }

  function buildDocxBytes(cleanHtml, settings = {}) {
    const bodyXml = htmlToDocxParagraphs(cleanHtml);
    const m = marginTwips(settings.marginPreset);

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:color w:val="111111"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:line="276" w:lineRule="auto" w:after="100"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    return buildZipBytes([
      { name: "[Content_Types].xml", content: contentTypes },
      { name: "_rels/.rels", content: rootRels },
      { name: "word/_rels/document.xml.rels", content: docRels },
      { name: "word/styles.xml", content: stylesXml },
      { name: "word/document.xml", content: documentXml }
    ]);
  }

  function downloadDocx(cleanHtml, filename, settings) {
    const bytes = buildDocxBytes(cleanHtml, settings);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".docx") ? filename : `${filename}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.DocxExporter = {
    buildDocxBytes,
    downloadDocx
  };
})();
