
// =========================================
// MINDGRID - DAILY MENTAL MATHS
// =========================================

"use strict";

// =========================================
// 1. WEBSITE ELEMENTS
// =========================================

const $ = (id) => document.getElementById(id);

const operationSelect = $("operation");
const minInput = $("min-number");
const maxInput = $("max-number");
const durationSelect = $("duration");

const grid = $("math-grid");
const timerDisplay = $("timer");
const progressText = $("progress-text");
const progressBar = $("progress-bar");

const startBtn = $("start-btn");
const finishBtn = $("finish-btn");
const resetBtn = $("reset-btn");
const themeToggle = $("theme-toggle");

const activeQuestion = $("active-question");
const resultsPanel = $("results-panel");
const corrections = $("corrections");
const statusMessage = $("status-message");
const keypad = $("keypad");

const settings = [
    operationSelect,
    minInput,
    maxInput,
    durationSelect
];

// =========================================
// 2. SESSION VARIABLES
// =========================================

let rowNumbers = [];
let columnNumbers = [];
let answerCells = [];
let correctAnswers = [];

let activeIndex = 0;
let currentOperation = "add";

let totalDuration = 180;
let remainingTime = 180;

let timerInterval = null;
let startTime = 0;
let endTime = 0;

let isRunning = false;
let isFinished = false;

const symbols = {
    add: "+",
    subtract: "−",
    multiply: "×",
    divide: "÷"
};

const touchDevice = window.matchMedia(
    "(pointer: coarse), (max-width: 600px)"
);

// =========================================
// 3. SAVE AND LOAD PREFERENCES
// =========================================

function savePreferences() {
    const preferences = {
        operation: operationSelect.value,
        min: minInput.value,
        max: maxInput.value,
        duration: durationSelect.value,
        darkMode: document.body.classList.contains("dark-mode")
    };

    try {
        localStorage.setItem(
            "mindgrid-preferences",
            JSON.stringify(preferences)
        );
    } catch (error) {
        console.log("Preferences could not be saved.");
    }
}

function loadPreferences() {
    try {
        const saved = localStorage.getItem(
            "mindgrid-preferences"
        );

        if (!saved) return;

        const preferences = JSON.parse(saved);

        if (symbols[preferences.operation]) {
            operationSelect.value = preferences.operation;
        }

        minInput.value = preferences.min || 1;
        maxInput.value = preferences.max || 20;

        if (["30", "60", "120", "180"].includes(
            String(preferences.duration)
        )) {
            durationSelect.value = preferences.duration;
        }

        document.body.classList.toggle(
            "dark-mode",
            Boolean(preferences.darkMode)
        );

    } catch (error) {
        console.log("Preferences could not be loaded.");
    }

    updateThemeIcon();
}

// =========================================
// 4. DARK MODE
// =========================================

function updateThemeIcon() {
    const isDark = document.body.classList.contains(
        "dark-mode"
    );

    themeToggle.textContent = isDark ? "☀️" : "🌙";

    themeToggle.setAttribute(
        "aria-label",
        isDark ? "Enable light mode" : "Enable dark mode"
    );
}

themeToggle.addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");

    updateThemeIcon();
    savePreferences();
});

// =========================================
// 5. VALIDATE NUMBER RANGE
// =========================================

function validateRange() {
    let min = Number(minInput.value);
    let max = Number(maxInput.value);

    if (!minInput.value || !Number.isFinite(min)) min = 1;
    if (!maxInput.value || !Number.isFinite(max)) max = 20;

    min = Math.max(1, Math.min(99, Math.floor(min)));
    max = Math.max(1, Math.min(99, Math.floor(max)));

    if (min > max) {
        [min, max] = [max, min];
    }

    minInput.value = min;
    maxInput.value = max;

    return { min, max };
}

// =========================================
// 6. RANDOM NUMBER GENERATOR
// =========================================

function randomNumber(min, max) {
    return Math.floor(
        Math.random() * (max - min + 1)
    ) + min;
}

function generateNumbers(min, max, count = 10) {
    const numbers = [];

    // Avoid repeated numbers where possible
    const available = Array.from(
        { length: max - min + 1 },
        (_, index) => min + index
    );

    // Shuffle available numbers
    for (let i = available.length - 1; i > 0; i--) {
        const j = randomNumber(0, i);

        [available[i], available[j]] =
            [available[j], available[i]];
    }

    numbers.push(...available.slice(0, count));

    // Repeat numbers if the selected range is too small
    while (numbers.length < count) {
        numbers.push(randomNumber(min, max));
    }

    return numbers;
}

// =========================================
// 7. MATHEMATICAL OPERATIONS
// =========================================

