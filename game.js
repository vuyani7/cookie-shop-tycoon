"use strict";

const TOTAL_DAYS = 30;
const STARTING_CASH = 10_000;
const COOKIE_COST = 50;
const DEFAULT_PLAN = { cookies: 30, price: 250, advertising: 500 };
const SAVE_KEY = "kevins-cookie-shop-tycoon-v1";

const byId = (id) => document.getElementById(id);
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const count = new Intl.NumberFormat("en-US");
const money = (cents) => currency.format(cents / 100);
const moneyInput = (cents) => (cents / 100).toFixed(2);

const form = byId("day-plan");
const openShop = byId("open-shop");
const nextDay = byId("next-day");
const restartDialog = byId("restart-dialog");
const shopScene = byId("shop-scene");
const sceneCustomers = byId("scene-customers");
const CUSTOMER_FACES = ["👩🏽", "👨🏻", "👩🏼‍🦱", "👨🏾‍🦱", "👵🏼", "👨🏽‍🦰"];
const fields = {
  cookies: { input: byId("cookies"), step: 5, max: Math.floor(Number.MAX_SAFE_INTEGER / COOKIE_COST), error: "Enter a whole number of cookies, starting at zero." },
  price: { input: byId("price"), step: 25, max: 10_000, error: "Enter a cookie price from $0.00 to $100.00, with up to two decimal places." },
  advertising: { input: byId("advertising"), step: 100, max: Number.MAX_SAFE_INTEGER, error: "Enter an advertising budget of $0.00 or more, with up to two decimal places." },
};

function newGame() {
  return { days: [], awaitingNextDay: false };
}

function loadGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (Array.isArray(saved?.days) && saved.days.length <= TOTAL_DAYS && typeof saved.awaitingNextDay === "boolean") {
      const validDays = saved.days.every((day) => day && [day.cookies, day.price, day.advertising, day.sold, day.cash]
        .every((value) => Number.isSafeInteger(value) && value >= 0) && day.sold <= day.cookies);
      if (validDays) return saved;
    }
  } catch {
    // Some browsers disable local storage when a game is opened from a file.
  }
  return newGame();
}

let game = loadGame();

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(game));
  } catch {
    // The current run remains playable when storage is unavailable.
  }
}

const latestDay = () => game.days.at(-1);
const cashOnHand = () => latestDay()?.cash ?? STARTING_CASH;
const challengeComplete = () => game.days.length === TOTAL_DAYS;
const planLocked = () => game.awaitingNextDay || challengeComplete();
const currentDay = () => Math.min(TOTAL_DAYS, game.days.length + (game.awaitingNextDay ? 0 : 1));
const isWeekend = (day) => day % 7 === 6 || day % 7 === 0;
const expensesFor = (plan) => plan.cookies * COOKIE_COST + plan.advertising;

function summarize(day) {
  const revenue = day.sold * day.price;
  const expenses = expensesFor(day);
  return { revenue, expenses, profit: revenue - expenses };
}

function runShop(plan, dayNumber, cash) {
  const traffic = 32 + (isWeekend(dayNumber) ? 13 : 0) + Math.floor(Math.random() * 19) - 9;
  const adTraffic = 7 * Math.sqrt(plan.advertising / 100);
  const priceEffect = Math.exp(-0.45 * (plan.price / 100 - 2));
  const demand = Math.round((traffic + adTraffic) * priceEffect);
  const sold = Math.min(plan.cookies, demand);
  const endingCash = cash - expensesFor(plan) + sold * plan.price;
  return { ...plan, sold, cash: endingCash };
}

function parseField(name) {
  const { input, max } = fields[name];
  const text = input.value.trim();
  const isCookies = name === "cookies";
  const pattern = isCookies ? /^\d+$/ : /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;
  if (!pattern.test(text)) return null;

  const value = isCookies ? Number(text) : Math.round(Number(text) * 100);
  return Number.isSafeInteger(value) && value <= max ? value : null;
}

function writeField(name, value) {
  fields[name].input.value = name === "cookies" ? String(value) : moneyInput(value);
}

function fillPlan(plan) {
  for (const name of Object.keys(fields)) writeField(name, plan[name]);
}

function updatePlan() {
  const locked = planLocked();
  const plan = {};
  let fieldError = "";
  for (const [name, field] of Object.entries(fields)) {
    const value = parseField(name);
    plan[name] = value;
    field.input.setAttribute("aria-invalid", String(!locked && value === null));
    if (value === null && !fieldError) fieldError = field.error;
  }

  const expenses = fieldError ? null : expensesFor(plan);
  let error = fieldError;
  if (expenses !== null && expenses > cashOnHand()) {
    error = `This plan is ${money(expenses - cashOnHand())} over your cash balance.`;
  }
  if (locked) error = "";

  byId("estimated-expenses").textContent = expenses === null ? "—" : money(expenses);
  byId("plan-error").textContent = error;
  byId("plan-error").hidden = !error;
  openShop.disabled = locked || Boolean(error);
  return error ? null : plan;
}

function displayProfit(element, amount) {
  element.textContent = amount > 0 ? `+${money(amount)}` : money(amount);
  element.classList.toggle("positive", amount > 0);
  element.classList.toggle("negative", amount < 0);
}

