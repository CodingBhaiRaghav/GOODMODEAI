const { GoogleGenerativeAI } = require('@google/generative-ai');
const { Groq } = require('groq-sdk');
require('dotenv').config({ path: 'd:/MY AI FILE/.env' });

async function test() {
    try {
        const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        const groqModels = await groq.models.list();
        console.log("Groq Models:", groqModels.data.map(m => m.id));
    } catch(e) { console.error("Groq error:", e.message); }

    try {
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        // genAI doesn't have a direct list models in 0.2.x, but let's check what's on the object
        console.log("genAI keys:", Object.keys(genAI));
        
        // Alternatively, use fetch
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`);
        const data = await res.json();
        console.log("Gemini Models:", data.models?.map(m => m.name) || data);
    } catch(e) { console.error("Gemini error:", e.message); }
}

test();
