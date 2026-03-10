const http = require('http');
const { URL } = require('url');
const { IntegrationOrchestrator } = require('./orchestrator');

const PORT = Number(process.env.INTEGRATION_PORT || 4010);
const HOST = process.env.INTEGRATION_HOST || '0.0.0.0';

function writeJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function startIntegrationServer() {
  const orchestrator = new IntegrationOrchestrator();
  await orchestrator.bootstrap();

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      return writeJson(res, 200, { ok: true });
    }

    const url = new URL(req.url, `http://${req.headers.host}`);

    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        return writeJson(res, 200, { ok: true, service: 'integration-api' });
      }

      if (req.method === 'GET' && url.pathname === '/api/dashboard/state') {
        return writeJson(res, 200, { ok: true, data: orchestrator.getDashboardState() });
      }

      if (req.method === 'POST' && url.pathname === '/api/agent/run-cycle') {
        const result = await orchestrator.runRebalanceCycle();
        return writeJson(res, 200, { ok: true, data: result, state: orchestrator.getDashboardState() });
      }

      if (req.method === 'POST' && url.pathname === '/api/agent/toggle') {
        const body = await readJson(req);
        const running = await orchestrator.toggleAgent(body.running);
        return writeJson(res, 200, { ok: true, data: { running }, state: orchestrator.getDashboardState() });
      }

      if (req.method === 'POST' && url.pathname === '/api/settings') {
        const body = await readJson(req);
        const settings = await orchestrator.setSettings(body || {});
        return writeJson(res, 200, { ok: true, data: settings, state: orchestrator.getDashboardState() });
      }

      return writeJson(res, 404, { ok: false, error: `Route not found: ${req.method} ${url.pathname}` });
    } catch (err) {
      return writeJson(res, 500, { ok: false, error: err.message });
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`[Integration] API server listening on http://${HOST}:${PORT}`);
  });

  return { server, orchestrator };
}

if (require.main === module) {
  startIntegrationServer().catch((err) => {
    console.error('[Integration] Fatal startup error:', err);
    process.exit(1);
  });
}

module.exports = { startIntegrationServer };