function renderResults(day) {
  byId("empty-results").hidden = Boolean(day);
  byId("results-body").hidden = !day;
  byId("result-day").textContent = `Day ${day ? game.days.length : currentDay()}`;
  nextDay.hidden = !game.awaitingNextDay || challengeComplete();
  if (!day) return;

  const { revenue, expenses, profit } = summarize(day);
  byId("daily-sold").textContent = count.format(day.sold);
  byId("daily-baked").textContent = ` / ${count.format(day.cookies)} baked`;
  byId("daily-revenue").textContent = money(revenue);
  byId("daily-expenses").textContent = money(expenses);
  displayProfit(byId("daily-profit"), profit);
  byId("daily-cash").textContent = money(day.cash);

  const unsold = day.cookies - day.sold;
  const note = byId("result-note");
  note.textContent = unsold ? `${count.format(unsold)} unsold ${unsold === 1 ? "cookie was" : "cookies were"} cleared at closing.` : "You sold out of cookies!";
  note.hidden = day.cookies === 0;
}

function showCustomers(sold) {
  const visits = Math.min(12, Math.ceil(sold / 5));
  const customers = document.createDocumentFragment();
  for (let index = 0; index < visits; index++) {
    const customer = document.createElement("span");
    customer.className = "scene-customer";
    customer.style.setProperty("--arrival", `${index * 230}ms`);
    customer.textContent = CUSTOMER_FACES[index % CUSTOMER_FACES.length];
    const cookie = document.createElement("span");
    cookie.className = "scene-purchase";
    cookie.textContent = "🍪";
    customer.append(cookie);
    customers.append(customer);
  }
  sceneCustomers.replaceChildren(customers);
  shopScene.hidden = false;
}

function clearCustomers() {
  shopScene.hidden = true;
  sceneCustomers.replaceChildren();
}

function renderHistory() {
  const completed = game.days.length;
  byId("history-count").textContent = `${completed} ${completed === 1 ? "day" : "days"} completed`;
  byId("table-wrapper").hidden = completed === 0;
  byId("empty-history").hidden = completed > 0;

  const rows = document.createDocumentFragment();
  for (let index = completed - 1; index >= 0; index--) {
    const day = game.days[index];
    const { revenue, expenses, profit } = summarize(day);
    const row = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = `Day ${index + 1}`;
    row.append(label);
    for (const value of [count.format(day.sold), money(revenue), money(expenses)]) {
      row.insertCell().textContent = value;
    }
    displayProfit(row.insertCell(), profit);
    row.insertCell().textContent = money(day.cash);
    rows.append(row);
  }
  byId("sales-history").replaceChildren(rows);
}

function render() {
  const day = currentDay();
  const cash = cashOnHand();
  const finished = challengeComplete();
  const locked = planLocked();

  byId("current-day").textContent = day;
  byId("day-progress").value = game.days.length;
  byId("cash-balance").textContent = money(cash);
  displayProfit(byId("total-profit"), cash - STARTING_CASH);
  form.hidden = finished;
  byId("plan-controls").disabled = locked;
  byId("cost-label").textContent = locked ? "Day’s expenses" : "Estimated expenses";
  openShop.hidden = locked;
  byId("shop-closed").hidden = !locked;
  byId("plan-description").textContent = isWeekend(day) ? "It’s the weekend. Expect more cookie shoppers." : "Decide what goes into today’s batch.";
  byId("planning-panel").setAttribute("aria-labelledby", finished ? "finish-title" : "plan-title");
  byId("finish").hidden = !finished;
  if (finished) {
    byId("final-cash").textContent = money(cash);
    byId("final-sold").textContent = count.format(game.days.reduce((total, record) => total + record.sold, 0));
    displayProfit(byId("final-profit"), cash - STARTING_CASH);
  }

  updatePlan();
  renderResults(latestDay());
  renderHistory();
}

form.addEventListener("input", updatePlan);
for (const [name, field] of Object.entries(fields)) {
  field.input.addEventListener("blur", () => {
    const value = parseField(name);
    if (value !== null) writeField(name, value);
  });
}

form.querySelectorAll("[data-for]").forEach((button) => {
  button.addEventListener("click", () => {
    const name = button.dataset.for;
    const { step, max } = fields[name];
    const adjusted = (parseField(name) ?? 0) + step * Number(button.dataset.direction);
    writeField(name, Math.min(max, Math.max(0, adjusted)));
    updatePlan();
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (planLocked()) return;
  const plan = updatePlan();
  if (!plan) return;

  const result = runShop(plan, currentDay(), cashOnHand());
  game.days.push(result);
  game.awaitingNextDay = true;
  fillPlan(plan);
  saveGame();
  render();
  showCustomers(result.sold);
  byId("results-title").focus();
});

nextDay.addEventListener("click", () => {
  if (!game.awaitingNextDay || challengeComplete()) return;
  game.awaitingNextDay = false;
  clearCustomers();
  saveGame();
  render();
  fields.cookies.input.focus();
});

byId("help-button").addEventListener("click", () => byId("help-dialog").showModal());

function confirmRestart() {
  restartDialog.returnValue = "";
  restartDialog.showModal();
}

byId("restart-button").addEventListener("click", confirmRestart);
byId("play-again").addEventListener("click", confirmRestart);
restartDialog.addEventListener("close", () => {
  if (restartDialog.returnValue !== "restart") return;
  game = newGame();
  clearCustomers();
  fillPlan(DEFAULT_PLAN);
  saveGame();
  render();
  fields.cookies.input.focus();
});

fillPlan(latestDay() ?? DEFAULT_PLAN);
render();
