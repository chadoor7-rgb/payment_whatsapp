const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PARTIALS = path.join(ROOT, 'partials');

const headerInner = fs.readFileSync(path.join(PARTIALS, 'header.html'), 'utf8');
const footerInner = fs.readFileSync(path.join(PARTIALS, 'footer.html'), 'utf8');

// صفحاتی که نباید دست بخورند
const SKIP = new Set([
  'header.html',
  'footer.html',
  'card.html' // اگر کارت جدا است
]);

function getHtmlFiles(dir) {
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.html') && !SKIP.has(f))
    .map(f => path.join(dir, f));
}

function inject(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  const fileName = path.basename(filePath);

  // کلاس active برای لینک صفحه جاری
  let header = headerInner.replace(
    new RegExp(`href="${fileName}"`, 'i'),
    `href="${fileName}" class="active"`
  );

  const headerBlock = `<header class="site-header sticky-header">\n${header}\n</header>`;
  const footerBlock = `<footer class="site-footer">\n${footerInner}\n</footer>`;

  // جایگزینی هدر (اگر وجود داشته باشد)
  if (/<header[\s\S]*?class=["'][^"']*site-header[\s\S]*?<\/header>/i.test(html)) {
    html = html.replace(
      /<header[\s\S]*?class=["'][^"']*site-header[\s\S]*?<\/header>/i,
      headerBlock
    );
  } else {
    // اگر هدر نبود، بعد از <body> اضافه کن
    html = html.replace(/<body[^>]*>/i, (m) => `${m}\n\n  ${headerBlock}\n`);
  }

  // جایگزینی فوتر
  if (/<footer[\s\S]*?class=["'][^"']*site-footer[\s\S]*?<\/footer>/i.test(html)) {
    html = html.replace(
      /<footer[\s\S]*?class=["'][^"']*site-footer[\s\S]*?<\/footer>/i,
      footerBlock
    );
  } else {
    // قبل از </body> اضافه کن
    html = html.replace(/<\/body>/i, `  ${footerBlock}\n</body>`);
  }

  fs.writeFileSync(filePath, html, 'utf8');
  console.log('✓', fileName);
}

console.log('Building headers & footers...\n');
getHtmlFiles(ROOT).forEach(inject);
console.log('\nDone.');
