/* Makes the folder for the live demo: the page, the photos, the fonts, the
   screenshot, and the tags that give a shared link its picture.

     node tools/site.mjs

   Then drag site/ onto the Deploys page of the site on Netlify. */

import fs from 'node:fs';

const URL = 'https://rainbow-duckanoo-ef8fb7.netlify.app';
const TITLE = 'Glass Type', TEXT = 'Write something in real looking glass, turn it, and save it as a cover photo or copy the code.';

const html = fs.readFileSync('index.html', 'utf8'), mark = '<title>Glass Type</title>\n<link';
if (html.split(mark).length !== 2) { console.error('the title is not where I expect it in index.html'); process.exit(1); }
const tags = `<title>Glass Type</title>
<meta property="og:type" content="website">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${TEXT}">
<meta property="og:url" content="${URL}/">
<meta property="og:image" content="${URL}/preview.png">
<meta name="twitter:card" content="summary_large_image">
<link`;

for (const d of ['photos', 'fonts']) fs.cpSync(d, 'site/' + d, { recursive: true, filter: (f) => !f.endsWith('.DS_Store') });
fs.writeFileSync('site/index.html', html.replace(mark, () => tags));
for (const f of ['preview.png', 'LICENSE']) fs.copyFileSync(f, 'site/' + f);
// A photo or a font never changes under the same name, so nobody has to
// download one twice.
fs.writeFileSync('site/_headers', '/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/photos/*\n  Cache-Control: public, max-age=31536000, immutable\n');
const need = [...html.matchAll(/'((?:photos|fonts)\/[\w.-]+\.\w+)'/g)].map((m) => m[1]), gone = need.filter((f) => !fs.existsSync('site/' + f));
if (gone.length) { console.error('missing: ' + gone.join(', ')); process.exit(1); }
console.log('site/ is ready, drag it onto Netlify');
