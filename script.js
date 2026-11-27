
"use strict";

// ========================================
// MINDGRID V1.1
// ========================================

const $ = id => document.getElementById(id);

const operation = $("operation");
const minInput = $("min-number");
const maxInput = $("max-number");
const duration = $("duration");

const grid = $("math-grid");
const timer = $("timer");
const keypad = $("keypad");
const results = $("results-panel");
const activeQuestion = $("active-question");
const status = $("status-message");

const startBtn = $("start-btn");
const finishBtn = $("finish-btn");
const resetBtn = $("reset-btn");
const themeToggle = $("theme-toggle");

const settings = [
    operation,
    minInput,
    maxInput,
    duration
];

const symbols = {
    add: "+",
    subtract: "−",
    multiply: "×",
    divide: "÷",
    tables: "×",
    squares: "²",
    cubes: "³"
};

const ranges = {
    add: [1, 20],
    subtract: [1, 20],
    multiply: [1, 20],
    divide: [1, 20],
    tables: [11, 20],
    squares: [1, 50],
    cubes: [1, 30]
};

const touchDevice = window.matchMedia(
    "(pointer: coarse), (max-width: 600px)"
);

let questions = [];
let cells = [];
let activeIndex = 0;
let running = false;
let interval = null;
let startTime = 0;
let endTime = 0;
let totalDuration = 180;
let remaining = 180;
let memoryMode = false;
let rowHeaders = [];
let columnHeaders = [];

// ========================================
// PREFERENCES AND DARK MODE
// ========================================

function savePreferences() {
    try {
        localStorage.setItem(
            "mindgrid-preferences",
            JSON.stringify({
                operation: operation.value,
                min: minInput.value,
                max: maxInput.value,
                duration: duration.value,
                darkMode: document.body.classList.contains(
                    "dark-mode"
                )
            })
        );
    } catch (error) {}
}

function loadPreferences() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(
                "mindgrid-preferences"
            ) || "{}"
        );

        if (symbols[saved.operation]) {
            operation.value = saved.operation;
        }

        minInput.value = saved.min || 1;
        maxInput.value = saved.max || 20;

        if (["30", "60", "120", "180"].includes(
            String(saved.duration)
        )) {
            duration.value = saved.duration;
        }

        document.body.classList.toggle(
            "dark-mode",
            Boolean(saved.darkMode)
        );

    } catch (error) {}

    updateTheme();
}

function updateTheme() {
    const dark = document.body.classList.contains(
        "dark-mode"
    );

    themeToggle.textContent = dark ? "☀️" : "🌙";
}

themeToggle.onclick = () => {
    document.body.classList.toggle("dark-mode");
    updateTheme();
    savePreferences();
};

// ========================================
// NUMBER GENERATION
// ========================================

function validateRange() {
    let min = Math.floor(Number(minInput.value) || 1);
    let max = Math.floor(Number(maxInput.value) || 20);

    min = Math.max(1, Math.min(99, min));
    max = Math.max(1, Math.min(99, max));

    if (min > max) {
        [min, max] = [max, min];
    }

    minInput.value = min;
    maxInput.value = max;

    return { min, max };
}

function numberRange(min, max) {
    return Array.from(
        { length: max - min + 1 },
        (_, i) => min + i
    );
}

function shuffle(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(
            Math.random() * (i + 1)
        );

        [result[i], result[j]] =
            [result[j], result[i]];
    }

    return result;
}

function randomNumbers(min, max, count = 10) {
    const available = shuffle(numberRange(min, max));
    const result = available.slice(0, count);

    while (result.length < count) {
        result.push(
            min + Math.floor(
                Math.random() * (max - min + 1)
            )
        );
    }

    return result;
}

// ========================================
// CALCULATIONS
// ========================================

function calculate(a, b, op) {
    switch (op) {
        case "add":
            return a + b;

        case "subtract":
            return a - b;

        case "multiply":
        case "tables":
            return a * b;

        case "divide":
            return Math.round(a / b * 100) / 100;

        case "squares":
            return a ** 2;

        case "cubes":
            return a ** 3;
    }
}

function validAnswer(value) {
    return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/
        .test(value.trim())
        && Number.isFinite(Number(value));
}

function sanitize(value) {
    value = value.replace(/[^0-9.-]/g, "");

    const negative = value.startsWith("-");

    value = value.replace(/-/g, "");

    const parts = value.split(".");

    if (parts.length > 1) {
        value = parts[0] + "." +
            parts.slice(1).join("");
    }

    return ((negative ? "-" : "") + value)
        .slice(0, 8);
}

