require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const studyConfig = require('../config/study');
const games = require('../config/games');
const { VALID_BANDS } = require('../utils/studentBand');
const StudyChapter = require('../models/StudyChapter');
const StudyCard = require('../models/StudyCard');

const gamesById = new Map(games.map((g) => [g.id, g]));
const VALID_BAND_SET = new Set(VALID_BANDS);
const KNOWN_SOURCE_KEYS = new Set([
  'chunk_id',
  'chunkId',
  'breadcrumb',
  'headingPath',
  'heading_path',
  'page_start',
  'pageStart',
  'page_end',
  'pageEnd',
]);

function normalizeLocalized(value, { required = false } = {}) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (required && !trimmed) return null;
    return { en: trimmed, te: '', hi: '' };
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const en = typeof value.en === 'string' ? value.en.trim() : '';
    const te = typeof value.te === 'string' ? value.te.trim() : '';
    const hi = typeof value.hi === 'string' ? value.hi.trim() : '';
    if (required && !en) return null;
    return { en, te, hi };
  }
  if (required) return null;
  return { en: '', te: '', hi: '' };
}

function toNumberOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function normalizeSource(entry, warnings, label) {
  if (typeof entry === 'string') {
    return {
      pageStart: null,
      pageEnd: null,
      headingPath: entry.trim(),
      chunkId: '',
    };
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`${label}: source entry must be an object or string.`);
  }

  const extraKeys = Object.keys(entry).filter((k) => !KNOWN_SOURCE_KEYS.has(k));
  let raw;
  if (extraKeys.length > 0) {
    raw = {};
    for (const k of extraKeys) {
      raw[k] = entry[k];
    }
    warnings.push(`${label}: unmapped source fields [${extraKeys.join(', ')}] stored in sources.raw.`);
  }

  return {
    pageStart: toNumberOrNull(entry.page_start ?? entry.pageStart),
    pageEnd: toNumberOrNull(entry.page_end ?? entry.pageEnd),
    headingPath: String(entry.breadcrumb || entry.headingPath || entry.heading_path || '').trim(),
    chunkId: String(entry.chunk_id || entry.chunkId || '').trim(),
    ...(raw ? { raw } : {}),
  };
}

