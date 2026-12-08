const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const request = require('supertest');
const expressSession = require('express-session');
const bcrypt = require('bcrypt');
const { csrfSync } = require('csrf-sync');
const config = require('../src/config/env');

const dbPath = require.resolve('../src/config/db');
const sessionPath = require.resolve('../src/config/session');
const originalDb = require.cache[dbPath];
const originalSession = require.cache[sessionPath];
const roles = { admin: 1, cashier: 2 };
const users = [
  {
    id: 1,
    role_id: roles.admin,
    role: 'admin',
    first_name: 'Test',
    last_name: 'Admin',
    username: 'phase2_admin',
    email: 'phase2_admin@example.invalid',
    is_active: 1,
    password_hash: bcrypt.hashSync('admin test passphrase', 4),
  },
  {
    id: 2,
    role_id: roles.cashier,
    role: 'cashier',
    first_name: 'Test',
    last_name: 'Cashier',
    username: 'phase2_cashier',
    email: 'phase2_cashier@example.invalid',
    is_active: 1,
    password_hash: bcrypt.hashSync('cashier test passphrase', 4),
  },
  {
    id: 10,
    role_id: roles.cashier,
    role: 'cashier',
    first_name: 'Disabled',
    last_name: 'Account',
    username: 'disabled_cashier',
    email: null,
    is_active: 0,
    password_hash: bcrypt.hashSync('disabled test passphrase', 4),
  },
];
let nextId = 3;
let auditEvents = 0;
const categories = [];
const products = [];
let nextCategoryId = 1;
let nextProductId = 1;

function publicRow(user) {
  return {
    id: user.id,
    first_name: user.first_name,
    last_name: user.last_name,
    username: user.username,
    email: user.email,
    is_active: user.is_active,
    role: user.role,
  };
}

