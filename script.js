// --- APP STATE ---
const state = {
  dice: {
    d4: 0,
    d6: 0,
    d8: 0,
    d10: 0,
    d12: 0
  },
  modifier: 0,
  target: 8,
  isRolling: false,
  history: []
};

// SVG templates for rolling dice inside the tray
const diceSvgs = {
  d4: `<svg viewBox="0 0 50 50"><polygon points="25,5 45,42 5,42" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="25" y1="5" x2="25" y2="30" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="45" y1="42" x2="25" y2="30" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="5" y1="42" x2="25" y2="30" stroke="currentColor" stroke-width="1.5" opacity="0.7"/></svg>`,
  d6: `<svg viewBox="0 0 50 50"><polygon points="25,5 45,15 45,35 25,45 5,35 5,15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="25" y1="45" x2="25" y2="25" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="5" y1="15" x2="25" y2="25" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="45" y1="15" x2="25" y2="25" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="25" y1="5" x2="25" y2="25" stroke="currentColor" stroke-width="1.5" opacity="0.7"/></svg>`,
  d8: `<svg viewBox="0 0 50 50"><polygon points="25,3 47,25 25,47 3,25" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="25" y1="3" x2="25" y2="47" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="3" y1="25" x2="47" y2="25" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><polygon points="25,12 38,25 25,38 12,25" fill="none" stroke="currentColor" stroke-width="1" opacity="0.5"/></svg>`,
  d10: `<svg viewBox="0 0 50 50"><polygon points="25,3 46,18 25,47 4,18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="25" y1="3" x2="25" y2="22" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="4" y1="18" x2="25" y2="22" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="46" y1="18" x2="25" y2="22" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="25" y1="47" x2="25" y2="22" stroke="currentColor" stroke-width="1.5" opacity="0.7"/><line x1="25" y1="3" x2="13" y2="10" stroke="currentColor" stroke-width="1" opacity="0.5"/><line x1="25" y1="3" x2="37" y2="10" stroke="currentColor" stroke-width="1" opacity="0.5"/></svg>`,
  d12: `<svg viewBox="0 0 50 50"><polygon points="25,3 46,17 38,44 12,44 4,17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><polygon points="25,18 36,26 31,38 19,38 14,26" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.6"/><line x1="25" y1="3" x2="25" y2="18" stroke="currentColor" stroke-width="1.2" opacity="0.7"/><line x1="46" y1="17" x2="36" y2="26" stroke="currentColor" stroke-width="1.2" opacity="0.7"/><line x1="38" y1="44" x2="31" y2="38" stroke="currentColor" stroke-width="1.2" opacity="0.7"/><line x1="12" y1="44" x2="19" y2="38" stroke="currentColor" stroke-width="1.2" opacity="0.7"/><line x1="4" y1="17" x2="14" y2="26" stroke="currentColor" stroke-width="1.2" opacity="0.7"/></svg>`
};

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
  // Load roll history from localStorage if it exists
  const savedHistory = localStorage.getItem('pacg_dice_history');
  if (savedHistory) {
    state.history = JSON.parse(savedHistory);
    updateHistoryUI();
  }
  
  // Set initial UI values
  updateUI();
});

// --- MATHS: PROBABILITY DISTRIBUTION (DP CONVOLUTION) ---
/**
 * Calculates the exact probability of achieving target sum or higher.
 * Uses dynamic programming (convolution of probability mass functions).
 */
