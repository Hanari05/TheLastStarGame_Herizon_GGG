// Development only: node tools/build-music.mjs <original-pack-directory> <ffmpeg-executable>
// Rebuild the four game-embedded loops from the licensed WAV files; do not
// distribute the original pack or generated tracks separately from the game.
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [pack, ffmpeg] = process.argv.slice(2);
if (!pack || !ffmpeg) {
  console.error('Usage: node tools/build-music.mjs <original-pack-directory> <ffmpeg-executable>');
  process.exit(1);
}
const sources = JSON.parse(readFileSync(resolve(root, 'assets/audio/sources.json'), 'utf8'));
mkdirSync(resolve(root, 'assets/audio/music'), {recursive:true});
for (const [role, track] of Object.entries(sources.music)) {
  const fade = track.crossfadeSeconds;
  const filter = `[0:a]aresample=32000,atrim=start=${track.trimStartSeconds}:end=${track.trimEndSeconds},asetpts=PTS-STARTPTS,asplit=2[a][b];`+
    `[a]atrim=start=${fade},asetpts=PTS-STARTPTS[body];[b]atrim=end=${fade},asetpts=PTS-STARTPTS[head];`+
    `[body][head]acrossfade=d=${fade}:c1=qsin:c2=qsin,volume=0.7[out]`;
  const result = spawnSync(ffmpeg, ['-hide_banner','-loglevel','error','-y','-i',resolve(pack,track.source),
    '-filter_complex',filter,'-map','[out]','-ar','32000','-ac','2','-codec:a','libmp3lame','-b:a','128k',resolve(root,`assets/audio/music/${role}.mp3`)], {stdio:'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
  console.log(`${role}: rebuilt ${track.loopSeconds}s loop`);
}
