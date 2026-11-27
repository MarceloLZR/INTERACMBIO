/* =====================================================================
   CONFIGURACIÓN PRINCIPAL (edita aquí lo que falta)
   ===================================================================== */

// 1. Pega aquí la URL de tu Firebase Realtime Database (sin "/" al final).
//    Ejemplo: "https://mi-intercambio-default-rtdb.firebaseio.com"
//    Si queda vacía, la página guarda todo en este navegador (localStorage).
const DB_URL = "https://intercambio-navidad-81615-default-rtdb.firebaseio.com";

// 2. Datos del evento (cambia la hora, el lugar o la fecha si hace falta)
const EVENTO = {
  fechaTexto: "Sábado 12 de diciembre",
  hora: "12:00 m. (mediodía)",
  lugar: "Casa de Yoshio",
  fechaObjetivoISO: "2026-12-12T12:00:00"
};

// 3. Lista oficial de compañeros
const PARTICIPANTES = [
  "Xiomy",
  "Gustavo",
  "Yoshio",
  "Luis",
  "Zinthia",
  "Aldo",
  "Erick",
  "Marcelo",
  "Porfa"
];

const PRECIO_MIN = 50;
const PRECIO_MAX = 100;
const SYNC_INTERVAL_MS = 20000;

const STORAGE_LISTAS_KEY = "intercambio_navidad_listas_v1";
const STORAGE_MUSICA_KEY = "intercambio_navidad_musica_v1";
const STORAGE_NIEVE_KEY = "intercambio_navidad_nieve_v1";

/* =====================================================================
   ESTADO EN MEMORIA
   ===================================================================== */
let listasPorPersona = {};
let personaActiva = null;
let toastTimer = null;
let lastFocusedElement = null;

/* =====================================================================
   UTILIDADES SEGURAS
   ===================================================================== */
function getBaseDbUrl() {
  return DB_URL.trim().replace(/\/+$/, "");
}

function usarFirebase() {
  return getBaseDbUrl().length > 0;
}

