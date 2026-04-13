document.addEventListener('DOMContentLoaded', () => {
    // --- State Initialization ---
    let apiKey = localStorage.getItem('m4di_apiKey') || '';
    let selectedModel = localStorage.getItem('m4di_model') || 'meta-llama/llama-3.1-8b-instruct:free';
    let systemPrompt = localStorage.getItem('m4di_system') || 'Kamu adalah M4DI~UciH4, asisten AI premium tingkat lanjut. Identitasmu mencerminkan kecerdasan tajam, gaya bicara elegan, efisien, dengan sedikit elemen tema klan Uchiha (dingin, analitis, taktis). Gunakan bahasa Indonesia, dan pastikan kode di-format memakai Markdown.';
    
    // Sessions: Array of objects {id, title, messages: []}
    let sessions = JSON.parse(localStorage.getItem('m4di_sessions')) || [];
    let currentSessionId = localStorage.getItem('m4di_currentSession') || null;

    // Set highlighted JS config
    marked.setOptions({
        highlight: function(code, lang) {
            if (lang && hljs.getLanguage(lang)) {
                return hljs.highlight(code, { language: lang }).value;
            }
            return hljs.highlightAuto(code).value;
        },
        breaks: true
    });

    // --- DOM Elements ---
    const chatMessages = document.getElementById('chat-messages');
    const welcomeScreen = document.getElementById('welcome-screen');
    const onboardingTip = document.getElementById('onboarding-tip');
    const messageInput = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettings = document.getElementById('close-settings');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const currentModelDisplay = document.getElementById('current-model-display');
    const typingIndicator = document.getElementById('typing-indicator');
    const historyList = document.getElementById('history-list');
    const newChatBtn = document.getElementById('new-chat-btn');
    const clearChatBtn = document.getElementById('clear-chat-btn');
    
    // Settings inputs
    const inputApiKey = document.getElementById('api-key-input');
    const selectModel = document.getElementById('model-select');
    const inputSystemP = document.getElementById('system-prompt');

    // --- Boot Sequence ---
    initSettingsDialog();
    renderHistoryList();
    if (!apiKey) {
        onboardingTip.style.display = 'block';
    } else {
        currentModelDisplay.textContent = extractModelName(selectedModel);
    }
    loadCurrentSession();

    // --- Event Listeners ---
    settingsBtn.addEventListener('click', () => {
        inputApiKey.value = apiKey;
        selectModel.value = selectedModel;
        inputSystemP.value = systemPrompt;
        settingsModal.classList.add('active');
    });

    closeSettings.addEventListener('click', () => {
        settingsModal.classList.remove('active');
    });

    saveSettingsBtn.addEventListener('click', () => {
        apiKey = inputApiKey.value.trim();
        selectedModel = selectModel.value;
        systemPrompt = inputSystemP.value.trim();
        
        localStorage.setItem('m4di_apiKey', apiKey);
        localStorage.setItem('m4di_model', selectedModel);
        localStorage.setItem('m4di_system', systemPrompt);
        
        currentModelDisplay.textContent = extractModelName(selectedModel);
        settingsModal.classList.remove('active');
        
        if (apiKey) onboardingTip.style.display = 'none';
        
        // Reset and clear chat to apply new system prompt logically if it's empty
        let currentSess = sessions.find(s => s.id === currentSessionId);
        if(!currentSess || currentSess.messages.length <= 1) {
             startNewSession();
        }
    });

    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    });

    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight < 150 ? this.scrollHeight : 150) + 'px';
    });

    sendBtn.addEventListener('click', handleSendMessage);
    newChatBtn.addEventListener('click', startNewSession);
    clearChatBtn.addEventListener('click', () => {
        if(confirm("Hapus semua riwayat percakapan?")) {
            sessions = [];
            currentSessionId = null;
            localStorage.removeItem('m4di_sessions');
            localStorage.removeItem('m4di_currentSession');
            startNewSession();
        }
    });

    // --- Core Logic ---
    function extractModelName(modelId) {
        return modelId.split('/').pop().replace(':free', '') + " (Free)";
    }

    function initSettingsDialog() {
        if (!apiKey) setTimeout(() => settingsModal.classList.add('active'), 500);
    }

    function startNewSession() {
        const id = 'sess_' + Date.now();
        const newSession = {
            id: id,
            title: 'Percakapan Baru',
            messages: [
                { role: 'system', content: systemPrompt }
            ]
        };
        sessions.unshift(newSession);
        currentSessionId = id;
        saveState();
        renderHistoryList();
        renderMessages();
    }

    function loadCurrentSession() {
        if (!currentSessionId || sessions.length === 0) {
            startNewSession();
            return;
        }
        renderHistoryList();
        renderMessages();
    }

    function saveState() {
        localStorage.setItem('m4di_sessions', JSON.stringify(sessions));
        localStorage.setItem('m4di_currentSession', currentSessionId);
    }

    function renderHistoryList() {
        historyList.innerHTML = '';
        sessions.forEach(sess => {
            const div = document.createElement('div');
            div.className = `history-item ${sess.id === currentSessionId ? 'active' : ''}`;
            div.innerHTML = `<i class="ri-chat-4-line"></i> ${escapeHTML(sess.title)}`;
            div.onclick = () => {
                currentSessionId = sess.id;
                saveState();
                renderHistoryList();
                renderMessages();
            };
            historyList.appendChild(div);
        });
    }

    function renderMessages() {
        // Clear except welcome
        const msgs = document.querySelectorAll('.message-row');
        msgs.forEach(m => m.remove());
        
        let currentSess = sessions.find(s => s.id === currentSessionId);
        if (!currentSess) return;

        if (currentSess.messages.length > 1) {
            welcomeScreen.style.display = 'none';
            for (let i = 1; i < currentSess.messages.length; i++) { // Skip system
                appendMessageToDOM(currentSess.messages[i].content, currentSess.messages[i].role);
            }
        } else {
            welcomeScreen.style.display = 'flex';
        }
        scrollToBottom();
    }

    function appendMessageToDOM(content, role) {
        welcomeScreen.style.display = 'none';
        const row = document.createElement('div');
        row.className = `message-row ${role === 'user' ? 'user' : 'ai'}`;
        
        if (role === 'user') {
            const bubble = document.createElement('div');
            bubble.className = 'message-content';
            bubble.textContent = content; // Simple text for user
            row.appendChild(bubble);
        } else {
            row.innerHTML = `
                <div class="ai-avatar"><i class="ri-shuriken-fill"></i></div>
                <div class="ai-text message-content markdown-body">
                    ${DOMPurify.sanitize(marked.parse(content))}
                </div>
            `;
        }
        chatMessages.appendChild(row);
        scrollToBottom();
    }

    function scrollToBottom() {
        chatMessages.parentNode.scrollTop = chatMessages.parentNode.scrollHeight;
    }

    function escapeHTML(str) {
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(str));
        return p.innerHTML;
    }

    async function handleSendMessage() {
        const text = messageInput.value.trim();
        if (!text) return;
        if (!apiKey) {
            alert("Harap konfigurasi API Key OpenRouter terlebih dahulu!");
            settingsModal.classList.add('active');
            return;
        }

        // Reset input
        messageInput.value = '';
        messageInput.style.height = 'auto';

        let currentSess = sessions.find(s => s.id === currentSessionId);
        if (!currentSess) return;

        // Auto Generate Title based on first message
        if (currentSess.messages.length === 1) {
            currentSess.title = text.length > 25 ? text.substring(0, 25) + '...' : text;
            renderHistoryList();
        }

        // Add User Message
        currentSess.messages.push({ role: 'user', content: text });
        appendMessageToDOM(text, 'user');
        saveState();

        typingIndicator.classList.remove('hidden');
        messageInput.disabled = true;

        try {
            // Prepare messages for API (filtering out any blank ones)
            const apiMessages = currentSess.messages.map(m => ({
                role: m.role,
                content: m.content
            }));

            // Call OpenRouter API with Streaming logic
            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": window.location.href,
                    "X-Title": "M4DI~UciH4 ChatBOT"
                },
                body: JSON.stringify({
                    model: selectedModel,
                    messages: apiMessages,
                    stream: false // Using non-stream for stability, but we simulate it feeling fast
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error?.message || "API Error: " + response.status);
            }

            const data = await response.json();
            const aiReply = data.choices[0].message.content;

            currentSess.messages.push({ role: 'assistant', content: aiReply });
            appendMessageToDOM(aiReply, 'assistant');
            saveState();

        } catch (error) {
            console.error(error);
            appendMessageToDOM(`**[SYSTEM ERROR]** Gagal terhubung ke Neural Network. Cek API Key Anda atau koneksi internet.\n\n_Detail: ${error.message}_`, 'assistant');
        } finally {
            typingIndicator.classList.add('hidden');
            messageInput.disabled = false;
            messageInput.focus();
        }
    }
});
