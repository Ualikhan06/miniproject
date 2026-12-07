require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const HISTORY_FILE = path.join(__dirname, "history.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
  } catch {
    return [];
  }
}

function saveHistory(items) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(items, null, 2), "utf8");
}

const fallbackBase = [
  { keys: ["hello", "hi", "привет", "здравствуй"], reply: "Hello! I'm your English Tutor. Ask me about grammar, tenses, vocabulary, or write a sentence in English so I can check it!" },
  { keys: ["present simple"], reply: "Present Simple используется для регулярных действий и фактов. Формула: V1 (для he/she/it добавляем -s/-es). Пример: She works every day." },
  { keys: ["present continuous"], reply: "Present Continuous описывает действие прямо сейчас. Формула: am/is/are + V-ing. Пример: I am studying English now." },
  { keys: ["past simple"], reply: "Past Simple нужен для завершённых действий в прошлом (yesterday, ago, in 2020). Формула: V2 или V-ed. Пример: We watched a movie yesterday." },
  { keys: ["present perfect"], reply: "Present Perfect связывает прошлое с настоящим (already, just, yet, ever). Формула: have/has + V3. Пример: I have already finished my homework." },
  { keys: ["future simple", "will"], reply: "Future Simple используется для спонтанных решений и прогнозов. Формула: will + V1. Пример: I will call you tomorrow." },
  { keys: ["артикл", "article", "a ", "an ", "the"], reply: "Артикль a/an ставится перед исчисляемыми существительными в ед. ч. впервые (a book, an apple), а the — когда предмет уже известен или уникален (the Sun)." },
  { keys: ["неправильн", "irregular"], reply: "Топ неправильных глаголов: go – went – gone, see – saw – seen, do – did – done, take – took – taken, write – wrote – written." },
  { keys: ["предлог", "in on at", "preposition"], reply: "Предлоги времени: AT — точное время (at 5 pm), ON — дни и даты (on Monday), IN — месяцы, годы, сезоны (in July, in 2026)." },
  { keys: ["much", "many"], reply: "Many используется с исчисляемыми существительными (many books), а Much — с неисчисляемыми (much water, much time)." },
  { keys: ["some", "any"], reply: "Some обычно ставится в утверждениях (I have some money), а Any — в вопросах и отрицаниях (Do you have any questions?)." },
  { keys: ["conditional", "условн"], reply: "First Conditional (реальное условие): If + Present Simple, will + V1. Пример: If it rains, I will stay at home." },
  { keys: ["passive", "пассив"], reply: "Passive Voice образуется по формуле be + V3. Пример: This book was written in 1995." },
  { keys: ["словар", "слова", "vocabulary", "учить"], reply: "Совет по лексике: учи слова в контексте (целыми фразами) по 5–10 штук в день и повторяй через интервальные карточки." },
  { keys: ["проверь", "ошибк", "check"], reply: "Напиши любое предложение на английском, и я проверю грамматику, орфографию и подскажу более естественный вариант!" }
];

function localTutorFallback(message) {
  const text = message.toLowerCase();
  for (const item of fallbackBase) {
    if (item.keys.some((k) => text.includes(k))) {
      return item.reply;
    }
  }
  return "Я бот-репетитор по английскому языку и помогаю только с изучением английского (грамматика, времена, перевод, проверка предложений). Пожалуйста, задай вопрос по английскому языку!";
}

async function askGemini(message, history) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!apiKey || apiKey === "your_api_key_here") {
    return localTutorFallback(message);
  }

  const systemPrompt = `Ты дружелюбный ИИ-репетитор по английскому языку для студентов.
Правила:
1. Отвечай понятно, структурированно и кратко (3–6 предложений), на русском языке с примерами на английском (или на английском, если студент просит попрактиковать диалог).
2. Объясняй грамматику, времена, перевод слов и исправляй ошибки в предложениях студента.
3. Если вопрос вообще не касается английского языка или учёбы, вежливо откажись отвечать и предложи вернуться к теме английского языка.`;

  const recent = history.slice(-6).map((m) => ({
    role: m.sender === "user" ? "user" : "model",
    parts: [{ text: m.text }]
  }));

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [...recent, { role: "user", parts: [{ text: message }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 500 }
      }),
      signal: AbortSignal.timeout(25000)
    }
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
  if (!reply) throw new Error("Empty response");
  return reply;
}

app.get("/api/history", (req, res) => {
  res.json({ history: loadHistory() });
});

app.delete("/api/history", (req, res) => {
  saveHistory([]);
  res.json({ ok: true });
});

app.post("/api/chat", async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) {
    return res.status(400).json({ error: "Сообщение не может быть пустым." });
  }

  const history = loadHistory();
  const userEntry = {
    sender: "user",
    text: message,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  };

  let botReply;
  try {
    botReply = await askGemini(message, history);
  } catch {
    botReply = localTutorFallback(message);
  }

  const botEntry = {
    sender: "bot",
    text: botReply,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  };

  history.push(userEntry, botEntry);
  saveHistory(history);

  res.json({ reply: botReply, time: botEntry.time });
});

app.listen(PORT, () => {
  console.log(`English Tutor Bot запущен: http://localhost:${PORT}`);
});