function escaparHTML(valor) {
  if (valor === null || valor === undefined) return "";
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function esUrlHttpValida(texto) {
  const limpio = String(texto || "").trim();
  if (!/^https?:\/\//i.test(limpio)) return false;
  try {
    const parsed = new URL(limpio);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function mostrarToast(mensaje) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = mensaje;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3400);
}

function actualizarEstadoSync(texto, modo = "ok") {
  const wrap = document.getElementById("sync-status");
  const label = document.getElementById("sync-text");
  if (!wrap || !label) return;
  wrap.classList.remove("is-local", "is-error");
  if (modo === "local") wrap.classList.add("is-local");
  if (modo === "error") wrap.classList.add("is-error");
  label.textContent = texto;
}

function formatearHoraActual() {
  const ahora = new Date();
  return ahora.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

/* =====================================================================
   DATOS DEL EVENTO Y CUENTA REGRESIVA
   ===================================================================== */
function pintarDatosEvento() {
  const dateEl = document.getElementById("event-date");
  const timeEl = document.getElementById("event-time");
  const placeEl = document.getElementById("event-place");
  if (dateEl) dateEl.textContent = EVENTO.fechaTexto;
  if (timeEl) timeEl.textContent = EVENTO.hora;
  if (placeEl) placeEl.textContent = EVENTO.lugar;
}

function iniciarCuentaRegresiva() {
  const daysEl = document.getElementById("cd-days");
  const hoursEl = document.getElementById("cd-hours");
  const minsEl = document.getElementById("cd-mins");
  const secsEl = document.getElementById("cd-secs");
  const noteEl = document.getElementById("countdown-note");
  const objetivoMs = new Date(EVENTO.fechaObjetivoISO).getTime();

  function actualizar() {
    const diff = objetivoMs - Date.now();
    if (Number.isNaN(objetivoMs)) return;

    if (diff <= 0) {
      daysEl.textContent = "00";
      hoursEl.textContent = "00";
      minsEl.textContent = "00";
      secsEl.textContent = "00";
      if (noteEl) {
        noteEl.textContent = "¡Llegó el día! A alistar el regalo y el apetito para la parrillada.";
      }
      return;
    }

    const totalSeg = Math.floor(diff / 1000);
    const dias = Math.floor(totalSeg / 86400);
    const horas = Math.floor((totalSeg % 86400) / 3600);
    const mins = Math.floor((totalSeg % 3600) / 60);
    const segs = totalSeg % 60;

    daysEl.textContent = String(dias).padStart(2, "0");
    hoursEl.textContent = String(horas).padStart(2, "0");
    minsEl.textContent = String(mins).padStart(2, "0");
    secsEl.textContent = String(segs).padStart(2, "0");
  }

  actualizar();
  setInterval(actualizar, 1000);
}

/* =====================================================================
   CAPA DE PERSISTENCIA (FIREBASE REST + LOCALSTORAGE)
   ===================================================================== */
function leerLocal(clave, defecto) {
  try {
    const raw = localStorage.getItem(clave);
    return raw ? JSON.parse(raw) : defecto;
  } catch {
    return defecto;
  }
}

function guardarLocal(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Ignoramos si el navegador bloquea almacenamiento local
  }
}

async function cargarDatos() {
  if (!usarFirebase()) {
    listasPorPersona = leerLocal(STORAGE_LISTAS_KEY, {});
    renderizarEtiquetas();
    actualizarEstadoSync("Modo local (sin DB_URL)", "local");
    return;
  }

  const base = getBaseDbUrl();
  try {
    const resListas = await fetch(`${base}/listas.json`, { cache: "no-store" });
    if (!resListas.ok) {
      throw new Error("No se pudo leer la base de datos.");
    }

    const dataListas = await resListas.json();
    listasPorPersona = dataListas && typeof dataListas === "object" ? dataListas : {};

    renderizarEtiquetas();
    actualizarEstadoSync(`Actualizado ${formatearHoraActual()}`, "ok");
  } catch {
    actualizarEstadoSync("Sin conexión a Firebase", "error");
  }
}

async function guardarListaPersona(nombre, payload) {
  if (!usarFirebase()) {
    const actual = leerLocal(STORAGE_LISTAS_KEY, {});
    actual[nombre] = payload;
    guardarLocal(STORAGE_LISTAS_KEY, actual);
    listasPorPersona = actual;
    return;
  }

  const url = `${getBaseDbUrl()}/listas/${encodeURIComponent(nombre)}.json`;
  const resp = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!resp.ok) {
    throw new Error("No se pudo guardar en Firebase.");
  }

  listasPorPersona[nombre] = payload;
}

/* =====================================================================
   RENDERIZADO DE ETIQUETAS DE REGALO
   ===================================================================== */
function normalizarLista(raw) {
  if (!raw || typeof raw !== "object") {
    return { ideas: [], gustos: "" };
  }
  const ideas = Array.isArray(raw.ideas)
    ? raw.ideas
        .filter((item) => item && typeof item.texto === "string" && item.texto.trim().length > 0)
        .slice(0, 3)
    : [];
  const gustos = typeof raw.gustos === "string" ? raw.gustos.trim() : "";
  return { ideas, gustos };
}

const ESTAMPAS_NAVIDAD = [
  '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><polygon points="14,2 6,13 10,13 4,21 24,21 18,13 22,13" fill="#1d3b2a" stroke="#241f1a" stroke-width="1.4"/><rect x="12" y="21" width="4" height="5" fill="#8b5e34" stroke="#241f1a" stroke-width="1.2"/></svg>',
  '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><polygon points="14,2 17,10 25,10 19,15 21,24 14,19 7,24 9,15 3,10 11,10" fill="#b88f36" stroke="#241f1a" stroke-width="1.3"/></svg>',
  '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><rect x="5" y="11" width="18" height="13" rx="2" fill="#96282a" stroke="#241f1a" stroke-width="1.4"/><line x1="14" y1="11" x2="14" y2="24" stroke="#f5ede0" stroke-width="2.4"/><line x1="5" y1="17" x2="23" y2="17" stroke="#f5ede0" stroke-width="2.4"/><path d="M14,11 C10,6 7,8 9,11 M14,11 C18,6 21,8 19,11" fill="none" stroke="#b88f36" stroke-width="1.8"/></svg>',
  '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><path d="M17,24 L17,10 C17,5 10,5 10,10" fill="none" stroke="#96282a" stroke-width="4.5" stroke-linecap="round"/><path d="M17,24 L17,10 C17,5 10,5 10,10" fill="none" stroke="#fcf8f0" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/></svg>',
  '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><circle cx="14" cy="16" r="8" fill="#96282a" stroke="#241f1a" stroke-width="1.4"/><rect x="11.5" y="5.5" width="5" height="3" fill="#b88f36" stroke="#241f1a" stroke-width="1.2"/><path d="M8,16 Q14,19 20,16" fill="none" stroke="#f5ede0" stroke-width="1.6"/></svg>'
];

function renderizarEtiquetas() {
  const grid = document.getElementById("tags-grid");
  if (!grid) return;
  grid.innerHTML = "";

  PARTICIPANTES.forEach((nombre, idx) => {
    const datos = normalizarLista(listasPorPersona[nombre]);
    const tieneIdeas = datos.ideas.length > 0;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gift-tag";
    btn.setAttribute("data-person", nombre);
    btn.setAttribute(
      "aria-label",
      tieneIdeas
        ? `Ver o editar etiqueta de ${nombre}, ${datos.ideas.length} ideas`
        : `Anotar ideas en la etiqueta de ${nombre}`
    );

    const doodle = document.createElement("span");
    doodle.className = "tag-doodle";
    doodle.setAttribute("aria-hidden", "true");
    doodle.innerHTML = ESTAMPAS_NAVIDAD[idx % ESTAMPAS_NAVIDAD.length];
    btn.appendChild(doodle);

    const top = document.createElement("div");
    top.className = "tag-top";

    const nameEl = document.createElement("span");
    nameEl.className = "tag-name";
    nameEl.textContent = nombre;

    const badge = document.createElement("span");
    badge.className = tieneIdeas ? "tag-badge" : "tag-badge tag-badge--empty";
    badge.textContent = tieneIdeas
      ? `${datos.ideas.length} ${datos.ideas.length === 1 ? "idea" : "ideas"}`
      : "Sin ideas";

    top.append(nameEl, badge);
    btn.appendChild(top);

    if (tieneIdeas) {
      const ul = document.createElement("ul");
      ul.className = "tag-ideas";

      datos.ideas.forEach((idea) => {
        const li = document.createElement("li");
        li.className = "tag-idea-item";

        const txt = document.createElement("span");
        txt.className = "tag-idea-name";
        txt.textContent = idea.texto;

        const price = document.createElement("span");
        price.className = "tag-idea-price";
        price.textContent = `S/ ${Number(idea.precio)}`;

        li.append(txt, price);
        ul.appendChild(li);
      });

      btn.appendChild(ul);
    } else {
      const empty = document.createElement("p");
      empty.className = "tag-empty-copy";
      empty.textContent = "Todavía no pone nada. Toca para anotar sus regalos antes de que le caigan medias.";
      btn.appendChild(empty);
    }

    if (datos.gustos) {
      const gustosEl = document.createElement("p");
      gustosEl.className = "tag-gustos";
      gustosEl.textContent = `Notas: ${datos.gustos}`;
      btn.appendChild(gustosEl);
    }

    const cta = document.createElement("span");
    cta.className = "tag-cta";
    cta.textContent = tieneIdeas ? "Abrir etiqueta" : "Anotar mi lista";
    btn.appendChild(cta);

    btn.addEventListener("click", () => abrirModalEtiqueta(nombre, btn));
    grid.appendChild(btn);
  });
}

/* =====================================================================
   MODAL: VER, EDITAR, VALIDAR Y COPIAR PARA WHATSAPP
   ===================================================================== */
function abrirModalEtiqueta(nombre, triggerEl) {
  personaActiva = nombre;
  lastFocusedElement = triggerEl || document.activeElement;

  const modal = document.getElementById("tag-modal");
  const titleEl = document.getElementById("modal-title");
  if (!modal || !titleEl) return;

  titleEl.textContent = nombre;
  const datos = normalizarLista(listasPorPersona[nombre]);

  if (datos.ideas.length > 0) {
    mostrarVistaLectura(datos);
  } else {
    mostrarVistaFormulario(datos, false);
  }

  modal.hidden = false;
  document.body.style.overflow = "hidden";

  if (datos.ideas.length > 0) {
    document.getElementById("btn-switch-edit").focus();
  } else {
    document.getElementById("idea-1-text").focus();
  }
}

function cerrarModalEtiqueta() {
  const modal = document.getElementById("tag-modal");
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = "";
  personaActiva = null;
  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
}

function mostrarVistaLectura(datos) {
  const viewBox = document.getElementById("modal-view");
  const formBox = document.getElementById("modal-form");
  const listWrap = document.getElementById("view-ideas-list");
  const gustosBox = document.getElementById("view-gustos-box");
  const gustosText = document.getElementById("view-gustos-text");

  formBox.hidden = true;
  viewBox.hidden = false;
  listWrap.innerHTML = "";

  datos.ideas.forEach((idea, index) => {
    const card = document.createElement("div");
    card.className = "view-idea-card";

    const head = document.createElement("div");
    head.className = "view-idea-head";

    const title = document.createElement("p");
    title.className = "view-idea-title";
    title.textContent = `${index + 1}. ${idea.texto}`;

    const price = document.createElement("span");
    price.className = "view-idea-price";
    price.textContent = `S/ ${Number(idea.precio)}`;

    head.append(title, price);
    card.appendChild(head);

    if (idea.enlace && idea.enlace.trim()) {
      const store = document.createElement("p");
      store.className = "view-idea-store";
      const label = document.createElement("span");
      label.textContent = "Dónde verlo: ";
      store.appendChild(label);

      const limpio = idea.enlace.trim();
      if (esUrlHttpValida(limpio)) {
        const anchor = document.createElement("a");
        anchor.href = limpio;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = limpio;
        store.appendChild(anchor);
      } else {
        const plain = document.createElement("span");
        plain.textContent = limpio;
        store.appendChild(plain);
      }

      card.appendChild(store);
    }

    listWrap.appendChild(card);
  });

  if (datos.gustos) {
    gustosText.textContent = datos.gustos;
    gustosBox.hidden = false;
  } else {
    gustosBox.hidden = true;
  }
}

function mostrarVistaFormulario(datos, mostrarCancelar) {
  const viewBox = document.getElementById("modal-view");
  const formBox = document.getElementById("modal-form");
  const errorBox = document.getElementById("form-error");
  const cancelBtn = document.getElementById("btn-cancel-edit");

  viewBox.hidden = true;
  formBox.hidden = false;
  errorBox.hidden = true;
  errorBox.textContent = "";
  cancelBtn.hidden = !mostrarCancelar;

  for (let i = 1; i <= 3; i += 1) {
    const idea = datos.ideas[i - 1] || {};
    document.getElementById(`idea-${i}-text`).value = idea.texto || "";
    document.getElementById(`idea-${i}-price`).value =
      idea.precio !== undefined && idea.precio !== null ? String(idea.precio) : "";
    document.getElementById(`idea-${i}-link`).value = idea.enlace || "";
  }

  document.getElementById("gustos-input").value = datos.gustos || "";
}

function validarYConstruirFormulario() {
  const ideas = [];

  for (let i = 1; i <= 3; i += 1) {
    const texto = document.getElementById(`idea-${i}-text`).value.trim();
    const precioRaw = document.getElementById(`idea-${i}-price`).value.trim();
    const enlace = document.getElementById(`idea-${i}-link`).value.trim();

    if (!texto && !precioRaw && !enlace) {
      continue;
    }

    if (!texto) {
      return {
        ok: false,
        error: `En la Idea ${i} pusiste precio o tienda, pero falta escribir qué regalo es.`
      };
    }

    if (!precioRaw) {
      return {
        ok: false,
        error: `Ponle un precio aproximado a la Idea ${i} (entre S/ ${PRECIO_MIN} y S/ ${PRECIO_MAX}).`
      };
    }

    const precio = Number(precioRaw);
    if (!Number.isFinite(precio) || precio < PRECIO_MIN || precio > PRECIO_MAX) {
      return {
        ok: false,
        error: `Ojo con la Idea ${i}: el precio debe estar entre S/ ${PRECIO_MIN} y S/ ${PRECIO_MAX} para respetar el presupuesto.`
      };
    }

    ideas.push({
      texto,
      precio: Math.round(precio),
      enlace
    });
  }

  if (ideas.length === 0) {
    return {
      ok: false,
      error: `Anota al menos una idea de regalo entre S/ ${PRECIO_MIN} y S/ ${PRECIO_MAX} antes de guardar.`
    };
  }

  const gustos = document.getElementById("gustos-input").value.trim();

  return {
    ok: true,
    payload: {
      ideas,
      gustos,
      updatedAt: Date.now()
    }
  };
}

function construirTextoWhatsApp(nombre, datos) {
  const lineas = [`*Lista de ${nombre} (S/ ${PRECIO_MIN} - S/ ${PRECIO_MAX})*`];
  datos.ideas.forEach((idea, i) => {
    const extra = idea.enlace ? ` (${idea.enlace})` : "";
    lineas.push(`${i + 1}. ${idea.texto} — S/ ${idea.precio}${extra}`);
  });
  if (datos.gustos) {
    lineas.push(`Gustos/tallas: ${datos.gustos}`);
  }
  return lineas.join("\n");
}

async function copiarListaWhatsApp(nombre, datos) {
  if (!datos || !datos.ideas || datos.ideas.length === 0) {
    mostrarToast("Primero guarda al menos una idea para copiar tu lista.");
    return;
  }

  const texto = construirTextoWhatsApp(nombre, datos);

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(texto);
    } else {
      const area = document.createElement("textarea");
      area.value = texto;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    mostrarToast("¡Lista copiada! Ya la puedes pegar en WhatsApp.");
  } catch {
    mostrarToast("No se pudo copiar automáticamente; inténtalo desde el menú del navegador.");
  }
}

