const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const projectRoot = path.resolve(__dirname, '..');
const sourcePath = path.join(projectRoot, 'assets', 'hisabi-icon.png');
const resRoot = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res');

const densities = [
  ['mipmap-mdpi', 48],
  ['mipmap-hdpi', 72],
  ['mipmap-xhdpi', 96],
  ['mipmap-xxhdpi', 144],
  ['mipmap-xxxhdpi', 192],
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function sampleBilinear(source, x, y, channel) {
  const x0 = clamp(Math.floor(x), 0, source.width - 1);
  const y0 = clamp(Math.floor(y), 0, source.height - 1);
  const x1 = clamp(x0 + 1, 0, source.width - 1);
  const y1 = clamp(y0 + 1, 0, source.height - 1);
  const dx = x - x0;
  const dy = y - y0;

  const offset = (px, py) => (source.width * py + px) * 4 + channel;
  const top = source.data[offset(x0, y0)] * (1 - dx) + source.data[offset(x1, y0)] * dx;
  const bottom = source.data[offset(x0, y1)] * (1 - dx) + source.data[offset(x1, y1)] * dx;
  return Math.round(top * (1 - dy) + bottom * dy);
}

function resizePng(source, size) {
  const output = new PNG({ width: size, height: size });

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sourceX = (x + 0.5) * (source.width / size) - 0.5;
      const sourceY = (y + 0.5) * (source.height / size) - 0.5;
      const outputOffset = (size * y + x) * 4;

      for (let channel = 0; channel < 4; channel += 1) {
        output.data[outputOffset + channel] = sampleBilinear(source, sourceX, sourceY, channel);
      }
    }
  }

  return PNG.sync.write(output);
}

function removeDefaultWebpIcons(folderPath) {
  for (const fileName of fs.readdirSync(folderPath)) {
    if (/^ic_launcher.*\.webp$/i.test(fileName)) {
      fs.rmSync(path.join(folderPath, fileName), { force: true });
    }
  }
}

function main() {
  const source = PNG.sync.read(fs.readFileSync(sourcePath));

  for (const [folder, size] of densities) {
    const folderPath = path.join(resRoot, folder);
    removeDefaultWebpIcons(folderPath);

    const resized = resizePng(source, size);
    fs.writeFileSync(path.join(folderPath, 'ic_launcher.png'), resized);
    fs.writeFileSync(path.join(folderPath, 'ic_launcher_round.png'), resized);
    console.log(`Generated ${folder}/ic_launcher*.png (${size}x${size})`);
  }
}

main();
