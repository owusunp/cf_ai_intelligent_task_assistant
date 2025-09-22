# CF AI Intelligent Task Assistant

An AI-powered task management assistant built on Cloudflare's platform using Llama 3.3, featuring real-time chat, voice input/output, and intelligent task coordination.

## 🎯 Assignment Requirements Met

✅ **LLM**: Llama 3.3 (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) on Workers AI  
✅ **Workflow/Coordination**: Cloudflare Workflows + Durable Objects + Agents SDK  
✅ **User Input**: Chat interface + Voice input (Web Speech API) + Voice output (Speech Synthesis)  
✅ **Memory/State**: Durable Objects for persistent task storage and conversation history  
✅ **Repository**: Named `cf_ai_intelligent_task_assistant` with cf_ai_ prefix  
✅ **Documentation**: README.md + PROMPTS.md included  

## 🚀 Quick Start

### Local Development
```bash
git clone <your-repo-url>
cd cf_ai_intelligent_task_assistant
npm install
npm run dev
```
Open http://localhost:8787


## 💬 Usage

**Text Input**: Type messages like "Create a task to review quarterly reports"  
**Voice Input**: Click 🎤 microphone button and speak your request  
**Voice Output**: Toggle "🔊 Voice Responses" to hear AI responses  

## 🏗️ Architecture

- **Frontend**: Modern chat interface with voice controls
- **Backend**: TaskAssistantAgent (Durable Object) with LLM integration
- **AI**: Llama 3.3 for intelligent conversation and task understanding
- **State**: Persistent storage for tasks and conversation history
- **Workflows**: Background automation for task reminders and cleanup

## 📁 Key Files

- `src/agents/TaskAssistantAgent.js` - Main AI agent with LLM integration
- `src/workflows/TaskWorkflow.js` - Background task automation  
- `src/index.js` - Main worker with chat interface and voice features
- `wrangler.toml` - Cloudflare configuration

## 🎯 Features

- Natural language task management
- Voice-enabled interface (speech-to-text and text-to-speech)
- Real-time WebSocket communication
- Context-aware AI conversations
- Productivity analytics and insights
- Cross-browser compatibility

## 📋 Example Interactions

```
User: "I need to prepare for tomorrow's meeting"
AI: "I'll help you prepare! Here are suggested tasks: Review agenda, Gather materials, Prepare presentations..."

User: "Show me my tasks" 
AI: "You have 3 pending tasks and 2 completed. Here's your current list..."
```

Built with Cloudflare Agents SDK, Workers AI, and modern web technologies.