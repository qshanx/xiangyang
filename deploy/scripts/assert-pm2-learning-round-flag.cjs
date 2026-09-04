#!/usr/bin/env node

const { execFileSync } = require('node:child_process');

const [processName, expectedValue] = process.argv.slice(2);
if (!processName || !['true', 'false'].includes(expectedValue)) {
  throw new Error('usage: assert-pm2-learning-round-flag.cjs <process-name> <true|false>');
}

const processes = JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8' }));
const processInfo = processes.find((item) => item.name === processName);
const actualValue = processInfo?.pm2_env?.AI_LEARNING_ROUND_ENABLED;

if (actualValue !== expectedValue) {
  throw new Error(`PM2 process ${processName} has AI_LEARNING_ROUND_ENABLED=${String(actualValue)}, expected ${expectedValue}`);
}

console.log(`PM2 已确认 AI_LEARNING_ROUND_ENABLED=${actualValue}。`);
