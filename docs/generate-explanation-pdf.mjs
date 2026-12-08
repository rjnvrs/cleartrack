import fs from 'node:fs';

const source = fs.readFileSync(new URL('./cleartrack-system-explanation.md', import.meta.url), 'utf8');
const clean = source
  .replace(/^#{1,6}\s*/gm, '')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/[\u2192\u2013\u2014]/g, '->');

const wrap = (value, width = 94) => {
  if (!value.trim()) return [''];
  const words = value.trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (word.length > width) {
      if (current) lines.push(current);
      for (let i = 0; i < word.length; i += width) lines.push(word.slice(i, i + width));
      current = '';
    } else if (!current) current = word;
    else if ((current + ' ' + word).length <= width) current += ' ' + word;
    else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines;
};

const lines = clean.split(/\r?\n/).flatMap(line => wrap(line));
const perPage = 49;
const pages = [];
for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));

const esc = text => text.replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
const streamFor = pageLines => {
  const commands = ['BT', '/F1 10 Tf', '48 748 Td', '14 TL'];
  pageLines.forEach((line, index) => {
    if (index) commands.push('T*');
    commands.push(`(${esc(line)}) Tj`);
  });
  commands.push('ET');
  return commands.join('\n');
};

const objects = [];
const add = body => { objects.push(body); return objects.length; };
const catalog = add('');
const pagesObject = add('');
const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
const pageObjects = [];
for (const pageLines of pages) {
  const stream = streamFor(pageLines);
  const content = add(`<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`);
  pageObjects.push(add(`<< /Type /Page /Parent ${pagesObject} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
}
objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObject} 0 R >>`;
objects[pagesObject - 1] = `<< /Type /Pages /Kids [${pageObjects.map(id => `${id} 0 R`).join(' ')}] /Count ${pageObjects.length} >>`;

let pdf = '%PDF-1.4\n';
const offsets = [0];
objects.forEach((object, index) => {
  offsets[index + 1] = Buffer.byteLength(pdf, 'ascii');
  pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
});
const xref = Buffer.byteLength(pdf, 'ascii');
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
fs.writeFileSync(new URL('./cleartrack-system-explanation.pdf', import.meta.url), pdf, 'ascii');
console.log(`Created ${pages.length}-page PDF`);