function calculateProbability(selectedDice, modifier, target) {
  // Flatten dice object into an array of sides (e.g. {d4: 1, d6: 2} -> [4, 6, 6])
  const sides = [];
  let minSum = 0;
  let maxSum = 0;
  let expectedDiceSum = 0;

  for (const [dieType, count] of Object.entries(selectedDice)) {
    const sideCount = parseInt(dieType.substring(1));
    for (let i = 0; i < count; i++) {
      sides.push(sideCount);
      minSum += 1;
      maxSum += sideCount;
      expectedDiceSum += (sideCount + 1) / 2;
    }
  }

  // Edge case: No dice selected
  if (sides.length === 0) {
    const isSuccess = modifier >= target;
    return {
      successPercent: isSuccess ? 1.0 : 0.0,
      minRoll: modifier,
      maxRoll: modifier,
      avgRoll: parseFloat(modifier.toFixed(1))
    };
  }

  // Initialize DP array: dp[s] stores the probability of rolling EXACTLY sum 's'.
  // We start with a 100% chance of rolling a sum of 0 with 0 dice.
  let dp = [1.0];

  // Convolve each die
  for (const s of sides) {
    const nextDp = new Array(dp.length + s).fill(0.0);
    const probPerSide = 1.0 / s;

    for (let i = 0; i < dp.length; i++) {
      if (dp[i] === 0) continue;
      for (let roll = 1; roll <= s; roll++) {
        nextDp[i + roll] += dp[i] * probPerSide;
      }
    }
    dp = nextDp;
  }

  // Calculate success probability: sum + modifier >= target => sum >= target - modifier
  const neededSum = target - modifier;
  let successChance = 0.0;

  for (let sum = 0; sum < dp.length; sum++) {
    if (sum >= neededSum) {
      successChance += dp[sum];
    }
  }

  return {
    successPercent: successChance,
    minRoll: minSum + modifier,
    maxRoll: maxSum + modifier,
    avgRoll: parseFloat((expectedDiceSum + modifier).toFixed(1))
  };
}

// --- INTERACTIVE ACTIONS ---

// Adjust single die type count
function adjustDice(dieType, amount) {
  const currentCount = state.dice[dieType];
  const newCount = Math.max(0, Math.min(9, currentCount + amount)); // Limit to 9 per type
  
  if (newCount !== currentCount) {
    state.dice[dieType] = newCount;
    
    // Toggle active state class on the card
    const card = document.getElementById(`card-${dieType}`);
    if (newCount > 0) {
      card.classList.add('active');
    } else {
      card.classList.remove('active');
    }
    
    updateUI();
  }
}

// Clear all selected dice
function clearAllDice() {
  for (const dieType of Object.keys(state.dice)) {
    state.dice[dieType] = 0;
    document.getElementById(`card-${dieType}`).classList.remove('active');
  }
  updateUI();
  
  // Clear active tray if it was showing
  resetTray();
}

// Set target difficulty slider value
function updateTarget(val) {
  state.target = parseInt(val);
  document.getElementById('badge-target').textContent = state.target;
  document.getElementById('target-val').value = state.target;
  updateUI();
}

// Set preset difficulty
function setTargetPreset(val) {
  updateTarget(val);
}

// Set modifier slider value
function updateModifier(val) {
  state.modifier = parseInt(val);
  const sign = state.modifier >= 0 ? '+' : '';
  document.getElementById('badge-mod').textContent = `${sign}${state.modifier}`;
  document.getElementById('mod-val').value = state.modifier;
  updateUI();
}

// Preset values for modifiers
function setModifierPreset(val) {
  updateModifier(val);
}

function adjustModifierPreset(amount) {
  const newVal = Math.max(-10, Math.min(20, state.modifier + amount));
  updateModifier(newVal);
}

// Reset tray to initial instructions state
function resetTray() {
  const trayPlaceholder = document.getElementById('tray-placeholder');
  const trayActive = document.getElementById('tray-active');
  const resultBoard = document.getElementById('roll-result-board');
  
  trayPlaceholder.classList.remove('hidden');
  trayActive.classList.add('hidden');
  resultBoard.classList.add('hidden');
  
  // Hide samples area if it's shown, or clean it up
  document.getElementById('samples-container').classList.add('hidden');
}