function calculateAnswer(row, column) {
    switch (currentOperation) {
        case "add":
            return row + column;

        case "subtract":
            return row - column;

        case "multiply":
            return row * column;

        case "divide":
            return Math.round((row / column) * 100) / 100;

        default:
            return 0;
    }
}

// =========================================
// 8. CREATE THE 11 x 11 GRID
// =========================================

function createHeader(value, isCorner = false) {
    const header = document.createElement("div");

    header.className = "grid-header";
    header.textContent = value;

    if (isCorner) {
        header.classList.add("grid-corner");
    }

    grid.appendChild(header);
}

function generateGrid() {
    const { min, max } = validateRange();

    currentOperation = operationSelect.value;

    rowNumbers = generateNumbers(min, max);
    columnNumbers = generateNumbers(min, max);

    grid.innerHTML = "";

    answerCells = [];
    correctAnswers = [];

    // Top-left operation symbol
    createHeader(symbols[currentOperation], true);

    // First row
    columnNumbers.forEach((number) => {
        createHeader(number);
    });

    // Remaining 10 rows
    rowNumbers.forEach((rowNumber, rowIndex) => {

        createHeader(rowNumber);

        columnNumbers.forEach((columnNumber, columnIndex) => {

            const index = rowIndex * 10 + columnIndex;

            const input = document.createElement("input");

            input.type = "text";
            input.className = "answer-cell";

            input.autocomplete = "off";
            input.spellcheck = false;
            input.maxLength = 8;

            input.inputMode = touchDevice.matches
                ? "none"
                : "decimal";

            input.readOnly = touchDevice.matches;
            input.disabled = true;

            input.dataset.index = index;

            input.setAttribute(
                "aria-label",
                `${rowNumber} ${symbols[currentOperation]} ${columnNumber}`
            );

            const correctAnswer = calculateAnswer(
                rowNumber,
                columnNumber
            );

            correctAnswers.push(correctAnswer);
            answerCells.push(input);

            input.addEventListener("focus", () => {
                if (isRunning) {
                    selectCell(index, false);
                }
            });

            input.addEventListener("click", () => {
                if (isRunning) {
                    selectCell(index);
                }
            });

            input.addEventListener("input", () => {
                if (!isRunning) return;

                input.value = sanitizeInput(input.value);

                updateProgress();
                updateActiveQuestion();
                checkCompletion();
            });

            input.addEventListener("keydown", (event) => {
                handleKeyboard(event, index);
            });

            grid.appendChild(input);
        });
    });
}

// =========================================
// 9. INPUT VALIDATION
// =========================================

function sanitizeInput(value) {
    value = value.replace(/[^0-9.-]/g, "");

    const negative = value.startsWith("-");

    value = value.replace(/-/g, "");

    const parts = value.split(".");

    if (parts.length > 1) {
        value = parts[0] + "." + parts.slice(1).join("");
    }

    if (negative) {
        value = "-" + value;
    }

    return value.slice(0, 8);
}

function isValidAnswer(value) {
    const cleaned = value.trim();

    return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)
        && Number.isFinite(Number(cleaned));
}

// =========================================
// 10. SELECT AND HIGHLIGHT A CELL
// =========================================

function selectCell(index, focus = true) {
    if (!isRunning) return;

    if (index < 0 || index >= answerCells.length) {
        return;
    }

    answerCells.forEach((cell) => {
        cell.classList.remove("active");
    });

    activeIndex = index;
    // Highlight corresponding row and column headers

grid.querySelectorAll(".highlighted").forEach((header) => {
    header.classList.remove("highlighted");
});

const rowPosition = Math.floor(index / 10);
const columnPosition = index % 10;

grid.children[columnPosition + 1]
    .classList.add("highlighted");

grid.children[(rowPosition + 1) * 11]
    .classList.add("highlighted");

    const cell = answerCells[activeIndex];

    cell.classList.add("active");

    if (focus && document.activeElement !== cell) {
        cell.focus({ preventScroll: true });

        if (!touchDevice.matches) {
            cell.select();
        }
    }

    updateActiveQuestion();
}

function updateActiveQuestion() {
    if (!isRunning) return;

    const rowIndex = Math.floor(activeIndex / 10);
    const columnIndex = activeIndex % 10;

    const row = rowNumbers[rowIndex];
    const column = columnNumbers[columnIndex];

    const answer = answerCells[activeIndex].value || "?";

    activeQuestion.textContent =
        `${row} ${symbols[currentOperation]} ${column} = ${answer}`;
}

// =========================================
// 11. KEYBOARD NAVIGATION
// =========================================

