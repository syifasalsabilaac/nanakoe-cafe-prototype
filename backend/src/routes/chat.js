'use strict';
const express = require('express');
const crypto = require('node:crypto');
const Joi = require('joi');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const { validate, asyncH, ApiError, notFound } = require('../middleware/http');

const r = express.Router();
const limiter = rateLimit({ windowMs: 60 * 1000, limit: config.isTest ? 1000 : 15, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: { code: 'RATE_LIMIT', message: 'Terlalu banyak pertanyaan. Tunggu sebentar ya.' } }) });

/** Panggil layanan Gen AI (FastAPI). Frontend TIDAK pernah memanggil layanan AI langsung. */
async function callAi(message, history) {
  const res = await fetch(`${config.aiServiceUrl}/v1/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(config.aiServiceKey ? { 'X-API-Key': config.aiServiceKey } : {}) },
    body: JSON.stringify({ message, history }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`AI ${res.status}`);
  return res.json();
}

async function ownSession(id, user) {
  const s = await db.get('SELECT * FROM chat_sessions WHERE id = ?', [id]);
  if (!s) return null;
  if (s.user_id && (!user || user.id !== s.user_id)) return null;
  return s;
}

r.post('/chat', limiter, validate(Joi.object({
  message: Joi.string().trim().min(1).max(500).required().messages({ 'string.empty': 'Pertanyaan kosong.', 'string.max': 'Pertanyaan maksimal 500 karakter.' }),
  session_id: Joi.string().guid({ version: 'uuidv4' }).allow(null, ''),
})), asyncH(async (req, res) => {
  let session = req.body.session_id ? await ownSession(req.body.session_id, req.user) : null;
  if (!session) {
    const id = crypto.randomUUID();
    await db.run('INSERT INTO chat_sessions (id, user_id) VALUES (?, ?)', [id, req.user ? req.user.id : null]);
    session = { id };
  }
  const history = (await db.all('SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY id DESC LIMIT 6', [session.id])).reverse();
  await db.run("INSERT INTO chat_messages (session_id, role, content) VALUES (?, 'user', ?)", [session.id, req.body.message]);
  const t0 = Date.now();
  let ai;
  try {
    ai = await callAi(req.body.message, history);
  } catch (e) {
    throw new ApiError(503, 'AI_UNAVAILABLE', 'Asisten sedang tidak tersedia. Coba lagi sebentar, atau hubungi cafe via WhatsApp.');
  }
  const latency = Date.now() - t0;
  await db.run("INSERT INTO chat_messages (session_id, role, content, intent, source, latency_ms) VALUES (?, 'assistant', ?, ?, ?, ?)",
    [session.id, ai.answer, ai.intent || null, ai.source || null, latency]);
  res.json({ data: { session_id: session.id, answer: ai.answer, intent: ai.intent, source: ai.source, suggestions: ai.suggestions || [] } });
}));

r.get('/chat/:id', asyncH(async (req, res) => {
  const s = await ownSession(String(req.params.id), req.user);
  if (!s) throw notFound('Percakapan tidak ditemukan.');
  res.json({ data: await db.all('SELECT role, content, created_at FROM chat_messages WHERE session_id = ? ORDER BY id', [s.id]) });
}));

module.exports = { router: r };
