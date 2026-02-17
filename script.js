class StorageManager {
	static get(key, fallback) {
		const raw = localStorage.getItem(key);
		if (!raw) return fallback;
		try {
			return JSON.parse(raw);
		} catch (error) {
			return fallback;
		}
	}

	static set(key, value) {
		localStorage.setItem(key, JSON.stringify(value));
	}
}

const DateUtils = {
	toKey(date) {
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, "0");
		const day = String(date.getDate()).padStart(2, "0");
		return `${year}-${month}-${day}`;
	},
	toDisplay(date) {
		return date.toLocaleDateString(undefined, {
			weekday: "short",
			month: "short",
			day: "numeric",
			year: "numeric",
		});
	},
	addDays(date, days) {
		const next = new Date(date);
		next.setDate(next.getDate() + days);
		return next;
	},
	startOfDay(date) {
		const next = new Date(date);
		next.setHours(0, 0, 0, 0);
		return next;
	},
	weekdayIndex(date) {
		const day = date.getDay();
		return (day + 6) % 7;
	},
};

class HabitManager {
	constructor() {
		this.habits = StorageManager.get("habitTracker.habits", []);
		this.activeHabitId = StorageManager.get("habitTracker.activeHabit", "");
	}

	save() {
		StorageManager.set("habitTracker.habits", this.habits);
		StorageManager.set("habitTracker.activeHabit", this.activeHabitId);
	}

	addHabit({ name, description, startDate, frequency }) {
		const habit = {
			id: crypto.randomUUID(),
			name,
			description,
			startDate,
			frequency,
			completions: {},
		};
		this.habits.unshift(habit);
		if (!this.activeHabitId) {
			this.activeHabitId = habit.id;
		}
		this.save();
	}

	updateHabit(id, updates) {
		this.habits = this.habits.map((habit) =>
			habit.id === id ? { ...habit, ...updates } : habit
		);
		this.save();
	}

	deleteHabit(id) {
		this.habits = this.habits.filter((habit) => habit.id !== id);
		if (this.activeHabitId === id) {
			this.activeHabitId = this.habits[0]?.id || "";
		}
		this.save();
	}

	setActiveHabit(id) {
		this.activeHabitId = id;
		this.save();
	}

	getActiveHabit() {
		return this.habits.find((habit) => habit.id === this.activeHabitId) || null;
	}

	isDueOnDate(habit, dateKey) {
		const date = new Date(dateKey);
		const start = habit.startDate ? new Date(habit.startDate) : null;
		if (start && DateUtils.startOfDay(date) < DateUtils.startOfDay(start)) {
			return false;
		}
		if (habit.frequency === "weekdays") {
			const day = date.getDay();
			return day !== 0 && day !== 6;
		}
		return true;
	}

	toggleCompletion(id, dateKey) {
		this.habits = this.habits.map((habit) => {
			if (habit.id !== id) return habit;
			const completions = { ...habit.completions };
			if (completions[dateKey]) {
				delete completions[dateKey];
			} else {
				completions[dateKey] = true;
			}
			return { ...habit, completions };
		});
		this.save();
	}

	isCompleted(id, dateKey) {
		const habit = this.habits.find((item) => item.id === id);
		return Boolean(habit?.completions?.[dateKey]);
	}

	getCompletionCountForDate(dateKey) {
		return this.habits.reduce((count, habit) => {
			if (habit.completions?.[dateKey]) return count + 1;
			return count;
		}, 0);
	}

	getCompletedHabitsForDate(dateKey) {
		return this.habits.filter((habit) => habit.completions?.[dateKey]);
	}
}

class HeatmapRenderer {
	constructor(grid, emptyState) {
		this.grid = grid;
		this.emptyState = emptyState;
	}

