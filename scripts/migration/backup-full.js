const { runBackupDatabase } = require('./backup-database');
const { runBackupAuth } = require('./backup-auth');
const { runBackupStorage } = require('./backup-storage');
const { runBackupVerify } = require('./backup-verify');

async function runBackupFull() {
  console.log('####################################################################');
  console.log('KARING POS — FULL DISASTER RECOVERY & MIGRATION BACKUP SUITE');
  console.log('####################################################################');

  const dbRes = await runBackupDatabase();
  const authRes = await runBackupAuth();
  const storageRes = await runBackupStorage();
  const verifyRes = await runBackupVerify();

  console.log('####################################################################');
  console.log('FULL BACKUP COMPLETED & VERIFIED SUCCESSFULLY');
  console.log('####################################################################');
  return { dbRes, authRes, storageRes, verifyRes };
}

if (require.main === module) {
  runBackupFull().catch((err) => {
    console.error('Full backup failed:', err.message);
    process.exit(1);
  });
}

module.exports = { runBackupFull };
