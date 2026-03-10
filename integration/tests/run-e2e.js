const { spawnSync } = require('child_process');
const path = require('path');

const testFile = path.join(__dirname, 'rebalance.e2e.test.js');
const result = spawnSync(process.execPath, ['--test', testFile], {
  stdio: 'inherit',
  env: { ...process.env, MCP_SIMULATION: 'true' },
});

process.exit(result.status || 0);
