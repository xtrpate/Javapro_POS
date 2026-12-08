const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const { pool, withTransaction } = require('../src/config/db');
const { hashPassword, validatePassword } = require('../src/utils/password');

async function ask(rl, label) {
  return (await rl.question(`${label}: `)).trim();
}
async function secret(label) {
  stdout.write(`${label}: `);
  stdin.setRawMode?.(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const onData = (chunk) => {
      const c = chunk.toString();
      if (c === '\r' || c === '\n') {
        stdin.setRawMode?.(false);
        stdin.off('data', onData);
        stdout.write('\n');
        resolve(value);
      } else if (c === '\u0003') {
        stdin.setRawMode?.(false);
        stdin.off('data', onData);
        reject(new Error('Cancelled'));
      } else if (c === '\u007f') value = value.slice(0, -1);
      else value += c;
    };
    stdin.on('data', onData);
  });
}
async function main() {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('Run this command in an interactive terminal');
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const first = await ask(rl, 'First name'),
      last = await ask(rl, 'Last name'),
      username = (await ask(rl, 'Username')).toLowerCase(),
      email = await ask(rl, 'Email (optional)');
    rl.close();
    const password = await secret('Password'),
      confirm = await secret('Confirm password');
    if (
      !first ||
      first.length > 100 ||
      !last ||
      last.length > 100 ||
      !/^[a-z0-9_.-]{3,100}$/.test(username) ||
      (email && (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    )
      throw new Error('Invalid administrator details');
    if (password !== confirm) throw new Error('Passwords do not match');
    validatePassword(password);
    const hash = await hashPassword(password);
    const id = await withTransaction(async (connection) => {
      const [[role]] = await connection.execute('SELECT id FROM roles WHERE name=? FOR UPDATE', [
        'admin',
      ]);
      if (!role) throw new Error('Admin role is missing; run the role seed first');
      const [[existing]] = await connection.execute(
        'SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name="admin" FOR UPDATE',
      );
      if (Number(existing.n))
        throw new Error('An administrator already exists; use user management instead');
      const [result] = await connection.execute(
        'INSERT INTO users (role_id,first_name,last_name,username,email,password_hash) VALUES (?,?,?,?,?,?)',
        [role.id, first, last, username, email || null, hash],
      );
      await connection.execute(
        'INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description) VALUES (?, ?, ?, ?, ?)',
        [
          result.insertId,
          'user.admin_bootstrap',
          'user',
          String(result.insertId),
          'Initial administrator account created',
        ],
      );
      return result.insertId;
    });
    stdout.write(`Administrator account created (user id ${id}).\n`);
  } finally {
    rl.close();
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error.code === 'ER_DUP_ENTRY' ? 'Username or email already exists' : error.message);
  process.exitCode = 1;
});
