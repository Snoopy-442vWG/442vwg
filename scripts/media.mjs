// Builds the Media and Nose Art galleries from the pictures in site/media and site/noseart.
// Upload a picture there and it appears on the site; delete it and it disappears.
// File name pattern (both parts optional):  2026-12-20 Close air support over Germany - Snoopy.jpg
import { readdir, mkdir, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

async function build(folder, label) {
  const dir = `site/${folder}`, out = `${dir}/web`;
  await mkdir(dir, { recursive: true });
  const files = (await readdir(dir, { withFileTypes: true }))
    .filter(f => f.isFile() && /\.(jpe?g|png|webp)$/i.test(f.name)).map(f => f.name);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const photos = [];
  for (const name of files) {
    const base = name.replace(/(\.(jpe?g|png|webp))+$/i, '').replace(/_/g, ' ').trim();
    const m = base.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
    const date = m && !isNaN(Date.parse(m[1])) ? m[1] : '';
    let caption = (m ? m[2] : base).trim(), credit = '';
    const cut = caption.lastIndexOf(' - ');
    if (cut > -1) { credit = caption.slice(cut + 3).trim(); caption = caption.slice(0, cut).trim(); }
    const id = createHash('sha1').update(name).digest('hex').slice(0, 10);
    try {
      // WebP keeps any transparency, so cut-out nose art stays cut out.
      const img = sharp(`${dir}/${name}`).rotate();
      const full = await img.clone().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(`${out}/${id}-f.webp`);
      await img.clone().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(`${out}/${id}-t.webp`);
      photos.push({ thumb: `${folder}/web/${id}-t.webp`, full: `${folder}/web/${id}-f.webp`, w: full.width, h: full.height, caption, credit, date });
    } catch (e) {
      console.log(`Skipped ${folder}/${name}: it could not be read as an image.`);
    }
  }
  photos.sort((a, b) => b.date.localeCompare(a.date) || a.caption.localeCompare(b.caption));
  await writeFile(`site/data/${folder}.json`, JSON.stringify({ photos }, null, 1) + '\n');
  console.log(`${photos.length} pictures in the ${label} gallery.`);
}

await build('media', 'Media');
await build('noseart', 'Nose Art');