function computeContentHash(normalizedCard) {
  const payload = {
    order: normalizedCard.order,
    title: normalizedCard.title,
    hook: normalizedCard.hook,
    keyIdea: normalizedCard.keyIdea,
    localExample: normalizedCard.localExample,
    mcqs: normalizedCard.mcqs,
    sources: normalizedCard.sources,
    gameId: normalizedCard.gameId,
    band: normalizedCard.band,
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function validateAndNormalizeChapterPayload(raw, fileName, options = {}) {
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${fileName}: root JSON value must be an object.`);
  }

  const documentId = String(raw.chapter_id || raw.document_id || raw.documentId || '').trim();
  if (!documentId) {
    throw new Error(`${fileName}: missing required chapter_id / document_id.`);
  }

  const rawTitle = normalizeLocalized(raw.chapter ?? raw.title, { required: true });
  if (!rawTitle) {
    throw new Error(`${fileName}: missing required chapter title.`);
  }

  const band = String(raw.band || '').trim().toLowerCase();
  if (!VALID_BAND_SET.has(band)) {
    throw new Error(`${fileName}: invalid or missing band "${raw.band}". Expected one of: ${VALID_BANDS.join(', ')}.`);
  }

  const classLevel = toNumberOrNull(raw.class_level ?? raw.classLevel);
  if (classLevel !== null && (!Number.isInteger(classLevel) || classLevel < 1)) {
    throw new Error(`${fileName}: invalid class_level "${raw.class_level ?? raw.classLevel}".`);
  }

  if (!Array.isArray(raw.cards)) {
    throw new Error(`${fileName}: "cards" must be an array.`);
  }
  if (raw.cards.length === 0) {
    warnings.push(`${fileName}: 0 cards yet (skipped empty chapter file).`);
  }

  const metaOverride = studyConfig.CHAPTER_METADATA_OVERRIDES[documentId] || {};
  const subject = String(
    options.subjectOverride ?? raw.subject ?? metaOverride.subject ?? ''
  ).trim();
  const textbook = String(
    options.textbookOverride ?? raw.textbook ?? metaOverride.textbook ?? ''
  ).trim();

  const seenCardIdsInFile = new Set();
  const seenOrdersInFile = new Set();
  const normalizedCards = [];

  for (let i = 0; i < raw.cards.length; i += 1) {
    const rawCard = raw.cards[i];
    const cardNum = i + 1;
    const rawId = rawCard && typeof rawCard === 'object' ? (rawCard.card_id || rawCard.cardId) : '';
    const cardLabel = `${fileName} card #${cardNum}${rawId ? ` (${rawId})` : ''}`;

    if (!rawCard || typeof rawCard !== 'object' || Array.isArray(rawCard)) {
      throw new Error(`${cardLabel}: card entry must be an object.`);
    }

    const cardId = String(rawCard.card_id || rawCard.cardId || '').trim();
    if (!cardId) {
      throw new Error(`${cardLabel}: missing required card_id.`);
    }
    if (seenCardIdsInFile.has(cardId)) {
      throw new Error(`${cardLabel}: duplicate card_id "${cardId}" within file.`);
    }
    seenCardIdsInFile.add(cardId);

    const cardChapterId = String(rawCard.chapter_id || rawCard.document_id || documentId).trim();
    if (cardChapterId !== documentId) {
      throw new Error(`${cardLabel}: card chapter_id "${cardChapterId}" does not match chapter "${documentId}".`);
    }

    const cardBand = String(rawCard.band || band).trim().toLowerCase();
    if (!VALID_BAND_SET.has(cardBand)) {
      throw new Error(`${cardLabel}: invalid band "${rawCard.band}".`);
    }

    const order = rawCard.order;
    if (!Number.isInteger(order) || order < 1) {
      throw new Error(`${cardLabel}: order must be a positive integer (got ${JSON.stringify(order)}).`);
    }
    if (seenOrdersInFile.has(order)) {
      throw new Error(`${cardLabel}: duplicate order ${order} within chapter "${documentId}".`);
    }
    seenOrdersInFile.add(order);

    const title = normalizeLocalized(rawCard.title, { required: true });
    if (!title) {
      throw new Error(`${cardLabel}: missing required non-empty title.`);
    }
    const hook = normalizeLocalized(rawCard.hook, { required: true });
    if (!hook) {
      throw new Error(`${cardLabel}: missing required non-empty hook.`);
    }
    const keyIdea = normalizeLocalized(rawCard.key_idea ?? rawCard.keyIdea, { required: true });
    if (!keyIdea) {
      throw new Error(`${cardLabel}: missing required non-empty key_idea.`);
    }
    const localExample = normalizeLocalized(rawCard.local_example ?? rawCard.localExample, { required: false });

    const rawMcqs = rawCard.check ?? rawCard.mcqs;
    if (!Array.isArray(rawMcqs) || rawMcqs.length === 0) {
      throw new Error(`${cardLabel}: missing or empty check/mcqs array.`);
    }

    const mcqs = rawMcqs.map((q, qi) => {
      const qLabel = `${cardLabel} MCQ #${qi + 1}`;
      if (!q || typeof q !== 'object' || Array.isArray(q)) {
        throw new Error(`${qLabel}: MCQ entry must be an object.`);
      }
      const question = typeof q.question === 'string' ? q.question.trim() : '';
      if (!question) {
        throw new Error(`${qLabel}: missing question text.`);
      }
      if (!Array.isArray(q.options) || q.options.length < 2) {
        throw new Error(`${qLabel}: options must be an array with at least 2 choices.`);
      }
      const cleanedOptions = q.options.map((opt, oi) => {
        if (typeof opt !== 'string' || !opt.trim()) {
          throw new Error(`${qLabel}: option #${oi + 1} must be a non-empty string.`);
        }
        return opt.trim();
      });
      const correctIndex = q.correctIndex ?? q.correct_index;
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= cleanedOptions.length) {
        throw new Error(
          `${qLabel}: invalid correctIndex ${JSON.stringify(correctIndex)} for ${cleanedOptions.length} options.`
        );
      }
      const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
      if (!explanation) {
        throw new Error(`${qLabel}: missing explanation.`);
      }
      return {
        question,
        options: cleanedOptions,
        correctIndex,
        explanation,
      };
    });

    const rawSources = rawCard.sources ?? rawCard.passages ?? [];
    if (!Array.isArray(rawSources)) {
      throw new Error(`${cardLabel}: sources/passages must be an array.`);
    }
    const sources = rawSources.map((src) => normalizeSource(src, warnings, cardLabel));

    const requestedGameId = rawCard.do_next?.game_id ?? rawCard.game ?? rawCard.gameId ?? null;
    let gameId = null;
    if (requestedGameId !== null && requestedGameId !== undefined && String(requestedGameId).trim() !== '') {
      const candidate = String(requestedGameId).trim();
      const gameDef = gamesById.get(candidate);
      if (!gameDef) {
        warnings.push(`${cardLabel}: unknown game_id "${candidate}" not in game registry; set gameId to null.`);
      } else if (!gameDef.bands.includes(cardBand)) {
        warnings.push(
          `${cardLabel}: game_id "${candidate}" is not enabled for band "${cardBand}"; set gameId to null.`
        );
      } else {
        gameId = candidate;
      }
    }

    const reviewed = Boolean(rawCard.reviewed === true);

    const normalized = {
      documentId,
      cardId,
      order,
      title,
      hook,
      keyIdea,
      localExample,
      mcqs,
      sources,
      gameId,
      band: cardBand,
      reviewed,
    };
    normalized.contentHash = computeContentHash(normalized);
    normalizedCards.push(normalized);
  }

  return {
    chapter: {
      documentId,
      title: rawTitle.en,
      subject,
      classLevel,
      band,
      textbook,
      sourceMeta: {
        model: typeof raw.model === 'string' ? raw.model : '',
        generatedAt: raw.generated_at ? new Date(raw.generated_at) : null,
        sourceStatus: typeof raw.status === 'string' ? raw.status : '',
        totalSourceChunks: toNumberOrNull(raw.total_source_chunks) || 0,
      },
    },
    cards: normalizedCards,
    warnings,
  };
}