// ========================================
// CREATE GRID ELEMENTS
// ========================================

function createHeader(text, corner = false) {
    const element = document.createElement("div");

    element.className = "grid-header";
    element.textContent = text;

    if (corner) {
        element.classList.add("grid-corner");
    }

    grid.appendChild(element);

    return element;
}

function createCell(question) {
    const index = questions.length;

    questions.push(question);

    const cell = document.createElement("input");

    cell.type = "text";
    cell.className = "answer-cell";
    cell.autocomplete = "off";
    cell.spellcheck = false;
    cell.maxLength = 8;
    cell.disabled = true;

    cell.readOnly = touchDevice.matches;

    cell.inputMode = touchDevice.matches
        ? "none" : "decimal";

    cell.setAttribute(
        "aria-label",
        question.label
    );

    cells.push(cell);

    cell.addEventListener("focus", () => {
        if (running) {
            selectCell(index, false);
        }
    });

    cell.addEventListener("click", () => {
        if (running) selectCell(index);
    });

    cell.addEventListener("input", () => {
        if (!running) return;

        cell.value = sanitize(cell.value);

        updateProgress();
        updateQuestion();
        checkCompletion();
    });

    cell.addEventListener("keydown", event => {
        handleKeyboard(event, index);
    });

    return cell;
}

// ========================================
// GENERATE ALL PRACTICE MODES
// ========================================

function generateGrid() {
    const { min, max } = validateRange();
    const op = operation.value;

    grid.innerHTML = "";

    questions = [];
    cells = [];
    rowHeaders = [];
    columnHeaders = [];

    memoryMode = op === "squares" || op === "cubes";

    grid.classList.toggle(
        "memory-grid",
        memoryMode
    );

    // SQUARES AND CUBES
    if (memoryMode) {

        const numbers = shuffle(numberRange(min, max));

        numbers.forEach(number => {
            const label = `${number}${symbols[op]}`;

            const card = document.createElement("div");
            card.className = "memory-card";

            const heading = document.createElement("div");
            heading.className = "memory-label";
            heading.textContent = label;

            const cell = createCell({
                label,
                answer: calculate(number, 0, op)
            });

            card.appendChild(heading);
            card.appendChild(cell);
            grid.appendChild(card);
        });

        return;
    }

    let rows;
    let columns;

    // MULTIPLICATION TABLES
    if (op === "tables") {

        const available = numberRange(min, max);

        rows = available.length > 10
            ? shuffle(available).slice(0, 10)
                .sort((a, b) => a - b)
            : available;

        columns = shuffle(numberRange(1, 10));

    } else {

        // ORIGINAL RANDOM CALCULATIONS
        rows = randomNumbers(min, max);
        columns = randomNumbers(min, max);
    }

    createHeader(symbols[op], true);

    columns.forEach(number => {
        columnHeaders.push(createHeader(number));
    });

    rows.forEach((row, rowIndex) => {

        rowHeaders.push(createHeader(row));

        columns.forEach((column, columnIndex) => {

            const cell = createCell({
                label: `${row} ${symbols[op]} ${column}`,
                answer: calculate(row, column, op),
                row: rowIndex,
                column: columnIndex
            });

            grid.appendChild(cell);
        });
    });
}

// ========================================
// CELL SELECTION
// ========================================

function clearHighlights() {
    grid.querySelectorAll(".highlighted, .active")
        .forEach(element => {
            element.classList.remove(
                "highlighted", "active"
            );
        });
}

function selectCell(index, focus = true) {
    if (!running || index < 0 || index >= cells.length) {
        return;
    }

    clearHighlights();

    activeIndex = index;

    const cell = cells[index];
    const question = questions[index];

    cell.classList.add("active");

    if (memoryMode) {
        cell.parentElement.classList.add("highlighted");

        cell.parentElement.scrollIntoView({
            block: "nearest",
            inline: "nearest"
        });

    } else {
        rowHeaders[question.row]
            .classList.add("highlighted");

        columnHeaders[question.column]
            .classList.add("highlighted");
    }

    if (focus && document.activeElement !== cell) {
        cell.focus({ preventScroll: true });

        if (!touchDevice.matches) {
            cell.select();
        }
    }

    updateQuestion();
}

function updateQuestion() {
    if (!running) return;

    activeQuestion.textContent =
        `${questions[activeIndex].label} = ` +
        `${cells[activeIndex].value || "?"}`;
}

// ========================================
// KEYBOARD NAVIGATION
// ========================================

