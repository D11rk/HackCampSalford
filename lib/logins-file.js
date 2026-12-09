// The one place logins are written down: logins.txt in the project folder (or next to the
// database when DB_FILE is set). It is git-ignored, so passwords never go to GitHub.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LOGINS_FILE =
  process.env.LOGINS_FILE ||
  (process.env.DB_FILE ? path.join(path.dirname(process.env.DB_FILE), 'logins.txt') : path.join(__dirname, '..', 'logins.txt'));

// Easy to read out loud: no 0/O, 1/l/I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomPassword = (length = 10) => Array.from(crypto.randomBytes(length), (b) => ALPHABET[b % ALPHABET.length]).join('');

// rows: [{ email, password, group?, username?, temporary? }]
// mode 'write' starts a new file, 'append' adds to the end.
function writeLogins(title, rows, mode = 'append') {
  const lines = [`${title} (${new Date().toLocaleString('en-GB')})`];
  let group = null;
  for (const r of rows) {
    if (r.group && r.group !== group) {
      group = r.group;
      lines.push('', `  ${group}`);
    }
    const who = r.username ? `${r.username.padEnd(8)}  ` : '';
    lines.push(`    ${who}${r.email.padEnd(26)}  password: ${r.password}${r.temporary ? '  (temporary)' : ''}`);
  }
  lines.push('', '');
  const header =
    mode === 'write'
      ? 'Dip Radius logins - KEEP PRIVATE. This file is git-ignored and never uploaded.\n' +
        'Players marked (temporary) choose their own password the first time they log in.\n\n'
      : '';
  if (mode === 'write') fs.writeFileSync(LOGINS_FILE, header + lines.join('\n'));
  else fs.appendFileSync(LOGINS_FILE, (fs.existsSync(LOGINS_FILE) ? '' : header) + lines.join('\n'));
  return LOGINS_FILE;
}

module.exports = { LOGINS_FILE, randomPassword, writeLogins };
