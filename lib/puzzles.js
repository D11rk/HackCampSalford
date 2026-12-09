// Everything about puzzle types in one place: reading the admin form, saving,
// what the player's phone is allowed to see, and checking an answer.
const db = require('../db/database');

const KINDS = {
  // group: questions (incl. riddles) are asked; puzzles are hands-on
  choice: { group: 'Question', label: 'Multiple choice', hint: 'Players tap one of the answers.' },
  text: { group: 'Question', label: 'Type the answer', hint: 'Players type the answer (capitals and spaces are ignored). Good for riddles.' },
  scramble: { group: 'Puzzle', label: 'Word scramble', hint: 'Players tap the jumbled letters in the right order to spell the word.' },
  order: { group: 'Puzzle', label: 'Put in order', hint: 'Players move the items up and down into the right order.' },
  code: { group: 'Puzzle', label: 'Code lock', hint: 'Players turn the number wheels to the right code, like a padlock.' }
};
const LIMITS = { choiceMax: 10, orderMin: 3, orderMax: 8 };

const clean = (v) => String(v == null ? '' : v).trim();
const norm = (s) => clean(s).toLowerCase().replace(/\s+/g, ' ');
const lettersOnly = (s) => clean(s).toUpperCase().replace(/[^A-Z]/g, '');

// Collect numbered fields (option_0, option_1, ...) in order, skipping blanks
function numbered(body, prefix, max) {
  const out = [];
  for (let i = 0; i < max; i++) {
    const text = clean(body[`${prefix}_${i}`]);
    if (text) out.push({ index: i, text });
  }
  return out;
}

// Read the puzzle part of a form. Returns { puzzle, error }.
function readPuzzle(body) {
  const kind = KINDS[body.kind] ? body.kind : 'choice';
  const p = {
    kind,
    type: kind === 'choice' || kind === 'text' ? 'question' : 'puzzle',
    question_text: clean(body.question_text),
    points: Math.min(1000, Math.max(0, Number.parseInt(body.points, 10) || 0)),
    correct_answer: '',
    items: [] // choice options or order items: { text, correct }
  };
  if (p.question_text.length < 3) return { puzzle: p, error: 'Write the question or clue for the puzzle.' };

  if (kind === 'choice') {
    const opts = numbered(body, 'option', LIMITS.choiceMax);
    if (opts.length < 2) return { puzzle: p, error: 'Multiple choice needs at least 2 answers.' };
    const right = opts.find((o) => String(o.index) === String(body.correct));
    if (!right) return { puzzle: p, error: 'Tick which answer is correct.' };
    p.items = opts.map((o) => ({ text: o.text, correct: o === right }));
    p.correct_answer = right.text;
  } else if (kind === 'text') {
    p.correct_answer = clean(body.correct_answer);
    if (!p.correct_answer) return { puzzle: p, error: 'Enter the correct answer.' };
  } else if (kind === 'scramble') {
    p.correct_answer = lettersOnly(body.scramble_word);
    if (p.correct_answer.length < 3 || p.correct_answer.length > 15) {
      return { puzzle: p, error: 'The scramble word must be 3 to 15 letters (A-Z only).' };
    }
    if (new Set(p.correct_answer).size < 2) return { puzzle: p, error: 'Use a word with at least two different letters.' };
  } else if (kind === 'order') {
    const items = numbered(body, 'order', LIMITS.orderMax);
    if (items.length < LIMITS.orderMin) return { puzzle: p, error: `"Put in order" needs at least ${LIMITS.orderMin} items.` };
    p.items = items.map((o) => ({ text: o.text, correct: false }));
    p.correct_answer = items.map((o) => o.text).join(' > ');
  } else if (kind === 'code') {
    p.correct_answer = clean(body.code);
    if (!/^\d{3,6}$/.test(p.correct_answer)) return { puzzle: p, error: 'The code must be 3 to 6 digits.' };
  }
  return { puzzle: p, error: null };
}

