// Tạo sẵn tài khoản Admin và User cho môi trường CI (MongoDB trống).
// Chạy: node tests/ci/seed-accounts.js   (cần biến môi trường MONGO_URI)
const path = require('path');
const serverDir = path.join(__dirname, '..', '..', 'server');
const mongoose = require(path.join(serverDir, 'node_modules', 'mongoose'));
const bcrypt = require(path.join(serverDir, 'node_modules', 'bcrypt'));
const User = require(path.join(serverDir, 'models', 'User'));

const ACCOUNTS = [
  { name: 'Admin FitShoes', email: 'admin@fitshoes.local', password: 'Admin@123456', role: 'admin', canAccessAdmin: true },
  { name: 'User FitShoes', email: 'user@fitshoes.local', password: 'User@123456', role: 'user', canAccessAdmin: false },
];

(async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/fitshoes';
  await mongoose.connect(uri);
  for (const a of ACCOUNTS) {
    const passwordHash = await bcrypt.hash(a.password, 10);
    await User.findOneAndUpdate(
      { email: a.email },
      { name: a.name, email: a.email, passwordHash, role: a.role, canAccessAdmin: a.canAccessAdmin },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log('seeded', a.email, `(${a.role})`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