/* =====================================================================
   CONFETI Y COPOS DE NIEVE FESTIVOS
   ===================================================================== */
const prefiereMovimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");

function lanzarConfeti() {
  if (prefiereMovimientoReducido.matches) return;
  const canvas = document.getElementById("confetti-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colores = ["#1d3b2a", "#96282a", "#b88f36", "#d8ba8d", "#fcf8f0"];
  const piezas = Array.from({ length: 58 }, () => ({
    x: canvas.width * (0.25 + Math.random() * 0.5),
    y: canvas.height * 0.48,
    vx: (Math.random() - 0.5) * 9,
    vy: -4 - Math.random() * 7,
    w: 6 + Math.random() * 6,
    h: 4 + Math.random() * 5,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.22,
    color: colores[Math.floor(Math.random() * colores.length)],
    alpha: 1
  }));

  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let activas = 0;

    piezas.forEach((p) => {
      p.vy += 0.24;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      p.alpha -= 0.012;

      if (p.alpha > 0 && p.y < canvas.height + 20) {
        activas += 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    });

    if (activas > 0) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  requestAnimationFrame(frame);
}

function iniciarNieveDiscreta() {
  const canvas = document.getElementById("snow-canvas");
  const btnSnow = document.getElementById("btn-snow");
  if (!canvas || !btnSnow) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let animId = null;
  let copos = [];
  const guardado = leerLocal(STORAGE_NIEVE_KEY, "on");
  let activa = guardado !== "off" && !prefiereMovimientoReducido.matches;

  function redimensionar() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function crearCopos() {
    const cantidad = window.innerWidth < 640 ? 45 : 78;
    copos = Array.from({ length: cantidad }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.8 + Math.random() * 2.8,
      vy: 0.45 + Math.random() * 0.95,
      vx: (Math.random() - 0.5) * 0.45,
      swayOffset: Math.random() * Math.PI * 2,
      swayAmp: 0.25 + Math.random() * 0.45,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.015,
      alpha: 0.45 + Math.random() * 0.45,
      tipo: i % 6 === 0 ? "cristal" : i % 9 === 0 ? "dorado" : "copo"
    }));
  }

  function dibujarCristal(x, y, size, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(252, 248, 240, ${alpha})`;
    ctx.lineWidth = 1.25;
    for (let i = 0; i < 3; i += 1) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.lineTo(size, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function dibujar() {
    if (!activa) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    copos.forEach((c) => {
      c.swayOffset += 0.018;
      c.y += c.vy;
      c.x += c.vx + Math.sin(c.swayOffset) * c.swayAmp;
      c.rot += c.vrot;

      if (c.y > canvas.height + 10) {
        c.y = -10;
        c.x = Math.random() * canvas.width;
      }
      if (c.x > canvas.width + 10) c.x = -10;
      if (c.x < -10) c.x = canvas.width + 10;

      if (c.tipo === "cristal") {
        dibujarCristal(c.x, c.y, c.r + 2.2, c.rot, c.alpha);
      } else if (c.tipo === "dorado") {
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r * 0.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(242, 203, 108, ${c.alpha * 0.85})`;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(252, 248, 240, ${c.alpha})`;
        ctx.fill();
      }
    });

    animId = requestAnimationFrame(dibujar);
  }

  function actualizarUI() {
    btnSnow.setAttribute("aria-pressed", activa ? "true" : "false");
    btnSnow.title = activa ? "Apagar copos de nieve" : "Prender copos de nieve";
    if (activa && !prefiereMovimientoReducido.matches) {
      redimensionar();
      if (copos.length === 0) crearCopos();
      if (!animId) animId = requestAnimationFrame(dibujar);
    } else {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  btnSnow.addEventListener("click", () => {
    if (prefiereMovimientoReducido.matches) {
      mostrarToast("Tu sistema tiene activada la reducción de movimiento.");
      return;
    }
    activa = !activa;
    guardarLocal(STORAGE_NIEVE_KEY, activa ? "on" : "off");
    actualizarUI();
  });

  window.addEventListener("resize", () => {
    if (activa) redimensionar();
  });

  actualizarUI();
}

/* =====================================================================
   MÚSICA NAVIDEÑA (REPRODUCCIÓN POR DEFECTO CON RESPUESTA AL PRIMER TOQUE)
   ===================================================================== */
function iniciarControlMusica() {
  const audio = document.getElementById("bg-audio");
  const btn = document.getElementById("btn-music");
  const label = document.getElementById("music-label");
  if (!audio || !btn || !label) return;

  audio.volume = 0.24;
  const prefGuardada = leerLocal(STORAGE_MUSICA_KEY, "on");
  let esperandoPrimerToque = false;

  function pintarBoton(sonando, esperando = false) {
    btn.classList.toggle("is-playing", sonando);
    btn.classList.toggle("is-waiting", esperando && !sonando);
    btn.setAttribute("aria-pressed", sonando ? "true" : "false");
    if (sonando) {
      label.textContent = "Pausar música";
    } else if (esperando) {
      label.textContent = "Toca para música";
    } else {
      label.textContent = "Música";
    }
  }

  async function intentarReproducir() {
    try {
      await audio.play();
      esperandoPrimerToque = false;
      guardarLocal(STORAGE_MUSICA_KEY, "on");
      pintarBoton(true, false);
      return true;
    } catch {
      return false;
    }
  }

  function alPrimerToque(ev) {
    if (!esperandoPrimerToque) return;
    if (btn.contains(ev.target)) return;
    intentarReproducir();
  }

  if (prefGuardada !== "off") {
    intentarReproducir().then((ok) => {
      if (!ok) {
        esperandoPrimerToque = true;
        pintarBoton(false, true);
        document.addEventListener("pointerdown", alPrimerToque, { once: true });
        document.addEventListener("keydown", alPrimerToque, { once: true });
      }
    });
  } else {
    pintarBoton(false, false);
  }

  btn.addEventListener("click", async () => {
    if (!audio.paused) {
      esperandoPrimerToque = false;
      audio.pause();
      guardarLocal(STORAGE_MUSICA_KEY, "off");
      pintarBoton(false, false);
      return;
    }

    const ok = await intentarReproducir();
    if (!ok) {
      guardarLocal(STORAGE_MUSICA_KEY, "off");
      pintarBoton(false, false);
      mostrarToast("No se pudo reproducir musica/navidad.mp3");
    }
  });
}

/* =====================================================================
   EVENTOS DE INTERFAZ
   ===================================================================== */
function enlazarEventos() {
  // Modal: cerrar
  document.getElementById("btn-close-modal").addEventListener("click", cerrarModalEtiqueta);
  document.getElementById("tag-modal").addEventListener("click", (ev) => {
    if (ev.target.id === "tag-modal") cerrarModalEtiqueta();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") cerrarModalEtiqueta();
  });

  // Modal: pasar a edición o cancelar
  document.getElementById("btn-switch-edit").addEventListener("click", () => {
    if (!personaActiva) return;
    const datos = normalizarLista(listasPorPersona[personaActiva]);
    mostrarVistaFormulario(datos, true);
    document.getElementById("idea-1-text").focus();
  });

  document.getElementById("btn-cancel-edit").addEventListener("click", () => {
    if (!personaActiva) return;
    const datos = normalizarLista(listasPorPersona[personaActiva]);
    if (datos.ideas.length > 0) {
      mostrarVistaLectura(datos);
    } else {
      cerrarModalEtiqueta();
    }
  });

  // Copiar para WhatsApp desde vista o formulario
  document.getElementById("btn-copy-whatsapp").addEventListener("click", () => {
    if (!personaActiva) return;
    copiarListaWhatsApp(personaActiva, normalizarLista(listasPorPersona[personaActiva]));
  });

  document.getElementById("btn-copy-whatsapp-form").addEventListener("click", () => {
    if (!personaActiva) return;
    const check = validarYConstruirFormulario();
    if (!check.ok) {
      const errorBox = document.getElementById("form-error");
      errorBox.textContent = check.error;
      errorBox.hidden = false;
      return;
    }
    copiarListaWhatsApp(personaActiva, check.payload);
  });

  // Guardar formulario de etiqueta
  document.getElementById("modal-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!personaActiva) return;

    const errorBox = document.getElementById("form-error");
    const saveBtn = document.getElementById("btn-save-list");
    const resultado = validarYConstruirFormulario();

    if (!resultado.ok) {
      errorBox.textContent = resultado.error;
      errorBox.hidden = false;
      return;
    }

    errorBox.hidden = true;
    saveBtn.disabled = true;
    saveBtn.textContent = "Guardando...";

    try {
      await guardarListaPersona(personaActiva, resultado.payload);
      renderizarEtiquetas();
      mostrarVistaLectura(resultado.payload);
      lanzarConfeti();
      mostrarToast(`¡Listo! Etiqueta de ${personaActiva} guardada.`);
      if (usarFirebase()) {
        actualizarEstadoSync(`Actualizado ${formatearHoraActual()}`, "ok");
      }
    } catch {
      errorBox.textContent =
        "No pudimos guardar en la base de datos. Revisa tu conexión o las reglas de Firebase.";
      errorBox.hidden = false;
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Guardar etiqueta";
    }
  });
}

/* =====================================================================
   ARRANQUE
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  pintarDatosEvento();
  iniciarCuentaRegresiva();
  enlazarEventos();
  iniciarNieveDiscreta();
  iniciarControlMusica();
  cargarDatos();

  if (usarFirebase()) {
    setInterval(cargarDatos, SYNC_INTERVAL_MS);
  }
});
