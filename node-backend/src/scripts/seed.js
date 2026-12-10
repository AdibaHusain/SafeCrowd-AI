// npm run seed  ->  creates (or updates) one admin and one operator from the SEED_* values in .env
const env = require('../config/env');
const { connectDb } = require('../config/db');
const User = require('../models/User');

async function upsert(name, email, password, role) {
  const passwordHash = await User.hash(password);
  await User.findOneAndUpdate({ email: email.toLowerCase() }, { name, email: email.toLowerCase(), passwordHash, role }, { upsert: true, new: true });
  console.log(`  ${role.padEnd(8)} ${email}`);
}

(async () => {
  await connectDb(env.mongoUri);
  console.log('Seeding users:');
  await upsert('Admin', process.env.SEED_ADMIN_EMAIL || 'admin@safecrowd.local', process.env.SEED_ADMIN_PASSWORD || 'Admin@12345', 'admin');
  await upsert('Operator', process.env.SEED_OPERATOR_EMAIL || 'operator@safecrowd.local', process.env.SEED_OPERATOR_PASSWORD || 'Operator@12345', 'operator');
  console.log('Done. Change these passwords before any real use.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