	render(range, habitManager) {
		const today = DateUtils.startOfDay(new Date());
		const { start, end } = this.getRange(range, today);
		const dates = this.buildDateRange(start, end);

		this.grid.innerHTML = "";

		let week = this.createWeek();
		this.grid.appendChild(week);

		const leading = DateUtils.weekdayIndex(dates[0]);
		for (let i = 0; i < leading; i += 1) {
			week.appendChild(this.createEmptyDay());
		}

		dates.forEach((date) => {
			if (week.children.length >= 7) {
				week = this.createWeek();
				this.grid.appendChild(week);
			}
			const key = DateUtils.toKey(date);
			const count = habitManager.getCompletionCountForDate(key);
			const level = Math.min(count, 3);
			const dayButton = this.createDay(key, level, count > 0);
			if (key === DateUtils.toKey(today)) {
				dayButton.classList.add("is-today");
			}
			week.appendChild(dayButton);
		});

		const remainder = 7 - week.children.length;
		if (remainder < 7) {
			for (let i = 0; i < remainder; i += 1) {
				week.appendChild(this.createEmptyDay());
			}
		}

		const hasAnyCompletions = habitManager.habits.some(
			(habit) => Object.keys(habit.completions || {}).length > 0
		);
		this.emptyState.style.display = hasAnyCompletions ? "none" : "block";
	}

	getRange(range, today) {
		if (range === "month") {
			const start = new Date(today.getFullYear(), today.getMonth(), 1);
			const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
			return { start, end };
		}
		const end = today;
		const start = DateUtils.addDays(end, -364);
		return { start, end };
	}

	buildDateRange(start, end) {
		const dates = [];
		let cursor = DateUtils.startOfDay(start);
		const last = DateUtils.startOfDay(end);
		while (cursor <= last) {
			dates.push(new Date(cursor));
			cursor = DateUtils.addDays(cursor, 1);
		}
		return dates;
	}

	createWeek() {
		const week = document.createElement("div");
		week.className = "heatmap-week";
		return week;
	}

	createEmptyDay() {
		const day = document.createElement("button");
		day.type = "button";
		day.className = "heatmap-day empty";
		day.setAttribute("aria-hidden", "true");
		return day;
	}

	createDay(dateKey, level, hasCompletion) {
		const day = document.createElement("button");
		day.type = "button";
		day.className = `heatmap-day level-${level}`;
		day.dataset.date = dateKey;
		day.setAttribute("role", "gridcell");
		day.setAttribute("aria-label", dateKey);
		if (hasCompletion) {
			day.classList.add("has-completion");
		}
		return day;
	}
}

class StatsCalculator {
	constructor(habitManager) {
		this.habitManager = habitManager;
	}

	getCompletionDates() {
		const dates = new Set();
		this.habitManager.habits.forEach((habit) => {
			Object.keys(habit.completions || {}).forEach((key) => dates.add(key));
		});
		return Array.from(dates).sort();
	}

	getStreaks() {
		const dates = this.getCompletionDates();
		if (!dates.length) return { current: 0, longest: 0 };

		const todayKey = DateUtils.toKey(new Date());
		const dateSet = new Set(dates);

		let current = 0;
		let cursor = new Date(todayKey);
		while (dateSet.has(DateUtils.toKey(cursor))) {
			current += 1;
			cursor = DateUtils.addDays(cursor, -1);
		}

		let longest = 0;
		let streak = 0;
		for (let i = 0; i < dates.length; i += 1) {
			if (i === 0) {
				streak = 1;
			} else {
				const prev = new Date(dates[i - 1]);
				const curr = new Date(dates[i]);
				const diff = (curr - prev) / (1000 * 60 * 60 * 24);
				streak = diff === 1 ? streak + 1 : 1;
			}
			longest = Math.max(longest, streak);
		}

		return { current, longest };
	}

	getWeeklySummary() {
		const end = DateUtils.startOfDay(new Date());
		const start = DateUtils.addDays(end, -6);
		let count = 0;
		let cursor = start;
		while (cursor <= end) {
			const key = DateUtils.toKey(cursor);
			count += this.habitManager.getCompletionCountForDate(key);
			cursor = DateUtils.addDays(cursor, 1);
		}
		return count;
	}

