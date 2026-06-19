export function generateSpatialText(words, rawText) {
  if (!words || words.length === 0) return rawText;
  
  // Find min and max X
  let minX = Infinity, maxX = -Infinity;
  words.forEach(w => {
    if (w.bbox.x0 < minX) minX = w.bbox.x0;
    if (w.bbox.x1 > maxX) maxX = w.bbox.x1;
  });
  
  const width = Math.max(maxX - minX, 1);
  const charsPerLine = 100; // max characters horizontally
  const scale = charsPerLine / width;

  // Group by Y
  const lines = [];
  words.sort((a, b) => a.bbox.y0 - b.bbox.y0);
  
  let currentLine = [];
  let currentY = words[0].bbox.y0;
  
  words.forEach(w => {
    if (Math.abs(w.bbox.y0 - currentY) > 10) {
      lines.push(currentLine);
      currentLine = [w];
      currentY = w.bbox.y0;
    } else {
      currentLine.push(w);
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  return lines.map(line => {
    line.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    let str = '';
    line.forEach(w => {
      const targetPos = Math.floor((w.bbox.x0 - minX) * scale);
      const padding = Math.max(1, targetPos - str.length);
      str += ' '.repeat(padding) + w.text;
    });
    return str.trimEnd();
  }).join('\n');
}
