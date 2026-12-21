require('dotenv').config();

const { db, get, migrate, run } = require('./db');
const { FOUNDER_EMAIL } = require('./roles');

async function setupAdmin() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run admin:setup -- abdoflaw01@gmail.com');
  }
  if (email !== FOUNDER_EMAIL) {
    throw new Error('Founder access is reserved for the configured founder account.');
  }

  await migrate();
  const user = await get(
    'SELECT id,email,email_verified,is_active FROM users WHERE lower(email)=?',
    [email],
  );
  if (!user) {
    throw new Error('Account not found. Register the email and verify it before setting up admin.');
  }
  if (!user.email_verified) {
    throw new Error('Email is not verified. Complete email verification before setting up admin.');
  }
  if (!user.is_active) {
    throw new Error('Account is deactivated. Activate it before setting up admin.');
  }

  await run("UPDATE users SET role='founder',role_frozen=0 WHERE id=?", [user.id]);
  await run(
    'INSERT INTO admin_logs(actor_user_id,actor_email,action,target_user_id,target_email,details,created_at) VALUES(?,?,?,?,?,?,?)',
    [user.id, user.email, 'founder_bootstrapped', user.id, user.email, 'Founder account verified and activated', new Date().toISOString()],
  );
  console.log(`Founder role enabled for ${user.email}.`);
}

setupAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
