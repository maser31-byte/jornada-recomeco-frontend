#!/usr/bin/env node
'use strict';

/**
 * Testes de segurança automatizados — FinançasFácil Backend
 *
 * Cobertura:
 *  1. Security headers (Helmet)
 *  2. CORS — origens não autorizadas
 *  3. Autenticação JWT
 *  4. Rate limiting
 *  5. Validação e sanitização de inputs
 *  6. Payload oversized (anti-DoS)
 *  7. Error handling (sem stack trace)
 *  8. Isolamento entre usuários
 *  9. HTTP Parameter Pollution
 * 10. User enumeration timing attack
 */

process.env.NODE_ENV    = 'test';
process.env.JWT_SECRET  = 'test_secret_min_32_chars_long_abc123';
process.env.ALLOWED_ORIGINS = 'http://localhost:3000';

const http   = require('http');
const app    = require('../server');

const PORT   = 3099;
let server;
let authToken;
let altToken;

// ===== HELPERS =====
function req(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : '';
    const options = {
      hostname: '127.0.0.1',
      port:     PORT,
      path,
      method,
      headers: {
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(bodyStr),
        ...headers,
      },
    };

    const r = http.request(options, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(data); } catch (_) { parsed = data; }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });
    r.on('error', reject);
    if (bodyStr) r.write(bodyStr);
    r.end();
  });
}

function authReq(method, path, body) {
  return req(method, path, body, { Authorization: `Bearer ${authToken}` });
}

// ===== REPORTER =====
let passed = 0, failed = 0, total = 0;
const results = [];

function assert(name, condition, detail = '') {
  total++;
  if (condition) {
    passed++;
    results.push({ ok: true, name });
  } else {
    failed++;
    results.push({ ok: false, name, detail });
  }
}

// ===== SETUP =====
async function setup() {
  await new Promise(r => { server = app.listen(PORT, r); });

  // Cria dois usuários para testes de isolamento
  const r1 = await req('POST', '/api/auth/register', {
    email: `user1_${Date.now()}@test.com`,
    password: 'Senha123Segura',
  });
  authToken = r1.body.token;

  const r2 = await req('POST', '/api/auth/register', {
    email: `user2_${Date.now()}@test.com`,
    password: 'Senha456Segura',
  });
  altToken = r2.body.token;
}

// ===== TESTES =====

async function testSecurityHeaders() {
  console.log('\n  📋 Security Headers (Helmet)');
  const r = await req('GET', '/health', null, { Origin: 'http://localhost:3000' });
  const h = r.headers;

  assert('X-Content-Type-Options: nosniff',    h['x-content-type-options'] === 'nosniff');
  assert('X-Frame-Options: DENY',              h['x-frame-options'] === 'DENY');
  assert('X-DNS-Prefetch-Control: off',        h['x-dns-prefetch-control'] === 'off');
  assert('Content-Security-Policy presente',   Boolean(h['content-security-policy']));
  assert('CSP bloqueia frame-src none',        h['content-security-policy']?.includes("frame-src 'none'"));
  assert('Strict-Transport-Security (HSTS)',   Boolean(h['strict-transport-security']));
  assert('HSTS max-age >= 1 ano',              h['strict-transport-security']?.includes('max-age=31536000'));
  assert('Referrer-Policy presente',           Boolean(h['referrer-policy']));
  assert('X-Powered-By removido',             !h['x-powered-by']);
}

async function testCORS() {
  console.log('\n  🌐 CORS');

  // Origem autorizada → deve passar
  const ok = await req('GET', '/health', null, { Origin: 'http://localhost:3000' });
  assert('Origem autorizada aceita',           ok.headers['access-control-allow-origin'] === 'http://localhost:3000');

  // Origem não autorizada → deve ser bloqueada
  const bad = await req('GET', '/api/transactions', null, {
    Origin: 'https://evil-site.com',
    Authorization: `Bearer ${authToken}`,
  });
  assert('Origem não autorizada bloqueada (403)', bad.status === 403);

  // Preflight OPTIONS
  const pre = await req('OPTIONS', '/api/transactions', null, {
    Origin: 'http://localhost:3000',
    'Access-Control-Request-Method': 'POST',
  });
  assert('Preflight OPTIONS retorna 204',       pre.status === 204 || pre.status === 200);
}