function moveNext() {
    if (!running) return;

    if (activeIndex < cells.length - 1) {
        selectCell(activeIndex + 1);
    } else {
        const incomplete = cells.findIndex(
            cell => !validAnswer(cell.value)
        );

        if (incomplete !== -1) {
            selectCell(incomplete);
        } else {
            finishPractice();
        }
    }
}

function handleKeyboard(event, index) {
    if (!running) return;

    const width = memoryMode ? 5 : 10;

    switch (event.key) {
        case "Enter":
            event.preventDefault();
            moveNext();
            break;

        case "Tab":
            event.preventDefault();

            if (event.shiftKey) {
                selectCell(Math.max(0, index - 1));
            } else {
                moveNext();
            }
            break;

        case "ArrowRight":
            event.preventDefault();
            selectCell(index + 1);
            break;

        case "ArrowLeft":
            event.preventDefault();
            selectCell(index - 1);
            break;

        case "ArrowUp":
            event.preventDefault();
            selectCell(index - width);
            break;

        case "ArrowDown":
            event.preventDefault();
            selectCell(index + width);
            break;
    }
}

// ========================================
// MOBILE KEYPAD
// ========================================

keypad.querySelectorAll("button").forEach(button => {

    button.addEventListener("pointerdown", event => {
        event.preventDefault();
    });

    button.addEventListener("click", () => {
        if (!running) return;

        const key = button.dataset.key;
        const cell = cells[activeIndex];

        switch (key) {
            case "enter":
                moveNext();
                return;

            case "backspace":
                cell.value = cell.value.slice(0, -1);
                break;

            case "clear":
                cell.value = "";
                break;

            case "-":
                cell.value = cell.value.startsWith("-")
                    ? cell.value.slice(1)
                    : "-" + cell.value;
                break;

            case ".":
                if (!cell.value.includes(".")) {
                    cell.value += ".";
                }
                break;

            default:
                cell.value += key;
        }

        cell.value = sanitize(cell.value);

        updateQuestion();
        updateProgress();
        checkCompletion();
    });
});

touchDevice.addEventListener("change", () => {
    cells.forEach(cell => {
        cell.readOnly = touchDevice.matches;

        cell.inputMode = touchDevice.matches
            ? "none" : "decimal";
    });
});

// ========================================
// DYNAMIC PROGRESS
// ========================================

function updateProgress() {
    const completed = cells.filter(
        cell => validAnswer(cell.value)
    ).length;

    const total = questions.length;

    $("progress-text").textContent =
        `${completed} / ${total} completed`;

    $("progress-bar").style.width =
        `${total ? completed / total * 100 : 0}%`;
}

function checkCompletion() {
    if (running && cells.every(
        cell => validAnswer(cell.value)
    )) {
        finishPractice();
    }
}

// ========================================
// TIMER
// ========================================

function formatTime(seconds) {
    seconds = Math.max(0, Math.floor(seconds));

    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return String(minutes).padStart(2, "0") +
        ":" + String(secs).padStart(2, "0");
}

function displayTimer() {
    timer.textContent = formatTime(remaining);

    timer.classList.remove("warning", "danger");

    if (remaining <= 10) {
        timer.classList.add("danger");
    } else if (remaining <= 30) {
        timer.classList.add("warning");
    }
}

function syncTimer() {
    if (!running) return;

    remaining = Math.max(
        0,
        Math.ceil((endTime - Date.now()) / 1000)
    );

    displayTimer();

    if (remaining === 0) {
        finishPractice();
    }
}

document.addEventListener(
    "visibilitychange",
    syncTimer
);

// ========================================
// START PRACTICE
// ========================================

function startPractice() {
    if (running) return;

    resetSession();

    running = true;

    document.body.classList.add("practice-mode");

    cells.forEach(cell => {
        cell.disabled = false;
    });

    settings.forEach(element => {
        element.disabled = true;
    });

    keypad.querySelectorAll("button").forEach(button => {
        button.disabled = false;
    });

    startBtn.disabled = true;
    startBtn.textContent = "Practice Running";

    finishBtn.disabled = false;
    resetBtn.disabled = true;

    startTime = Date.now();
    endTime = startTime + totalDuration * 1000;

    interval = setInterval(syncTimer, 100);

    window.scrollTo(0, 0);

    selectCell(0);

    savePreferences();
}

// ========================================
// RESULTS AND EVALUATION
// ========================================

