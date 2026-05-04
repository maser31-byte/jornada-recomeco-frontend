'use strict';

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const db       = require('../db');

const router = express.Router();
const SALT_ROUNDS = 12;
const JWT_SECRET  = process.env.JWT_SECRET || 'dev_secret';

const emailRule    = body('email').isEmail().normalizeEmail().isLength({ max: 255 });
const passwordRule = body('password').isLength({ min: 8, max: 128 })
  .withMessage('Senha deve ter entre 8 e 128 caracteres.');

function validate(req, res) {
  const errs = validationResult(req);
  if (!errs.isEmpty()) {
    res.status(400).json({ errors: errs.array().map(e => e.msg) });
    return false;
  }
  return true;
}

// POST /api/auth/register
router.post('/register', emailRule, passwordRule, (req, res) => {
  if (!validate(req, res)) return;

  const { email, password } = req.body;

  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email já cadastrado.' });
  }

  const id           = uuidv4();
  const passwordHash = bcrypt.hashSync(password, SALT_ROUNDS);

  db.prepare(
    'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, email, passwordHash, Date.now());

  const token = jwt.sign({ userId: id }, JWT_SECRET, { expiresIn: '7d' });
  res.status(201).json({ token, user: { id, email } });
});

// POST /api/auth/login
router.post('/login', emailRule, body('password').notEmpty(), (req, res) => {
  if (!validate(req, res)) return;

  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  // Sempre roda bcrypt para evitar timing attacks (user enumeration)
  const hashToCompare = user ? user.password_hash : '$2a$12$invalidhashfortimingXXXXXXXXXXXXXXXXXXXX';
  const valid = bcrypt.compareSync(password, hashToCompare);

  if (!user || !valid) {
    return res.status(401).json({ error: 'Email ou senha incorretos.' });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, email: user.email } });
});

module.exports = router;