// Get helper variables representing current roll combination
function getDiceCombinationString(dice) {
  const parts = [];
  for (const [dieType, count] of Object.entries(dice)) {
    if (count > 0) {
      parts.push(`${count}${dieType}`);
    }
  }
  
  if (parts.length === 0) return 'Ningún dado seleccionado';
  
  let combination = parts.join(' + ');
  if (state.modifier !== 0) {
    const sign = state.modifier > 0 ? ' + ' : ' − ';
    combination += `${sign}${Math.abs(state.modifier)}`;
  }
  return combination;
}

// Count total number of selected dice
function getTotalDiceCount() {
  return Object.values(state.dice).reduce((sum, count) => sum + count, 0);
}

// --- UI SYNC ---
function updateUI() {
  const totalDice = getTotalDiceCount();
  const hasDice = totalDice > 0;
  
  // Update action buttons state
  document.getElementById('btn-samples').disabled = !hasDice;
  document.getElementById('btn-roll').disabled = !hasDice;
  
  // Calculate probability & stats
  const stats = calculateProbability(state.dice, state.modifier, state.target);
  const successPct = stats.successPercent * 100;
  
  // Update text values
  document.getElementById('success-percent').textContent = `${successPct.toFixed(1)}%`;
  document.getElementById('stat-avg').textContent = stats.avgRoll;
  document.getElementById('stat-range').textContent = `${stats.minRoll} - ${stats.maxRoll}`;
  
  // Update current deck text
  document.getElementById('current-dice-combination').textContent = getDiceCombinationString(state.dice);
  
  // Update Dice Count Badges on buttons
  for (const [dieType, count] of Object.entries(state.dice)) {
    document.getElementById(`count-${dieType}`).textContent = count;
  }
  
  // Animate circular progress ring
  const circle = document.getElementById('prob-ring');
  const radius = circle.r.baseVal.value;
  const circumference = 2 * Math.PI * radius; // ~314.16
  const offset = circumference - (stats.successPercent * circumference);
  circle.style.strokeDashoffset = offset;
  
  // Dynamically change color based on success chance
  let themeColor = 'var(--gold)';
  if (successPct < 40) {
    themeColor = 'var(--failure)';
  } else if (successPct >= 75) {
    themeColor = 'var(--success)';
  }
  
  circle.style.stroke = themeColor;
  document.getElementById('success-percent').style.color = themeColor;
}

// --- SIMULATION: 5 SAMPLE ROLLS ---
function generateSamples() {
  const totalDice = getTotalDiceCount();
  if (totalDice === 0) return;

  const samplesContainer = document.getElementById('samples-container');
  const samplesList = document.getElementById('samples-list');
  samplesList.innerHTML = ''; // Clear past list
  samplesContainer.classList.remove('hidden');

  // Roll simulation logic
  const sides = [];
  for (const [dieType, count] of Object.entries(state.dice)) {
    const sideCount = parseInt(dieType.substring(1));
    for (let i = 0; i < count; i++) {
      sides.push({ type: dieType, sides: sideCount });
    }
  }

  // Generate 5 rolls
  for (let s = 1; s <= 5; s++) {
    const rolls = [];
    let sum = 0;
    
    // Roll each die
    for (const die of sides) {
      const rolledVal = Math.floor(Math.random() * die.sides) + 1;
      rolls.push(rolledVal);
      sum += rolledVal;
    }
    
    const total = sum + state.modifier;
    const isSuccess = total >= state.target;
    
    // Construct formula details
    let formulaHtml = rolls.map(r => `[${r}]`).join(' + ');
    if (state.modifier !== 0) {
      const sign = state.modifier > 0 ? ' + ' : ' − ';
      formulaHtml += `${sign}${Math.abs(state.modifier)}`;
    }
    formulaHtml += ` = <strong>${total}</strong>`;

    // Row Element
    const row = document.createElement('div');
    row.className = 'sample-row';
    row.style.animationDelay = `${s * 0.08}s`; // Stagger animation
    
    row.innerHTML = `
      <span class="sample-index">Prueba #${s}</span>
      <span class="sample-formula">${formulaHtml}</span>
      <span class="sample-result-badge ${isSuccess ? 'success' : 'failure'}">
        ${isSuccess ? 'ÉXITO' : 'FRACASO'}
      </span>
    `;
    
    samplesList.appendChild(row);
  }
}

