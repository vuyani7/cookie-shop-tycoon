"use strict";

const TOTAL_DAYS = 30;
const STARTING_CASH = 10_000;
const VARIETIES = [
  { id: "chocolate-chip", name: "Chocolate chip", cost: 50, price: 250, referencePrice: 200, preference: 5 },
  { id: "oatmeal", name: "Oatmeal raisin", cost: 65, price: 300, referencePrice: 240, preference: 4 },
  { id: "double-chocolate", name: "Double chocolate", cost: 90, price: 375, referencePrice: 315, preference: 3 },
];
const DEFAULT_PLAN = {
  batches: VARIETIES.map((variety, index) => ({
    variety: variety.id,
    cookies: index === 0 ? 30 : 0,
    price: variety.price,
    unitCost: variety.cost,
  })),
  advertising: 500,
};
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
const batchFields = buildCookieMenu();
const advertisingField = {
  input: byId("advertising"),
  decimals: true,
  step: 100,
  max: Number.MAX_SAFE_INTEGER,
  error: "Enter an advertising budget of $0.00 or more, with up to two decimal places.",
};
const fields = [advertisingField, ...batchFields.flatMap((batch) => [batch.cookies, batch.price])];

function buildCookieMenu() {
  const menu = byId("cookie-menu");
  const template = byId("variety-template");
  return VARIETIES.map((variety, index) => {
    const card = template.content.firstElementChild.cloneNode(true);
    const heading = card.querySelector(".variety-name");
    heading.id = `${variety.id}-heading`;
    heading.textContent = variety.name;
    card.setAttribute("aria-labelledby", heading.id);
    card.querySelector(".variety-cost").textContent = `${money(variety.cost)} to bake`;

    const [quantityControl, priceControl] = card.querySelectorAll(".variety-field");
    const cookies = setupVarietyField(quantityControl, variety, index === 0 ? "cookies" : `${variety.id}-cookies`, false);
    const price = setupVarietyField(priceControl, variety, index === 0 ? "price" : `${variety.id}-price`, true);
    menu.append(card);
    return { variety, cookies, price };
  });
}

function setupVarietyField(control, variety, id, decimals) {
  const input = control.querySelector("input");
  const label = control.querySelector("label");
  input.id = id;
  input.setAttribute("aria-label", decimals ? `${variety.name} price per cookie` : `${variety.name} cookies to bake`);
  label.htmlFor = id;
  const [decrease, increase] = control.querySelectorAll("button");
  decrease.dataset.for = id;
  increase.dataset.for = id;
  decrease.setAttribute("aria-label", decimals ? `Lower ${variety.name} price by 25 cents` : `Bake 5 fewer ${variety.name} cookies`);
  increase.setAttribute("aria-label", decimals ? `Raise ${variety.name} price by 25 cents` : `Bake 5 more ${variety.name} cookies`);

  return {
    input,
    decimals,
    step: decimals ? 25 : 5,
    max: decimals ? 10_000 : Math.floor(Number.MAX_SAFE_INTEGER / variety.cost),
    error: decimals
      ? `Enter a ${variety.name} price from $0.00 to $100.00, with up to two decimal places.`
      : `Enter a whole number of ${variety.name} cookies, starting at zero.`,
  };
}

function newGame() {
  return { days: [], awaitingNextDay: false };
}

function loadGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (Array.isArray(saved?.days) && saved.days.length <= TOTAL_DAYS && typeof saved.awaitingNextDay === "boolean") {
      const days = saved.days.map(normalizeDay);
      if (days.every(Boolean)) return { days, awaitingNextDay: saved.awaitingNextDay };
    }
  } catch {
    // Some browsers disable local storage when a game is opened from a file.
  }
  return newGame();
}

function nonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function normalizeDay(day) {
  if (!day || !nonNegativeInteger(day.cash) || !nonNegativeInteger(day.advertising)) return null;
  // Original saves contain a single chocolate chip batch with no variety metadata.
  const batches = day.batches ?? DEFAULT_PLAN.batches.map((batch, index) => index === 0
    ? { ...batch, cookies: day.cookies, price: day.price, sold: day.sold }
    : { ...batch, sold: 0 });
  if (!Array.isArray(batches) || batches.length !== VARIETIES.length) return null;

  const ordered = VARIETIES.map((variety) => batches.find((batch) => batch?.variety === variety.id));
  if (!ordered.every((batch) => batch
    && [batch.cookies, batch.price, batch.unitCost, batch.sold].every(nonNegativeInteger)
    && batch.sold <= batch.cookies)) return null;
  return { batches: ordered, advertising: day.advertising, cash: day.cash };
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
const expensesFor = (plan) => plan.advertising
  + plan.batches.reduce((total, batch) => total + batch.cookies * batch.unitCost, 0);

function summarize(day) {
  const cookies = day.batches.reduce((total, batch) => total + batch.cookies, 0);
  const sold = day.batches.reduce((total, batch) => total + batch.sold, 0);
  const revenue = day.batches.reduce((total, batch) => total + batch.sold * batch.price, 0);
  const expenses = expensesFor(day);
  return { cookies, sold, revenue, expenses, profit: revenue - expenses };
}

function runShop(plan, dayNumber, cash) {
  const traffic = 32 + (isWeekend(dayNumber) ? 13 : 0) + Math.floor(Math.random() * 19) - 9;
  const adTraffic = 7 * Math.sqrt(plan.advertising / 100);
  const offeredPreferences = VARIETIES.reduce((total, variety, index) => (
    total + (plan.batches[index].cookies > 0 ? variety.preference : 0)
  ), 0);

  // Offering only a specialty flavor draws a smaller share of the regular crowd.
  const preferenceTotal = Math.max(VARIETIES[0].preference, offeredPreferences);
  const batches = plan.batches.map((batch, index) => {
    if (batch.cookies === 0) return { ...batch, sold: 0 };
    const { preference, referencePrice } = VARIETIES[index];
    const share = preference / preferenceTotal;
    const priceEffect = Math.exp(-0.45 * ((batch.price - referencePrice) / 100));
    const demand = Math.round((traffic + adTraffic) * share * priceEffect);
    return { ...batch, sold: Math.min(batch.cookies, demand) };
  });
  const day = { advertising: plan.advertising, batches };
  return { ...day, cash: cash + summarize(day).profit };
}

function parseField({ input, max, decimals }) {
  const text = input.value.trim();
  const pattern = decimals ? /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/ : /^\d+$/;
  if (!pattern.test(text)) return null;

  const value = decimals ? Math.round(Number(text) * 100) : Number(text);
  return Number.isSafeInteger(value) && value <= max ? value : null;
}

function writeField(field, value) {
  field.input.value = field.decimals ? moneyInput(value) : String(value);
}

function fillPlan(plan) {
  for (const [index, batch] of plan.batches.entries()) {
    writeField(batchFields[index].cookies, batch.cookies);
    writeField(batchFields[index].price, batch.price);
  }
  writeField(advertisingField, plan.advertising);
}

function updatePlan() {
  const locked = planLocked();
  const values = new Map();
  let fieldError = "";
  for (const field of fields) {
    const value = parseField(field);
    values.set(field, value);
    field.input.setAttribute("aria-invalid", String(!locked && value === null));
    if (value === null && !fieldError) fieldError = field.error;
  }
  const plan = {
    batches: batchFields.map(({ variety, cookies, price }) => ({
      variety: variety.id,
      cookies: values.get(cookies),
      price: values.get(price),
      unitCost: variety.cost,
    })),
    advertising: values.get(advertisingField),
  };

  const expenses = fieldError ? null : expensesFor(plan);
  let error = fieldError;
  if (expenses !== null && !Number.isSafeInteger(expenses)) {
    error = "This plan exceeds your cash balance.";
  } else if (expenses !== null && expenses > cashOnHand()) {
    error = `This plan is ${money(expenses - cashOnHand())} over your cash balance.`;
  }
  if (locked) error = "";

  byId("estimated-expenses").textContent = Number.isSafeInteger(expenses) ? money(expenses) : "—";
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

  const { cookies, sold, revenue, expenses, profit } = summarize(day);
  byId("daily-sold").textContent = count.format(sold);
  byId("daily-baked").textContent = ` / ${count.format(cookies)} baked`;
  renderVarietyResults(day);
  byId("daily-revenue").textContent = money(revenue);
  byId("daily-expenses").textContent = money(expenses);
  displayProfit(byId("daily-profit"), profit);
  byId("daily-cash").textContent = money(day.cash);

  const unsold = cookies - sold;
  const note = byId("result-note");
  note.textContent = unsold ? `${count.format(unsold)} unsold ${unsold === 1 ? "cookie was" : "cookies were"} cleared at closing.` : "You sold out of cookies!";
  note.hidden = cookies === 0;
}

function renderVarietyResults(day) {
  const results = byId("variety-results");
  const rows = document.createDocumentFragment();
  for (const [index, batch] of day.batches.entries()) {
    if (batch.cookies === 0) continue;
    const row = document.createElement("li");
    const name = document.createElement("span");
    const sales = document.createElement("span");
    name.textContent = VARIETIES[index].name;
    sales.textContent = `${count.format(batch.sold)} / ${count.format(batch.cookies)} sold · ${money(batch.sold * batch.price)}`;
    row.append(name, sales);
    rows.append(row);
  }
  results.replaceChildren(rows);
  results.hidden = results.childElementCount === 0;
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
    const { sold, revenue, expenses, profit } = summarize(day);
    const row = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = `Day ${index + 1}`;
    row.append(label);
    for (const value of [count.format(sold), money(revenue), money(expenses)]) {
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
    byId("final-sold").textContent = count.format(game.days.reduce((total, record) => total + summarize(record).sold, 0));
    displayProfit(byId("final-profit"), cash - STARTING_CASH);
  }

  updatePlan();
  renderResults(latestDay());
  renderHistory();
}

form.addEventListener("input", updatePlan);
for (const field of fields) {
  field.input.addEventListener("blur", () => {
    const value = parseField(field);
    if (value !== null) writeField(field, value);
  });
}

form.querySelectorAll("[data-for]").forEach((button) => {
  const field = fields.find(({ input }) => input.id === button.dataset.for);
  button.addEventListener("click", () => {
    const adjusted = (parseField(field) ?? 0) + field.step * Number(button.dataset.direction);
    writeField(field, Math.min(field.max, Math.max(0, adjusted)));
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
  showCustomers(summarize(result).sold);
  byId("results-title").focus();
});

nextDay.addEventListener("click", () => {
  if (!game.awaitingNextDay || challengeComplete()) return;
  game.awaitingNextDay = false;
  clearCustomers();
  saveGame();
  render();
  batchFields[0].cookies.input.focus();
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
  batchFields[0].cookies.input.focus();
});

fillPlan(latestDay() ?? DEFAULT_PLAN);
render();
