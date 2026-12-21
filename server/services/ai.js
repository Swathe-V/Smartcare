const T = require('../utils/time');

// ---------- one LLM, two possible providers ----------
async function callLLM({ system, prompt, json = false }) {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    if (provider === 'openai') {
      if (!process.env.OPENAI_API_KEY) throw Object.assign(new Error('OPENAI_API_KEY not set'), { code: 'NO_KEY' });
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini', temperature: 0.2,
          messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      if (!r.ok) throw new Error(`OpenAI ${r.status}`);
      return (await r.json()).choices?.[0]?.message?.content || '';
    }
    if (!process.env.GEMINI_API_KEY) throw Object.assign(new Error('GEMINI_API_KEY not set'), { code: 'NO_KEY' });
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
    });
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    return ((await r.json()).candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  } finally {
    clearTimeout(timer);
  }
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// ---------- Feature 1: appointment assistant (extract scheduling preferences only; NO diagnosis) ----------
function fallbackIntent(message, departments, today) {
  const m = message.toLowerCase();
  const rules = [
    [/fever|cold|cough|flu|headache|body ?ache|checkup|check-up|general|weakness|sore throat/, 'General Medicine'],
    [/heart|chest|palpitation|blood pressure|\bbp\b|cardio/, 'Cardiology'],
    [/child|kid|baby|infant|toddler|pediatric|paediatric/, 'Pediatrics'],
    [/bone|joint|knee|fracture|back pain|shoulder|ortho|sprain/, 'Orthopedics'],
    [/skin|rash|acne|itch|derma|hair|allerg/, 'Dermatology'],
  ];
  let department = null;
  for (const [re, name] of rules) {
    const hit = departments.find((d) => d.toLowerCase() === name.toLowerCase());
    if (re.test(m) && hit) { department = hit; break; }
  }
  if (!department) department = departments.find((d) => m.includes(d.toLowerCase())) || null;
  let date = today;
  if (/day after tomorrow/.test(m)) date = T.addDays(today, 2);
  else if (/tomorrow/.test(m)) date = T.addDays(today, 1);
  else if (!/today|tonight/.test(m)) {
    const wd = DAY_NAMES.findIndex((n) => m.includes(n));
    if (wd >= 0) { let diff = (wd - T.weekday(today) + 7) % 7; if (diff === 0) diff = 7; date = T.addDays(today, diff); }
  }
  const preferredTime = /morning/.test(m) ? 'morning' : /afternoon/.test(m) ? 'afternoon' : /evening|night/.test(m) ? 'evening' : 'any';
  return { department, date, preferredTime };
}

async function interpretRequest(message, departments) {
  const today = T.todayStr();
  const weekdayName = DAY_NAMES[T.weekday(today)];
  try {
    const raw = await callLLM({
      json: true,
      system: 'You are a scheduling assistant for a hospital appointment system. Extract booking preferences ONLY. Never diagnose, never give medical advice. Pick the most suitable department from the provided list for the reason the patient mentions (routing only). Reply with JSON only: {"department": <exact name from list or null>, "date": "YYYY-MM-DD" or null, "preferredTime": "morning"|"afternoon"|"evening"|"any"}.',
      prompt: `Today is ${today} (${weekdayName}). Departments: ${JSON.stringify(departments)}.\nPatient request: """${message}"""`,
    });
    const p = JSON.parse(raw.replace(/```json|```/g, '').trim());
    return {
      source: 'ai',
      intent: {
        department: departments.find((d) => d.toLowerCase() === String(p.department || '').toLowerCase()) || null,
        date: T.isValidDate(p.date) ? p.date : today,
        preferredTime: ['morning', 'afternoon', 'evening', 'any'].includes(p.preferredTime) ? p.preferredTime : 'any',
      },
    };
  } catch (e) {
    if (e.code !== 'NO_KEY') console.warn('AI assistant fallback:', e.message);
    return { source: 'rules', intent: fallbackIntent(message, departments, today) };
  }
}

// ---------- Feature 2: queue insight (only real statistics go in) ----------
function fallbackInsight(s) {
  const peak = [...s.hourly].sort((a, b) => b.count - a.count)[0];
  const busiest = s.byDepartment[0];
  return `Over the last ${s.range.days} days there were ${s.totals.appointments} appointments with an average waiting time of ${s.totals.avgWait} minutes. ` +
    `${peak ? `The busiest hour was ${peak.hour}. ` : ''}${busiest ? `${busiest.department} had the highest load (${busiest.count} appointments). ` : ''}` +
    `${s.totals.noShow} appointments were no-shows (${s.totals.noShowRate}%) and ${s.totals.cancelled} were cancelled.`;
}

async function queueInsight(stats, today) {
  try {
    const text = await callLLM({
      system: 'You are an operations analyst for a hospital queue system. Write a concise 2-3 sentence insight for administrators using ONLY the numbers provided. Mention the peak hour, waiting time, and no-shows, and give one practical suggestion. Do not invent numbers. No medical advice.',
      prompt: `Statistics (JSON):\n${JSON.stringify({ today, week: stats.week, todaySummary: stats.today })}`,
    });
    if (text.trim()) return { source: 'ai', insight: text.trim() };
    throw new Error('empty');
  } catch (e) {
    if (e.code !== 'NO_KEY') console.warn('AI insight fallback:', e.message);
    return { source: 'rules', insight: fallbackInsight(stats.week) };
  }
}

module.exports = { interpretRequest, queueInsight };
