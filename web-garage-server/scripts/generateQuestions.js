require('dotenv').config();
const mongoose = require('mongoose');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const Question = require('../models/Question');
const { QUIZ_TOPICS } = Question;
const { VALID_BANDS } = require('../utils/studentBand');

function parseArgs(argv) {
  const args = {};
  for (const token of argv.slice(2)) {
    if (token.startsWith('--')) {
      const [k, v] = token.slice(2).split('=');
      args[k] = v;
    }
  }
  return {
    topic: args.topic || 'climate',
    band: args.band || 'explorer',
    count: Math.min(20, Math.max(1, Number.parseInt(args.count || '5', 10) || 5)),
  };
}

async function generateQuestions({ topic, band, count }) {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required.');
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required.');
  }
  if (!QUIZ_TOPICS.includes(topic)) {
    throw new Error(`Invalid topic "${topic}". Allowed: ${QUIZ_TOPICS.join(', ')}`);
  }
  if (!VALID_BANDS.includes(band)) {
    throw new Error(`Invalid band "${band}". Allowed: ${VALID_BANDS.join(', ')}`);
  }

  const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: modelName });

  const prompt = `Generate ${count} accurate, unambiguous multiple-choice environmental education questions for Indian students in the "${band}" band (explorer=class 5-8, achiever=class 9-12, innovator=diploma/UG/PG) on topic "${topic}".
Return ONLY a JSON array where each element strictly matches:
{
  "text": { "en": "Question text" },
  "options": [{ "en": "Option 1" }, { "en": "Option 2" }, { "en": "Option 3" }, { "en": "Option 4" }],
  "correctIndex": 0,
  "explanation": { "en": "Clear factual explanation" },
  "subtopic": "short-subtopic-slug",
  "difficulty": 1,
  "source": "Reference or curriculum topic"
}
Rules:
- Exactly 4 distinct options per question; do not use "All of the above" or "Both A and B".
- correctIndex must be 0, 1, 2, or 3.
- difficulty must be 1, 2, or 3.`;

  const result = await model.generateContent(prompt);
  const rawText = await result.response.text();
  const start = rawText.indexOf('[');
  const end = rawText.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Gemini output did not contain a JSON array.');
  }

  const candidates = JSON.parse(rawText.slice(start, end + 1));
  if (!Array.isArray(candidates)) {
    throw new Error('Parsed Gemini output is not an array.');
  }

  await mongoose.connect(process.env.MONGO_URI);
  await Question.init();

  let saved = 0;
  let duplicates = 0;
  let invalid = 0;

  for (const item of candidates) {
    const questionText = item?.text?.en?.trim();
    if (!questionText) {
      invalid += 1;
      continue;
    }

    const exists = await Question.findOne({ 'text.en': questionText }).select('_id');
    if (exists) {
      duplicates += 1;
      continue;
    }

    try {
      await Question.create({
        text: { en: questionText },
        options: Array.isArray(item.options) ? item.options : [],
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        topic,
        subtopic: item.subtopic || '',
        bands: [band],
        difficulty: [1, 2, 3].includes(item.difficulty) ? item.difficulty : 1,
        source: item.source || `gemini:${modelName}`,
        reviewed: false,
      });
      saved += 1;
    } catch (err) {
      if (err.code === 11000) {
        duplicates += 1;
      } else {
        invalid += 1;
        console.warn(`Rejected invalid candidate "${questionText}": ${err.message}`);
      }
    }
  }

  console.log(
    `Generated with ${modelName}: ${candidates.length} candidates -> Saved (reviewed:false): ${saved}, Duplicates: ${duplicates}, Invalid: ${invalid}`
  );
  await mongoose.disconnect();
}

if (require.main === module) {
  const opts = parseArgs(process.argv);
  generateQuestions(opts).catch(async (err) => {
    console.error('Question generation failed:', err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = { generateQuestions };
