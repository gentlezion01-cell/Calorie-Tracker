/**
 * CalorieFlow — Smart Calorie Tracker
 * Pure vanilla JavaScript with localStorage persistence.
 * Security: Uses textContent and createElement for all DOM manipulation.
 *           No innerHTML, outerHTML, document.write, or insertAdjacentHTML.
 */

(function () {
    'use strict';

    // ===== Constants =====
    const STORAGE_KEYS = {
        ENTRIES: 'calorieflow_entries',
        GOAL: 'calorieflow_goal',
        THEME: 'calorieflow_theme',
    };

    const DEFAULT_GOAL = 2000;
    const MAX_NAME_LENGTH = 100;
    const MAX_CALORIES = 99999;
    const MIN_CALORIES = 1;
    const MIN_GOAL = 500;
    const MAX_GOAL = 10000;

    const MEAL_EMOJIS = {
        breakfast: '\u{1F373}',
        lunch: '\u{1F957}',
        dinner: '\u{1F35D}',
        snack: '\u{1F34E}',
    };

    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // ===== State =====
    let currentDate = new Date();
    let calorieGoal = DEFAULT_GOAL;
    let pendingDeleteId = null;

    // ===== DOM References =====
    const dom = {
        // Date nav
        prevDayBtn: document.getElementById('prev-day-btn'),
        nextDayBtn: document.getElementById('next-day-btn'),
        currentDate: document.getElementById('current-date'),
        dateLabel: document.getElementById('date-label'),

        // Progress
        progressRingFill: document.getElementById('progress-ring-fill'),
        consumedCalories: document.getElementById('consumed-calories'),
        statGoal: document.getElementById('stat-goal'),
        statRemaining: document.getElementById('stat-remaining'),
        statEntries: document.getElementById('stat-entries'),

        // Form
        entryForm: document.getElementById('entry-form'),
        foodName: document.getElementById('food-name'),
        foodCalories: document.getElementById('food-calories'),
        mealType: document.getElementById('meal-type'),

        // Entries
        entriesList: document.getElementById('entries-list'),
        emptyState: document.getElementById('empty-state'),
        clearAllBtn: document.getElementById('clear-all-btn'),

        // Meal breakdown
        mealBreakfastCal: document.getElementById('meal-breakfast-cal'),
        mealLunchCal: document.getElementById('meal-lunch-cal'),
        mealDinnerCal: document.getElementById('meal-dinner-cal'),
        mealSnackCal: document.getElementById('meal-snack-cal'),
        mealBreakfastFill: document.getElementById('meal-breakfast-fill'),
        mealLunchFill: document.getElementById('meal-lunch-fill'),
        mealDinnerFill: document.getElementById('meal-dinner-fill'),
        mealSnackFill: document.getElementById('meal-snack-fill'),

        // Weekly
        weeklyChart: document.getElementById('weekly-chart'),

        // Modals
        modalOverlay: document.getElementById('modal-overlay'),
        deleteModal: document.getElementById('delete-modal'),
        deleteCancelBtn: document.getElementById('delete-cancel-btn'),
        deleteConfirmBtn: document.getElementById('delete-confirm-btn'),
        clearModal: document.getElementById('clear-modal'),
        clearCancelBtn: document.getElementById('clear-cancel-btn'),
        clearConfirmBtn: document.getElementById('clear-confirm-btn'),
        goalModal: document.getElementById('goal-modal'),
        goalInput: document.getElementById('goal-input'),
        goalCancelBtn: document.getElementById('goal-cancel-btn'),
        goalSaveBtn: document.getElementById('goal-save-btn'),

        // Header
        setGoalBtn: document.getElementById('set-goal-btn'),
        themeToggleBtn: document.getElementById('theme-toggle-btn'),

        // Toast
        toastContainer: document.getElementById('toast-container'),
    };

    // ===== Utility Functions =====

    /**
     * Formats a Date object to a YYYY-MM-DD string for use as storage key.
     */
    function dateToKey(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + d;
    }

    /**
     * Formats a Date for display (e.g., "Jun 08, 2026").
     */
    function formatDateDisplay(date) {
        return MONTH_NAMES[date.getMonth()] + ' ' +
            String(date.getDate()).padStart(2, '0') + ', ' +
            date.getFullYear();
    }

    /**
     * Returns a human-readable label for the date (Today, Yesterday, or day name).
     */
    function getDateLabel(date) {
        const today = new Date();
        const todayKey = dateToKey(today);
        const dateKey = dateToKey(date);

        if (dateKey === todayKey) return 'Today';

        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        if (dateKey === dateToKey(yesterday)) return 'Yesterday';

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        if (dateKey === dateToKey(tomorrow)) return 'Tomorrow';

        return DAY_NAMES[date.getDay()];
    }

    /**
     * Formats time from a timestamp (e.g., "2:30 PM").
     */
    function formatTime(timestamp) {
        const date = new Date(timestamp);
        let hours = date.getHours();
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        if (hours === 0) hours = 12;
        return hours + ':' + minutes + ' ' + ampm;
    }

    /**
     * Generates a unique ID.
     */
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
    }

    /**
     * Sanitizes a text input string: trims and limits length.
     */
    function sanitizeText(text) {
        if (typeof text !== 'string') return '';
        return text.trim().substring(0, MAX_NAME_LENGTH);
    }

    /**
     * Validates and clamps a calorie number.
     */
    function sanitizeCalories(value) {
        const num = parseInt(value, 10);
        if (isNaN(num) || num < MIN_CALORIES) return null;
        return Math.min(num, MAX_CALORIES);
    }

    // ===== Storage Functions =====

    function loadAllEntries() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.ENTRIES);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
            return parsed;
        } catch (_e) {
            return {};
        }
    }

    function saveAllEntries(allEntries) {
        try {
            localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(allEntries));
        } catch (_e) {
            showToast('Failed to save data. Storage may be full.', 'error');
        }
    }

    function getEntriesForDate(dateKey) {
        const all = loadAllEntries();
        const entries = all[dateKey];
        if (!Array.isArray(entries)) return [];
        return entries;
    }

    function saveEntriesForDate(dateKey, entries) {
        const all = loadAllEntries();
        all[dateKey] = entries;
        saveAllEntries(all);
    }

    function loadGoal() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.GOAL);
            if (!raw) return DEFAULT_GOAL;
            const num = parseInt(raw, 10);
            if (isNaN(num) || num < MIN_GOAL || num > MAX_GOAL) return DEFAULT_GOAL;
            return num;
        } catch (_e) {
            return DEFAULT_GOAL;
        }
    }

    function saveGoal(goal) {
        try {
            localStorage.setItem(STORAGE_KEYS.GOAL, String(goal));
        } catch (_e) {
            // Storage full or unavailable
        }
    }

    function loadTheme() {
        try {
            const theme = localStorage.getItem(STORAGE_KEYS.THEME);
            if (theme === 'dark' || theme === 'light') return theme;
            // Respect system preference
            if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                return 'dark';
            }
            return 'light';
        } catch (_e) {
            return 'light';
        }
    }

    function saveTheme(theme) {
        try {
            localStorage.setItem(STORAGE_KEYS.THEME, theme);
        } catch (_e) {
            // Storage full or unavailable
        }
    }

    // ===== Toast Notifications =====

    function showToast(message, type) {
        type = type || 'success';
        const toast = document.createElement('div');
        toast.className = 'toast toast-' + type;

        const iconSpan = document.createElement('span');
        iconSpan.className = 'toast-icon';

        // Create SVG icons using DOMParser for static content
        const svgMap = {
            success: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
            error: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
            info: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
        };

        const svgString = svgMap[type] || svgMap.info;
        const svgDoc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
        const svgEl = svgDoc.documentElement;
        if (svgEl && svgEl.tagName === 'svg') {
            iconSpan.appendChild(document.adoptNode(svgEl));
        }

        const textSpan = document.createElement('span');
        textSpan.textContent = message;

        toast.appendChild(iconSpan);
        toast.appendChild(textSpan);
        dom.toastContainer.appendChild(toast);

        setTimeout(function () {
            toast.classList.add('toast-out');
            toast.addEventListener('animationend', function () {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            });
        }, 2500);
    }

    // ===== Progress Ring SVG Gradient =====

    function initProgressGradient() {
        const svg = document.querySelector('.progress-ring');
        if (!svg) return;

        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
        gradient.setAttribute('id', 'progress-gradient');
        gradient.setAttribute('x1', '0%');
        gradient.setAttribute('y1', '0%');
        gradient.setAttribute('x2', '100%');
        gradient.setAttribute('y2', '100%');

        const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', '#6c5ce7');

        const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop2.setAttribute('offset', '100%');
        stop2.setAttribute('stop-color', '#a855f7');

        gradient.appendChild(stop1);
        gradient.appendChild(stop2);
        defs.appendChild(gradient);
        svg.insertBefore(defs, svg.firstChild);
    }

    // ===== Rendering =====

    function updateDateDisplay() {
        dom.currentDate.textContent = formatDateDisplay(currentDate);
        dom.dateLabel.textContent = getDateLabel(currentDate);
    }

    function updateStats(entries) {
        const totalCalories = entries.reduce(function (sum, e) { return sum + e.calories; }, 0);
        const remaining = Math.max(0, calorieGoal - totalCalories);
        const percentage = calorieGoal > 0 ? Math.min(totalCalories / calorieGoal, 1) : 0;

        // Animate the calorie counter
        dom.consumedCalories.textContent = totalCalories.toLocaleString();
        dom.statGoal.textContent = calorieGoal.toLocaleString();
        dom.statRemaining.textContent = remaining.toLocaleString();
        dom.statEntries.textContent = String(entries.length);

        // Progress ring
        const circumference = 2 * Math.PI * 85; // r=85
        const offset = circumference - (percentage * circumference);
        dom.progressRingFill.setAttribute('stroke-dasharray', String(circumference));
        dom.progressRingFill.setAttribute('stroke-dashoffset', String(offset));

        // Change ring color if over goal
        if (totalCalories > calorieGoal) {
            dom.progressRingFill.style.stroke = 'var(--color-danger)';
            dom.progressRingFill.style.filter = 'drop-shadow(0 0 6px rgba(225, 112, 85, 0.4))';
        } else {
            dom.progressRingFill.style.stroke = 'url(#progress-gradient)';
            dom.progressRingFill.style.filter = 'drop-shadow(0 0 6px rgba(108, 92, 231, 0.4))';
        }
    }

    function updateMealBreakdown(entries) {
        var totals = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
        entries.forEach(function (e) {
            if (totals.hasOwnProperty(e.meal)) {
                totals[e.meal] += e.calories;
            }
        });

        var grandTotal = entries.reduce(function (s, e) { return s + e.calories; }, 0);
        var maxForBar = Math.max(grandTotal, calorieGoal, 1);

        dom.mealBreakfastCal.textContent = totals.breakfast + ' kcal';
        dom.mealLunchCal.textContent = totals.lunch + ' kcal';
        dom.mealDinnerCal.textContent = totals.dinner + ' kcal';
        dom.mealSnackCal.textContent = totals.snack + ' kcal';

        dom.mealBreakfastFill.style.width = ((totals.breakfast / maxForBar) * 100) + '%';
        dom.mealLunchFill.style.width = ((totals.lunch / maxForBar) * 100) + '%';
        dom.mealDinnerFill.style.width = ((totals.dinner / maxForBar) * 100) + '%';
        dom.mealSnackFill.style.width = ((totals.snack / maxForBar) * 100) + '%';
    }

    function renderEntryCard(entry) {
        var card = document.createElement('div');
        card.className = 'entry-card';
        card.setAttribute('data-id', entry.id);

        // Meal badge
        var badge = document.createElement('div');
        badge.className = 'entry-meal-badge ' + entry.meal;
        badge.textContent = MEAL_EMOJIS[entry.meal] || '\u{1F374}';

        // Info section
        var info = document.createElement('div');
        info.className = 'entry-info';

        var name = document.createElement('div');
        name.className = 'entry-name';
        name.textContent = entry.name;
        name.title = entry.name;

        var meta = document.createElement('div');
        meta.className = 'entry-meta';

        var mealType = document.createElement('span');
        mealType.className = 'entry-meal-type';
        mealType.textContent = entry.meal;

        var separator = document.createElement('span');
        separator.className = 'entry-time';
        separator.textContent = '\u00B7';

        var time = document.createElement('span');
        time.className = 'entry-time';
        time.textContent = formatTime(entry.timestamp);

        meta.appendChild(mealType);
        meta.appendChild(separator);
        meta.appendChild(time);
        info.appendChild(name);
        info.appendChild(meta);

        // Calories
        var calories = document.createElement('div');
        calories.className = 'entry-calories';
        calories.textContent = entry.calories + ' kcal';

        // Delete button
        var deleteBtn = document.createElement('button');
        deleteBtn.className = 'entry-delete-btn';
        deleteBtn.title = 'Delete entry';
        deleteBtn.setAttribute('aria-label', 'Delete ' + entry.name);

        var deleteSvgStr = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
        var deleteSvgDoc = new DOMParser().parseFromString(deleteSvgStr, 'image/svg+xml');
        var deleteSvgEl = deleteSvgDoc.documentElement;
        if (deleteSvgEl && deleteSvgEl.tagName === 'svg') {
            deleteBtn.appendChild(document.adoptNode(deleteSvgEl));
        }

        deleteBtn.addEventListener('click', function () {
            pendingDeleteId = entry.id;
            openModal(dom.deleteModal);
        });

        card.appendChild(badge);
        card.appendChild(info);
        card.appendChild(calories);
        card.appendChild(deleteBtn);

        return card;
    }

    function renderEntries() {
        var dateKey = dateToKey(currentDate);
        var entries = getEntriesForDate(dateKey);

        // Clear the list using replaceChildren
        dom.entriesList.replaceChildren();

        if (entries.length === 0) {
            // Show empty state
            dom.entriesList.appendChild(dom.emptyState);
            dom.emptyState.classList.remove('hidden');
            dom.clearAllBtn.classList.add('hidden');
        } else {
            dom.emptyState.classList.add('hidden');
            dom.clearAllBtn.classList.remove('hidden');

            // Render entries newest first
            var sorted = entries.slice().sort(function (a, b) { return b.timestamp - a.timestamp; });
            sorted.forEach(function (entry) {
                dom.entriesList.appendChild(renderEntryCard(entry));
            });
        }

        updateStats(entries);
        updateMealBreakdown(entries);
    }

    function renderWeeklyChart() {
        dom.weeklyChart.replaceChildren();

        var today = new Date();
        var todayKey = dateToKey(today);
        var allEntries = loadAllEntries();
        var maxCal = calorieGoal;

        // Calculate last 7 days data
        var days = [];
        for (var i = 6; i >= 0; i--) {
            var d = new Date(today);
            d.setDate(d.getDate() - i);
            var key = dateToKey(d);
            var dayEntries = allEntries[key];
            var total = 0;
            if (Array.isArray(dayEntries)) {
                total = dayEntries.reduce(function (s, e) { return s + e.calories; }, 0);
            }
            if (total > maxCal) maxCal = total;
            days.push({
                dayName: DAY_NAMES[d.getDay()],
                total: total,
                isToday: key === todayKey,
                overGoal: total > calorieGoal,
            });
        }

        days.forEach(function (day) {
            var container = document.createElement('div');
            container.className = 'weekly-bar-container';

            var valueEl = document.createElement('span');
            valueEl.className = 'weekly-bar-value';
            valueEl.textContent = day.total > 0 ? day.total.toLocaleString() : '-';

            var wrapper = document.createElement('div');
            wrapper.className = 'weekly-bar-wrapper';

            var bar = document.createElement('div');
            bar.className = 'weekly-bar';
            if (day.isToday) bar.classList.add('today');
            if (day.overGoal) bar.classList.add('over-goal');

            var heightPct = maxCal > 0 ? (day.total / maxCal) * 100 : 0;
            bar.style.height = Math.max(heightPct, 2) + '%';

            var label = document.createElement('span');
            label.className = 'weekly-bar-label';
            if (day.isToday) label.classList.add('today');
            label.textContent = day.dayName;

            wrapper.appendChild(bar);
            container.appendChild(valueEl);
            container.appendChild(wrapper);
            container.appendChild(label);
            dom.weeklyChart.appendChild(container);
        });
    }

    function refreshUI() {
        updateDateDisplay();
        renderEntries();
        renderWeeklyChart();
    }

    // ===== Modal Management =====

    function openModal(modal) {
        dom.modalOverlay.classList.remove('hidden');
        modal.classList.remove('hidden');
    }

    function closeModal(modal) {
        dom.modalOverlay.classList.add('hidden');
        modal.classList.add('hidden');
    }

    function closeAllModals() {
        closeModal(dom.deleteModal);
        closeModal(dom.clearModal);
        closeModal(dom.goalModal);
    }

    // ===== Theme =====

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        saveTheme(theme);
    }

    function toggleTheme() {
        var current = document.documentElement.getAttribute('data-theme');
        var next = current === 'dark' ? 'light' : 'dark';
        applyTheme(next);
    }

    // ===== Event Handlers =====

    function handleAddEntry(e) {
        e.preventDefault();

        var name = sanitizeText(dom.foodName.value);
        var calories = sanitizeCalories(dom.foodCalories.value);
        var meal = dom.mealType.value;

        if (!name) {
            showToast('Please enter a food name.', 'error');
            dom.foodName.focus();
            return;
        }

        if (calories === null) {
            showToast('Please enter valid calories (1-99,999).', 'error');
            dom.foodCalories.focus();
            return;
        }

        var validMeals = ['breakfast', 'lunch', 'dinner', 'snack'];
        if (validMeals.indexOf(meal) === -1) {
            meal = 'snack';
        }

        var dateKey = dateToKey(currentDate);
        var entries = getEntriesForDate(dateKey);

        var newEntry = {
            id: generateId(),
            name: name,
            calories: calories,
            meal: meal,
            timestamp: Date.now(),
        };

        entries.push(newEntry);
        saveEntriesForDate(dateKey, entries);

        dom.entryForm.reset();
        dom.foodName.focus();

        showToast(name + ' added (' + calories + ' kcal)', 'success');
        refreshUI();
    }

    function handleDeleteEntry() {
        if (!pendingDeleteId) return;

        var dateKey = dateToKey(currentDate);
        var entries = getEntriesForDate(dateKey);

        // Find and animate the card
        var card = dom.entriesList.querySelector('[data-id="' + CSS.escape(pendingDeleteId) + '"]');
        if (card) {
            card.classList.add('removing');
        }

        entries = entries.filter(function (e) { return e.id !== pendingDeleteId; });
        saveEntriesForDate(dateKey, entries);
        pendingDeleteId = null;
        closeAllModals();

        setTimeout(function () {
            refreshUI();
        }, 280);

        showToast('Entry deleted', 'info');
    }

    function handleClearAll() {
        var dateKey = dateToKey(currentDate);
        saveEntriesForDate(dateKey, []);
        closeAllModals();
        refreshUI();
        showToast('All entries cleared', 'info');
    }

    function handleSaveGoal() {
        var value = parseInt(dom.goalInput.value, 10);
        if (isNaN(value) || value < MIN_GOAL || value > MAX_GOAL) {
            showToast('Goal must be between ' + MIN_GOAL + ' and ' + MAX_GOAL.toLocaleString() + ' kcal.', 'error');
            return;
        }
        calorieGoal = value;
        saveGoal(calorieGoal);
        closeAllModals();
        refreshUI();
        showToast('Daily goal set to ' + calorieGoal.toLocaleString() + ' kcal', 'success');
    }

    function navigateDate(offset) {
        currentDate.setDate(currentDate.getDate() + offset);
        refreshUI();
    }

    // ===== Keyboard shortcuts =====

    function handleKeyDown(e) {
        if (e.key === 'Escape') {
            closeAllModals();
        }
        // Arrow keys for date navigation (only when not in input)
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT' && e.target.tagName !== 'TEXTAREA') {
            if (e.key === 'ArrowLeft') {
                navigateDate(-1);
            } else if (e.key === 'ArrowRight') {
                navigateDate(1);
            }
        }
    }

    // ===== Initialize =====

    function init() {
        // Load persisted state
        calorieGoal = loadGoal();
        applyTheme(loadTheme());
        initProgressGradient();

        // Set meal type based on time of day
        var hour = new Date().getHours();
        if (hour < 11) {
            dom.mealType.value = 'breakfast';
        } else if (hour < 15) {
            dom.mealType.value = 'lunch';
        } else if (hour < 20) {
            dom.mealType.value = 'dinner';
        } else {
            dom.mealType.value = 'snack';
        }

        // Bind events
        dom.entryForm.addEventListener('submit', handleAddEntry);
        dom.prevDayBtn.addEventListener('click', function () { navigateDate(-1); });
        dom.nextDayBtn.addEventListener('click', function () { navigateDate(1); });
        dom.themeToggleBtn.addEventListener('click', toggleTheme);

        // Goal modal
        dom.setGoalBtn.addEventListener('click', function () {
            dom.goalInput.value = calorieGoal;
            openModal(dom.goalModal);
            dom.goalInput.focus();
            dom.goalInput.select();
        });
        dom.goalCancelBtn.addEventListener('click', function () { closeAllModals(); });
        dom.goalSaveBtn.addEventListener('click', handleSaveGoal);
        dom.goalInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveGoal();
            }
        });

        // Delete modal
        dom.deleteCancelBtn.addEventListener('click', function () {
            pendingDeleteId = null;
            closeAllModals();
        });
        dom.deleteConfirmBtn.addEventListener('click', handleDeleteEntry);

        // Clear all
        dom.clearAllBtn.addEventListener('click', function () {
            openModal(dom.clearModal);
        });
        dom.clearCancelBtn.addEventListener('click', function () { closeAllModals(); });
        dom.clearConfirmBtn.addEventListener('click', handleClearAll);

        // Overlay click to close
        dom.modalOverlay.addEventListener('click', function () {
            pendingDeleteId = null;
            closeAllModals();
        });

        // Keyboard
        document.addEventListener('keydown', handleKeyDown);

        // Initial render
        refreshUI();
    }

    // Boot
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
