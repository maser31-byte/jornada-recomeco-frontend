'use strict';

const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const db = require('../db');

const router = express.Router();

const VALID_TYPES = ['income', 'expense'];
const VALID_CATEGORIES = [
  'Alimentação','Transporte','Moradia','Saúde','Lazer','Educação',
  'Roupas','Assinaturas','Mercado','Restaurante','Salário','Freelance',
  'Investimentos','Aluguel recebido','Presente','Reembolso','Outros',
];

const txRules = [
  body('description').trim().escape().isLength({ min: 1, max: 200 }).withMessage('Descrição inválida.'),
  body('amount').isFloat({ min: 0.01, max: 9_999_999.99 }).withMessage('Valor inválido.'),
  body('type').isIn(VALID_TYPES).withMessage('Tipo deve ser income ou expense.'),
  body('category').isIn(VALID_CATEGORIES).withMessage('Categoria inválida.'),
  body('date').isISO8601().withMessage('Data inválida (use YYYY-MM-DD).'),
  body('note').optional().trim().escape().isLength({ max: 500 }),
];

function validate(req, res) {
  const errs = validationResult(req);
  if (!errs.isEmpty()) {
    res.status(400).json({ errors: errs.array().map(e => e.msg) });
    return false;
  }
  return true;
}

// GET /api/transactions
router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(
    `SELECT id, description, amount, type, category, date, note, source, created_at
     FROM transactions WHERE user_id = ? ORDER BY date DESC, created_at DESC`
  ).all(req.userId);
  res.json(rows);
});

// POST /api/transactions
router.post('/', requireAuth, txRules, (req, res) => {
  if (!validate(req, res)) return;

  const { description, amount, type, category, date, note } = req.body;
  const id      = uuidv4();
  const dateStr = date.slice(0, 10);

  db.prepare(
    `INSERT INTO transactions
       (id, user_id, description, amount, type, category, date, note, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)`
  ).run(id, req.userId, description, amount, type, category, dateStr, note || '', Date.now());

  res.status(201).json({ id, description, amount, type, category, date: dateStr, note: note || '' });
});

// PUT /api/transactions/:id
router.put('/:id', requireAuth, param('id').isUUID(), txRules, (req, res) => {
  if (!validate(req, res)) return;

  const { description, amount, type, category, date, note } = req.body;
  const result = db.prepare(
    `UPDATE transactions
     SET description=?, amount=?, type=?, category=?, date=?, note=?
     WHERE id=? AND user_id=?`
  ).run(description, amount, type, category, date.slice(0, 10), note || '', req.params.id, req.userId);

  if (result.changes === 0) return res.status(404).json({ error: 'Transação não encontrada.' });
  res.json({ success: true });
});

// DELETE /api/transactions/:id
router.delete('/:id', requireAuth, param('id').isUUID(), (req, res) => {
  if (!validate(req, res)) return;

  const result = db.prepare(
    'DELETE FROM transactions WHERE id=? AND user_id=?'
  ).run(req.params.id, req.userId);

  if (result.changes === 0) return res.status(404).json({ error: 'Transação não encontrada.' });
  res.json({ success: true });
});

module.exports = router;
