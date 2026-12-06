const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PARTIALS = path.join(ROOT, 'partials');

// خواندن یک فایل واحد
const layout = fs.readFileSync(path.join(PARTIALS, 'layout.html'), 'utf8');

// جدا کردن هدر و فوتر
const [headerPart, footerPart] = layout.split('<!-- ===== FOOTER ===== -->');
const headerInner = headerPart.replace('<!-- ===== HEADER ===== -->', '').trim();
const footerInner = footerPart.trim();

const SKIP = new Set(['header.html', 'footer.html', 'layout.html', 'card.html']);

function getHtmlFiles(dir) {
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.html') && !SKIP.has(f))
    .map(f => path.join(dir, f));
}

function inject(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  const fileName = path.basename(filePath);

  // فقط لینک داخل منوی اصلی را active کن (لوگوی برند دست نخورد)
  let header = headerInner.replace(
    /(<nav class="main-nav"[\s\S]*?<\/nav>)/i,
    (navBlock) =>
      navBlock.replace(
        new RegExp(`(<a href="${fileName}")`, 'i'),
        '$1 class="active"'
      )
  );

  const headerBlock = `<header class="site-header sticky-header">\n${header}\n</header>`;
  const footerBlock = `<footer class="site-footer">\n${footerInner}\n</footer>`;

  // جایگزینی هدر
  if (/<header[\s\S]*?class=["'][^"']*site-header[\s\S]*?<\/header>/i.test(html)) {
    html = html.replace(
      /<header[\s\S]*?class=["'][^"']*site-header[\s\S]*?<\/header>/i,
      headerBlock
    );
  } else {
    html = html.replace(/<body[^>]*>/i, (m) => `${m}\n\n  ${headerBlock}\n`);
  }

  // جایگزینی فوتر
  if (/<footer[\s\S]*?class=["'][^"']*site-footer[\s\S]*?<\/footer>/i.test(html)) {
    html = html.replace(
      /<footer[\s\S]*?class=["'][^"']*site-footer[\s\S]*?<\/footer>/i,
      footerBlock
    );
  } else {
    html = html.replace(/<\/body>/i, `  ${footerBlock}\n</body>`);
  }

  fs.writeFileSync(filePath, html, 'utf8');
  console.log('✓', fileName);
}

console.log('Building headers & footers from single layout file...\n');
getHtmlFiles(ROOT).forEach(inject);
console.log('\nDone.');