// --- INTERACTIVE ROLL DICE WITH ANIMATION ---
function rollDiceInteractive() {
  if (state.isRolling || getTotalDiceCount() === 0) return;
  
  state.isRolling = true;
  
  // Get DOM Elements
  const btnRoll = document.getElementById('btn-roll');
  const trayPlaceholder = document.getElementById('tray-placeholder');
  const trayActive = document.getElementById('tray-active');
  const rolledDiceGrid = document.getElementById('rolled-dice-grid');
  const resultBoard = document.getElementById('roll-result-board');
  const trayContainer = document.querySelector('.dice-tray-container');
  
  // Disable buttons while rolling
  btnRoll.disabled = true;
  document.getElementById('btn-samples').disabled = true;
  
  // Reset UI elements
  trayPlaceholder.classList.add('hidden');
  trayActive.classList.remove('hidden');
  resultBoard.classList.add('hidden');
  trayContainer.classList.add('rolling');
  rolledDiceGrid.innerHTML = '';
  
  // Construct list of dice to roll
  const diceList = [];
  for (const [dieType, count] of Object.entries(state.dice)) {
    const sides = parseInt(dieType.substring(1));
    for (let i = 0; i < count; i++) {
      diceList.push({ type: dieType, sides: sides });
    }
  }
  
  // Create dice elements in grid
  const diceElements = diceList.map((die, index) => {
    const dieBox = document.createElement('div');
    dieBox.className = 'rolled-die-box rolling-anim';
    dieBox.innerHTML = `
      ${diceSvgs[die.type]}
      <span class="rolled-die-val">?</span>
    `;
    rolledDiceGrid.appendChild(dieBox);
    return { element: dieBox, sides: die.sides, type: die.type };
  });
  
  // Animate rolls (rapid number shuffling)
  let ticks = 0;
  const maxTicks = 12; // Shuffling length
  const interval = setInterval(() => {
    diceElements.forEach(dieObj => {
      const randomVal = Math.floor(Math.random() * dieObj.sides) + 1;
      dieObj.element.querySelector('.rolled-die-val').textContent = randomVal;
    });
    ticks++;
    
    if (ticks >= maxTicks) {
      clearInterval(interval);
      finalizeRoll(diceElements, trayContainer, resultBoard, btnRoll);
    }
  }, 75);
}

