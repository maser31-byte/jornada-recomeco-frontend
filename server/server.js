'use strict';

require('dotenv').config();
const express = require('express');
const helmet  = require('helmet');
const rateLimit = require('express-rate-limit');
const cors    = require('cors');
const hpp     = require('hpp');

const app = express();

// ===== TRUST PROXY (nginx / Cloudflare) =====
app.set('trust proxy', 1);

// ===== HELMET — security headers =====
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", 'cdn.jsdelivr.net', 'fonts.googleapis.com'],
      styleSrc:    ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
      fontSrc:     ["'self'", 'fonts.gstatic.com'],
      imgSrc:      ["'self'", 'data:'],
      connectSrc:  ["'self'"],
      frameSrc:    ["'none'"],
      objectSrc:   ["'none'"],
      baseUri:     ["'self'"],
    },
  },
  hsts: {
    maxAge: 31536000,        // 1 ano
    includeSubDomains: true,
    preload: true,
  },
  frameguard:           { action: 'deny' },
  noSniff:              true,
  xssFilter:            true,
  referrerPolicy:       { policy: 'strict-origin-when-cross-origin' },
  permittedCrossDomainPolicies: { permittedPolicies: 'none' },
}));

// ===== HPP — HTTP Parameter Pollution protection =====
app.use(hpp());

// ===== CORS =====
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map(s => s.trim());

app.use(cors({
  origin(origin, cb) {
    // Permite requests sem origin (ex: curl, Postman em dev) apenas fora de produção
    if (!origin && process.env.NODE_ENV !== 'production') return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    cb(Object.assign(new Error('Origem não permitida pelo CORS.'), { statusCode: 403 }));
  },
  methods:     ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  maxAge:      600, // cache preflight por 10 min
}));

// ===== BODY PARSING — limite de tamanho (anti-DoS) =====
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ===== RATE LIMITING =====
// Geral: 100 req / 15 min por IP
app.use('/api/', rateLimit({
  windowMs:       15 * 60 * 1000,
  max:            100,
  standardHeaders: true,
  legacyHeaders:  false,
  message:        { error: 'Muitas requisições. Tente novamente em 15 minutos.' },
  skip: (req) => req.path === '/health',
}));

// Autenticação: 5 req / 15 min por IP (brute-force protection)
app.use('/api/auth/', rateLimit({
  windowMs:       15 * 60 * 1000,
  max:            5,
  standardHeaders: true,
  legacyHeaders:  false,
  message:        { error: 'Muitas tentativas. Tente novamente em 15 minutos.' },
}));

// ===== ROUTES =====
app.use('/api/auth',         require('./routes/auth'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/pluggy',       require('./routes/pluggy'));

// Health check (sem rate limit)
app.get('/health', (req, res) =>
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
);

// ===== 404 =====
app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
});

// ===== GLOBAL ERROR HANDLER — nunca vaza stack trace =====
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.statusCode || err.status || 500;

  if (process.env.NODE_ENV !== 'test') {
    console.error(`[${new Date().toISOString()}] ${status} — ${err.message}`);
  }

  res.status(status).json({
    error: status >= 500 ? 'Erro interno do servidor.' : err.message,
  });
});

// ===== START =====
const PORT = process.env.PORT || 3001;

if (require.main === module) {
  app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
}

module.exports = app;
