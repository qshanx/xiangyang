// Runs only inside the fixed domestic release; never prints model or service secrets.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
async function main() {
  const [backend, envFile, output] = process.argv.slice(2);
  if (!backend || !envFile || !output) throw Error('arguments_invalid');
  require(path.join(backend, 'node_modules/dotenv')).config({ path: envFile, quiet: true });
  const { PrismaClient } = require(path.join(backend, 'node_modules/@prisma/client'));
  const { decrypt } = require(path.join(backend, 'dist/common/crypto.util.js'));
  const db = new PrismaClient();
  try {
    const id = Number(process.env.PI_REPORT_MODEL_ID || 17);
    const model = await db.aiModel.findFirst({ where: { id, provider: 'deepseek', isActive: 1 } });
    if (!model) throw Error('public_deepseek_not_configured');
    const endpoint = new URL(model.apiEndpoint || 'https://api.deepseek.com/chat/completions');
    if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'api.deepseek.com' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw Error('deepseek_endpoint_invalid');
    if (!endpoint.pathname.endsWith('/chat/completions')) endpoint.pathname = endpoint.pathname.replace(/\/$/, '') + '/chat/completions';
    const apiKey = decrypt(model.encryptedApiKey);
    if (!apiKey) throw Error('public_deepseek_key_unavailable');
    const secret = process.env.PI_REPORT_SECRET || crypto.randomBytes(32).toString('hex');
    if (secret.length < 32 || /[\r\n]/.test(secret)) throw Error('pi_secret_invalid');
    fs.mkdirSync(output, { recursive: true, mode: 0o700 });
    for (const [name, value] of [['model.json', { endpoint: endpoint.href, model: model.modelCode, apiKey }], ['callers.json', { backend: secret }]]) {
      fs.writeFileSync(path.join(output, name), JSON.stringify(value), { mode: 0o600 });
      fs.chmodSync(path.join(output, name), 0o600);
    }
    let env = fs.readFileSync(envFile, 'utf8');
    for (const [key, value] of Object.entries({ PI_REPORT_URL: 'http://127.0.0.1:3020', PI_REPORT_SECRET: secret, PI_REPORT_MODEL_ID: String(id) })) {
      env = env.replace(new RegExp('^' + key + '=.*\\r?\\n?', 'gm'), '');
      env += '\n' + key + '=' + JSON.stringify(value) + '\n';
    }
    fs.writeFileSync(envFile + '.pi-next', env, { mode: 0o600 });
    fs.renameSync(envFile + '.pi-next', envFile);
    console.log('Pi configuration prepared using existing public DeepSeek model ' + id);
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error('Pi configuration failed; existing public DeepSeek configuration is required'); process.exitCode = 1; });