function resolveInputFiles({ dirPath, filePath, files }) {
  if (Array.isArray(files) && files.length > 0) {
    return files.map((f) => path.resolve(f));
  }
  if (filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Study cards file not found: ${resolved}`);
    }
    return [resolved];
  }
  let targetDir = dirPath ? path.resolve(dirPath) : null;
  if (!targetDir) {
    targetDir = studyConfig.DEFAULT_STUDY_CARDS_DIRS.find((candidate) => fs.existsSync(candidate)) || null;
  }
  if (!targetDir || !fs.existsSync(targetDir)) {
    throw new Error('Could not locate a study_cards directory. Pass --dir <path> or --file <path>.');
  }
  const entries = fs
    .readdirSync(targetDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join(targetDir, f));
  if (entries.length === 0) {
    throw new Error(`No .json files found in ${targetDir}`);
  }
  return entries;
}

async function importStudyCards(options = {}) {
  const {
    dirPath,
    filePath,
    files,
    dryRun = false,
    publishAll = false,
    subjectOverride,
    textbookOverride,
    logger = console,
  } = options;

  const targetFiles = resolveInputFiles({ dirPath, filePath, files });
  const parsedChapters = [];
  const allWarnings = [];
  const globalSeenCardIds = new Map();
  let invalidCount = 0;
  const validationErrors = [];

  for (const fullPath of targetFiles) {
    const baseName = path.basename(fullPath);
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const rawJson = JSON.parse(content);
      const normalized = validateAndNormalizeChapterPayload(rawJson, baseName, {
        subjectOverride,
        textbookOverride,
      });

      for (const card of normalized.cards) {
        if (globalSeenCardIds.has(card.cardId)) {
          throw new Error(
            `${baseName}: duplicate card_id "${card.cardId}" already declared in ${globalSeenCardIds.get(card.cardId)}.`
          );
        }
        globalSeenCardIds.set(card.cardId, baseName);
      }

      allWarnings.push(...normalized.warnings);
      if (normalized.cards.length > 0) {
        parsedChapters.push({ fileName: baseName, ...normalized });
      }
    } catch (err) {
      invalidCount += 1;
      validationErrors.push(err.message);
    }
  }

  if (validationErrors.length > 0) {
    const err = new Error(`Study cards validation failed:\n- ${validationErrors.join('\n- ')}`);
    err.summary = {
      filesProcessed: targetFiles.length,
      created: 0,
      updated: 0,
      skipped: 0,
      invalid: invalidCount,
      warnings: allWarnings,
      dryRun,
    };
    throw err;
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const entry of parsedChapters) {
    const { chapter: chapterData, cards } = entry;

    let chapterDoc = await StudyChapter.findOne({ documentId: chapterData.documentId });
    if (!chapterDoc && !dryRun) {
      chapterDoc = await StudyChapter.create({
        ...chapterData,
        cardCount: cards.length,
        publishedCardCount: 0,
        status: 'draft',
      });
    }

    const existingCards = chapterDoc
      ? await StudyCard.find({ cardId: { $in: cards.map((c) => c.cardId) } })
      : [];
    const existingByCardId = new Map(existingCards.map((c) => [c.cardId, c]));

    // Temporarily move orders for cards whose order changed to avoid unique { chapter, order } collisions mid-loop
    if (!dryRun && chapterDoc) {
      const changedOrderIds = [];
      for (const card of cards) {
        const existing = existingByCardId.get(card.cardId);
        if (existing && existing.order !== card.order) {
          changedOrderIds.push(existing._id);
        }
      }
      if (changedOrderIds.length > 0) {
        for (const id of changedOrderIds) {
          await StudyCard.updateOne({ _id: id }, { $inc: { order: 100000 } });
        }
      }
    }

    for (const card of cards) {
      const existing = existingByCardId.get(card.cardId);
      if (existing && existing.documentId !== card.documentId) {
        throw new Error(
          `${entry.fileName}: card_id "${card.cardId}" already belongs to chapter "${existing.documentId}".`
        );
      }
      const effectiveReviewed = Boolean(card.reviewed || existing?.reviewed);
      const nextStatus = publishAll || effectiveReviewed ? 'published' : 'draft';

      if (!existing) {
        created += 1;
        if (!dryRun) {
          await StudyCard.create({
            chapter: chapterDoc._id,
            documentId: card.documentId,
            cardId: card.cardId,
            order: card.order,
            title: card.title,
            hook: card.hook,
            keyIdea: card.keyIdea,
            localExample: card.localExample,
            mcqs: card.mcqs,
            sources: card.sources,
            gameId: card.gameId,
            band: card.band,
            reviewed: effectiveReviewed,
            status: nextStatus,
            version: 1,
            contentHash: card.contentHash,
            importedAt: new Date(),
          });
        }
        continue;
      }

      const contentChanged = existing.contentHash !== card.contentHash;
      const metadataChanged =
        existing.reviewed !== effectiveReviewed ||
        existing.status !== nextStatus;

      if (!contentChanged && !metadataChanged) {
        skipped += 1;
        continue;
      }

      updated += 1;
      if (!dryRun) {
        const nextVersion = contentChanged ? (existing.version || 1) + 1 : existing.version || 1;
        await StudyCard.updateOne(
          { _id: existing._id },
          {
            $set: {
              chapter: chapterDoc._id,
              documentId: card.documentId,
              order: card.order,
              title: card.title,
              hook: card.hook,
              keyIdea: card.keyIdea,
              localExample: card.localExample,
              mcqs: card.mcqs,
              sources: card.sources,
              gameId: card.gameId,
              band: card.band,
              reviewed: effectiveReviewed,
              status: nextStatus,
              version: nextVersion,
              contentHash: card.contentHash,
              importedAt: new Date(),
            },
          }
        );
      }
    }

    if (!dryRun && chapterDoc) {
      const totalCardsInChapter = await StudyCard.countDocuments({ chapter: chapterDoc._id });
      const publishedInChapter = await StudyCard.countDocuments({
        chapter: chapterDoc._id,
        status: 'published',
      });
      await StudyChapter.updateOne(
        { _id: chapterDoc._id },
        {
          $set: {
            title: chapterData.title,
            subject: chapterData.subject || chapterDoc.subject || '',
            classLevel: chapterData.classLevel ?? chapterDoc.classLevel,
            band: chapterData.band,
            textbook: chapterData.textbook || chapterDoc.textbook || '',
            cardCount: totalCardsInChapter,
            publishedCardCount: publishedInChapter,
            status: publishAll || publishedInChapter > 0 ? 'published' : 'draft',
            sourceMeta: chapterData.sourceMeta,
          },
        }
      );
    }
  }

  const summary = {
    filesProcessed: parsedChapters.length,
    created,
    updated,
    skipped,
    invalid: invalidCount,
    warnings: allWarnings,
    dryRun,
  };

  if (logger && typeof logger.log === 'function') {
    logger.log(
      `[importStudyCards] ${dryRun ? '(DRY RUN) ' : ''}files=${summary.filesProcessed}, created=${summary.created}, updated=${summary.updated}, skipped=${summary.skipped}, invalid=${summary.invalid}`
    );
    for (const w of summary.warnings) {
      logger.warn(`[importStudyCards] WARNING: ${w}`);
    }
  }

  return summary;
}

function parseCliArgs(argv) {
  const opts = { dryRun: false, publishAll: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--publish-all') opts.publishAll = true;
    else if (arg === '--dir' && argv[i + 1]) opts.dirPath = argv[++i];
    else if (arg === '--file' && argv[i + 1]) opts.filePath = argv[++i];
    else if (arg === '--subject' && argv[i + 1]) opts.subjectOverride = argv[++i];
    else if (arg === '--textbook' && argv[i + 1]) opts.textbookOverride = argv[++i];
  }
  return opts;
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }
  const opts = parseCliArgs(process.argv.slice(2));
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([StudyChapter.init(), StudyCard.init()]);
  try {
    await importStudyCards(opts);
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = {
  importStudyCards,
  validateAndNormalizeChapterPayload,
  computeContentHash,
  parseCliArgs,
};