function moveNext() {
    if (!isRunning) return;

    if (activeIndex < 99) {
        selectCell(activeIndex + 1);
    } else {
        // Return to the first incomplete answer
        const incomplete = answerCells.findIndex(
            (cell) => !isValidAnswer(cell.value)
        );

        if (incomplete !== -1) {
            selectCell(incomplete);
        } else {
            finishPractice();
        }
    }
}

function handleKeyboard(event, index) {
    if (!isRunning) return;

    const column = index % 10;

    switch (event.key) {

        case "Enter":
            event.preventDefault();
            moveNext();
            break;

        case "ArrowRight":
            event.preventDefault();

            if (column < 9) {
                selectCell(index + 1);
            }
            break;

        case "ArrowLeft":
            event.preventDefault();

            if (column > 0) {
                selectCell(index - 1);
            }
            break;

        case "ArrowDown":
            event.preventDefault();

            if (index + 10 < 100) {
                selectCell(index + 10);
            }
            break;

        case "ArrowUp":
            event.preventDefault();

            if (index - 10 >= 0) {
                selectCell(index - 10);
            }
            break;

        case "Tab":
            event.preventDefault();

            if (event.shiftKey) {
                selectCell(Math.max(0, index - 1));
            } else {
                moveNext();
            }
            break;
    }
}

// =========================================
// 12. MOBILE NUMERIC KEYPAD
// =========================================

keypad.querySelectorAll("button").forEach((button) => {

    // Prevent keypad buttons from stealing focus
    button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
    });

    button.addEventListener("click", () => {

        if (!isRunning) return;

        const key = button.dataset.key;
        const cell = answerCells[activeIndex];

        if (!cell) return;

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
                if (cell.value.length < 8) {
                    cell.value += key;
                }
        }

        cell.value = sanitizeInput(cell.value);

        updateActiveQuestion();
        updateProgress();
        checkCompletion();
    });
});

touchDevice.addEventListener("change", () => {
    answerCells.forEach((cell) => {
        cell.readOnly = touchDevice.matches;

        cell.inputMode = touchDevice.matches
            ? "none"
            : "decimal";
    });
});

// =========================================
// 13. PROGRESS TRACKING
// =========================================

function updateProgress() {
    const completed = answerCells.filter(
        (cell) => isValidAnswer(cell.value)
    ).length;

    progressText.textContent =
        `${completed} / 100 completed`;

    progressBar.style.width = `${completed}%`;
}

function checkCompletion() {
    if (!isRunning) return;

    const allCompleted = answerCells.every(
        (cell) => isValidAnswer(cell.value)
    );

    if (allCompleted) {
        finishPractice();
    }
}

// =========================================
// 14. COUNTDOWN TIMER
// =========================================

