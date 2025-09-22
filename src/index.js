import { TaskAssistantAgent } from './agents/TaskAssistantAgent.js';
// import { TaskWorkflow } from './workflows/TaskWorkflow.js';

export { TaskAssistantAgent };

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		
		// Handle CORS preflight requests
		if (request.method === 'OPTIONS') {
			return new Response(null, {
				status: 200,
				headers: {
					'Access-Control-Allow-Origin': '*',
					'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type, Authorization',
				},
			});
		}

		// Serve the chat interface
		if (url.pathname === '/' || url.pathname === '/index.html') {
			return new Response(getHTMLContent(), {
				headers: {
					'Content-Type': 'text/html',
					'Access-Control-Allow-Origin': '*',
				},
			});
		}

		// Handle API routes
		if (url.pathname.startsWith('/api/')) {
			return handleAPI(request, env, ctx);
		}

		// Handle WebSocket upgrades for real-time communication
		if (request.headers.get('Upgrade') === 'websocket') {
			return handleWebSocket(request, env, ctx);
		}

		return new Response('Not found', { status: 404 });
	},
};

async function handleAPI(request, env, ctx) {
	const url = new URL(request.url);
	
	if (url.pathname === '/api/chat' && request.method === 'POST') {
		try {
			const { message, sessionId } = await request.json();
			
			// Get or create agent instance
			const agentId = env.TASK_ASSISTANT_AGENT.idFromName(sessionId || 'default');
			const agent = env.TASK_ASSISTANT_AGENT.get(agentId);
			
			// Send message to agent
			const response = await agent.fetch(new Request('http://agent/chat', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ message, sessionId }),
			}));
			
			const result = await response.json();
			
			return new Response(JSON.stringify(result), {
				headers: {
					'Content-Type': 'application/json',
					'Access-Control-Allow-Origin': '*',
				},
			});
		} catch (error) {
			return new Response(JSON.stringify({ error: error.message }), {
				status: 500,
				headers: {
					'Content-Type': 'application/json',
					'Access-Control-Allow-Origin': '*',
				},
			});
		}
	}
	
	return new Response('API endpoint not found', { status: 404 });
}

async function handleWebSocket(request, env, ctx) {
	const url = new URL(request.url);
	const sessionId = url.searchParams.get('sessionId') || 'default';
	
	// Get agent instance for WebSocket connection
	const agentId = env.TASK_ASSISTANT_AGENT.idFromName(sessionId);
	const agent = env.TASK_ASSISTANT_AGENT.get(agentId);
	
	return agent.fetch(request);
}

