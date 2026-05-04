'use strict';

const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const db = require('../db');

const router = express.Router();

const PLUGGY_API    = 'https://api.pluggy.ai';
const CLIENT_ID     = process.env.PLUGGY_CLIENT_ID;
const CLIENT_SECRET = process.env.PLUGGY_CLIENT_SECRET;

// Cache do API key para não chamar /auth a cada request
let _apiKey = null;
let _apiKeyExp = 0;

async function getApiKey() {
  if (_apiKey && Date.now() < _apiKeyExp) return _apiKey;

  const res = await fetch(`${PLUGGY_API}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
  });

  if (!res.ok) throw Object.assign(new Error('Falha ao autenticar com Pluggy.'), { statusCode: 502 });

  const data = await res.json();
  _apiKey    = data.apiKey;
  _apiKeyExp = Date.now() + (data.expiresIn * 1000) - 30_000;
  return _apiKey;
}

function pluggyConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET);
}

// GET /api/pluggy/connect-token — token para abrir o widget no frontend
router.get('/connect-token', requireAuth, async (req, res, next) => {
  if (!pluggyConfigured()) {
    return res.status(503).json({
      error: 'Integração Pluggy não configurada. Adicione PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env',
      docs: 'https://docs.pluggy.ai',
    });
  }

  try {
    const apiKey = await getApiKey();
    const webhook = `${process.env.API_URL || ''}/api/pluggy/webhook`;

    const r = await fetch(`${PLUGGY_API}/connect_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
      body: JSON.stringify({ options: { webhook } }),
    });

    if (!r.ok) throw Object.assign(new Error('Pluggy retornou erro ao gerar token.'), { statusCode: 502 });

    const data = await r.json();
    res.json({ connectToken: data.accessToken });
  } catch (err) { next(err); }
});

// POST /api/pluggy/item — salva item após usuário conectar pelo widget
router.post('/item',
  requireAuth,
  body('itemId').trim().notEmpty().withMessage('itemId obrigatório.'),
  async (req, res, next) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ errors: errs.array().map(e => e.msg) });

    if (!pluggyConfigured()) return res.status(503).json({ error: 'Pluggy não configurado.' });

    try {
      const apiKey = await getApiKey();
      const { itemId } = req.body;

      const r = await fetch(`${PLUGGY_API}/items/${itemId}`, {
        headers: { 'X-API-KEY': apiKey },
      });
      if (!r.ok) throw Object.assign(new Error('Item Pluggy não encontrado.'), { statusCode: 404 });

      const item = await r.json();
      const id = uuidv4();

      db.prepare(
        `INSERT OR REPLACE INTO pluggy_items (id, user_id, item_id, bank_name, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, req.userId, itemId, item.connector?.name || 'Banco', item.status, Date.now());

      // Busca transações imediatamente após conexão
      await syncTransactions(req.userId, itemId, apiKey);

      res.status(201).json({ success: true, bank: item.connector?.name, status: item.status });
    } catch (err) { next(err); }
  }
);

// GET /api/pluggy/accounts — contas conectadas do usuário
router.get('/accounts', requireAuth, (req, res) => {
  const items = db.prepare(
    'SELECT id, item_id, bank_name, status, created_at FROM pluggy_items WHERE user_id = ?'
  ).all(req.userId);
  res.json(items);
});

// DELETE /api/pluggy/accounts/:id — desconectar banco
router.delete('/accounts/:id', requireAuth, async (req, res, next) => {
  const item = db.prepare(
    'SELECT * FROM pluggy_items WHERE id=? AND user_id=?'
  ).get(req.params.id, req.userId);

  if (!item) return res.status(404).json({ error: 'Conta não encontrada.' });

  if (pluggyConfigured()) {
    try {
      const apiKey = await getApiKey();
      await fetch(`${PLUGGY_API}/items/${item.item_id}`, {
        method: 'DELETE',
        headers: { 'X-API-KEY': apiKey },
      });
    } catch (_) { /* Se Pluggy falhar, removemos localmente mesmo assim */ }
  }

  db.prepare('DELETE FROM pluggy_items WHERE id=? AND user_id=?').run(req.params.id, req.userId);
  res.json({ success: true });
});

// POST /api/pluggy/webhook — Pluggy notifica atualizações
router.post('/webhook', express.raw({ type: '*/*' }), async (req, res, next) => {
  let event;
  try {
    event = JSON.parse(req.body.toString());
  } catch (_) {
    return res.sendStatus(400);
  }

  if (event.event !== 'item/updated') return res.sendStatus(200);
  if (!pluggyConfigured()) return res.sendStatus(200);

  try {
    const item = db.prepare('SELECT * FROM pluggy_items WHERE item_id = ?').get(event.itemId);
    if (!item) return res.sendStatus(200);

    const apiKey = await getApiKey();
    await syncTransactions(item.user_id, event.itemId, apiKey);
    res.sendStatus(200);
  } catch (err) { next(err); }
});

// ===== SYNC HELPER =====
async function syncTransactions(userId, itemId, apiKey) {
  const r = await fetch(`${PLUGGY_API}/transactions?itemId=${itemId}&pageSize=500`, {
    headers: { 'X-API-KEY': apiKey },
  });
  if (!r.ok) return;

  const data = await r.json();
  const rows = (data.results || []);

  const insert = db.prepare(
    `INSERT OR IGNORE INTO transactions
       (id, user_id, description, amount, type, category, date, note, source, pluggy_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '', 'pluggy', ?, ?)`
  );

  const insertAll = db.transaction(txs => {
    for (const tx of txs) {
      insert.run(
        uuidv4(), userId,
        tx.description || 'Transação importada',
        Math.abs(tx.amount),
        tx.amount < 0 ? 'expense' : 'income',
        mapCategory(tx.category),
        tx.date.slice(0, 10),
        tx.id,
        Date.now()
      );
    }
  });

  insertAll(rows);
}

const CATEGORY_MAP = {
  FOOD_AND_BEVERAGE: 'Alimentação',
  TRANSPORT:         'Transporte',
  HOME:              'Moradia',
  HEALTHCARE:        'Saúde',
  ENTERTAINMENT:     'Lazer',
  EDUCATION:         'Educação',
  SHOPPING:          'Roupas',
  SUBSCRIPTION:      'Assinaturas',
  INCOME:            'Salário',
  INVESTMENT:        'Investimentos',
};

function mapCategory(cat) {
  return CATEGORY_MAP[cat] || 'Outros';
}

module.exports = router;
