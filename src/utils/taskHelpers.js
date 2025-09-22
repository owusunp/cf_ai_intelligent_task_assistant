/**
 * Utility functions for task management operations
 */

/**
 * Validates task data before creation or update
 * @param {Object} taskData - The task data to validate
 * @returns {Object} - Validation result with isValid boolean and errors array
 */
export function validateTaskData(taskData) {
	const errors = [];
	
	if (!taskData.title || taskData.title.trim().length === 0) {
		errors.push('Task title is required');
	}
	
	if (taskData.title && taskData.title.length > 200) {
		errors.push('Task title must be less than 200 characters');
	}
	
	if (taskData.description && taskData.description.length > 1000) {
		errors.push('Task description must be less than 1000 characters');
	}
	
	const validPriorities = ['low', 'medium', 'high'];
	if (taskData.priority && !validPriorities.includes(taskData.priority.toLowerCase())) {
		errors.push('Priority must be one of: low, medium, high');
	}
	
	const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
	if (taskData.status && !validStatuses.includes(taskData.status.toLowerCase())) {
		errors.push('Status must be one of: pending, in_progress, completed, cancelled');
	}
	
	if (taskData.dueDate) {
		const dueDate = new Date(taskData.dueDate);
		if (isNaN(dueDate.getTime())) {
			errors.push('Due date must be a valid date');
		}
	}
	
	return {
		isValid: errors.length === 0,
		errors: errors
	};
}

/**
 * Formats a task for display purposes
 * @param {Object} task - The task object
 * @returns {Object} - Formatted task object
 */
export function formatTaskForDisplay(task) {
	return {
		id: task.id,
		title: task.title,
		description: task.description || '',
		priority: task.priority || 'medium',
		status: task.status,
		createdAt: formatDate(task.createdAt),
		updatedAt: formatDate(task.updatedAt),
		dueDate: task.dueDate ? formatDate(task.dueDate) : null,
		completedAt: task.completedAt ? formatDate(task.completedAt) : null,
		tags: task.tags || [],
		isOverdue: isTaskOverdue(task)
	};
}

/**
 * Checks if a task is overdue
 * @param {Object} task - The task object
 * @returns {boolean} - True if task is overdue
 */
export function isTaskOverdue(task) {
	if (!task.dueDate || task.status === 'completed' || task.status === 'cancelled') {
		return false;
	}
	
	const now = new Date();
	const dueDate = new Date(task.dueDate);
	
	return dueDate < now;
}

/**
 * Formats a date string for display
 * @param {string} dateString - ISO date string
 * @returns {string} - Formatted date string
 */