	getTotalCompletedDays() {
		return this.getCompletionDates().length;
	}

	getCompletionRate() {
		const end = DateUtils.startOfDay(new Date());
		const start = DateUtils.addDays(end, -364);
		const dates = [];
		let cursor = start;
		while (cursor <= end) {
			dates.push(DateUtils.toKey(cursor));
			cursor = DateUtils.addDays(cursor, 1);
		}

		let possible = 0;
		let completed = 0;

		dates.forEach((key) => {
			this.habitManager.habits.forEach((habit) => {
				if (this.habitManager.isDueOnDate(habit, key)) {
					possible += 1;
					if (habit.completions?.[key]) {
						completed += 1;
					}
				}
			});
		});

		if (possible === 0) return 0;
		return Math.round((completed / possible) * 100);
	}
}

class UIController {
	constructor() {
		this.habitManager = new HabitManager();
		this.stats = new StatsCalculator(this.habitManager);
		this.heatmap = new HeatmapRenderer(
			document.getElementById("heatmapGrid"),
			document.getElementById("heatmapEmpty")
		);

		this.addHabitForm = document.getElementById("addHabitForm");
		this.habitNameInput = document.getElementById("habitNameInput");
		this.habitDescriptionInput = document.getElementById("habitDescriptionInput");
		this.habitStartDateInput = document.getElementById("habitStartDateInput");
		this.habitFrequencyInput = document.getElementById("habitFrequencyInput");

		this.todayHabitList = document.getElementById("todayHabitList");
		this.todayHabitsEmpty = document.getElementById("todayHabitsEmpty");
		this.todaySummary = document.getElementById("todaySummary");
		this.activeHabitLabel = document.getElementById("activeHabitLabel");

		this.currentDate = document.getElementById("currentDate");
		this.motivationLine = document.getElementById("motivationLine");

		this.rangeYearBtn = document.getElementById("rangeYearBtn");
		this.rangeMonthBtn = document.getElementById("rangeMonthBtn");

		this.currentStreakValue = document.getElementById("currentStreakValue");
		this.currentStreakNote = document.getElementById("currentStreakNote");
		this.longestStreakValue = document.getElementById("longestStreakValue");
		this.completedTodayValue = document.getElementById("completedTodayValue");
		this.completedTodayNote = document.getElementById("completedTodayNote");
		this.completionRateValue = document.getElementById("completionRateValue");
		this.totalCompletedValue = document.getElementById("totalCompletedValue");
		this.weeklySummaryValue = document.getElementById("weeklySummaryValue");

		this.tooltip = document.getElementById("tooltip");

		this.activeRange = "year";
		this.bindEvents();
		this.initDateHeader();
		this.render();
	}

	bindEvents() {
		this.addHabitForm.addEventListener("submit", (event) => this.handleAddHabit(event));
		this.todayHabitList.addEventListener("click", (event) => this.handleHabitAction(event));
		this.todayHabitList.addEventListener("change", (event) => this.handleHabitToggle(event));
		document
			.getElementById("heatmapGrid")
			.addEventListener("click", (event) => this.handleHeatmapClick(event));
		document
			.getElementById("heatmapGrid")
			.addEventListener("mousemove", (event) => this.handleHeatmapHover(event));
		document
			.getElementById("heatmapGrid")
			.addEventListener("mouseleave", () => this.hideTooltip());
		this.rangeYearBtn.addEventListener("click", () => this.setRange("year"));
		this.rangeMonthBtn.addEventListener("click", () => this.setRange("month"));
	}

	initDateHeader() {
		const today = new Date();
		this.currentDate.textContent = today.toLocaleDateString(undefined, {
			weekday: "long",
			month: "long",
			day: "numeric",
			year: "numeric",
		});
		const lines = [
			"Small steps stack into lasting change.",
			"Consistency beats intensity every time.",
			"Your future self is built today.",
			"Show up gently, and keep showing up.",
		];
		this.motivationLine.textContent = lines[today.getDate() % lines.length];
	}

