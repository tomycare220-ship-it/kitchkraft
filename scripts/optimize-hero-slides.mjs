/**
 * KitchKraft hero slideshow optimizer.
 *
 * The homepage hero slideshow ships 5 large PNG/JPG masters (some > 2.5 MB each).
 * This script produces compact, responsive WebP variants NEXT TO the originals
 * (originals are never modified) for the 5 slideshow images:
 *
 *   <name>-960.webp   (phones / small laptops)
 *   <name>-1600.webp  (desktop hero)
 *
 * It only touches the 5 hero slides — nothing else is re-encoded.
 *
 * Usage: node scripts/optimize-hero-slides.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, 'public');

const HERO_SOURCES = [
  '/images/rekk/indian-train-dining-experience.png',
  '/images/rekk/stainless-display-dessert-showcase.png',
  '/images/rekk/three-burner-commercial-range-500x500.jpg',
  '/images/industrial-machinery/dairy-plant-setup.jpg',
  '/images/industrial-machinery/food-kart.jpg',
];

let created = 0;
let skipped = 0;
let saved = 0;

for (const rel of HERO_SOURCES) {
  const abs = path.join(PUBLIC, rel.replace(/^\/+/, ''));
  if (!fs.existsSync(abs)) {
    console.warn(`  ! missing ${rel}`);
    skipped++;
    continue;
  }
  const dir = path.dirname(abs);
  const ext = path.extname(abs);
  const base = path.basename(abs, ext);
  const stat = fs.statSync(abs);

  let meta;
  try {
    meta = await sharp(abs).metadata();
  } catch (err) {
    console.warn(`  ! unreadable ${rel}: ${err.message}`);
    skipped++;
    continue;
  }
  if (!meta.width || !meta.height) {
    skipped++;
    continue;
  }

  for (const [suffix, width, quality] of [
    ['-960', 960, 74],
    ['-1600', 1600, 78],
  ]) {
    const outPath = path.join(dir, `${base}${suffix}.webp`);
    if (fs.existsSync(outPath) && fs.statSync(outPath).mtimeMs >= stat.mtimeMs) continue;
    if (meta.width < width * 0.75) continue; // don't upscale
    try {
      const info = await sharp(abs)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toFile(outPath);
      created++;
      saved += Math.max(0, stat.size - info.size);
      console.log(
        `  + ${path.relative(ROOT, outPath)}  (${(info.size / 1024).toFixed(0)} KB, from ${(stat.size / 1024).toFixed(0)} KB)`
      );
    } catch (err) {
      console.warn(`  ! failed ${rel} @${width}: ${err.message}`);
    }
  }
}

console.log(`\nDone. created=${created} skipped=${skipped} saved≈${(saved / 1024 / 1024).toFixed(1)} MB`);
