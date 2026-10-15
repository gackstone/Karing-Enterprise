const { createVercelAdapter } = require('../../lib/adapter');
const callback = require('../../lib/mpesa-callback');

module.exports = createVercelAdapter(callback.handler);
