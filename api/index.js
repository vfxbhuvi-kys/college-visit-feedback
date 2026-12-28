const { createHandler } = require('../lib/app');
const { createDb } = require('../lib/db');

module.exports = createHandler(createDb(process.env.DATABASE_URL));
