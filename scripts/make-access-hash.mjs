// Turns your access password into the hash the server checks. Nothing is written to disk.
//   node scripts/make-access-hash.mjs
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

let hide = false;
const output = new Writable({
  write(chunk, _enc, done) {
    if (!hide) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });

rl.question('New access password (typing is hidden): ', (typed) => {
  rl.close();
  const password = typed.trim().toLowerCase();
  if (password.length < 12) {
    console.log('\nUse at least 12 characters.');
    process.exit(1);
  }
  const salt = randomBytes(16);
  console.log(`\n\nACCESS_PASSWORD_HASH=${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`);
});
hide = true;