function finishPractice() {
    if (!running) return;

    running = false;

    clearInterval(interval);

    document.body.classList.remove("practice-mode");

    clearHighlights();

    const elapsed = Math.min(
        totalDuration,
        Math.floor((Date.now() - startTime) / 1000)
    );

    remaining = Math.max(
        0,
        Math.ceil((endTime - Date.now()) / 1000)
    );

    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    const corrections = $("corrections");

    corrections.innerHTML = "";

    cells.forEach((cell, index) => {

        cell.disabled = true;

        const value = cell.value.trim();
        const question = questions[index];

        if (value === "") {
            unanswered++;
            return;
        }

        const isCorrect =
            validAnswer(value) &&
            Math.abs(
                Number(value) - question.answer
            ) < 0.000001;

        if (isCorrect) {
            correct++;
            cell.classList.add("correct");

        } else {
            wrong++;
            cell.classList.add("incorrect");

            const item = document.createElement("div");
            item.className = "correction-item";

            const answer = document.createElement("strong");

            answer.textContent =
                `${question.label} = ${question.answer}`;

            const mistake = document.createElement("div");

            mistake.textContent =
                `Your answer: ${value}`;

            mistake.style.color = "var(--wrong-text)";

            item.appendChild(answer);
            item.appendChild(mistake);

            corrections.appendChild(item);
        }
    });

    const attempted = correct + wrong;

    const accuracy = attempted
        ? (correct / attempted * 100).toFixed(1)
        : "0";

    $("correct-count").textContent = correct;
    $("wrong-count").textContent = wrong;
    $("unanswered-count").textContent = unanswered;
    $("accuracy").textContent = accuracy + "%";
    $("time-taken").textContent = formatTime(elapsed);

    if (!wrong) {
        corrections.textContent = attempted
            ? "No incorrect answers. Well done!"
            : "No answers were attempted.";
    }

    results.hidden = false;

    settings.forEach(element => {
        element.disabled = false;
    });

    keypad.querySelectorAll("button").forEach(button => {
        button.disabled = true;
    });

    startBtn.disabled = false;
    startBtn.textContent = "Practice Again";

    finishBtn.disabled = true;
    resetBtn.disabled = false;

    activeQuestion.textContent =
        `Practice complete! ${correct}/${questions.length} correct`;

    $("progress-text").textContent =
        `${attempted} / ${questions.length} attempted`;

    $("progress-bar").style.width =
        `${attempted / questions.length * 100}%`;

    status.textContent = remaining === 0
        ? "Time's up! Review your results."
        : "Session completed. Review your results.";

    displayTimer();

    if (touchDevice.matches) {
        results.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
}

// ========================================
// RESET SESSION
// ========================================

function resetSession() {
    clearInterval(interval);

    running = false;
    activeIndex = 0;

    document.body.classList.remove("practice-mode");

    totalDuration = Number(duration.value);
    remaining = totalDuration;

    results.hidden = true;

    $("corrections").innerHTML = "";

    settings.forEach(element => {
        element.disabled = false;
    });

    keypad.querySelectorAll("button").forEach(button => {
        button.disabled = true;
    });

    startBtn.disabled = false;
    startBtn.textContent = "Start Practice";

    finishBtn.disabled = true;
    resetBtn.disabled = false;

    generateGrid();

    $("correct-count").textContent = "0";
    $("wrong-count").textContent = "0";

    $("unanswered-count").textContent =
        questions.length;

    $("accuracy").textContent = "0%";
    $("time-taken").textContent = "00:00";

    activeQuestion.textContent = "Press Start to begin";

    const messages = {
        add: "Choose your settings and start practising.",
        subtract: "Subtract the column from the row.",
        multiply: "Practise random multiplication.",
        divide: "Round answers to 2 decimal places.",
        tables: "Practise complete tables from ×1 to ×10.",
        squares: "Recall the square of each number.",
        cubes: "Recall the cube of each number."
    };

    status.textContent = messages[operation.value];

    displayTimer();
    updateProgress();
    savePreferences();
}

// ========================================
// BUTTONS AND SETTINGS
// ========================================

startBtn.onclick = startPractice;
finishBtn.onclick = finishPractice;
resetBtn.onclick = resetSession;

operation.addEventListener("change", () => {
    const range = ranges[operation.value];

    minInput.value = range[0];
    maxInput.value = range[1];

    resetSession();
});

[minInput, maxInput, duration].forEach(element => {
    element.addEventListener("change", () => {
        if (!running) resetSession();
    });
});

// ========================================
// INITIALIZE MINDGRID V1.1
// ========================================

loadPreferences();
resetSession();