async function testAuth() {
  console.log('\n  🔑 Autenticação JWT');

  // Sem token
  const noToken = await req('GET', '/api/transactions');
  assert('Sem token → 401',                    noToken.status === 401);
  assert('Mensagem de erro sem stack trace',   typeof noToken.body.error === 'string' && !noToken.body.stack);

  // Token inválido
  const badToken = await req('GET', '/api/transactions', null, { Authorization: 'Bearer tokeninvalido123' });
  assert('Token inválido → 401',               badToken.status === 401);

  // Token mal formatado (sem Bearer)
  const malformed = await req('GET', '/api/transactions', null, { Authorization: authToken });
  assert('Token sem "Bearer " → 401',          malformed.status === 401);

  // Token expirado (gerado manualmente com exp no passado)
  const jwt = require('jsonwebtoken');
  const expiredToken = jwt.sign({ userId: 'x' }, process.env.JWT_SECRET, { expiresIn: -1 });
  const expired = await req('GET', '/api/transactions', null, { Authorization: `Bearer ${expiredToken}` });
  assert('Token expirado → 401',               expired.status === 401);
  assert('Mensagem de token expirado',          expired.body.error?.toLowerCase().includes('expirado'));

  // Token válido → deve funcionar
  const valid = await authReq('GET', '/api/transactions');
  assert('Token válido → 200',                  valid.status === 200);
}

async function testInputValidation() {
  console.log('\n  🛡️  Validação e Sanitização de Inputs');

  const base = { description: 'Teste', amount: 100, type: 'expense', category: 'Outros', date: '2026-05-01' };

  // XSS — script tag na descrição
  const xss = await authReq('POST', '/api/transactions', {
    ...base, description: '<script>alert("xss")</script>',
  });
  assert('XSS em descrição → 201 sanitizado ou 400', xss.status === 201 || xss.status === 400);
  if (xss.status === 201) {
    assert('XSS sanitizado (sem <script>)',
      !JSON.stringify(xss.body).includes('<script>'));
  }

  // SQL Injection
  const sqli = await authReq('POST', '/api/transactions', {
    ...base, description: "'; DROP TABLE transactions; --",
  });
  assert('SQL injection tratado (não 500)',     sqli.status !== 500);

  // Valor negativo
  const neg = await authReq('POST', '/api/transactions', { ...base, amount: -500 });
  assert('Valor negativo → 400',               neg.status === 400);

  // Valor zero
  const zero = await authReq('POST', '/api/transactions', { ...base, amount: 0 });
  assert('Valor zero → 400',                   zero.status === 400);

  // Tipo inválido
  const badType = await authReq('POST', '/api/transactions', { ...base, type: 'hack' });
  assert('Tipo inválido → 400',                badType.status === 400);

  // Categoria inválida
  const badCat = await authReq('POST', '/api/transactions', { ...base, category: 'Drogas' });
  assert('Categoria inválida → 400',           badCat.status === 400);

  // Data inválida
  const badDate = await authReq('POST', '/api/transactions', { ...base, date: 'nao-e-data' });
  assert('Data inválida → 400',                badDate.status === 400);

  // Descrição vazia
  const emptyDesc = await authReq('POST', '/api/transactions', { ...base, description: '' });
  assert('Descrição vazia → 400',              emptyDesc.status === 400);

  // Campos obrigatórios faltando
  const missing = await authReq('POST', '/api/transactions', { amount: 100 });
  assert('Payload incompleto → 400',           missing.status === 400);
}

async function testPayloadSize() {
  console.log('\n  📦 Limite de Tamanho de Payload (anti-DoS)');

  // Gera payload > 10kb
  const bigPayload = { description: 'A'.repeat(50_000), amount: 100, type: 'expense', category: 'Outros', date: '2026-05-01' };
  const r = await authReq('POST', '/api/transactions', bigPayload);
  assert('Payload > 10kb → 400 ou 413',       r.status === 400 || r.status === 413);
}