async function fakeExecute(sql, params = []) {
  if (sql.includes('SELECT COUNT(*) AS total FROM categories c')) {
    const [search, , , active] = params;
    const matching = categories.filter(
      (category) =>
        (!search ||
          `${category.name} ${category.description || ''}`
            .toLowerCase()
            .includes(search.toLowerCase())) &&
        (active < 0 || category.is_active === active),
    );
    return [[{ total: matching.length }]];
  }
  if (sql.includes('FROM categories c LEFT JOIN products p')) {
    const [search, , , active, , limit, offset] = params;
    const matching = categories
      .filter(
        (category) =>
          (!search ||
            `${category.name} ${category.description || ''}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (active < 0 || category.is_active === active),
      )
      .slice(offset, offset + limit)
      .map((category) => ({
        ...category,
        product_count: products.filter((product) => product.category_id === category.id).length,
      }));
    return [matching];
  }
  if (
    sql.includes(
      'SELECT id,name,description,is_active,created_at,updated_at FROM categories WHERE id=?',
    )
  ) {
    const category = categories.find((item) => String(item.id) === String(params[0]));
    return [category ? [{ ...category }] : []];
  }
  if (sql.includes('SELECT id FROM categories WHERE id=?')) {
    const category = categories.find((item) => String(item.id) === String(params[0]));
    return [category ? [{ id: category.id }] : []];
  }
  if (sql.includes('INSERT INTO categories')) {
    if (categories.some((item) => item.name.toLowerCase() === params[0].toLowerCase()))
      throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
    const category = {
      id: nextCategoryId++,
      name: params[0],
      description: params[1],
      is_active: params[2] ? 1 : 0,
    };
    categories.push(category);
    return [{ insertId: category.id }];
  }
  if (sql.includes('UPDATE categories SET name=?,description=?')) {
    const category = categories.find((item) => String(item.id) === String(params[2]));
    if (category) {
      category.name = params[0];
      category.description = params[1];
    }
    return [{ affectedRows: category ? 1 : 0 }];
  }
  if (sql.includes('UPDATE categories SET is_active=?')) {
    const category = categories.find((item) => String(item.id) === String(params[1]));
    if (category) category.is_active = params[0] ? 1 : 0;
    return [{ affectedRows: category ? 1 : 0 }];
  }
  if (sql.includes('SELECT COUNT(*) AS total FROM products p WHERE')) {
    const [search, , , , , active, , , categoryId] = params;
    const matching = products.filter(
      (product) =>
        (!search ||
          `${product.sku} ${product.barcode || ''} ${product.name} ${product.description || ''}`
            .toLowerCase()
            .includes(search.toLowerCase())) &&
        (active < 0 || product.is_active === active) &&
        (categoryId === 0 || product.category_id === categoryId),
    );
    return [[{ total: matching.length }]];
  }
  if (
    sql.includes('FROM products p LEFT JOIN categories c') &&
    sql.includes('ORDER BY p.name,p.id')
  ) {
    const [search, , , , , active, , , categoryId, limit, offset] = params;
    const matching = products
      .filter(
        (product) =>
          (!search ||
            `${product.sku} ${product.barcode || ''} ${product.name} ${product.description || ''}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (active < 0 || product.is_active === active) &&
          (categoryId === 0 || product.category_id === categoryId),
      )
      .slice(offset, offset + limit)
      .map((product) => ({
        ...product,
        category_name:
          categories.find((category) => category.id === product.category_id)?.name || null,
      }));
    return [matching];
  }
  if (sql.includes('FROM products p LEFT JOIN categories c') && sql.includes('WHERE p.id=?')) {
    const product = products.find((item) => String(item.id) === String(params[0]));
    return [
      product
        ? [
            {
              ...product,
              category_name:
                categories.find((category) => category.id === product.category_id)?.name || null,
            },
          ]
        : [],
    ];
  }
  if (sql.includes('INSERT INTO products')) {
    if (
      products.some((item) => item.sku === params[1] || (params[2] && item.barcode === params[2]))
    )
      throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
    const product = {
      id: nextProductId++,
      category_id: params[0],
      sku: params[1],
      barcode: params[2],
      name: params[3],
      description: params[4],
      unit: params[5],
      cost_price: params[6],
      selling_price: params[7],
      stock_quantity: 0,
      reorder_level: params[8],
      image_url: params[9],
      is_active: params[10] ? 1 : 0,
    };
    products.push(product);
    return [{ insertId: product.id }];
  }
  if (sql.includes('UPDATE products SET category_id=?')) {
    const product = products.find((item) => String(item.id) === String(params[10]));
    if (!product) return [{ affectedRows: 0 }];
    [
      product.category_id,
      product.sku,
      product.barcode,
      product.name,
      product.description,
      product.unit,
      product.cost_price,
      product.selling_price,
      product.reorder_level,
      product.image_url,
    ] = params.slice(0, 10);
    return [{ affectedRows: 1 }];
  }
  if (sql.includes('UPDATE products SET is_active=?')) {
    const product = products.find((item) => String(item.id) === String(params[1]));
    if (product) product.is_active = params[0] ? 1 : 0;
    return [{ affectedRows: product ? 1 : 0 }];
  }
  if (sql.includes('LOWER(u.username)')) {
    const user = users.find((item) => item.username === params[0]);
    return [user ? [{ ...publicRow(user), password_hash: user.password_hash }] : []];
  }
  if (sql.includes('FROM users u JOIN roles r') && sql.includes('WHERE u.id=?')) {
    const user = users.find((item) => String(item.id) === String(params[0]));
    return [user ? [publicRow(user)] : []];
  }
  if (sql.includes('FROM users u JOIN roles r') && sql.includes('ORDER BY u.id')) return [[]];
  if (sql.includes('SELECT password_hash FROM users WHERE id=?')) {
    const user = users.find((item) => String(item.id) === String(params[0]));
    return [user ? [{ password_hash: user.password_hash }] : []];
  }
  if (sql.includes('SELECT id FROM roles WHERE name=?')) {
    return [roles[params[0]] ? [{ id: roles[params[0]] }] : []];
  }
  if (sql.includes('SELECT id FROM users WHERE id=?')) {
    return [users.some((user) => String(user.id) === String(params[0])) ? [{ id: params[0] }] : []];
  }
  if (sql.includes('SELECT COUNT(*) n FROM users u JOIN roles r')) {
    return [[{ n: users.filter((user) => user.role === 'admin' && user.is_active).length }]];
  }
  if (sql.includes('SELECT u.id,u.is_active,r.name role FROM users u JOIN roles r')) {
    const user = users.find((item) => String(item.id) === String(params[0]));
    return [user ? [{ id: user.id, is_active: user.is_active, role: user.role }] : []];
  }
  if (sql.includes('INSERT INTO users')) {
    const username = params[3];
    const email = params[4];
    if (users.some((user) => user.username === username || (email && user.email === email))) {
      throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
    }
    const role = Object.keys(roles).find((name) => roles[name] === params[0]);
    const user = {
      id: nextId++,
      role_id: params[0],
      role,
      first_name: params[1],
      last_name: params[2],
      username,
      email,
      password_hash: params[5],
      is_active: 1,
    };
    users.push(user);
    return [{ insertId: user.id }];
  }
  if (sql.includes('UPDATE users SET password_hash=?')) {
    const user = users.find((item) => String(item.id) === String(params[1]));
    if (user) user.password_hash = params[0];
    return [{ affectedRows: user ? 1 : 0 }];
  }
  if (sql.startsWith('UPDATE users SET is_active=?')) {
    const user = users.find((item) => String(item.id) === String(params[1]));
    if (user) user.is_active = params[0] ? 1 : 0;
    return [{ affectedRows: user ? 1 : 0 }];
  }
  if (sql.startsWith('UPDATE users SET role_id=?')) {
    const user = users.find((item) => String(item.id) === String(params[1]));
    const role = Object.keys(roles).find((name) => roles[name] === params[0]);
    if (user) {
      user.role_id = params[0];
      user.role = role;
    }
    return [{ affectedRows: user ? 1 : 0 }];
  }
  if (
    sql.startsWith('UPDATE users SET first_name=') ||
    sql.startsWith('UPDATE users SET last_name=') ||
    sql.startsWith('UPDATE users SET email=')
  ) {
    const assignments = sql.match(/^UPDATE users SET (.+) WHERE id=\?$/)[1].split(',');
    const user = users.find((item) => String(item.id) === String(params[params.length - 1]));
    assignments.forEach((assignment, index) => {
      const column = assignment.match(/^([a-z_]+)=\?$/)[1];
      if (user) user[column] = params[index];
    });
    return [{ affectedRows: user ? 1 : 0 }];
  }
  if (sql.includes('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];
  if (sql.includes('INSERT INTO audit_logs')) {
    auditEvents += 1;
    return [{ insertId: auditEvents }];
  }
  if (sql.includes('UPDATE users SET')) return [{ affectedRows: 1 }];
  if (sql.includes('DELETE FROM sessions')) return [{ affectedRows: 0 }];
  return [[]];
}

const fakePool = { execute: fakeExecute };
const fakeDbModule = new Module(dbPath);
fakeDbModule.filename = dbPath;
fakeDbModule.loaded = true;
fakeDbModule.exports = {
  pool: fakePool,
  withTransaction: async (callback) => callback({ execute: fakeExecute }),
};
require.cache[dbPath] = fakeDbModule;

const csrf = csrfSync();
const fakeSessionModule = new Module(sessionPath);
fakeSessionModule.filename = sessionPath;
fakeSessionModule.loaded = true;
fakeSessionModule.exports = {
  sessionStore: new expressSession.MemoryStore(),
  sessionMiddleware: expressSession({
    name: config.session.cookieName,
    secret: config.session.secret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'strict', path: '/', maxAge: config.session.maxAgeMs },
  }),
  ...csrf,
};
require.cache[sessionPath] = fakeSessionModule;

const app = require('../src/app');
const adminAgent = request.agent(app);
const cashierAgent = request.agent(app);
async function csrfToken(agent) {
  const response = await agent.get('/api/v1/auth/csrf');
  assert.equal(response.status, 200);
  return response.body.data.csrfToken;
}
async function login(agent, username, password) {
  const token = await csrfToken(agent);
  const response = await agent
    .post('/api/v1/auth/login')
    .set('X-CSRF-Token', token)
    .send({ username, password });
  return response;
}

after(() => {
  if (originalSession) require.cache[sessionPath] = originalSession;
  else delete require.cache[sessionPath];
  if (originalDb) require.cache[dbPath] = originalDb;
  else delete require.cache[dbPath];
});

test('administrator login creates a rotated session, supports /me, and logout is repeatable', async () => {
  const csrfResponse = await adminAgent.get('/api/v1/auth/csrf');
  const initialToken = csrfResponse.body.data.csrfToken;
  const response = await adminAgent
    .post('/api/v1/auth/login')
    .set('X-CSRF-Token', initialToken)
    .send({ username: 'phase2_admin', password: 'admin test passphrase' });
  assert.equal(response.status, 200);
  assert.equal(response.body.data.user.role, 'admin');
  assert.equal(Object.hasOwn(response.body.data.user, 'password_hash'), false);
  assert.ok(response.body.data.csrfToken);
  const cookieHeader = response.headers['set-cookie']?.[0] || '';
  assert.match(cookieHeader, /HttpOnly/i);
  assert.match(cookieHeader, /SameSite=Strict/i);
  const cookieValue = (setCookie) => setCookie?.[0]?.split(';')[0]?.split('=').slice(1).join('=');
  assert.ok(cookieValue(csrfResponse.headers['set-cookie']));
  assert.ok(cookieValue(response.headers['set-cookie']));
  assert.notEqual(
    cookieValue(csrfResponse.headers['set-cookie']),
    cookieValue(response.headers['set-cookie']),
  );

  const me = await adminAgent.get('/api/v1/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.username, 'phase2_admin');
  const users = await adminAgent.get('/api/v1/users');
  assert.equal(users.status, 200);
  assert.equal(Array.isArray(users.body.data.users), true);

  const logout = await adminAgent
    .post('/api/v1/auth/logout')
    .set('X-CSRF-Token', me.body.data.csrfToken);
  assert.equal(logout.status, 200);
  assert.equal((await adminAgent.get('/api/v1/auth/me')).status, 401);
  assert.equal((await adminAgent.post('/api/v1/auth/logout')).status, 200);
});

test('cashier is denied administrator routes and passwords can be changed safely', async () => {
  const loginResponse = await login(cashierAgent, 'phase2_cashier', 'cashier test passphrase');
  assert.equal(loginResponse.status, 200);
  const denied = await cashierAgent.get('/api/v1/users');
  assert.equal(denied.status, 403);
  assert.equal((await cashierAgent.get('/api/v1/inventory')).status, 403);
  assert.equal((await cashierAgent.get('/api/v1/inventory/movements')).status, 403);
  assert.equal((await cashierAgent.post('/api/v1/inventory/adjustments').send({})).status, 403);
  assert.equal((await cashierAgent.get('/api/v1/products')).status, 403);
  assert.equal((await cashierAgent.get('/api/v1/categories')).status, 403);

  const token = loginResponse.body.data.csrfToken;
  const rejected = await cashierAgent
    .patch('/api/v1/auth/change-password')
    .set('X-CSRF-Token', token)
    .send({
      currentPassword: 'not the current password',
      newPassword: 'new secure passphrase',
      confirmPassword: 'new secure passphrase',
    });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.error.code, 'INVALID_CURRENT_PASSWORD');

  const changed = await cashierAgent
    .patch('/api/v1/auth/change-password')
    .set('X-CSRF-Token', token)
    .send({
      currentPassword: 'cashier test passphrase',
      newPassword: 'new secure passphrase',
      confirmPassword: 'new secure passphrase',
    });
  assert.equal(changed.status, 200);
  assert.equal((await cashierAgent.get('/api/v1/auth/me')).status, 401);
  assert.equal((await login(cashierAgent, 'phase2_cashier', 'new secure passphrase')).status, 200);
});

test('administrator can create a cashier with a hashed password and duplicate username is rejected', async () => {
  const response = await login(adminAgent, 'phase2_admin', 'admin test passphrase');
  assert.equal(response.status, 200);
  const token = response.body.data.csrfToken;
  const payload = {
    firstName: 'Temporary',
    lastName: 'Cashier',
    username: 'temp_cashier',
    email: 'temp_cashier@example.invalid',
    password: 'a temporary test passphrase',
    role: 'cashier',
  };
  const created = await adminAgent.post('/api/v1/users').set('X-CSRF-Token', token).send(payload);
  assert.equal(created.status, 201);
  const saved = users.find((user) => user.username === payload.username);
  assert.ok(saved);
  assert.notEqual(saved.password_hash, payload.password);
  assert.match(saved.password_hash, /^\$2[aby]\$/);

  const me = await adminAgent.get('/api/v1/auth/me');
  const duplicate = await adminAgent
    .post('/api/v1/users')
    .set('X-CSRF-Token', me.body.data.csrfToken)
    .send(payload);
  assert.equal(duplicate.status, 409);

  const adminToken = async () => (await adminAgent.get('/api/v1/auth/me')).body.data.csrfToken;
  const id = String(saved.id);
  const auditCountBefore = auditEvents;
  const profile = await adminAgent
    .patch(`/api/v1/users/${id}`)
    .set('X-CSRF-Token', await adminToken())
    .send({ firstName: 'Updated' });
  assert.equal(profile.status, 200);
  assert.equal(saved.first_name, 'Updated');

  const deactivated = await adminAgent
    .patch(`/api/v1/users/${id}/status`)
    .set('X-CSRF-Token', await adminToken())
    .send({ isActive: false });
  assert.equal(deactivated.status, 200);
  assert.equal(saved.is_active, 0);
  const activated = await adminAgent
    .patch(`/api/v1/users/${id}/status`)
    .set('X-CSRF-Token', await adminToken())
    .send({ isActive: true });
  assert.equal(activated.status, 200);
  assert.equal(saved.is_active, 1);

  const promoted = await adminAgent
    .patch(`/api/v1/users/${id}/role`)
    .set('X-CSRF-Token', await adminToken())
    .send({ role: 'admin' });
  assert.equal(promoted.status, 200);
  assert.equal(saved.role, 'admin');
  const demoted = await adminAgent
    .patch(`/api/v1/users/${id}/role`)
    .set('X-CSRF-Token', await adminToken())
    .send({ role: 'cashier' });
  assert.equal(demoted.status, 200);
  assert.equal(saved.role, 'cashier');

  const resetPassword = await adminAgent
    .post(`/api/v1/users/${id}/reset-password`)
    .set('X-CSRF-Token', await adminToken())
    .send({ password: 'a reset test passphrase' });
  assert.equal(resetPassword.status, 200);
  assert.equal(await bcrypt.compare('a reset test passphrase', saved.password_hash), true);
  assert.ok(auditEvents > auditCountBefore);
});

test('administrator cannot deactivate or demote the last active administrator', async () => {
  const loginResponse = await login(adminAgent, 'phase2_admin', 'admin test passphrase');
  assert.equal(loginResponse.status, 200);
  const token = loginResponse.body.data.csrfToken;
  const deactivate = await adminAgent
    .patch('/api/v1/users/1/status')
    .set('X-CSRF-Token', token)
    .send({ isActive: false });
  assert.equal(deactivate.status, 409);
  assert.match(deactivate.body.error.message, /last active administrator/);

  const me = await adminAgent.get('/api/v1/auth/me');
  const demote = await adminAgent
    .patch('/api/v1/users/1/role')
    .set('X-CSRF-Token', me.body.data.csrfToken)
    .send({ role: 'cashier' });
  assert.equal(demote.status, 409);
  assert.match(demote.body.error.message, /last active administrator/);
});

test('administrator manages categories and products without changing stock', async () => {
  const loginResponse = await login(adminAgent, 'phase2_admin', 'admin test passphrase');
  assert.equal(loginResponse.status, 200);
  const token = async () => (await adminAgent.get('/api/v1/auth/me')).body.data.csrfToken;
  const createdCategory = await adminAgent
    .post('/api/v1/categories')
    .set('X-CSRF-Token', loginResponse.body.data.csrfToken)
    .send({ name: 'Hydraulic Tools', description: 'Equipment category' });
  assert.equal(createdCategory.status, 201);
  const categoryId = createdCategory.body.data.category.id;
  const duplicateCategory = await adminAgent
    .post('/api/v1/categories')
    .set('X-CSRF-Token', await token())
    .send({ name: 'hydraulic tools' });
  assert.equal(duplicateCategory.status, 409);

  const categoryUpdate = await adminAgent
    .patch(`/api/v1/categories/${categoryId}`)
    .set('X-CSRF-Token', await token())
    .send({ description: 'Pumps, hoses, and fittings' });
  assert.equal(categoryUpdate.status, 200);
  assert.equal(categoryUpdate.body.data.category.description, 'Pumps, hoses, and fittings');
  const categoryStatus = await adminAgent
    .patch(`/api/v1/categories/${categoryId}/status`)
    .set('X-CSRF-Token', await token())
    .send({ isActive: false });
  assert.equal(categoryStatus.status, 200);
  const inactiveCategories = await adminAgent.get('/api/v1/categories?is_active=0');
  assert.equal(inactiveCategories.body.data.items[0].isActive, false);
  await adminAgent
    .patch(`/api/v1/categories/${categoryId}/status`)
    .set('X-CSRF-Token', await token())
    .send({ isActive: true });

  const productPayload = {
    categoryId,
    sku: ' pmp-001 ',
    barcode: '8901234567890',
    name: 'Hydraulic Pump',
    description: 'Test catalog item',
    unit: 'piece',
    costPrice: '80.25',
    sellingPrice: '125.50',
    reorderLevel: 5,
    imageUrl: null,
  };
  const createdProduct = await adminAgent
    .post('/api/v1/products')
    .set('X-CSRF-Token', await token())
    .send(productPayload);
  assert.equal(createdProduct.status, 201);
  const productId = createdProduct.body.data.product.id;
  assert.equal(createdProduct.body.data.product.sku, 'PMP-001');
  assert.equal(createdProduct.body.data.product.sellingPrice, '125.50');
  assert.equal(createdProduct.body.data.product.stockQuantity, 0);

  const search = await adminAgent.get(`/api/v1/products?search=PMP-001&categoryId=${categoryId}`);
  assert.equal(search.body.data.total, 1);
  const productUpdate = await adminAgent
    .patch(`/api/v1/products/${productId}`)
    .set('X-CSRF-Token', await token())
    .send({ sellingPrice: '150.00' });
  assert.equal(productUpdate.status, 200);
  assert.equal(productUpdate.body.data.product.sellingPrice, '150.00');
  assert.equal(productUpdate.body.data.product.stockQuantity, 0);

  const duplicateProduct = await adminAgent
    .post('/api/v1/products')
    .set('X-CSRF-Token', await token())
    .send({ ...productPayload, name: 'Duplicate SKU' });
  assert.equal(duplicateProduct.status, 409);
  const stockMassAssignment = await adminAgent
    .post('/api/v1/products')
    .set('X-CSRF-Token', await token())
    .send({ ...productPayload, sku: 'PMP-002', stockQuantity: 100 });
  assert.equal(stockMassAssignment.status, 400);
  const productStatus = await adminAgent
    .patch(`/api/v1/products/${productId}/status`)
    .set('X-CSRF-Token', await token())
    .send({ isActive: false });
  assert.equal(productStatus.status, 200);
  assert.equal(productStatus.body.data.product.isActive, false);
});

test('unknown, inactive, and wrong-password login attempts use the same public failure', async () => {
  const agent = request.agent(app);
  const token = await csrfToken(agent);
  const attempt = (username, password) =>
    agent.post('/api/v1/auth/login').set('X-CSRF-Token', token).send({ username, password });
  const unknown = await attempt('no_such_user', 'wrong passphrase');
  const inactive = await attempt('disabled_cashier', 'disabled test passphrase');
  const wrong = await attempt('phase2_admin', 'incorrect passphrase');
  for (const response of [unknown, inactive, wrong]) {
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(response.body.error.message, 'Invalid username or password');
  }
  assert.equal(Object.hasOwn(unknown.body, 'password_hash'), false);
});

test('login endpoint enforces its IP rate limit', async () => {
  const agent = request.agent(app);
  const statuses = [];
  for (let index = 0; index < 12; index += 1) {
    const response = await agent.post('/api/v1/auth/login').send({ username: 'x', password: 'x' });
    statuses.push(response.status);
  }
  assert.ok(statuses.includes(429));
  assert.equal(statuses.at(-1), 429);
});
