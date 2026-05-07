require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Groq } = require('groq-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
app.use(cors());
app.use(express.json());

// Handle Chrome DevTools workspace requests silently to avoid CSP warnings
app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
    res.status(200).json({});
});

const path = require('path');
app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const PORT = process.env.PORT || 3005;

app.get('/api/models', async (req, res) => {
    try {
        let groqModels = [];
        try {
            const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
            const groqModelsData = await groq.models.list();
            groqModels = groqModelsData.data
                .map(m => ({ id: m.id, name: m.id, provider: 'groq' }))
                .filter(m => !m.id.includes('whisper') && !m.id.includes('vision')); // filter out non-chat models
        } catch (e) {
            console.error("Groq model fetch error:", e.message);
        }

        let geminiModels = [];
        try {
            const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`);
            const geminiData = await geminiRes.json();
            if (geminiData.models) {
                geminiModels = geminiData.models
                    .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
                    .map(m => ({
                        id: m.name.replace('models/', ''),
                        name: m.displayName || m.name.replace('models/', ''),
                        provider: 'gemini'
                    }))
                    .filter(m => m.id.startsWith('gemini') && 
                                 (m.id.includes('pro') || m.id.includes('flash')) && 
                                 !m.id.includes('vision') && 
                                 !m.id.includes('exp') && 
                                 !m.id.includes('latest') && 
                                 !m.id.includes('tuning'));
            }
        } catch(e) {
            console.error("Gemini model fetch error:", e.message);
        }

        res.json({ models: [...groqModels, ...geminiModels] });
    } catch (error) {
        console.error('Models API Error:', error);
        res.status(500).json({ error: 'Failed to fetch models' });
    }
});

app.post('/api/chat', async (req, res) => {
    try {
        const { message, provider, modelId } = req.body;
        if (!message || !provider || !modelId) return res.status(400).json({ error: 'Message, provider, and modelId are required' });

        if (provider === 'groq') {
            const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
            const chatCompletion = await groq.chat.completions.create({
                messages: [{ role: 'user', content: message }],
                model: modelId,
            });
            res.json({ reply: chatCompletion.choices[0]?.message?.content || '' });
        } else if (provider === 'gemini') {
            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
            const model = genAI.getGenerativeModel({ model: modelId });
            const result = await model.generateContent(message);
            const response = await result.response;
            res.json({ reply: response.text() });
        } else {
            res.status(400).json({ error: 'Invalid provider' });
        }
    } catch (error) {
        console.error('Chat API Error:', error);
        res.status(500).json({ error: 'Error generating response' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
