const { createVercelAdapter } = require('../lib/adapter');
const upload = require('../lib/upload');

module.exports = createVercelAdapter(upload.handler);
