import { readFileSync } from "node:fs";
const key = readFileSync("/home/sandbox/.vault/malio-synthetic-gemini-api-key-free-project-23f3c2/password", "utf8").trim();
const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`;
const prompt = "أعِد كتلة كود واحدة فقط: window.__SCENE_1 = function (tl, at, S, B) { const d=document.createElement('div'); d.textContent='x'; document.getElementById('stage').appendChild(d); tl.fromTo(d,{opacity:0},{opacity:1},at); };";
const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7 } }) });
const j: any = await r.json();
const text = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
console.log("RAW first 120:", JSON.stringify(text.slice(0, 120)));
console.log("RAW last 160:", JSON.stringify(text.slice(-160)));
