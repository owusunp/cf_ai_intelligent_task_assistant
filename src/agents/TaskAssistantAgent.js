import { Agent } from 'agents';

export class TaskAssistantAgent extends Agent {
	constructor(state, env) {
		super(state, env);
		this.initializeState();
	}

	initializeState() {
		if (!this.state || !this.state.tasks) {
			this.setState({
				tasks: [],
				userPreferences: {
					timezone: 'UTC',
					workingHours: { start: '09:00', end: '17:00' },
					reminderPreferences: 'email'
				},
				conversationHistory: [],
				sessionId: null
			});
		}
	}

	async chat(message, sessionId = null) {
		try {
			// Ensure state is initialized
			this.initializeState();
			
			// Update session if provided
			if (sessionId && this.state.sessionId !== sessionId) {
				this.setState({
					...this.state,
					sessionId: sessionId
				});
			}

			// Add user message to conversation history
			const currentHistory = this.state.conversationHistory || [];
			const updatedHistory = [
				...currentHistory,
				{ role: 'user', content: message, timestamp: new Date().toISOString() }
			];

			// Prepare context for the LLM
			const systemPrompt = this.getSystemPrompt();
			const contextMessages = this.prepareContextMessages(updatedHistory);

			// Call Llama 3.3 model
			const aiResponse = await this.env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
				messages: [
					{ role: 'system', content: systemPrompt },
					...contextMessages,
					{ role: 'user', content: message }
				],
				max_tokens: 1000,
				temperature: 0.7
			});

			const assistantResponse = aiResponse.response;

			// Process the response for task-related actions
			const actionResult = await this.processTaskActions(message, assistantResponse);

			// Update conversation history
			const finalHistory = [
				...updatedHistory,
				{ role: 'assistant', content: assistantResponse, timestamp: new Date().toISOString() }
			];

			// Keep only last 20 messages to manage memory
			const trimmedHistory = finalHistory.slice(-20);

			this.setState({
				...this.state,
				conversationHistory: trimmedHistory
			});

