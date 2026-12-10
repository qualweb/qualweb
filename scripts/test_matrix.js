/**
 * Prints the CI test matrix: one job per workspace with a `test` script, and
 * several for the ACT rules, which are by far the slowest.
 *
 * Usage: node scripts/test_matrix.js [workspace names...]   (none means all)
 */
const { existsSync, readdirSync, readFileSync } = require('fs');
const { join } = require('path');

const SHARDS = { '@qualweb/act-rules': 4 };

const root = join(__dirname, '..', 'packages');
const selected = process.argv.slice(2);

const include = readdirSync(root)
  .map((dir) => join(root, dir, 'package.json'))
  .filter((file) => existsSync(file))
  .map((file) => JSON.parse(readFileSync(file, 'utf-8')))
  .filter(({ name, scripts }) => scripts?.test && (selected.length === 0 || selected.includes(name)))
  .flatMap(({ name }) => {
    const shards = SHARDS[name];
    if (!shards) return [{ workspace: name, shard: '' }];
    return Array.from({ length: shards }, (_, index) => ({ workspace: name, shard: `${index + 1}/${shards}` }));
  });

console.log(JSON.stringify({ include }));