export function formatDate(dateString) {
	if (!dateString) return '';
	
	const date = new Date(dateString);
	if (isNaN(date.getTime())) return '';
	
	return date.toLocaleDateString('en-US', {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

/**
 * Calculates task completion statistics
 * @param {Array} tasks - Array of task objects
 * @returns {Object} - Statistics object
 */
export function calculateTaskStats(tasks) {
	const total = tasks.length;
	const completed = tasks.filter(t => t.status === 'completed').length;
	const pending = tasks.filter(t => t.status === 'pending').length;
	const inProgress = tasks.filter(t => t.status === 'in_progress').length;
	const overdue = tasks.filter(t => isTaskOverdue(t)).length;
	
	const priorityStats = tasks.reduce((acc, task) => {
		const priority = task.priority || 'medium';
		acc[priority] = (acc[priority] || 0) + 1;
		return acc;
	}, {});
	
	return {
		total,
		completed,
		pending,
		inProgress,
		overdue,
		completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
		priorityDistribution: priorityStats
	};
}

/**
 * Filters tasks based on criteria
 * @param {Array} tasks - Array of task objects
 * @param {Object} filters - Filter criteria
 * @returns {Array} - Filtered tasks
 */
export function filterTasks(tasks, filters) {
	let filtered = [...tasks];
	
	if (filters.status) {
		filtered = filtered.filter(task => task.status === filters.status);
	}
	
	if (filters.priority) {
		filtered = filtered.filter(task => task.priority === filters.priority);
	}
	
	if (filters.overdue) {
		filtered = filtered.filter(task => isTaskOverdue(task));
	}
	
	if (filters.tags && filters.tags.length > 0) {
		filtered = filtered.filter(task => 
			task.tags && task.tags.some(tag => filters.tags.includes(tag))
		);
	}
	
	if (filters.search) {
		const searchTerm = filters.search.toLowerCase();
		filtered = filtered.filter(task => 
			task.title.toLowerCase().includes(searchTerm) ||
			(task.description && task.description.toLowerCase().includes(searchTerm))
		);
	}
	
	return filtered;
}

/**
 * Sorts tasks based on criteria
 * @param {Array} tasks - Array of task objects
 * @param {string} sortBy - Sort criteria (priority, dueDate, createdAt, title)
 * @param {string} order - Sort order (asc, desc)
 * @returns {Array} - Sorted tasks
 */
export function sortTasks(tasks, sortBy = 'createdAt', order = 'desc') {
	const sorted = [...tasks];
	
	const priorityOrder = { 'high': 3, 'medium': 2, 'low': 1 };
	
	sorted.sort((a, b) => {
		let comparison = 0;
		
		switch (sortBy) {
			case 'priority':
				comparison = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2);
				break;
			case 'dueDate':
				const aDate = a.dueDate ? new Date(a.dueDate) : new Date('9999-12-31');
				const bDate = b.dueDate ? new Date(b.dueDate) : new Date('9999-12-31');
				comparison = aDate - bDate;
				break;
			case 'createdAt':
				comparison = new Date(a.createdAt) - new Date(b.createdAt);
				break;
			case 'title':
				comparison = a.title.localeCompare(b.title);
				break;
			default:
				comparison = new Date(a.createdAt) - new Date(b.createdAt);
		}
		
		return order === 'desc' ? -comparison : comparison;
	});
	
	return sorted;
}

/**
 * Extracts task intent from user message using simple pattern matching
 * @param {string} message - User message
 * @returns {Object} - Extracted intent and parameters
 */
export function extractTaskIntent(message) {
	const lowerMessage = message.toLowerCase();
	
	// Create task patterns
	const createPatterns = [
		/(?:create|add|new) (?:a )?task[:\s]+"?([^"]+)"?/i,
		/(?:i need to|i have to|i want to) (.+)/i,
		/(?:remind me to|help me) (.+)/i
	];
	
	// Update task patterns
	const updatePatterns = [
		/(?:mark|set|update) (.+?) (?:as|to) (completed|done|finished|pending|in progress)/i,
		/(?:complete|finish) (?:the )?task (.+)/i
	];
	
	// Delete task patterns
	const deletePatterns = [
		/(?:delete|remove|cancel) (?:the )?task (.+)/i
	];
	
	// Check for create intent
	for (const pattern of createPatterns) {
		const match = message.match(pattern);
		if (match) {
			return {
				intent: 'create_task',
				title: match[1].trim(),
				confidence: 0.8
			};
		}
	}
	
	// Check for update intent
	for (const pattern of updatePatterns) {
		const match = message.match(pattern);
		if (match) {
			const status = match[2].toLowerCase();
			const mappedStatus = status === 'done' || status === 'finished' ? 'completed' : 
							   status === 'in progress' ? 'in_progress' : status;
			
			return {
				intent: 'update_task',
				taskIdentifier: match[1].trim(),
				status: mappedStatus,
				confidence: 0.8
			};
		}
	}
	
	// Check for delete intent
	for (const pattern of deletePatterns) {
		const match = message.match(pattern);
		if (match) {
			return {
				intent: 'delete_task',
				taskIdentifier: match[1].trim(),
				confidence: 0.8
			};
		}
	}
	
	// Check for list/query intents
	if (lowerMessage.includes('show') || lowerMessage.includes('list') || lowerMessage.includes('what tasks')) {
		return {
			intent: 'list_tasks',
			confidence: 0.7
		};
	}
	
	if (lowerMessage.includes('productivity') || lowerMessage.includes('progress') || lowerMessage.includes('how am i doing')) {
		return {
			intent: 'analyze_productivity',
			confidence: 0.7
		};
	}
	
	return {
		intent: 'general_chat',
		confidence: 0.5
	};
}

/**
 * Generates productivity insights based on task data
 * @param {Array} tasks - Array of task objects
 * @returns {Object} - Insights object
 */
export function generateProductivityInsights(tasks) {
	const stats = calculateTaskStats(tasks);
	const insights = [];
	const recommendations = [];
	
	// Completion rate insights
	if (stats.completionRate >= 80) {
		insights.push('🎉 Excellent completion rate! You\'re very productive.');
	} else if (stats.completionRate >= 60) {
		insights.push('👍 Good completion rate, but there\'s room for improvement.');
	} else {
		insights.push('📈 Your completion rate could use some work. Consider focusing on fewer tasks at once.');
	}
	
	// Overdue tasks insights
	if (stats.overdue > 0) {
		insights.push(`⚠️ You have ${stats.overdue} overdue task(s) that need attention.`);
		recommendations.push('Prioritize overdue tasks to get back on track.');
	}
	
	// Task load insights
	if (stats.pending > 10) {
		insights.push('📚 You have quite a few pending tasks. Consider breaking them into smaller chunks.');
		recommendations.push('Focus on 3-5 high-priority tasks at a time for better results.');
	}
	
	// Priority distribution insights
	const highPriorityPending = tasks.filter(t => t.priority === 'high' && t.status === 'pending').length;
	if (highPriorityPending > 3) {
		recommendations.push('You have many high-priority tasks. Consider if they all truly need to be high priority.');
	}
	
	return {
		insights,
		recommendations,
		stats
	};
}
