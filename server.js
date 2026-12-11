import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "2mb" }));
app.use(express.static("public"));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }));

const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

app.get("/api/health", (_req, res) => {
  res.json({
    name: "NEXORA AI",
    status: "online",
    aiConfigured: Boolean(ai),
    model: ai ? MODEL : null,
    videoRendering: false
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!ai) return res.status(503).json({ error: "AI is not configured. Add GEMINI_API_KEY as a server-side secret." });
    const { message, mode = "AI Assistant", language = "English", history = [] } = req.body ?? {};
    if (typeof message !== "string" || !message.trim() || message.length > 20000) {
      return res.status(400).json({ error: "Enter a message up to 20,000 characters." });
    }
    const safeHistory = Array.isArray(history) ? history.slice(-12).map(x => ({
      role: x?.role === "model" ? "model" : "user",
      parts: [{ text: String(x?.text ?? "").slice(0, 6000) }]
    })) : [];
    const system = `You are NEXORA AI, created by Suhail Magray. Help with the user's request in ${language}. Current workspace: ${mode}. Be accurate, practical, and honest. Never claim you rendered a video, deployed a website, or compiled an APK unless that action actually happened. For video requests, create scripts/storyboards/prompts unless a video provider is connected. For app and website requests, provide usable code and clear setup steps.`;
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [...safeHistory, { role: "user", parts: [{ text: message.trim() }] }],
      config: { systemInstruction: system, temperature: 0.7 }
    });
    res.json({ text: response.text || "The model returned an empty response.", model: MODEL });
  } catch (err) {
    console.error("Gemini request failed:", err?.message || err);
    res.status(502).json({ error: "AI request failed. Check the model name, API key, quota, and try again." });
  }
});

app.post("/api/video/plan", async (req, res) => {
  try {
    if (!ai) return res.status(503).json({ error: "AI is not configured. Add GEMINI_API_KEY as a server-side secret." });
    const { idea, duration = "5 minutes", format = "YouTube 16:9", voice = "Hindi" } = req.body ?? {};
    if (typeof idea !== "string" || !idea.trim()) return res.status(400).json({ error: "Describe your video idea." });
    const prompt = `Create a detailed video production package. Idea: ${idea}. Duration: ${duration}. Format: ${format}. Narration language: ${voice}. Include title, hook, narration, timed scene-by-scene storyboard, visual generation prompts, subtitle guidance, sound design, and editing checklist. Do not claim to render a video.`;
    const response = await ai.models.generateContent({ model: MODEL, contents: prompt });
    res.json({ plan: response.text || "", rendered: false, note: "This is a production plan, not a rendered video." });
  } catch (err) {
    console.error("Video planning failed:", err?.message || err);
    res.status(502).json({ error: "Could not prepare the video plan. Check API key, model, and quota." });
  }
});

app.post("/api/build", async (req, res) => {
  try {
    if (!ai) return res.status(503).json({ error: "AI is not configured. Add GEMINI_API_KEY as a server-side secret." });
    const { idea, target = "web app" } = req.body ?? {};
    if (typeof idea !== "string" || !idea.trim()) return res.status(400).json({ error: "Describe what you want to build." });
    const prompt = `Act as a senior software engineer. Create a practical implementation plan and starter code for this ${target}: ${idea}. State assumptions. Prefer a small, runnable implementation. Include file tree, complete code for the essential files, run instructions, and testing checklist. Do not claim it is deployed or compiled.`;
    const response = await ai.models.generateContent({ model: MODEL, contents: prompt });
    res.json({ result: response.text || "", deployed: false, compiled: false });
  } catch (err) {
    console.error("Build generation failed:", err?.message || err);
    res.status(502).json({ error: "Could not generate the starter project. Check API key, model, and quota." });
  }
});

app.listen(PORT, () => console.log(`NEXORA AI listening on port ${PORT}`));