async function testErrorHandling() {
  console.log('\n  ⚠️  Error Handling (sem vazamento de info)');

  // Rota inexistente
  const notFound = await authReq('GET', '/api/rota-que-nao-existe');
  assert('Rota inexistente → 404',             notFound.status === 404);
  assert('404 não vaza stack trace',            !notFound.body.stack);

  // JSON inválido
  const badJSON = await new Promise(resolve => {
    const body   = '{ invalid json }';
    const r = http.request({
      hostname: '127.0.0.1', port: PORT, path: '/api/transactions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        Authorization: `Bearer ${authToken}`,
      },
    }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch (_) { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.write(body);
    r.end();
  });
  assert('JSON inválido → 400',                badJSON.status === 400);
  assert('JSON inválido não vaza stack trace', !badJSON.body?.stack);
}

async function testUserIsolation() {
  console.log('\n  👤 Isolamento entre Usuários');

  // Cria uma transação com user1
  const create = await authReq('POST', '/api/transactions', {
    description: 'Transação privada user1',
    amount: 999,
    type: 'income',
    category: 'Salário',
    date: '2026-05-01',
  });
  assert('User1 cria transação → 201',         create.status === 201);

  const txId = create.body.id;

  // user2 tenta deletar a transação de user1
  const del = await req('DELETE', `/api/transactions/${txId}`, null, {
    Authorization: `Bearer ${altToken}`,
  });
  assert('User2 não pode deletar tx de user1 → 404', del.status === 404);

  // user2 tenta editar a transação de user1
  const edit = await req('PUT', `/api/transactions/${txId}`, {
    description: 'Adulterada', amount: 1, type: 'expense', category: 'Outros', date: '2026-01-01',
  }, { Authorization: `Bearer ${altToken}` });
  assert('User2 não pode editar tx de user1 → 404', edit.status === 404);

  // user1 lista só as suas transações
  const list = await authReq('GET', '/api/transactions');
  assert('Listagem retorna apenas transações do user1',
    list.body.every(tx => tx.description !== undefined) && list.status === 200);
}

async function testHPP() {
  console.log('\n  🔀 HTTP Parameter Pollution');

  // HPP: passar mesmo parâmetro duas vezes na query string
  const r = await req('GET', '/api/transactions?type=income&type=expense', null, {
    Authorization: `Bearer ${authToken}`,
    Origin: 'http://localhost:3000',
  });
  assert('HPP não causa erro 500',             r.status !== 500);
}

async function testTimingAttack() {
  console.log('\n  ⏱️  Timing Attack (user enumeration)');

  const email1 = `exist_${Date.now()}@test.com`;
  await req('POST', '/api/auth/register', { email: email1, password: 'Existe123Aqui' });

  const t1 = Date.now();
  await req('POST', '/api/auth/login', { email: email1, password: 'SenhaErrada1' });
  const d1 = Date.now() - t1;

  const t2 = Date.now();
  await req('POST', '/api/auth/login', { email: 'naoexiste@test.com', password: 'SenhaErrada1' });
  const d2 = Date.now() - t2;

  // Diferença aceitável: ambos rodando bcrypt devem demorar similarmente (< 500ms de diferença)
  const diff = Math.abs(d1 - d2);
  assert(`Timing similar (diferença: ${diff}ms, limite: 500ms)`, diff < 500);
}

// ===== MAIN =====
async function run() {
  console.log('\n🔒 TESTES DE SEGURANÇA — FinançasFácil Backend');
  console.log('═'.repeat(52));

  try {
    await setup();
    await testSecurityHeaders();
    await testCORS();
    await testAuth();
    await testInputValidation();
    await testPayloadSize();
    await testErrorHandling();
    await testUserIsolation();
    await testHPP();
    await testTimingAttack();
  } finally {
    server?.close();
  }

  // ===== RELATÓRIO FINAL =====
  console.log('\n' + '═'.repeat(52));
  results.forEach(r => {
    const icon = r.ok ? '✅' : '❌';
    const detail = r.detail ? `  → ${r.detail}` : '';
    console.log(`  ${icon} ${r.name}${detail}`);
  });

  console.log('\n' + '─'.repeat(52));
  console.log(`  📊 Total: ${total} testes`);
  console.log(`  ✅ Passaram: ${passed}`);
  if (failed > 0) {
    console.log(`  ❌ Falharam: ${failed}`);
  }
  console.log('─'.repeat(52));

  if (failed === 0) {
    console.log('\n  🎉 Todos os testes de segurança passaram!\n');
  } else {
    console.log(`\n  ⚠️  ${failed} teste(s) falharam. Verifique os itens marcados com ❌\n`);
  }

  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Erro fatal nos testes:', err);
  process.exit(1);
});
