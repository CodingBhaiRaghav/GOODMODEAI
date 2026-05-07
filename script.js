// Global copy function for code blocks
window.copyCode = function(btn) {
    const codeBlock = btn.parentElement.nextElementSibling;
    const text = codeBlock.textContent;
    navigator.clipboard.writeText(text).then(() => {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<span class="material-symbols-outlined text-[14px]">check</span> Copied!';
        setTimeout(() => {
            btn.innerHTML = originalText;
        }, 2000);
    });
};

document.addEventListener('DOMContentLoaded', () => {
    const modelSelect = document.getElementById('model-select');
    const messageInput = document.getElementById('message-input');
    const sendButton = document.getElementById('send-button');
    const chatMessages = document.getElementById('chat-messages');
    const thinkingIndicator = document.getElementById('thinking-indicator');
    const chatStream = document.getElementById('chat-stream');
    const micButton = document.getElementById('mic-button');
    const newChatBtn = document.getElementById('new-chat-btn');
    const chatHistoryList = document.getElementById('chat-history-list');

    let isRecording = false;
    let recognition = null;
    let availableModels = [];

    // Chat History State
    let chats = JSON.parse(localStorage.getItem('ai_chats')) || [];
    let currentChatId = Date.now().toString();

    // Fetch models on load
    async function fetchModels() {
        try {
            const response = await fetch('/api/models');
            const data = await response.json();
            
            if (data.models && data.models.length > 0) {
                availableModels = data.models;
                
                // Clear the 'Loading' option
                modelSelect.innerHTML = '';
                
                // Group by provider
                const groqModels = availableModels.filter(m => m.provider === 'groq');
                const geminiModels = availableModels.filter(m => m.provider === 'gemini');

                const createOptGroup = (label, models) => {
                    if (models.length === 0) return;
                    const group = document.createElement('optgroup');
                    group.label = label;
                    models.forEach(model => {
                        const option = document.createElement('option');
                        option.value = JSON.stringify({ id: model.id, provider: model.provider });
                        option.textContent = model.name;
                        group.appendChild(option);
                    });
                    modelSelect.appendChild(group);
                };

                createOptGroup('Groq', groqModels);
                createOptGroup('Google Gemini', geminiModels);

                // Set default selected to first model
                modelSelect.selectedIndex = 0;
            } else {
                modelSelect.innerHTML = '<option value="" disabled selected>No models found</option>';
            }
        } catch (error) {
            console.error("Failed to load models:", error);
            modelSelect.innerHTML = '<option value="" disabled selected>Error loading models</option>';
        }
    }

    fetchModels();

    // History Functions
    const saveChats = () => {
        localStorage.setItem('ai_chats', JSON.stringify(chats));
        renderChatHistory();
    };

    const renderChatHistory = () => {
        if (!chatHistoryList) return;
        chatHistoryList.innerHTML = '';
        // Sort newest first
        const sortedChats = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
        
        sortedChats.forEach(chat => {
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.className = `w-full text-left px-3 py-2 rounded-lg text-sm transition-colors truncate ${chat.id === currentChatId ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'}`;
            btn.textContent = chat.title || 'New Chat';
            btn.onclick = () => loadChat(chat.id);
            
            li.appendChild(btn);
            chatHistoryList.appendChild(li);
        });
    };

    const startNewChat = () => {
        currentChatId = Date.now().toString();
        chatMessages.innerHTML = `
            <div class="flex gap-4">
                <div class="w-8 h-8 rounded-full bg-zinc-800 flex-shrink-0 flex items-center justify-center">
                    <span class="material-symbols-outlined text-zinc-300 text-[18px]" style="font-variation-settings: 'FILL' 1;">smart_toy</span>
                </div>
                <div class="flex-1 max-w-[90%]">
                    <div class="text-xs text-zinc-500 mb-1 flex items-center gap-2">
                        <span class="font-semibold text-zinc-300">GODMODEL</span>
                        <span>·</span>
                        <span>System initialized</span>
                    </div>
                    <div class="p-3 bg-zinc-900 border border-zinc-800 rounded-xl rounded-tl-sm text-zinc-300 text-sm shadow-sm">
                        <p>Hello! I'm ready to help. Please select a model from the top right to begin.</p>
                    </div>
                </div>
            </div>
        `;
        renderChatHistory();
    };

    const loadChat = (chatId) => {
        currentChatId = chatId;
        const chat = chats.find(c => c.id === chatId);
        if (!chat) return;
        
        chatMessages.innerHTML = '';
        chat.messages.forEach(msg => {
            if (msg.role === 'user') {
                renderUserMessageHTML(msg.text);
            } else {
                renderAiMessageHTML(msg.text);
            }
        });
        scrollToBottom();
        renderChatHistory();
    };

    if (newChatBtn) {
        newChatBtn.addEventListener('click', startNewChat);
    }

    // Auto-resize textarea
    messageInput.addEventListener('input', function() {
        this.style.height = '56px';
        this.style.height = Math.min(this.scrollHeight, 200) + 'px';
        sendButton.disabled = this.value.trim() === '';
    });

    // Voice Chat Implementation
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = function() {
            isRecording = true;
            micButton.classList.add('bg-red-100', 'text-red-600', 'border-red-200');
            micButton.innerHTML = '<span class="material-symbols-outlined text-[18px]">stop</span>';
        };

        recognition.onresult = function(event) {
            const transcript = event.results[0][0].transcript;
            messageInput.value += (messageInput.value ? ' ' : '') + transcript;
            messageInput.dispatchEvent(new Event('input'));
            // Auto-send if desired, or let user review. Let's let user review or just send.
            // We'll auto send for seamless voice experience
            sendMessage();
        };

        recognition.onerror = function(event) {
            console.error('Speech recognition error', event.error);
            stopRecording();
        };

        recognition.onend = function() {
            stopRecording();
        };
    }

    const stopRecording = () => {
        isRecording = false;
        micButton.classList.remove('bg-red-100', 'text-red-600', 'border-red-200');
        micButton.innerHTML = '<span class="material-symbols-outlined text-[18px]">mic</span>';
    };

    if (micButton) {
        micButton.addEventListener('click', () => {
            if (!recognition) {
                alert('Speech recognition is not supported in your browser.');
                return;
            }
            if (isRecording) {
                recognition.stop();
            } else {
                recognition.start();
            }
        });
    }

    const speakText = (text) => {
        if ('speechSynthesis' in window) {
            // Cancel any ongoing speech
            window.speechSynthesis.cancel();
            // Remove markdown or HTML tags for speech
            const cleanText = text.replace(/<[^>]+>/g, '').replace(/[*#`_]/g, '');
            const utterance = new SpeechSynthesisUtterance(cleanText);
            window.speechSynthesis.speak(utterance);
        }
    };

    const scrollToBottom = () => {
        chatStream.scrollTop = chatStream.scrollHeight;
    };

    const formatMarkdown = (text) => {
        // Escape HTML first to prevent XSS outside code blocks
        let safeText = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        
        // Match code blocks ```lang ... ```
        safeText = safeText.replace(/```(\w*)\n([\s\S]*?)```/g, (match, lang, code) => {
            return `
                <div class="bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden mt-3 code-block-wrapper">
                    <div class="flex items-center justify-between px-3 py-2 bg-zinc-900 border-b border-zinc-800">
                        <span class="font-mono text-xs text-zinc-500">${lang || 'text'}</span>
                        <button class="copy-btn flex items-center gap-1 text-zinc-500 hover:text-zinc-300 transition-colors text-xs" onclick="copyCode(this)">
                            <span class="material-symbols-outlined text-[14px]">content_copy</span> Copy
                        </button>
                    </div>
                    <pre class="p-3 overflow-x-auto"><code class="font-mono text-sm leading-relaxed text-zinc-300 code-content">${code}</code></pre>
                </div>
            `;
        });
        
        // Convert newlines to <br> outside of code blocks
        // A simple split by code-block-wrapper would be robust but we'll just do a basic replace
        // Note: The previous code just did replace(/\n/g, '<br>')
        // To not mess up code blocks, we should split by our custom div
        const parts = safeText.split('<div class="bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden mt-3 code-block-wrapper">');
        for (let i = 0; i < parts.length; i++) {
            if (i === 0) {
                parts[i] = parts[i].replace(/\n/g, '<br>');
            } else {
                const subParts = parts[i].split('</div>\n            ');
                if (subParts.length > 2) {
                    subParts[2] = subParts[2].replace(/\n/g, '<br>');
                    parts[i] = subParts.join('</div>\n            ');
                }
            }
        }
        return parts.join('<div class="bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden mt-3 code-block-wrapper">');
    };

    const addMessageToHistory = (role, text) => {
        let chat = chats.find(c => c.id === currentChatId);
        if (!chat) {
            chat = {
                id: currentChatId,
                title: text.substring(0, 30) + (text.length > 30 ? '...' : ''),
                messages: [],
                updatedAt: Date.now()
            };
            chats.push(chat);
        }
        chat.messages.push({ role, text });
        chat.updatedAt = Date.now();
        saveChats();
    };

    const renderUserMessageHTML = (text) => {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'flex gap-4 mt-6 flex-row-reverse';
        msgDiv.innerHTML = `
            <div class="w-8 h-8 rounded-full bg-zinc-800 flex-shrink-0 flex items-center justify-center">
                <span class="font-medium text-zinc-300 text-xs">U</span>
            </div>
            <div class="flex-1 max-w-[85%] flex flex-col items-end">
                <div class="text-xs text-zinc-500 mb-1 mr-1">
                    <span class="font-semibold text-zinc-400">User</span>
                </div>
                <div class="p-3 bg-zinc-800 border border-zinc-700 rounded-xl rounded-tr-sm text-zinc-200 text-sm shadow-sm text-left">
                    ${formatMarkdown(text)}
                </div>
            </div>
        `;
        chatMessages.appendChild(msgDiv);
        scrollToBottom();
    };

    const appendUserMessage = (text) => {
        renderUserMessageHTML(text);
        addMessageToHistory('user', text);
    };

    const renderAiMessageHTML = (text) => {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'flex gap-4 mt-6 group';
        
        msgDiv.innerHTML = `
            <div class="w-8 h-8 rounded-full bg-zinc-800 flex-shrink-0 flex items-center justify-center">
                <span class="material-symbols-outlined text-zinc-300 text-[18px]" style="font-variation-settings: 'FILL' 1;">smart_toy</span>
            </div>
            <div class="flex-1 max-w-[100%] md:max-w-[90%]">
                <div class="text-xs text-zinc-500 mb-1 flex items-center gap-2">
                    <span class="font-semibold text-zinc-300">GODMODEL</span>
                </div>
                <div class="p-3 bg-zinc-900 border border-zinc-800 rounded-xl rounded-tl-sm text-zinc-300 text-sm shadow-sm">
                    ${formatMarkdown(text)}
                    <div class="mt-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button class="speak-btn text-zinc-500 hover:text-zinc-300 flex items-center justify-center" title="Read Aloud">
                            <span class="material-symbols-outlined text-[18px]">volume_up</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
        
        const speakBtn = msgDiv.querySelector('.speak-btn');
        speakBtn.addEventListener('click', () => speakText(text));

        chatMessages.appendChild(msgDiv);
        scrollToBottom();
    };

    const appendAiMessage = (text) => {
        renderAiMessageHTML(text);
        addMessageToHistory('ai', text);
    };

    const sendMessage = async () => {
        const text = messageInput.value.trim();
        const selectedOptionValue = modelSelect.value;
        
        if (!text || !selectedOptionValue) return;

        let selectedModel;
        try {
            selectedModel = JSON.parse(selectedOptionValue);
        } catch (e) {
            console.error("Invalid model selection");
            return;
        }

        appendUserMessage(text);
        
        messageInput.value = '';
        messageInput.style.height = '56px';
        sendButton.disabled = true;

        thinkingIndicator.classList.remove('hidden');
        scrollToBottom();

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    message: text,
                    provider: selectedModel.provider,
                    modelId: selectedModel.id
                })
            });

            const data = await response.json();
            
            thinkingIndicator.classList.add('hidden');
            
            if (response.ok) {
                appendAiMessage(data.reply);
            } else {
                appendAiMessage('Error: ' + (data.error || 'Unknown error occurred'));
            }
        } catch (error) {
            thinkingIndicator.classList.add('hidden');
            appendAiMessage('Connection error. Is the backend running?');
            console.error(error);
        }
    };

    sendButton.addEventListener('click', sendMessage);

    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!sendButton.disabled) {
                sendMessage();
            }
        }
    });

    // Initial render of chat history
    renderChatHistory();
});
