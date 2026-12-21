const { db, migrate } = require('./db');

migrate()
  .then(() => {
    console.log('Direct chat migration and deduplication completed.');
    db.close((error) => {
      if (error) {
        console.error('Failed to close the database:', error);
        process.exitCode = 1;
      }
    });
  })
  .catch((error) => {
    console.error('Direct chat cleanup failed:', error);
    db.close((closeError) => {
      if (closeError) console.error('Failed to close the database:', closeError);
      process.exitCode = 1;
    });
  });
