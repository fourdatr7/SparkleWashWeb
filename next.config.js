const { PHASE_DEVELOPMENT_SERVER } = require('next/constants');

/** Keep development and production artifacts separate. */
module.exports = (phase) => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
});
