type Currency = "USD";
type Method = "card";

interface PaymentData {
  customer_name: string;
  customer_email: string;
  amount: number;
  currency: Currency;
  card_number_plaintext: string;
  card_expiry: string;
  card_cvc_plaintext: string;
}

// ---- Configuración ----
const PRICE_USD = 1;
const CURRENCY: Currency = "USD";

const PAY_LABEL: Record<Method, string> = {
  card: "Pagar",
};
let method: Method = "card";

// ---- Utilidades DOM ----
const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`No existe #${id}`);
  return el as T;
};

const fmt = (c: Currency, n: number): string =>
    `${c} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const email = $<HTMLInputElement>("email");
const cardNumber = $<HTMLInputElement>("cardNumber");
const expiry = $<HTMLInputElement>("expiry");
const cvc = $<HTMLInputElement>("cvc");
const holder = $<HTMLInputElement>("holder");
const country = $<HTMLSelectElement>("country");
const save = $<HTMLInputElement>("save");
const brands = $<HTMLSpanElement>("brands");
const form = $<HTMLFormElement>("payForm");
const countryFlag = $<HTMLImageElement>("countryFlag");
const methodEls = document.querySelectorAll<HTMLElement>(".method");
const payBtn = $<HTMLButtonElement>("payBtn");

// ---- Precio ----
function renderPrice(): void {
  $("amountUSD").textContent = fmt(CURRENCY, PRICE_USD);
}

const detailsBtn = $<HTMLButtonElement>("detailsBtn");
const detailsPanel = $<HTMLElement>("detailsPanel");
detailsBtn.addEventListener("click", () => {
  const open = detailsPanel.hidden;
  detailsPanel.hidden = !open;
  detailsBtn.setAttribute("aria-expanded", String(open));
});

$("descToggle").addEventListener("click", () => $("desc").classList.toggle("clamp"));

// ---- Formato de campos ----
const onlyDigits = (s: string): string => s.replace(/\D/g, "");

type Brand = "visa" | "mastercard" | "amex" | "diners" | "discover" | "jcb" | "";
function detectBrand(n: string): Brand {
  if (/^4/.test(n)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "mastercard";
  if (/^3[47]/.test(n)) return "amex";
  if (/^3(0[0-5]|[68])/.test(n)) return "diners";
  if (/^(6011|65|64[4-9])/.test(n)) return "discover";
  if (/^35(2[89]|[3-8])/.test(n)) return "jcb";
  return "";
}

function showBrand(b: Brand): void {
  brands.classList.toggle("detected", b !== "");
  brands.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    img.classList.toggle("on", img.dataset.brand === b);
  });
}

cardNumber.addEventListener("input", () => {
  const digits = onlyDigits(cardNumber.value).slice(0, 16);
  const b = detectBrand(digits);
  showBrand(b);
  const groups = b === "amex" ? [4, 6, 5] : [4, 4, 4, 4];
  const parts: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (digits.length > i) parts.push(digits.slice(i, i + g));
    i += g;
  }
  cardNumber.value = parts.join(" ");
});

expiry.addEventListener("input", () => {
  let d = onlyDigits(expiry.value).slice(0, 4);
  if (d.length >= 3) d = `${d.slice(0, 2)}/${d.slice(2)}`;
  expiry.value = d;
});

cvc.addEventListener("input", () => {
  cvc.value = onlyDigits(cvc.value).slice(0, 4);
});

// ---- Validaciones ----
function luhn(num: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return num.length >= 13 && sum % 10 === 0;
}

function validExpiry(v: string): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

function setError(input: HTMLElement | null, errId: string, msg: string): boolean {
  $(errId).textContent = msg;
  input?.classList.toggle("invalid", msg !== "");
  return msg === "";
}

function validate(): boolean {
  const emailOk = setError(
      email,
      "emailErr",
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? "" : "Ingresa un correo válido."
  );

  if (method !== "card") {
    setError(null, "cardErr", "");
    setError(holder, "holderErr", "");
    return emailOk;
  }

  const digits = onlyDigits(cardNumber.value);
  let cardMsg = "";
  if (!luhn(digits)) cardMsg = "El número de tarjeta no es válido.";
  else if (!validExpiry(expiry.value)) cardMsg = "La fecha de vencimiento no es válida.";
  else if (cvc.value.length < 3) cardMsg = "El CVC no es válido.";
  const cardOk = setError(null, "cardErr", cardMsg);

  const holderOk = setError(
      holder,
      "holderErr",
      holder.value.trim().split(/\s+/).length >= 2 ? "" : "Ingresa tu nombre completo."
  );

  return emailOk && cardOk && holderOk;
}

// ---- Envío al Backend ----
async function processPayment(data: PaymentData): Promise<void> {
  const response = await fetch("http://localhost:3000/api/pagos", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error("Error al guardar en el servidor");
  }

  const resultado = await response.json();
  console.log("Guardado en Workbench con payment_id:", resultado.id);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validate()) return;

  payBtn.disabled = true;
  payBtn.textContent = "Procesando…";
  try {
    await processPayment({
      customer_name: holder.value.trim(),
      customer_email: email.value.trim(),
      amount: PRICE_USD,
      currency: CURRENCY,
      card_number_plaintext: cardNumber.value.trim(),
      card_expiry: expiry.value.trim(),
      card_cvc_plaintext: cvc.value.trim(),
    });
    window.location.href = "payment-failed.html";
  } catch (err) {
    console.error(err);
    payBtn.disabled = false;
    payBtn.textContent = PAY_LABEL[method];
    setError(null, "cardErr", "No se pudo procesar el pago. Inténtalo de nuevo.");
  }
});

// ---- Método de pago ----
function selectMethod(m: Method): void {
  method = m;
  methodEls.forEach((el) => {
    const active = el.dataset.method === m;
    el.classList.toggle("active", active);
    const panel = el.querySelector<HTMLElement>(".method__panel");
    if (panel) panel.hidden = !active;
  });
  payBtn.textContent = PAY_LABEL[m];
}

// ---- Bandera del país ----
function updateFlag(code: string): void {
  countryFlag.classList.remove("hidden");
  countryFlag.src = `assets/flag-${code.toLowerCase()}.svg`;
}
countryFlag.addEventListener("error", () => countryFlag.classList.add("hidden"));
country.addEventListener("change", () => updateFlag(country.value));
updateFlag(country.value);

const browserRegion = navigator.language.split("-")[1]?.toUpperCase();
if (browserRegion && Array.from(country.options).some((o) => o.value === browserRegion)) {
  country.value = browserRegion;
}
updateFlag(country.value);
renderPrice();
selectMethod("card");