function formatTime(seconds) {
    seconds = Math.max(0, Math.floor(seconds));

    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateTimer() {
    timerDisplay.textContent = formatTime(remainingTime);

    timerDisplay.classList.remove("warning", "danger");

    if (remainingTime <= 10) {
        timerDisplay.classList.add("danger");
    } else if (remainingTime <= 30) {
        timerDisplay.classList.add("warning");
    }
}

function syncTimer() {
    if (!isRunning) return;

    remainingTime = Math.max(
        0,
        Math.ceil((endTime - Date.now()) / 1000)
    );

    updateTimer();

    if (remainingTime <= 0) {
        finishPractice();
    }
}

function startTimer() {
    clearInterval(timerInterval);
    grid.querySelectorAll(".highlighted").forEach((header) => {
    header.classList.remove("highlighted");
});

    startTime = Date.now();
    endTime = startTime + totalDuration * 1000;

    timerInterval = setInterval(syncTimer, 100);
}

// Keep timer accurate when returning to the browser
document.addEventListener("visibilitychange", syncTimer);

// =========================================
// 15. START PRACTICE
// =========================================

function startPractice() {
    if (isRunning) return;

    resetSession();

    isRunning = true;
document.body.classList.add("practice-mode");
    isFinished = false;

    totalDuration = Number(durationSelect.value);
    remainingTime = totalDuration;

    answerCells.forEach((cell) => {
        cell.disabled = false;
    });

    settings.forEach((element) => {
        element.disabled = true;
    });

    keypad.querySelectorAll("button").forEach((button) => {
        button.disabled = false;
    });

    startBtn.disabled = true;
    startBtn.textContent = "Practice Running";

    finishBtn.disabled = false;
    resetBtn.disabled = true;

    statusMessage.textContent =
        currentOperation === "divide"
            ? "Round division answers to 2 decimal places."
            : currentOperation === "subtract"
            ? "Subtract the column number from the row number."
            : "Calculate as quickly and accurately as possible.";

    updateTimer();
    selectCell(0);
    startTimer();

    savePreferences();

    window.scrollTo(0, 0);
}

// =========================================
// 16. FINISH AND EVALUATE PRACTICE
// =========================================

function finishPractice() {
    if (!isRunning) return;

    const elapsed = Math.min(
        totalDuration,
        Math.floor((Date.now() - startTime) / 1000)
    );

    remainingTime = Math.max(
        0,
        Math.ceil((endTime - Date.now()) / 1000)
    );

    isRunning = false;
document.body.classList.remove("practice-mode");
    isFinished = true;

    clearInterval(timerInterval);

    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    corrections.innerHTML = "";

    answerCells.forEach((cell, index) => {

        cell.disabled = true;
        cell.classList.remove("active");

        const userAnswer = cell.value.trim();
        const expectedAnswer = correctAnswers[index];

        if (userAnswer === "") {
            unanswered++;
            return;
        }

        const isCorrect =
            isValidAnswer(userAnswer) &&
            Math.abs(Number(userAnswer) - expectedAnswer) < 0.000001;

        if (isCorrect) {
            correct++;
            cell.classList.add("correct");
        } else {
            wrong++;
            cell.classList.add("incorrect");

            const row = rowNumbers[Math.floor(index / 10)];
            const column = columnNumbers[index % 10];

            const correction = document.createElement("div");

            correction.className = "correction-item";

            const question = document.createElement("strong");

            question.textContent =
                `${row} ${symbols[currentOperation]} ${column} = ${expectedAnswer}`;

            const mistake = document.createElement("div");

            mistake.textContent = `Your answer: ${userAnswer}`;

            mistake.style.color = "var(--wrong-text)";

            correction.appendChild(question);
            correction.appendChild(mistake);

            corrections.appendChild(correction);
        }
    });

    const attempted = correct + wrong;

    const accuracy = attempted > 0
        ? ((correct / attempted) * 100).toFixed(1)
        : "0";

    $("correct-count").textContent = correct;
    $("wrong-count").textContent = wrong;
    $("unanswered-count").textContent = unanswered;

    $("accuracy").textContent = `${accuracy}%`;
    $("time-taken").textContent = formatTime(elapsed);

    if (wrong === 0) {
        corrections.textContent = attempted > 0
            ? "No incorrect answers. Well done!"
            : "No answers were attempted.";
    }

    resultsPanel.hidden = false;

    settings.forEach((element) => {
        element.disabled = false;
    });

    keypad.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
    });

    startBtn.disabled = false;
    startBtn.textContent = "Practice Again";

    finishBtn.disabled = true;
    resetBtn.disabled = false;

    activeQuestion.textContent =
        `Practice complete! ${correct}/100 correct`;

    progressText.textContent =
        `${attempted} / 100 attempted`;

    progressBar.style.width = `${attempted}%`;

    statusMessage.textContent =
        remainingTime === 0
            ? "Time's up! Review your results."
            : "Session completed. Review your results.";

    updateTimer();

    if (touchDevice.matches) {
        resultsPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
}

// =========================================
// 17. RESET SESSION
// =========================================

function resetSession() {
    document.body.classList.remove("practice-mode");
    clearInterval(timerInterval);

    isRunning = false;
    isFinished = false;

    activeIndex = 0;

    totalDuration = Number(durationSelect.value);
    remainingTime = totalDuration;

    resultsPanel.hidden = true;
    corrections.innerHTML = "";

    $("correct-count").textContent = "0";
    $("wrong-count").textContent = "0";
    $("unanswered-count").textContent = "100";
    $("accuracy").textContent = "0%";
    $("time-taken").textContent = "00:00";

    settings.forEach((element) => {
        element.disabled = false;
    });

    keypad.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
    });

    startBtn.disabled = false;
    startBtn.textContent = "Start Practice";

    finishBtn.disabled = true;
    resetBtn.disabled = false;

    activeQuestion.textContent = "Press Start to begin";

    statusMessage.textContent =
        currentOperation === "divide"
            ? "Division answers are rounded to 2 decimal places."
            : "Choose your settings and start practising.";

    generateGrid();
    updateTimer();
    updateProgress();

    savePreferences();
}

// =========================================
// 18. BUTTON EVENTS
// =========================================

startBtn.addEventListener("click", startPractice);

finishBtn.addEventListener("click", finishPractice);

resetBtn.addEventListener("click", resetSession);

settings.forEach((element) => {
    element.addEventListener("change", () => {
        if (!isRunning) {
            resetSession();
        }
    });
});

// =========================================
// 19. INITIALIZE MINDGRID
// =========================================

loadPreferences();
updateThemeIcon();
resetSession();