function getHTMLContent() {
	return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Task Assistant</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        
        .container {
            background: white;
            border-radius: 20px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.1);
            width: 100%;
            max-width: 800px;
            height: 600px;
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        
        .header {
            background: #4f46e5;
            color: white;
            padding: 20px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 24px;
            font-weight: 600;
        }
        
        .header p {
            opacity: 0.9;
            margin-top: 5px;
        }
        
        .chat-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            padding: 20px;
            overflow: hidden;
        }
        
        .messages {
            flex: 1;
            overflow-y: auto;
            margin-bottom: 20px;
            padding-right: 10px;
        }
        
        .message {
            margin-bottom: 15px;
            display: flex;
            align-items: flex-start;
        }
        
        .message.user {
            justify-content: flex-end;
        }
        
        .message-content {
            max-width: 70%;
            padding: 12px 16px;
            border-radius: 18px;
            line-height: 1.4;
        }
        
        .message.user .message-content {
            background: #4f46e5;
            color: white;
        }
        
        .message.assistant .message-content {
            background: #f3f4f6;
            color: #374151;
        }
        
        .input-container {
            display: flex;
            gap: 10px;
            align-items: center;
        }
        
        .input-container input {
            flex: 1;
            padding: 12px 16px;
            border: 2px solid #e5e7eb;
            border-radius: 25px;
            font-size: 16px;
            outline: none;
            transition: border-color 0.2s;
        }
        
        .input-container input:focus {
            border-color: #4f46e5;
        }
        
        .input-container input.listening {
            border-color: #ef4444;
            box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.1);
        }
        
        .voice-button {
            background: #10b981;
            color: white;
            border: none;
            padding: 12px 12px;
            border-radius: 50%;
            cursor: pointer;
            font-size: 16px;
            transition: all 0.2s;
            width: 48px;
            height: 48px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        
        .voice-button:hover {
            background: #059669;
            transform: scale(1.05);
        }
        
        .voice-button.listening {
            background: #ef4444;
            animation: pulse 1.5s infinite;
        }
        
        .voice-button.listening:hover {
            background: #dc2626;
        }
        
        .voice-button:disabled {
            background: #9ca3af;
            cursor: not-allowed;
            transform: none;
        }
        
        .send-button {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 12px 20px;
            border-radius: 25px;
            cursor: pointer;
            font-weight: 600;
            transition: background-color 0.2s;
        }
        
        .send-button:hover {
            background: #4338ca;
        }
        
        .send-button:disabled {
            background: #9ca3af;
            cursor: not-allowed;
        }
        
        .voice-controls {
            display: flex;
            gap: 10px;
            align-items: center;
            margin-bottom: 10px;
            justify-content: center;
        }
        
        .voice-toggle {
            background: #6b7280;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 20px;
            cursor: pointer;
            font-size: 14px;
            transition: background-color 0.2s;
        }
        
        .voice-toggle.active {
            background: #4f46e5;
        }
        
        .voice-toggle:hover {
            background: #4b5563;
        }
        
        .voice-toggle.active:hover {
            background: #4338ca;
        }
        
        @keyframes pulse {
            0% { transform: scale(1); }
            50% { transform: scale(1.1); }
            100% { transform: scale(1); }
        }
        
        .status {
            padding: 10px;
            text-align: center;
            font-size: 14px;
            color: #6b7280;
        }
        
        .loading {
            display: inline-block;
            width: 20px;
            height: 20px;
            border: 3px solid #f3f3f6;
            border-radius: 50%;
            border-top-color: #4f46e5;
            animation: spin 1s ease-in-out infinite;
        }
        
        @keyframes spin {
            to { transform: rotate(360deg); }
        }
        
        .task-list {
            background: #f8fafc;
            border-radius: 10px;
            padding: 15px;
            margin: 10px 0;
        }
        
        .task-item {
            display: flex;
            align-items: center;
            padding: 8px 0;
            border-bottom: 1px solid #e2e8f0;
        }
        
        .task-item:last-child {
            border-bottom: none;
        }
        
        .task-status {
            width: 12px;
            height: 12px;
            border-radius: 50%;
            margin-right: 10px;
        }
        
        .task-status.pending { background: #fbbf24; }
        .task-status.in-progress { background: #3b82f6; }
        .task-status.completed { background: #10b981; }
        .task-status.cancelled { background: #ef4444; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🤖 AI Task Assistant</h1>
            <p>Your intelligent companion for task management and productivity</p>
        </div>
        
        <div class="chat-container">
            <div class="messages" id="messages"></div>
            <div class="status" id="status">Ready to help you manage your tasks!</div>
            
            <div class="voice-controls">
                <button class="voice-toggle" id="voiceOutputToggle" onclick="toggleVoiceOutput()">
                    🔊 Voice Responses: OFF
                </button>
            </div>
            
            <div class="input-container">
                <input 
                    type="text" 
                    id="messageInput" 
                    placeholder="Type or speak your message..."
                    onkeypress="handleKeyPress(event)"
                >
                <button class="voice-button" id="voiceButton" onclick="toggleVoiceInput()" title="Click and speak">
                    🎤
                </button>
                <button class="send-button" id="sendButton" onclick="sendMessage()">Send</button>
            </div>
        </div>
    </div>

    <script>
        const messagesContainer = document.getElementById('messages');
        const messageInput = document.getElementById('messageInput');
        const sendButton = document.getElementById('sendButton');
        const status = document.getElementById('status');
        const voiceButton = document.getElementById('voiceButton');
        const voiceOutputToggle = document.getElementById('voiceOutputToggle');
        
        const sessionId = 'session_' + Math.random().toString(36).substr(2, 9);
        let isLoading = false;
        
        // Voice functionality
        let recognition = null;
        let isListening = false;
        let voiceOutputEnabled = false;
        let speechSynthesis = window.speechSynthesis;
        
        // Initialize speech recognition
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            recognition = new SpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = true;
            recognition.lang = 'en-US';
            
            recognition.onstart = function() {
                isListening = true;
                voiceButton.classList.add('listening');
                voiceButton.innerHTML = '🔴';
                messageInput.classList.add('listening');
                setStatus('🎤 Listening... Speak now!');
            };
            
            recognition.onresult = function(event) {
                let finalTranscript = '';
                let interimTranscript = '';
                
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const transcript = event.results[i][0].transcript;
                    if (event.results[i].isFinal) {
                        finalTranscript += transcript;
                    } else {
                        interimTranscript += transcript;
                    }
                }
                
                messageInput.value = finalTranscript + interimTranscript;
                
                if (finalTranscript) {
                    // Auto-send after getting final result
                    setTimeout(() => {
                        if (finalTranscript.trim()) {
                            sendMessage();
                        }
                    }, 500);
                }
            };
            
            recognition.onend = function() {
                isListening = false;
                voiceButton.classList.remove('listening');
                voiceButton.innerHTML = '🎤';
                messageInput.classList.remove('listening');
                if (!isLoading) {
                    setStatus('Ready to help you manage your tasks!');
                }
            };
            
            recognition.onerror = function(event) {
                console.error('Speech recognition error:', event.error);
                isListening = false;
                voiceButton.classList.remove('listening');
                voiceButton.innerHTML = '🎤';
                messageInput.classList.remove('listening');
                
                let errorMessage = 'Voice recognition error. ';
                switch(event.error) {
                    case 'no-speech':
                        errorMessage += 'No speech detected. Try again.';
                        break;
                    case 'audio-capture':
                        errorMessage += 'Microphone not available.';
                        break;
                    case 'not-allowed':
                        errorMessage += 'Microphone permission denied.';
                        break;
                    default:
                        errorMessage += 'Please try again.';
                }
                setStatus(errorMessage);
                setTimeout(() => {
                    setStatus('Ready to help you manage your tasks!');
                }, 3000);
            };
        } else {
            // Hide voice button if not supported
            voiceButton.style.display = 'none';
            console.log('Speech recognition not supported in this browser');
        }
        
        // Voice control functions
        function toggleVoiceInput() {
            if (!recognition) {
                setStatus('Voice recognition not supported in this browser');
                return;
            }
            
            if (isListening) {
                recognition.stop();
            } else {
                recognition.start();
            }
        }
        
        function toggleVoiceOutput() {
            voiceOutputEnabled = !voiceOutputEnabled;
            voiceOutputToggle.textContent = voiceOutputEnabled ? 
                '🔊 Voice Responses: ON' : '🔊 Voice Responses: OFF';
            voiceOutputToggle.classList.toggle('active', voiceOutputEnabled);
            
            // Save preference to localStorage
            localStorage.setItem('voiceOutputEnabled', voiceOutputEnabled);
        }
        
        function speakText(text) {
            if (!voiceOutputEnabled || !speechSynthesis) return;
            
            // Stop any ongoing speech
            speechSynthesis.cancel();
            
            // Clean text for speech (remove HTML tags and markdown)
            const cleanText = text
                .replace(/<[^>]*>/g, '') // Remove HTML tags
                .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold markdown
                .replace(/\*(.*?)\*/g, '$1') // Remove italic markdown
                .replace(/\`(.*?)\`/g, '$1') // Remove code markdown
                .replace(/#{1,6}\\s/g, '') // Remove heading markdown
                .replace(/\\n+/g, '. ') // Replace newlines with pauses
                .trim();
            
            if (!cleanText) return;
            
            const utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.rate = 0.9;
            utterance.pitch = 1;
            utterance.volume = 0.8;
            
            // Try to use a pleasant voice
            const voices = speechSynthesis.getVoices();
            const preferredVoice = voices.find(voice => 
                voice.name.includes('Google') || 
                voice.name.includes('Microsoft') ||
                voice.name.includes('Alex') ||
                voice.lang.startsWith('en')
            );
            if (preferredVoice) {
                utterance.voice = preferredVoice;
            }
            
            speechSynthesis.speak(utterance);
        }
        
        // Load voice preferences
        const savedVoicePreference = localStorage.getItem('voiceOutputEnabled');
        if (savedVoicePreference === 'true') {
            toggleVoiceOutput();
        }
        
        function handleKeyPress(event) {
            if (event.key === 'Enter') {
                sendMessage();
            }
        }
        
        function addMessage(content, isUser = false) {
            const messageDiv = document.createElement('div');
            messageDiv.className = \`message \${isUser ? 'user' : 'assistant'}\`;
            
            const contentDiv = document.createElement('div');
            contentDiv.className = 'message-content';
            contentDiv.innerHTML = content;
            
            messageDiv.appendChild(contentDiv);
            messagesContainer.appendChild(messageDiv);
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
            
            // Speak assistant messages if voice output is enabled
            if (!isUser && voiceOutputEnabled) {
                // Small delay to let the message appear first
                setTimeout(() => speakText(content), 300);
            }
        }
        
        function setLoading(loading) {
            isLoading = loading;
            sendButton.disabled = loading;
            voiceButton.disabled = loading;
            
            if (loading) {
                status.innerHTML = '<div class="loading"></div> Processing your request...';
            } else {
                status.textContent = 'Ready to help you manage your tasks!';
            }
        }
        
        function setStatus(message) {
            status.textContent = message;
        }
        
        async function sendMessage() {
            const message = messageInput.value.trim();
            if (!message || isLoading) return;
            
            addMessage(message, true);
            messageInput.value = '';
            setLoading(true);
            
            try {
                const response = await fetch('/api/chat', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        message: message,
                        sessionId: sessionId
                    })
                });
                
                const result = await response.json();
                
                if (result.error) {
                    addMessage('Sorry, I encountered an error: ' + result.error);
                } else {
                    addMessage(result.response);
                    
                    // If there are tasks, display them
                    if (result.tasks && result.tasks.length > 0) {
                        displayTasks(result.tasks);
                    }
                }
            } catch (error) {
                addMessage('Sorry, I encountered a network error. Please try again.');
                console.error('Error:', error);
            } finally {
                setLoading(false);
            }
        }
        
        function displayTasks(tasks) {
            const taskListHTML = \`
                <div class="task-list">
                    <strong>📋 Current Tasks:</strong>
                    \${tasks.map(task => \`
                        <div class="task-item">
                            <div class="task-status \${task.status}"></div>
                            <span>\${task.title} - <em>\${task.status}</em></span>
                        </div>
                    \`).join('')}
                </div>
            \`;
            
            addMessage(taskListHTML);
        }
        
        // Initialize with welcome message
        addMessage('👋 Hello! I\\'m your AI Task Assistant. I can help you:<br><br>• Create and manage tasks<br>• Set priorities and deadlines<br>• Track progress<br>• Provide productivity insights<br><br>🎤 <strong>Voice Features:</strong><br>• Click the microphone to speak your requests<br>• Toggle voice responses on/off<br>• Hands-free task management<br><br>What would you like to work on today?');
    </script>
</body>
</html>`;
}
