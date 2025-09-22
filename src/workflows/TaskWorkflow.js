import { WorkflowEntrypoint, WorkflowStep } from 'cloudflare:workers';

export class TaskWorkflow extends WorkflowEntrypoint {
	async run(event, step) {
		const { taskId, type, scheduledFor, agentId } = event.payload;

		switch (type) {
			case 'reminder':
				await this.handleTaskReminder(step, taskId, agentId);
				break;
			case 'recurring_task':
				await this.handleRecurringTask(step, event.payload);
				break;
			case 'productivity_analysis':
				await this.handleProductivityAnalysis(step, agentId);
				break;
			case 'task_cleanup':
				await this.handleTaskCleanup(step, agentId);
				break;
			default:
				console.log(`Unknown workflow type: ${type}`);
		}
	}

	async handleTaskReminder(step, taskId, agentId) {
		// Step 1: Get the agent instance
		const agent = await step.do('get-agent', async () => {
			const agentId_obj = this.env.TASK_ASSISTANT_AGENT.idFromName(agentId);
			return this.env.TASK_ASSISTANT_AGENT.get(agentId_obj);
		});

		// Step 2: Get task details
		const taskDetails = await step.do('get-task-details', async () => {
			const response = await agent.fetch(new Request('http://agent/get-task', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ taskId })
			}));
			return response.json();
		});

		// Step 3: Check if task still exists and is pending
		if (!taskDetails.success || taskDetails.task.status === 'completed') {
			console.log(`Task ${taskId} no longer needs reminder`);
			return;
		}

		// Step 4: Send reminder notification
		await step.do('send-reminder', async () => {
			// In a real implementation, this could send email, SMS, or push notifications
			console.log(`Reminder: Task "${taskDetails.task.title}" is due soon!`);
			
			// For now, we'll update the task with a reminder flag
			await agent.fetch(new Request('http://agent/add-reminder', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					taskId: taskId,
					reminderSent: true,
					reminderTime: new Date().toISOString()
				})
			}));

			return { reminderSent: true };
		});

		// Step 5: Schedule follow-up reminder if task becomes overdue
		const task = taskDetails.task;
		if (task.dueDate) {
			const dueDate = new Date(task.dueDate);
			const now = new Date();
			
			if (dueDate > now) {
				await step.do('schedule-overdue-reminder', async () => {
					// Schedule another workflow for when the task becomes overdue
					await this.env.TASK_WORKFLOW.create({
						id: `overdue_${taskId}`,
						taskId: taskId,
						type: 'overdue_reminder',
						scheduledFor: dueDate.toISOString(),
						agentId: agentId
					}, {
						delay: dueDate.getTime() - now.getTime()
					});

					return { overdueReminderScheduled: true };
				});
			}
		}
	}

	async handleRecurringTask(step, payload) {
		const { templateTask, recurrencePattern, agentId } = payload;

		// Step 1: Get the agent instance
		const agent = await step.do('get-agent', async () => {
			const agentId_obj = this.env.TASK_ASSISTANT_AGENT.idFromName(agentId);
			return this.env.TASK_ASSISTANT_AGENT.get(agentId_obj);
		});

		// Step 2: Create new task based on template
		const newTask = await step.do('create-recurring-task', async () => {
			const nextDueDate = this.calculateNextDueDate(recurrencePattern);
			
			const taskData = {
				...templateTask,
				title: templateTask.title,
				description: templateTask.description || '',
				priority: templateTask.priority || 'medium',
				dueDate: nextDueDate.toISOString(),
				tags: [...(templateTask.tags || []), 'recurring']
			};

			const response = await agent.fetch(new Request('http://agent/create-task', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(taskData)
			}));

			return response.json();
		});

		// Step 3: Schedule next recurrence
		if (newTask.success) {
			await step.do('schedule-next-recurrence', async () => {
				const nextRecurrenceDate = this.calculateNextDueDate(recurrencePattern);
				
				await this.env.TASK_WORKFLOW.create({
					id: `recurring_${Date.now()}`,
					templateTask: templateTask,
					recurrencePattern: recurrencePattern,
					type: 'recurring_task',
					agentId: agentId
				}, {
					delay: nextRecurrenceDate.getTime() - new Date().getTime()
				});

				return { nextRecurrenceScheduled: true };
			});
		}
	}

	async handleProductivityAnalysis(step, agentId) {
		// Step 1: Get the agent instance
		const agent = await step.do('get-agent', async () => {
			const agentId_obj = this.env.TASK_ASSISTANT_AGENT.idFromName(agentId);
			return this.env.TASK_ASSISTANT_AGENT.get(agentId_obj);
		});

		// Step 2: Gather productivity data
		const productivityData = await step.do('analyze-productivity', async () => {
			const response = await agent.fetch(new Request('http://agent/analyze-productivity', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' }
			}));
			return response.json();
		});

		// Step 3: Generate insights and recommendations
		const insights = await step.do('generate-insights', async () => {
			const analysis = productivityData;
			
			// Use AI to generate more sophisticated insights
			const aiInsights = await this.env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
				messages: [
					{
						role: 'system',
						content: 'You are a productivity analyst. Analyze the following task data and provide actionable insights and recommendations.'
					},
					{
						role: 'user',
						content: `Task Analysis Data: ${JSON.stringify(analysis, null, 2)}`
					}
				],
				max_tokens: 500,
				temperature: 0.7
			});

			return {
				...analysis,
				aiInsights: aiInsights.response,
				generatedAt: new Date().toISOString()
			};
		});

		// Step 4: Store insights for later retrieval
		await step.do('store-insights', async () => {
			// Store in agent's state or external storage
			await agent.fetch(new Request('http://agent/store-insights', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					insights: insights,
					timestamp: new Date().toISOString()
				})
			}));

			return { insightsStored: true };
		});

		// Step 5: Schedule next analysis
		await step.do('schedule-next-analysis', async () => {
			const nextAnalysisDate = new Date();
			nextAnalysisDate.setDate(nextAnalysisDate.getDate() + 7); // Weekly analysis

			await this.env.TASK_WORKFLOW.create({
				id: `productivity_analysis_${Date.now()}`,
				type: 'productivity_analysis',
				agentId: agentId
			}, {
				delay: nextAnalysisDate.getTime() - new Date().getTime()
			});

			return { nextAnalysisScheduled: true };
		});
	}

	async handleTaskCleanup(step, agentId) {
		// Step 1: Get the agent instance
		const agent = await step.do('get-agent', async () => {
			const agentId_obj = this.env.TASK_ASSISTANT_AGENT.idFromName(agentId);
			return this.env.TASK_ASSISTANT_AGENT.get(agentId_obj);
		});

		// Step 2: Get all tasks
		const allTasks = await step.do('get-all-tasks', async () => {
			const response = await agent.fetch(new Request('http://agent/get-tasks', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' }
			}));
			return response.json();
		});

		// Step 3: Identify tasks for cleanup
		const tasksForCleanup = await step.do('identify-cleanup-tasks', async () => {
			const tasks = allTasks.tasks || [];
			const thirtyDaysAgo = new Date();
			thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

			const oldCompletedTasks = tasks.filter(task => 
				task.status === 'completed' && 
				new Date(task.completedAt) < thirtyDaysAgo
			);

			const stalePendingTasks = tasks.filter(task => 
				task.status === 'pending' && 
				new Date(task.createdAt) < thirtyDaysAgo &&
				!task.dueDate // Tasks without due dates that are very old
			);

			return {
				oldCompleted: oldCompletedTasks,
				stalePending: stalePendingTasks
			};
		});

		// Step 4: Archive old completed tasks
		if (tasksForCleanup.oldCompleted.length > 0) {
			await step.do('archive-old-tasks', async () => {
				for (const task of tasksForCleanup.oldCompleted) {
					await agent.fetch(new Request('http://agent/archive-task', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ taskId: task.id })
					}));
				}

				return { archivedCount: tasksForCleanup.oldCompleted.length };
			});
		}

		// Step 5: Notify about stale pending tasks
		if (tasksForCleanup.stalePending.length > 0) {
			await step.do('notify-stale-tasks', async () => {
				// In a real implementation, this could send notifications
				console.log(`Found ${tasksForCleanup.stalePending.length} stale pending tasks that may need attention`);
				
				return { stalePendingCount: tasksForCleanup.stalePending.length };
			});
		}

		// Step 6: Schedule next cleanup
		await step.do('schedule-next-cleanup', async () => {
			const nextCleanupDate = new Date();
			nextCleanupDate.setDate(nextCleanupDate.getDate() + 30); // Monthly cleanup

			await this.env.TASK_WORKFLOW.create({
				id: `task_cleanup_${Date.now()}`,
				type: 'task_cleanup',
				agentId: agentId
			}, {
				delay: nextCleanupDate.getTime() - new Date().getTime()
			});

			return { nextCleanupScheduled: true };
		});
	}

	calculateNextDueDate(recurrencePattern) {
		const now = new Date();
		
		switch (recurrencePattern.type) {
			case 'daily':
				now.setDate(now.getDate() + (recurrencePattern.interval || 1));
				break;
			case 'weekly':
				now.setDate(now.getDate() + (7 * (recurrencePattern.interval || 1)));
				break;
			case 'monthly':
				now.setMonth(now.getMonth() + (recurrencePattern.interval || 1));
				break;
			case 'yearly':
				now.setFullYear(now.getFullYear() + (recurrencePattern.interval || 1));
				break;
			default:
				now.setDate(now.getDate() + 1); // Default to daily
		}

		return now;
	}
}
