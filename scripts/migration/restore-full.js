const { assertDestinationWriteConfirmed } = require('./config');
const { runRestoreDatabase } = require('./restore-database');
const { runRestoreAuth } = require('./restore-auth');
const { runRestoreStorage } = require('./restore-storage');
const { runRestoreVerify } = require('./restore-verify');
const { runBackupVerify } = require('./backup-verify');

async function runRestoreFull() {
  console.log('####################################################################');
  console.log('KARING POS — FULL DESTINATION RESTORATION & INTEGRITY VERIFICATION');
  console.log('####################################################################');

  assertDestinationWriteConfirmed();

  const dbRes = await runRestoreDatabase();
  const authRes = await runRestoreAuth();
  const storageRes = await runRestoreStorage();
  const verifyRes = await runRestoreVerify();
  await runBackupVerify();

  console.log('####################################################################');
  console.log('FULL RESTORATION & VERIFICATION COMPLETED SUCCESSFULLY');
  console.log('####################################################################');
  return { dbRes, authRes, storageRes, verifyRes };
}

if (require.main === module) {
  runRestoreFull().catch((err) => {
    console.error('Full restoration failed:', err.message);
    process.exit(1);
  });
}

module.exports = { runRestoreFull };