			return {
				response: assistantResponse,
				tasks: this.state?.tasks || [],
				actionPerformed: actionResult.actionPerformed,
				suggestions: this.generateSuggestions()
			};

		} catch (error) {
			console.error('Error in chat method:', error);
			return {
				response: 'I apologize, but I encountered an error processing your request. Please try again.',
				error: error.message,
				tasks: this.state?.tasks || []
			};
		}
	}

	async createTask(title, description = '', priority = 'medium', dueDate = null) {
		const newTask = {
			id: this.generateTaskId(),
			title: title.trim(),
			description: description.trim(),
			priority: priority.toLowerCase(),
			status: 'pending',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
			dueDate: dueDate,
			completedAt: null,
			tags: [],
			subtasks: []
		};

		const updatedTasks = [...this.state.tasks, newTask];
		
		this.setState({
			...this.state,
			tasks: updatedTasks
		});

		// Schedule a workflow for task reminders if due date is set
		// Note: Workflow scheduling temporarily disabled for local development
		// if (dueDate) {
		//	await this.scheduleTaskReminder(newTask);
		// }

		return {
			success: true,
			task: newTask,
			message: `Task "${title}" created successfully!`
		};
	}

	async updateTask(taskId, updates) {
		const taskIndex = this.state.tasks.findIndex(task => task.id === taskId);
		
		if (taskIndex === -1) {
			return {
				success: false,
				message: 'Task not found'
			};
		}

		const updatedTask = {
			...this.state.tasks[taskIndex],
			...updates,
			updatedAt: new Date().toISOString()
		};

		if (updates.status === 'completed' && !updatedTask.completedAt) {
			updatedTask.completedAt = new Date().toISOString();
		}

		const updatedTasks = [...this.state.tasks];
		updatedTasks[taskIndex] = updatedTask;

		this.setState({
			...this.state,
			tasks: updatedTasks
		});

		return {
			success: true,
			task: updatedTask,
			message: `Task "${updatedTask.title}" updated successfully!`
		};
	}

	async deleteTask(taskId) {
		const updatedTasks = this.state.tasks.filter(task => task.id !== taskId);
		
		this.setState({
			...this.state,
			tasks: updatedTasks
		});

		return {
			success: true,
			message: 'Task deleted successfully!'
		};
	}

	async getTasks(filter = null) {
		let filteredTasks = this.state.tasks;

		if (filter) {
			switch (filter.toLowerCase()) {
				case 'pending':
					filteredTasks = this.state.tasks.filter(task => task.status === 'pending');
					break;
				case 'completed':
					filteredTasks = this.state.tasks.filter(task => task.status === 'completed');
					break;
				case 'high':
					filteredTasks = this.state.tasks.filter(task => task.priority === 'high');
					break;
				case 'overdue':
					const now = new Date();
					filteredTasks = this.state.tasks.filter(task => 
						task.dueDate && new Date(task.dueDate) < now && task.status !== 'completed'
					);
					break;
			}
		}

		return {
			tasks: filteredTasks,
			totalCount: this.state.tasks.length,
			filteredCount: filteredTasks.length
		};
	}

	async analyzeProductivity() {
		const tasks = this.state.tasks;
		const completedTasks = tasks.filter(task => task.status === 'completed');
		const pendingTasks = tasks.filter(task => task.status === 'pending');
		const overdueTasks = tasks.filter(task => {
			const now = new Date();
			return task.dueDate && new Date(task.dueDate) < now && task.status !== 'completed';
		});

		const priorityDistribution = tasks.reduce((acc, task) => {
			acc[task.priority] = (acc[task.priority] || 0) + 1;
			return acc;
		}, {});

		const analysis = {
			totalTasks: tasks.length,
			completedTasks: completedTasks.length,
			pendingTasks: pendingTasks.length,
			overdueTasks: overdueTasks.length,
			completionRate: tasks.length > 0 ? (completedTasks.length / tasks.length * 100).toFixed(1) : 0,
			priorityDistribution: priorityDistribution,
			averageCompletionTime: this.calculateAverageCompletionTime(completedTasks),
			recommendations: this.generateProductivityRecommendations(tasks)
		};

		return analysis;
	}

	// WebSocket handling for real-time updates
	async fetch(request) {
		const url = new URL(request.url);

		if (request.headers.get('Upgrade') === 'websocket') {
			const pair = new WebSocketPair();
			const [client, server] = Object.values(pair);

			this.env.ctx.acceptWebSocket(server);
			
			server.addEventListener('message', async (event) => {
				try {
					const data = JSON.parse(event.data);
					
					if (data.type === 'chat') {
						const result = await this.chat(data.message, data.sessionId);
						server.send(JSON.stringify({
							type: 'chat_response',
							...result
						}));
					}
				} catch (error) {
					server.send(JSON.stringify({
						type: 'error',
						message: error.message
					}));
				}
			});

			return new Response(null, {
				status: 101,
				webSocket: client,
			});
		}

		// Handle HTTP requests
		if (url.pathname === '/chat' && request.method === 'POST') {
			const { message, sessionId } = await request.json();
			const result = await this.chat(message, sessionId);
			
			return new Response(JSON.stringify(result), {
				headers: { 'Content-Type': 'application/json' }
			});
		}

		return new Response('Not found', { status: 404 });
	}

	// Helper methods
	getSystemPrompt() {
		const tasks = this.state?.tasks || [];
		const totalTasks = tasks.length;
		const pendingTasks = tasks.filter(t => t.status === 'pending').length;
		const completedTasks = tasks.filter(t => t.status === 'completed').length;
		
		return `You are an intelligent task management assistant. Your role is to help users organize, prioritize, and complete their tasks efficiently.

Key capabilities:
- Create, update, and delete tasks
- Set priorities and deadlines
- Track progress and provide insights
- Offer productivity recommendations
- Maintain conversation context

Current user state:
- Total tasks: ${totalTasks}
- Pending tasks: ${pendingTasks}
- Completed tasks: ${completedTasks}

Guidelines:
- Be helpful, concise, and actionable
- Suggest task breakdowns for complex requests
- Offer productivity tips when appropriate
- Ask clarifying questions when needed
- Maintain a friendly, professional tone

When users mention creating tasks, updating status, or managing their workload, proactively offer to help with specific actions.`;
	}

	prepareContextMessages(history) {
		// Return last 10 messages for context, excluding current message
		return history.slice(-10).map(msg => ({
			role: msg.role,
			content: msg.content
		}));
	}

	async processTaskActions(userMessage, assistantResponse) {
		const message = userMessage.toLowerCase();
		let actionPerformed = false;

		// Simple intent detection for task creation
		if (message.includes('create task') || message.includes('add task') || message.includes('new task')) {
			// Extract task details from the message
			const taskMatch = userMessage.match(/(?:create|add|new) task[:\s]+"?([^"]+)"?/i);
			if (taskMatch) {
				const title = taskMatch[1].trim();
				await this.createTask(title);
				actionPerformed = true;
			}
		}

		// Task completion
		if (message.includes('complete') || message.includes('done') || message.includes('finished')) {
			const taskKeywords = this.extractTaskKeywords(message);
			if (taskKeywords.length > 0) {
				const matchingTask = this.findTaskByKeywords(taskKeywords);
				if (matchingTask) {
					await this.updateTask(matchingTask.id, { status: 'completed' });
					actionPerformed = true;
				}
			}
		}

		return { actionPerformed };
	}

	extractTaskKeywords(message) {
		// Simple keyword extraction - in a real implementation, this could be more sophisticated
		const words = message.toLowerCase().split(/\s+/);
		return words.filter(word => word.length > 3);
	}

	findTaskByKeywords(keywords) {
		return this.state.tasks.find(task => {
			const taskText = (task.title + ' ' + task.description).toLowerCase();
			return keywords.some(keyword => taskText.includes(keyword));
		});
	}

	generateTaskId() {
		return 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
	}

	generateSuggestions() {
		const suggestions = [];
		const pendingTasks = this.state.tasks.filter(t => t.status === 'pending');
		
		if (pendingTasks.length === 0) {
			suggestions.push("You're all caught up! Consider adding new goals or tasks.");
		} else if (pendingTasks.length > 5) {
			suggestions.push("You have many pending tasks. Consider prioritizing the most important ones.");
		}

		const overdueTasks = this.state.tasks.filter(task => {
			const now = new Date();
			return task.dueDate && new Date(task.dueDate) < now && task.status !== 'completed';
		});

		if (overdueTasks.length > 0) {
			suggestions.push(`You have ${overdueTasks.length} overdue task(s). Consider addressing them first.`);
		}

		return suggestions;
	}

	async scheduleTaskReminder(task) {
		try {
			// Workflow scheduling temporarily disabled for local development
			console.log(`Would schedule reminder for task: ${task.title} at ${task.dueDate}`);
			// TODO: Re-enable when workflows are properly configured
			/*
			const reminderTime = new Date(task.dueDate);
			reminderTime.setHours(reminderTime.getHours() - 24); // 24 hours before due date

			if (reminderTime > new Date()) {
				await this.env.TASK_WORKFLOW.create({
					id: `reminder_${task.id}`,
					taskId: task.id,
					type: 'reminder',
					scheduledFor: reminderTime.toISOString(),
					agentId: this.name
				});
			}
			*/
		} catch (error) {
			console.error('Error scheduling task reminder:', error);
		}
	}

	calculateAverageCompletionTime(completedTasks) {
		if (completedTasks.length === 0) return null;

		const totalTime = completedTasks.reduce((sum, task) => {
			const created = new Date(task.createdAt);
			const completed = new Date(task.completedAt);
			return sum + (completed - created);
		}, 0);

		const averageMs = totalTime / completedTasks.length;
		const averageHours = Math.round(averageMs / (1000 * 60 * 60));

		return `${averageHours} hours`;
	}

	generateProductivityRecommendations(tasks) {
		const recommendations = [];
		const completedTasks = tasks.filter(t => t.status === 'completed');
		const completionRate = tasks.length > 0 ? completedTasks.length / tasks.length : 0;

		if (completionRate < 0.5) {
			recommendations.push("Consider breaking down large tasks into smaller, manageable subtasks.");
		}

		const highPriorityPending = tasks.filter(t => t.priority === 'high' && t.status === 'pending');
		if (highPriorityPending.length > 3) {
			recommendations.push("You have many high-priority tasks. Consider focusing on 2-3 at a time.");
		}

		if (tasks.length > 20) {
			recommendations.push("Consider archiving or deleting completed tasks to keep your list manageable.");
		}

		return recommendations;
	}
}
