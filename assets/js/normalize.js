/* Bod'Tests : comprend les fichiers JSON, même s'ils ne suivent pas exactement le format conseillé.
   Le professeur peut déposer ce que Claude a généré tel quel : les noms de champs courants sont reconnus
   (question/q/prompt, options/choices/answers, correct/answer/correctAnswer, term/definition, front/back…),
   et les blocs ```json … ``` copiés depuis une conversation sont nettoyés.
   Ce fichier sert aussi au script scripts/build-manifest.mjs (Node). */
(function (root) {
  const str = v => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" ? String(v) : (v.text || v.label || v.value || ""));
  const pick = (o, keys) => { for (const k of keys) if (o && o[k] != null && o[k] !== "") return o[k]; };
  const arr = (o, keys) => { const v = pick(o, keys); return Array.isArray(v) ? v : null; };

  function parse(text) {
    let t = String(text).replace(/^﻿/, "").trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    if (!/^[\[{]/.test(t)) { const i = t.search(/[\[{]/); if (i >= 0) t = t.slice(i); }
    return JSON.parse(t);
  }

  function typeOf(d) {
    const t = String(pick(d, ["type", "kind", "format", "category"]) || "").toLowerCase();
    if (/quiz|test|qcm|exam|mcq/.test(t)) return "quiz";
    if (/flash|card|carte|deck|vocab/.test(t)) return "flashcards";
    if (/lesson|le[cç]on|course|cours|lecture|notes/.test(t)) return "lesson";
    if (arr(d, ["questions", "quiz", "qcm"])) return "quiz";
    if (arr(d, ["cards", "flashcards", "deck", "words", "vocabulary"])) return "flashcards";
    if (arr(d, ["sections", "parts", "chapters"]) || typeof pick(d, ["content", "text", "body", "markdown"]) === "string") return "lesson";
    if (Array.isArray(d.items) && d.items[0]) return pick(d.items[0], ["front", "term", "word", "recto"]) != null ? "flashcards" : "quiz";
    return null;
  }

  function question(q) {
    if (!q || typeof q !== "object") return null;
    const text = str(pick(q, ["q", "question", "prompt", "text", "title", "stem"]));
    let raw = arr(q, ["choices", "options", "answers", "propositions", "responses", "choix"]);
    if (!raw && q.options && typeof q.options === "object") raw = Object.values(q.options);
    if (!text || !raw || raw.length < 2) return null;
    const choices = raw.map(str);
    let answer = -1;
    const flagged = raw.findIndex(c => c && typeof c === "object" && (c.correct === true || c.isCorrect === true || c.is_correct === true));
    if (flagged >= 0) answer = flagged;
    const a = pick(q, ["answer", "correct", "correctAnswer", "correct_answer", "answerIndex", "answer_index", "correctIndex", "correct_index", "solution", "reponse", "bonne_reponse"]);
    if (answer < 0 && typeof a === "number") answer = a >= 0 && a < choices.length ? a : (a - 1 >= 0 && a - 1 < choices.length ? a - 1 : -1);
    if (answer < 0 && typeof a === "string") {
      const s = a.trim();
      answer = choices.findIndex(c => c.trim().toLowerCase() === s.toLowerCase());
      if (answer < 0 && /^[A-Ha-h]$/.test(s)) answer = s.toUpperCase().charCodeAt(0) - 65;
      if (answer < 0 && /^\d+$/.test(s)) answer = +s < choices.length ? +s : +s - 1;
      if (answer < 0) { const m = s.match(/^([A-Ha-h])[).:\s]/); if (m) answer = m[1].toUpperCase().charCodeAt(0) - 65; }
    }
    if (answer < 0 || answer >= choices.length) return null;
    return { q: text, choices, answer, explain: str(pick(q, ["explain", "explanation", "feedback", "why", "explication", "hint"])) };
  }

  function card(c) {
    if (!c) return null;
    if (Array.isArray(c) && c.length >= 2) return { front: str(c[0]), back: str(c[1]) };
    if (typeof c !== "object") return null;
    const front = str(pick(c, ["front", "term", "word", "recto", "question", "english", "en", "prompt", "side1", "a"]));
    const back = str(pick(c, ["back", "definition", "translation", "meaning", "verso", "answer", "french", "fr", "side2", "b"]));
    return front && back ? { front, back } : null;
  }

  function section(s) {
    if (typeof s === "string") return { text: s };
    if (!s || typeof s !== "object") return null;
    const out = {
      title: str(pick(s, ["title", "heading", "titre", "name"])),
      text: str(pick(s, ["text", "content", "body", "explanation", "texte", "paragraph"])),
      list: arr(s, ["list", "points", "items", "bullets", "rules"]),
      examples: arr(s, ["examples", "example", "exemples"]),
      tip: str(pick(s, ["tip", "note", "remember", "astuce", "warning"]))
    };
    if (out.list) out.list = out.list.map(str).filter(Boolean);
    if (out.examples) out.examples = out.examples.map(str).filter(Boolean);
    return out;
  }

  // Renvoie un objet propre { type, title, description, questions | cards | sections | markdown }.
  function normalize(d, fallbackType) {
    if (Array.isArray(d)) d = d.length && card(d[0]) && !question(d[0]) ? { cards: d } : { questions: d };
    if (!d || typeof d !== "object") throw new Error("not an object");
    const type = typeOf(d) || fallbackType || "lesson";
    const out = {
      type,
      title: str(pick(d, ["title", "name", "titre", "topic"])),
      description: str(pick(d, ["description", "subtitle", "summary", "intro", "consigne"]))
    };
    if (type === "quiz") {
      out.questions = (arr(d, ["questions", "quiz", "qcm", "items"]) || []).map(question).filter(Boolean);
    } else if (type === "flashcards") {
      out.cards = (arr(d, ["cards", "flashcards", "deck", "words", "vocabulary", "items"]) || []).map(card).filter(Boolean);
    } else {
      const secs = arr(d, ["sections", "parts", "chapters"]);
      if (secs) out.sections = secs.map(section).filter(Boolean);
      else out.markdown = str(pick(d, ["content", "text", "body", "markdown"]));
    }
    return out;
  }

  const api = { parse, normalize, typeOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Normalize = api;
})(typeof window !== "undefined" ? window : globalThis);