// Insert (or update, when id is given) a puzzle for a location
function savePuzzle(locationId, p, id) {
  if (id) {
    db.prepare(
      'UPDATE questions SET dip_location_id = ?, type = ?, kind = ?, question_text = ?, correct_answer = ?, points = ? WHERE id = ?'
    ).run(locationId, p.type, p.kind, p.question_text, p.correct_answer, p.points, id);
  } else {
    id = db
      .prepare('INSERT INTO questions (dip_location_id, type, kind, question_text, correct_answer, points) VALUES (?,?,?,?,?,?)')
      .run(locationId, p.type, p.kind, p.question_text, p.correct_answer, p.points).lastInsertRowid;
  }
  db.prepare('DELETE FROM answers WHERE question_id = ?').run(id);
  const ins = db.prepare('INSERT INTO answers (question_id, answer_text, is_correct) VALUES (?,?,?)');
  p.items.forEach((it) => ins.run(id, it.text, it.correct ? 1 : 0)); // order items: saved in the right order
  return id;
}

// Turn a saved puzzle back into form fields, for the edit page
function formFromPuzzle(q) {
  const rows = db.prepare('SELECT * FROM answers WHERE question_id = ? ORDER BY id').all(q.id);
  const form = { ...q, kind: q.kind || (rows.length ? 'choice' : 'text') };
  if (form.kind === 'choice') {
    rows.forEach((r, i) => (form[`option_${i}`] = r.answer_text));
    form.correct = rows.findIndex((r) => r.is_correct);
    form.correct_answer = '';
  }
  if (form.kind === 'order') rows.forEach((r, i) => (form[`order_${i}`] = r.answer_text));
  if (form.kind === 'scramble') form.scramble_word = q.correct_answer;
  if (form.kind === 'code') form.code = q.correct_answer;
  if (form.kind !== 'text') form.correct_answer = '';
  return form;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// What the player's phone gets. Never includes the answer.
function playerView(q) {
  const kind = q.kind || 'text';
  const rows = db.prepare('SELECT id, answer_text AS text FROM answers WHERE question_id = ? ORDER BY id').all(q.id);
  const view = { kind, type: q.type, text: q.question_text };
  if (kind === 'choice') view.options = rows;
  if (kind === 'scramble') {
    const letters = q.correct_answer.split('');
    let mixed = shuffle(letters);
    for (let tries = 0; mixed.join('') === q.correct_answer && tries < 20; tries++) mixed = shuffle(letters);
    view.letters = mixed;
  }
  if (kind === 'order') {
    let mixed = shuffle(rows);
    for (let tries = 0; mixed.every((r, i) => r.id === rows[i].id) && tries < 20; tries++) mixed = shuffle(rows);
    view.items = mixed;
  }
  if (kind === 'code') view.digits = q.correct_answer.length;
  return view;
}

// Check a player's answer. Returns { error } or { given, correct }.
function checkAnswer(q, body) {
  const kind = q.kind || 'text';
  const rows = db.prepare('SELECT id, answer_text, is_correct FROM answers WHERE question_id = ? ORDER BY id').all(q.id);

  if (kind === 'choice') {
    const pick = rows.find((r) => String(r.id) === String(body.answer_id));
    if (!pick) return { error: 'Choose an answer.' };
    return { given: pick.answer_text, correct: !!pick.is_correct };
  }
  if (kind === 'order') {
    const ids = clean(body.answer_order).split(',').map((n) => Number.parseInt(n, 10));
    const valid = ids.length === rows.length && rows.every((r) => ids.includes(r.id));
    if (!valid) return { error: 'Put all the items in order first.' };
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.answer_text]));
    return { given: ids.map((i) => byId[i]).join(' > '), correct: ids.every((id, i) => id === rows[i].id) };
  }
  if (kind === 'scramble') {
    const given = lettersOnly(body.answer_text);
    if (given.length !== q.correct_answer.length) return { error: 'Use all the letters.' };
    return { given, correct: given === q.correct_answer };
  }
  if (kind === 'code') {
    const given = clean(body.answer_text);
    if (!/^\d+$/.test(given) || given.length !== q.correct_answer.length) return { error: 'Set every wheel of the lock.' };
    return { given, correct: given === q.correct_answer };
  }
  const given = clean(body.answer_text);
  if (!given) return { error: 'Type your answer.' };
  return { given, correct: norm(given) === norm(q.correct_answer) };
}

module.exports = { KINDS, LIMITS, readPuzzle, savePuzzle, formFromPuzzle, playerView, checkAnswer };
