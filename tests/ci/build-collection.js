// Ghép collection Postman v3 (nhiều file YAML do Postman "Native Git" lưu trong repo)
// thành 1 file collection JSON v2.1 để Newman chạy được.
// Dùng: node ci/build-collection.js <thư-mục-collection> <file-json-đầu-ra>
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const [, , srcDir, outFile] = process.argv;
if (!srcDir || !outFile) {
  console.error('Dùng: node ci/build-collection.js <thư-mục-collection> <file-json-đầu-ra>');
  process.exit(1);
}

const readYaml = (f) => yaml.load(fs.readFileSync(f, 'utf8')) || {};
const defOf = (dir) => {
  const f = path.join(dir, '.resources', 'definition.yaml');
  return fs.existsSync(f) ? readYaml(f) : {};
};

function toEvents(scripts = []) {
  const map = { beforeRequest: 'prerequest', afterResponse: 'test' };
  return scripts
    .filter((s) => map[s.type])
    .map((s) => ({ listen: map[s.type], script: { type: 'text/javascript', exec: String(s.code).split('\n') } }));
}

function toRequest(name, y) {
  let url = y.url || '';
  const query = Object.entries(y.queryParams || {}).map(([k, v]) => `${encodeURIComponent(k)}=${v}`);
  // Postman đã ghi sẵn query vào url; chỉ thêm khi url chưa có dấu ?
  if (query.length && !url.includes('?')) url += '?' + query.join('&');

  const request = {
    method: y.method || 'GET',
    header: Object.entries(y.headers || {}).map(([key, value]) => ({ key, value: String(value) })),
    url,
  };
  if (y.body) {
    if (y.body.type === 'json') {
      request.body = { mode: 'raw', raw: y.body.content, options: { raw: { language: 'json' } } };
    } else if (y.body.type === 'text') {
      request.body = { mode: 'raw', raw: y.body.content };
    } else {
      throw new Error(`Kiểu body "${y.body.type}" ở request "${name}" chưa được hỗ trợ trong build-collection.js`);
    }
  }
  if (y.auth) {
    if (y.auth.type !== 'bearer') throw new Error(`Kiểu auth "${y.auth.type}" ở request "${name}" chưa được hỗ trợ`);
    request.auth = { type: 'bearer', bearer: [{ key: 'token', value: String(y.auth.credentials.token), type: 'string' }] };
  }
  return { name, event: toEvents(y.scripts), request };
}

function walk(dir) {
  const items = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      const def = defOf(full);
      items.push({ order: def.order ?? 0, item: { name: e.name, item: walk(full) } });
    } else if (e.name.endsWith('.request.yaml')) {
      const y = readYaml(full);
      const name = y.name || e.name.replace(/\.request\.yaml$/, '');
      items.push({ order: y.order ?? 0, item: toRequest(name, y) });
    }
  }
  return items.sort((a, b) => a.order - b.order || a.item.name.localeCompare(b.item.name)).map((x) => x.item);
}

const root = defOf(srcDir);
const collection = {
  info: {
    name: path.basename(path.resolve(srcDir)),
    description: root.description || '',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: Object.entries(root.variables || {}).map(([key, value]) => ({ key, value: String(value ?? '') })),
  item: walk(srcDir),
};

fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(collection, null, 2));
const count = (items) => items.reduce((n, i) => n + (i.item ? count(i.item) : 1), 0);
console.log(`Đã ghép ${count(collection.item)} request -> ${outFile}`);