// Complete the interactive roll action, compute total, display, and add to history
function finalizeRoll(diceElements, trayContainer, resultBoard, btnRoll) {
  let diceSum = 0;
  const rolledValues = [];
  
  // Resolve final rolls & stop shake animation
  diceElements.forEach(dieObj => {
    const finalVal = Math.floor(Math.random() * dieObj.sides) + 1;
    rolledValues.push(finalVal);
    diceSum += finalVal;
    
    dieObj.element.classList.remove('rolling-anim');
    dieObj.element.querySelector('.rolled-die-val').textContent = finalVal;
    
    // Add tiny pop effect
    dieObj.element.style.transform = 'scale(1.1)';
    setTimeout(() => {
      dieObj.element.style.transform = 'scale(1)';
    }, 150);
  });
  
  const finalTotal = diceSum + state.modifier;
  const isSuccess = finalTotal >= state.target;
  
  // Calculate success probability for history entry
  const stats = calculateProbability(state.dice, state.modifier, state.target);
  const probPercentage = (stats.successPercent * 100).toFixed(0);
  
  // UI Display Result Board updates
  const formulaDice = diceElements.map(d => d.type).reduce((acc, type) => {
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});
  
  const formulaParts = [];
  for (const [dieType, count] of Object.entries(formulaDice)) {
    formulaParts.push(`${count}${dieType}`);
  }
  
  document.getElementById('formula-dice').textContent = formulaParts.join(' + ');
  
  const signEl = document.getElementById('formula-sign');
  const modEl = document.getElementById('formula-mod');
  if (state.modifier !== 0) {
    signEl.classList.remove('hidden');
    modEl.classList.remove('hidden');
    signEl.textContent = state.modifier > 0 ? '+' : '−';
    modEl.textContent = Math.abs(state.modifier);
  } else {
    signEl.classList.add('hidden');
    modEl.classList.add('hidden');
  }
  
  document.getElementById('formula-total').textContent = finalTotal;
  
  // Highlight Outcome Badge
  const outcomeBadge = document.getElementById('outcome-badge');
  outcomeBadge.className = `result-outcome-badge ${isSuccess ? 'success' : 'failure'}`;
  outcomeBadge.textContent = isSuccess ? '¡ÉXITO!' : '¡FRACASO!';
  
  document.getElementById('outcome-comparison').textContent = `Obtenido ${finalTotal} vs Dificultad ${state.target}`;
  
  // Reveal Board
  resultBoard.classList.remove('hidden');
  trayContainer.classList.remove('rolling');
  
  // Re-enable controls
  state.isRolling = false;
  btnRoll.disabled = false;
  document.getElementById('btn-samples').disabled = false;
  
  // Add entry to history
  addHistoryEntry({
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    diceFormula: formulaParts.join(' + '),
    modifier: state.modifier,
    target: state.target,
    total: finalTotal,
    probability: probPercentage,
    isSuccess: isSuccess
  });
}

// --- ROLL HISTORY MANAGEMENT ---

function addHistoryEntry(entry) {
  // Add to front of history array
  state.history.unshift(entry);
  
  // Limit to last 10 entries
  if (state.history.length > 10) {
    state.history.pop();
  }
  
  // Save to localStorage
  localStorage.setItem('pacg_dice_history', JSON.stringify(state.history));
  
  updateHistoryUI();
}

function updateHistoryUI() {
  const emptyEl = document.getElementById('history-empty');
  const listEl = document.getElementById('history-list');
  const arrowEl = document.getElementById('history-arrow');
  const contentEl = document.getElementById('history-content');
  
  if (state.history.length === 0) {
    emptyEl.classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  
  emptyEl.classList.add('hidden');
  listEl.classList.remove('hidden');
  listEl.innerHTML = ''; // Clear old content
  
  state.history.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'history-row';
    
    const sign = entry.modifier >= 0 ? '+' : '';
    const formulaString = `${entry.diceFormula}${entry.modifier !== 0 ? ` ${sign}${entry.modifier}` : ''}`;
    const resultColor = entry.isSuccess ? 'var(--success)' : 'var(--failure)';
    const resultWord = entry.isSuccess ? 'ÉXITO' : 'FRACASO';
    
    row.innerHTML = `
      <span class="history-time">${entry.timestamp}</span>
      <span class="history-formula">Lanzó <strong>${formulaString}</strong> (Dificultad ${entry.target})</span>
      <div class="history-info">
        <span class="history-prob">Prob. ${entry.probability}%</span>
        <span class="sample-result-badge ${entry.isSuccess ? 'success' : 'failure'}" style="min-width: 90px;">
          ${entry.total} (${resultWord})
        </span>
      </div>
    `;
    listEl.appendChild(row);
  });
}

function toggleHistory() {
  const contentEl = document.getElementById('history-content');
  const arrowEl = document.getElementById('history-arrow');
  
  const isHidden = contentEl.classList.contains('hidden');
  
  if (isHidden) {
    contentEl.classList.remove('hidden');
    arrowEl.textContent = '▲';
    arrowEl.style.transform = 'rotate(180deg)';
  } else {
    contentEl.classList.add('hidden');
    arrowEl.textContent = '▼';
    arrowEl.style.transform = 'rotate(0deg)';
  }
}