	render() {
		this.renderHabitList();
		this.heatmap.render(this.activeRange, this.habitManager);
		this.renderStats();
		this.updateActiveHabitLabel();
	}

	renderHabitList() {
		const todayKey = DateUtils.toKey(new Date());
		this.todayHabitList.innerHTML = "";

		if (this.habitManager.habits.length === 0) {
			this.todayHabitsEmpty.style.display = "block";
			this.activeHabitLabel.textContent = "Active habit: None";
			return;
		}

		const dueHabits = this.habitManager.habits.filter((habit) =>
			this.habitManager.isDueOnDate(habit, todayKey)
		);

		if (dueHabits.length === 0) {
			this.todaySummary.textContent = "No habits scheduled for today.";
		} else {
			this.todaySummary.textContent = "Check off what you complete today.";
		}

		this.todayHabitsEmpty.style.display = dueHabits.length ? "none" : "block";

		dueHabits.forEach((habit) => {
			const completed = Boolean(habit.completions?.[todayKey]);
			const item = document.createElement("li");
			item.className = `habit-item${completed ? " completed" : ""}${
				habit.id === this.habitManager.activeHabitId ? " active" : ""
			}`;
			item.dataset.id = habit.id;
			item.innerHTML = `
				<div class="habit-left">
					<div class="habit-toggle-wrapper">
						<input
							class="checkbox"
							type="checkbox"
							data-action="toggle"
							${completed ? "checked" : ""}
							aria-label="Toggle completion"
						/>
					</div>
					<div class="habit-main">
						<span class="habit-name">${habit.name}</span>
						<span class="habit-description">${habit.description || "No description"}</span>
						<span class="habit-meta">${this.formatFrequency(habit)}</span>
					</div>
				</div>
				<div class="habit-actions">
					<button class="btn-icon" data-action="active">Focus</button>
					<button class="btn-icon" data-action="edit">Edit</button>
					<button class="btn-icon" data-action="delete">Delete</button>
				</div>
			`;
			this.todayHabitList.appendChild(item);
		});
	}

	formatFrequency(habit) {
		const start = habit.startDate
			? new Date(habit.startDate).toLocaleDateString(undefined, {
					month: "short",
					day: "numeric",
				})
			: "Today";
		const frequencyLabel = habit.frequency === "weekdays" ? "Weekdays" : "Daily";
		return `${frequencyLabel} · Started ${start}`;
	}

	renderStats() {
		const streaks = this.stats.getStreaks();
		this.currentStreakValue.textContent = `${streaks.current} days`;
		this.currentStreakNote.textContent =
			streaks.current > 0
				? "Keep the streak alive tomorrow."
				: "Start a streak by checking in today.";
		this.longestStreakValue.textContent = `${streaks.longest} days`;

		const todayKey = DateUtils.toKey(new Date());
		const completedToday = this.habitManager.getCompletionCountForDate(todayKey);
		this.completedTodayValue.textContent = completedToday;
		this.completedTodayNote.textContent =
			completedToday > 0
				? "Nice work showing up today."
				: "Check off a habit to start your day.";

		const completionRate = this.stats.getCompletionRate();
		this.completionRateValue.textContent = `${completionRate}%`;

		this.totalCompletedValue.textContent = `${this.stats.getTotalCompletedDays()} days`;
		this.weeklySummaryValue.textContent = `${this.stats.getWeeklySummary()} check-ins`;
	}

	updateActiveHabitLabel() {
		const active = this.habitManager.getActiveHabit();
		this.activeHabitLabel.textContent = active
			? `Active habit: ${active.name}`
			: "Active habit: None";
	}

	handleAddHabit(event) {
		event.preventDefault();
		const name = this.habitNameInput.value.trim();
		if (!name) return;
		const description = this.habitDescriptionInput.value.trim();
		const startDate = this.habitStartDateInput.value || DateUtils.toKey(new Date());
		const frequency = this.habitFrequencyInput.value;

		this.habitManager.addHabit({ name, description, startDate, frequency });
		this.addHabitForm.reset();
		this.render();
	}

	handleHabitAction(event) {
		const button = event.target.closest("button");
		if (!button) return;
		const action = button.dataset.action;
		const habitItem = event.target.closest(".habit-item");
		if (!habitItem) return;
		const habitId = habitItem.dataset.id;

		if (action === "delete") {
			this.habitManager.deleteHabit(habitId);
		}

		if (action === "edit") {
			const habit = this.habitManager.habits.find((item) => item.id === habitId);
			if (!habit) return;
			const updatedName = prompt("Edit habit name", habit.name);
			if (!updatedName) return;
			const updatedDescription = prompt(
				"Edit description",
				habit.description || ""
			);
			this.habitManager.updateHabit(habitId, {
				name: updatedName.trim(),
				description: updatedDescription?.trim() || "",
			});
		}

		if (action === "active") {
			this.habitManager.setActiveHabit(habitId);
		}

		this.render();
	}

	handleHabitToggle(event) {
		const checkbox = event.target.closest("input[data-action='toggle']");
		if (!checkbox) return;
		const habitItem = event.target.closest(".habit-item");
		if (!habitItem) return;
		const habitId = habitItem.dataset.id;
		const todayKey = DateUtils.toKey(new Date());
		this.habitManager.toggleCompletion(habitId, todayKey);
		this.render();
	}

	handleHeatmapClick(event) {
		const target = event.target.closest(".heatmap-day");
		if (!target || target.classList.contains("empty")) return;
		const dateKey = target.dataset.date;
		if (!dateKey) return;

		const active = this.habitManager.getActiveHabit();
		if (!active) {
			this.todaySummary.textContent = "Select an active habit to track in the calendar.";
			return;
		}
		this.habitManager.toggleCompletion(active.id, dateKey);
		this.render();
	}

	handleHeatmapHover(event) {
		const target = event.target.closest(".heatmap-day");
		if (!target || target.classList.contains("empty")) {
			this.hideTooltip();
			return;
		}
		const dateKey = target.dataset.date;
		if (!dateKey) return;
		this.showTooltip(target, dateKey, event);
	}

	showTooltip(target, dateKey, event) {
		const date = new Date(dateKey);
		const habits = this.habitManager.habits;
		const rows = habits.length
			? habits
					.map((habit) => {
						const due = this.habitManager.isDueOnDate(habit, dateKey);
						const completed = Boolean(habit.completions?.[dateKey]);
						const status = completed ? "Done" : due ? "Not yet" : "Not scheduled";
						return `
							<div class="tooltip-row">
								<span class="tooltip-label">${habit.name}</span>
								<span class="tooltip-strong">${status}</span>
							</div>
						`;
					})
					.join("")
			: "<div class=\"tooltip-row\">No habits yet</div>";

		this.tooltip.innerHTML = `
			<div class="tooltip-heading">${DateUtils.toDisplay(date)}</div>
			${rows}
		`;
		this.tooltip.setAttribute("data-visible", "true");
		this.tooltip.setAttribute("aria-hidden", "false");

		const offset = 14;
		this.tooltip.style.left = `${event.pageX + offset}px`;
		this.tooltip.style.top = `${event.pageY + offset}px`;
	}

	hideTooltip() {
		this.tooltip.setAttribute("data-visible", "false");
		this.tooltip.setAttribute("aria-hidden", "true");
	}

	setRange(range) {
		this.activeRange = range;
		this.rangeYearBtn.classList.toggle("chip-active", range === "year");
		this.rangeMonthBtn.classList.toggle("chip-active", range === "month");
		this.heatmap.render(this.activeRange, this.habitManager);
	}
}

document.addEventListener("DOMContentLoaded", () => {
	new UIController();
});
